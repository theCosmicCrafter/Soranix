use anyhow::{anyhow, Context, Result};
use clap::Parser;
use lactea::{Engine, EngineConfig, FrameClock, Transition};
use lactea_host::gpu::{create_target, init_gpu};
use lactea_host::FrameReader;
use serde::Serialize;
use serde_json::json;
use std::collections::{BTreeSet, HashSet};
use std::fs;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

#[derive(Parser, Debug)]
#[command(name = "soranix-milkdrop-native")]
#[command(about = "Headless native MilkDrop/projectM-compatible escalation renderer for Soranix")]
struct Cli {
    /// Individual .milk/.milk2/.prjm preset file. May be repeated.
    #[arg(long = "preset")]
    presets: Vec<PathBuf>,

    /// Directory scanned recursively for .milk, .milk2 and .prjm presets.
    #[arg(long)]
    input_dir: Option<PathBuf>,

    /// Soranix milkdrop quarantine.json file whose entries should be rendered natively.
    #[arg(long)]
    quarantine: Option<PathBuf>,

    /// Root used to resolve relative file paths from --quarantine. Defaults to the sibling `raw` directory.
    #[arg(long)]
    raw_root: Option<PathBuf>,

    /// Render width in pixels.
    #[arg(long, default_value_t = 320)]
    width: u32,

    /// Render height in pixels.
    #[arg(long, default_value_t = 180)]
    height: u32,

    /// Frames rendered per preset.
    #[arg(long, default_value_t = 60)]
    frames: u32,

    /// Target frame rate reported to presets.
    #[arg(long, default_value_t = 60)]
    fps: u32,

    /// Audio sample rate used for the synthetic stereo music signal.
    #[arg(long, default_value_t = 44100)]
    sample_rate: u32,

    /// Directory for final-frame PPM images and the machine-readable render report.
    #[arg(long)]
    output_dir: Option<PathBuf>,

    /// Validate inputs and configuration without opening a GPU or rendering.
    #[arg(long)]
    dry_run: bool,
}

#[derive(Serialize)]
struct PresetResult {
    file: String,
    loaded: bool,
    rendered_frames: u32,
    mean_rgb: f32,
    nonzero_percent: f32,
    sampled_unique_colors: usize,
    frame_ms_mean: f64,
    frame_ms_max: f64,
    frame_file: Option<String>,
    passed: bool,
    error: Option<String>,
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

fn print_event(
    out: &mut impl Write,
    level: &str,
    event: &str,
    fields: serde_json::Value,
) -> Result<()> {
    let mut object = serde_json::Map::new();
    object.insert("event".into(), json!(event));
    object.insert("level".into(), json!(level));
    object.insert("timestamp_ms".into(), json!(now_ms()));
    if let serde_json::Value::Object(extra) = fields {
        object.extend(extra);
    }
    writeln!(out, "{}", serde_json::Value::Object(object))?;
    out.flush()?;
    Ok(())
}

fn is_preset(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|x| x.to_str())
            .map(|x| x.to_ascii_lowercase())
            .as_deref(),
        Some("milk") | Some("milk2") | Some("prjm")
    )
}

fn scan_dir(dir: &Path, out: &mut Vec<PathBuf>) -> Result<()> {
    if !dir.exists() {
        return Err(anyhow!("input directory does not exist: {}", dir.display()));
    }
    for entry in fs::read_dir(dir).with_context(|| format!("read {}", dir.display()))? {
        let entry = entry?;
        let file_type = entry
            .file_type()
            .with_context(|| format!("inspect {}", entry.path().display()))?;
        if file_type.is_symlink() {
            continue;
        }
        let path = entry.path();
        if file_type.is_dir() {
            scan_dir(&path, out)?;
        } else if file_type.is_file() && is_preset(&path) {
            out.push(path);
        }
    }
    Ok(())
}

fn quarantine_files(file: &Path, raw_root: Option<&Path>) -> Result<Vec<PathBuf>> {
    let text =
        fs::read_to_string(file).with_context(|| format!("read quarantine {}", file.display()))?;
    let value: serde_json::Value = serde_json::from_str(&text).context("parse quarantine JSON")?;
    if value.get("schema_version").and_then(|x| x.as_str())
        != Some("soranix.milkdrop-quarantine.v1")
    {
        return Err(anyhow!(
            "unsupported quarantine schema in {}",
            file.display()
        ));
    }
    let root = raw_root
        .map(PathBuf::from)
        .unwrap_or_else(|| file.parent().unwrap_or_else(|| Path::new(".")).join("raw"));
    let mut out = Vec::new();
    for entry in value
        .get("entries")
        .and_then(|x| x.as_array())
        .cloned()
        .unwrap_or_default()
    {
        if let Some(rel) = entry.get("file").and_then(|x| x.as_str()) {
            let rel_path = Path::new(rel);
            out.push(if rel_path.is_absolute() {
                rel_path.to_path_buf()
            } else {
                root.join(rel_path)
            });
        }
    }
    Ok(out)
}

fn collect_inputs(cli: &Cli) -> Result<Vec<PathBuf>> {
    let mut files = cli.presets.clone();
    if let Some(dir) = &cli.input_dir {
        scan_dir(dir, &mut files)?;
    }
    if let Some(quarantine) = &cli.quarantine {
        files.extend(quarantine_files(quarantine, cli.raw_root.as_deref())?);
    }
    let mut seen = HashSet::new();
    files.retain(|file| seen.insert(file.to_string_lossy().to_string()));
    files.sort();
    if files.is_empty() {
        return Err(anyhow!("no preset inputs supplied"));
    }
    for file in &files {
        if !file.exists() {
            return Err(anyhow!("preset does not exist: {}", file.display()));
        }
    }
    Ok(files)
}

fn validate_cli(cli: &Cli) -> Result<()> {
    if cli.width == 0 || cli.height == 0 || cli.width > 4096 || cli.height > 4096 {
        return Err(anyhow!("width and height must be between 1 and 4096"));
    }
    if cli.frames == 0 || cli.frames > 3600 {
        return Err(anyhow!("frames must be between 1 and 3600"));
    }
    if !(24..=240).contains(&cli.fps) {
        return Err(anyhow!("fps must be between 24 and 240"));
    }
    if !(8000..=192000).contains(&cli.sample_rate) {
        return Err(anyhow!("sample-rate must be between 8000 and 192000"));
    }
    Ok(())
}

fn synthetic_pcm(frame: u32, sample_rate: u32, fps: u32) -> Vec<f32> {
    let start = frame as u64 * sample_rate as u64 / fps as u64;
    let end = (frame as u64 + 1) * sample_rate as u64 / fps as u64;
    let count = (end - start).max(1) as usize;
    let mut out = Vec::with_capacity(count * 2);
    for i in 0..count {
        let n = start + i as u64;
        let t = n as f32 / sample_rate as f32;
        let beat_phase = (t * 2.0).fract();
        let beat = (-beat_phase * 9.0).exp();
        let bass = (2.0 * std::f32::consts::PI * 55.0 * t).sin() * (0.20 + 0.65 * beat);
        let mid = (2.0 * std::f32::consts::PI * 440.0 * t).sin() * 0.12;
        let hat = if (t * 8.0).fract() < 0.08 {
            (2.0 * std::f32::consts::PI * 7200.0 * t).sin() * 0.12
        } else {
            0.0
        };
        let sample = (bass + mid + hat).clamp(-1.0, 1.0);
        out.push(sample);
        out.push(
            (sample * 0.92 + (2.0 * std::f32::consts::PI * 330.0 * t).sin() * 0.05)
                .clamp(-1.0, 1.0),
        );
    }
    out
}

fn frame_stats(frame: &[u8]) -> (f32, f32, usize) {
    let pixels = frame.len() / 4;
    if pixels == 0 {
        return (0.0, 0.0, 0);
    }
    let mut sum = 0u64;
    let mut nonzero = 0usize;
    let mut unique = BTreeSet::new();
    let stride = (pixels / 4096).max(1);
    for i in 0..pixels {
        let offset = i * 4;
        let lum = frame[offset] as u32 + frame[offset + 1] as u32 + frame[offset + 2] as u32;
        sum += lum as u64;
        if lum > 8 {
            nonzero += 1;
        }
        if i % stride == 0 {
            unique.insert(u32::from_le_bytes([
                frame[offset],
                frame[offset + 1],
                frame[offset + 2],
                frame[offset + 3],
            ]));
        }
    }
    (
        sum as f32 / (pixels as f32 * 3.0),
        nonzero as f32 * 100.0 / pixels as f32,
        unique.len(),
    )
}

fn sanitize_name(path: &Path) -> String {
    let text = path
        .file_name()
        .and_then(|x| x.to_str())
        .unwrap_or("preset");
    text.chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '_'
            }
        })
        .collect()
}

fn stable_path_id(path: &Path) -> u64 {
    let mut hash = 0xcbf29ce484222325u64;
    for byte in path.display().to_string().as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn write_ppm(path: &Path, width: u32, height: u32, rgba: &[u8]) -> Result<()> {
    let mut file = BufWriter::new(
        fs::File::create(path).with_context(|| format!("create {}", path.display()))?,
    );
    write!(file, "P6\n{} {}\n255\n", width, height)?;
    for px in rgba.as_chunks::<4>().0 {
        file.write_all(&px[..3])?;
    }
    file.flush()?;
    Ok(())
}

fn render_preset(gpu: &lactea_host::gpu::Gpu, file: &Path, cli: &Cli) -> PresetResult {
    let file_name = file.display().to_string();
    let mut loaded = false;
    let mut completed_frames = 0u32;
    let result = (|| -> Result<(u32, Vec<u8>, f64, f64)> {
        let bytes = fs::read(file).with_context(|| format!("read preset {}", file.display()))?;
        let cfg = EngineConfig {
            width: cli.width,
            height: cli.height,
            output_format: wgpu::TextureFormat::Rgba8Unorm,
            sample_rate: cli.sample_rate,
            fps: cli.fps,
            auto_compat: true,
            ..Default::default()
        };
        let mut engine =
            Engine::new(&gpu.device, &gpu.queue, cfg).context("create lactea engine")?;
        engine
            .load_preset(
                &bytes,
                file.file_name()
                    .and_then(|x| x.to_str())
                    .unwrap_or("preset"),
                Transition::Cut,
            )
            .context("load preset")?;
        loaded = true;
        let (texture, view) = create_target(&gpu.device, cli.width, cli.height);
        let mut reader = FrameReader::new(&gpu.device, cli.width, cli.height, 3);
        let mut frame_times = Vec::with_capacity(cli.frames as usize);
        for frame in 0..cli.frames {
            let started = Instant::now();
            let pcm = synthetic_pcm(frame, cli.sample_rate, cli.fps);
            engine.push_pcm_f32(&pcm, 2);
            let mut encoder = gpu.device.create_command_encoder(&Default::default());
            engine.render(
                &mut encoder,
                &view,
                FrameClock {
                    time: frame as f64 / cli.fps as f64,
                    frame,
                },
            );
            if frame + 1 == cli.frames && !reader.copy(&mut encoder, &texture) {
                return Err(anyhow!("final frame readback slot was unavailable"));
            }
            gpu.queue.submit(Some(encoder.finish()));
            reader.submitted();
            completed_frames = frame + 1;
            frame_times.push(started.elapsed().as_secs_f64() * 1000.0);
        }
        let mut pixels = vec![0u8; reader.frame_len()];
        if !reader
            .read_blocking(&gpu.device, &mut pixels)
            .map_err(anyhow::Error::msg)?
        {
            return Err(anyhow!("GPU produced no readable frame"));
        }
        let mean = frame_times.iter().sum::<f64>() / frame_times.len().max(1) as f64;
        let max = frame_times.iter().copied().fold(0.0, f64::max);
        Ok((cli.frames, pixels, mean, max))
    })();

    match result {
        Ok((rendered_frames, pixels, frame_ms_mean, frame_ms_max)) => {
            let (mean_rgb, nonzero_percent, sampled_unique_colors) = frame_stats(&pixels);
            let mut frame_file = None;
            if let Some(dir) = &cli.output_dir {
                let name = format!("{}_{:016x}.ppm", sanitize_name(file), stable_path_id(file));
                let out = dir.join(&name);
                match write_ppm(&out, cli.width, cli.height, &pixels) {
                    Ok(()) => frame_file = Some(out.display().to_string()),
                    Err(err) => {
                        return PresetResult {
                            file: file_name,
                            loaded: true,
                            rendered_frames,
                            mean_rgb,
                            nonzero_percent,
                            sampled_unique_colors,
                            frame_ms_mean,
                            frame_ms_max,
                            frame_file: None,
                            passed: false,
                            error: Some(format!("write final frame: {err:#}")),
                        }
                    }
                }
            }
            let passed = nonzero_percent >= 0.5 && mean_rgb >= 1.0 && sampled_unique_colors >= 8;
            PresetResult {
                file: file_name,
                loaded: true,
                rendered_frames,
                mean_rgb,
                nonzero_percent,
                sampled_unique_colors,
                frame_ms_mean,
                frame_ms_max,
                frame_file,
                passed,
                error: if passed {
                    None
                } else {
                    Some("rendered frame appears blank or nearly uniform".into())
                },
            }
        }
        Err(err) => PresetResult {
            file: file_name,
            loaded,
            rendered_frames: completed_frames,
            mean_rgb: 0.0,
            nonzero_percent: 0.0,
            sampled_unique_colors: 0,
            frame_ms_mean: 0.0,
            frame_ms_max: 0.0,
            frame_file: None,
            passed: false,
            error: Some(format!("{err:#}")),
        },
    }
}

fn real_main() -> Result<()> {
    let cli = Cli::parse();
    validate_cli(&cli)?;
    let files = collect_inputs(&cli)?;
    let stdout = std::io::stdout();
    let mut out = BufWriter::new(stdout.lock());

    print_event(
        &mut out,
        "info",
        "native_escalation_start",
        json!({
            "preset_count": files.len(),
            "width": cli.width,
            "height": cli.height,
            "frames": cli.frames,
            "fps": cli.fps,
            "sample_rate": cli.sample_rate,
            "engine": "lactea 0.3.3 (pure Rust MilkDrop/projectM-compatible wgpu engine)",
            "dry_run": cli.dry_run,
        }),
    )?;

    if cli.dry_run {
        print_event(
            &mut out,
            "info",
            "dry_run",
            json!({
                "passed": true,
                "preset_count": files.len(),
                "gpu_opened": false,
                "files": files.iter().map(|x| x.display().to_string()).collect::<Vec<_>>(),
            }),
        )?;
        return Ok(());
    }

    if let Some(dir) = &cli.output_dir {
        fs::create_dir_all(dir)
            .with_context(|| format!("create output directory {}", dir.display()))?;
    }

    let gpu = init_gpu().map_err(|e| anyhow!("open headless GPU: {e}"))?;
    print_event(
        &mut out,
        "info",
        "gpu_started",
        json!({ "adapter": gpu.adapter_name }),
    )?;

    let mut results = Vec::new();
    for file in &files {
        let result = render_preset(&gpu, file, &cli);
        print_event(
            &mut out,
            if result.passed { "info" } else { "error" },
            "preset_result",
            serde_json::to_value(&result)?,
        )?;
        results.push(result);
    }

    let passed_count = results.iter().filter(|x| x.passed).count();
    let failed_count = results.len() - passed_count;
    let report = json!({
        "schema_version": "soranix.milkdrop-native-report.v1",
        "generated_at_ms": now_ms(),
        "adapter": gpu.adapter_name,
        "passed": failed_count == 0,
        "passed_count": passed_count,
        "failed_count": failed_count,
        "results": results,
    });
    if let Some(dir) = &cli.output_dir {
        let report_path = dir.join("native-render-report.json");
        fs::write(&report_path, serde_json::to_string_pretty(&report)?)
            .with_context(|| format!("write {}", report_path.display()))?;
    }
    print_event(
        &mut out,
        if failed_count == 0 { "info" } else { "error" },
        "native_escalation_finished",
        json!({
            "passed": failed_count == 0,
            "passed_count": passed_count,
            "failed_count": failed_count,
        }),
    )?;
    if failed_count > 0 {
        return Err(anyhow!("{} native preset render(s) failed", failed_count));
    }
    Ok(())
}

fn main() {
    if let Err(err) = real_main() {
        eprintln!(
            "{}",
            json!({
                "event": "native_escalation_error",
                "level": "error",
                "timestamp_ms": now_ms(),
                "error": format!("{err:#}"),
            })
        );
        std::process::exit(1);
    }
}
