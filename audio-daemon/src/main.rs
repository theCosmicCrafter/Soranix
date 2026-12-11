use anyhow::{anyhow, Context, Result};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use clap::Parser;
use rustfft::{num_complex::Complex32, Fft, FftPlanner};
use serde::Serialize;
use serde_json::json;
use std::collections::VecDeque;
use std::io::{BufWriter, Write};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use wasapi::{initialize_mta, DeviceEnumerator, Direction, SampleType, StreamMode, WaveFormat};

#[derive(Parser, Debug)]
#[command(name = "soranix-audio-daemon")]
#[command(about = "Soranix native WASAPI loopback telemetry daemon")]
struct Cli {
    /// Telemetry output rate in Hz.
    #[arg(long, default_value_t = 60.0)]
    rate: f64,

    /// FFT size used for spectrum analysis.
    #[arg(long, default_value_t = 2048)]
    fft_size: usize,

    /// Stop after this many seconds. Omit for continuous daemon operation.
    #[arg(long)]
    duration: Option<f64>,

    /// Validate configuration and run the synthetic DSP self-test without opening an audio device.
    #[arg(long)]
    dry_run: bool,

    /// Run the synthetic DSP self-test and exit. Does not require an audio device.
    #[arg(long)]
    self_test: bool,
}

#[derive(Clone, Copy, Debug)]
struct BandSpec {
    name: &'static str,
    first: usize,
    last: usize,
    attack: f32,
    release: f32,
}

const BANDS: [BandSpec; 6] = [
    BandSpec {
        name: "sub_bass",
        first: 1,
        last: 3,
        attack: 0.70,
        release: 0.20,
    },
    BandSpec {
        name: "bass",
        first: 3,
        last: 11,
        attack: 0.65,
        release: 0.18,
    },
    BandSpec {
        name: "low_mid",
        first: 11,
        last: 21,
        attack: 0.45,
        release: 0.15,
    },
    BandSpec {
        name: "mid",
        first: 21,
        last: 85,
        attack: 0.40,
        release: 0.14,
    },
    BandSpec {
        name: "high_mid",
        first: 85,
        last: 256,
        attack: 0.55,
        release: 0.22,
    },
    BandSpec {
        name: "treble",
        first: 256,
        last: 683,
        attack: 0.60,
        release: 0.25,
    },
];

#[derive(Clone, Serialize)]
struct BandsFrame {
    sub_bass: f32,
    bass: f32,
    low_mid: f32,
    mid: f32,
    high_mid: f32,
    treble: f32,
}

impl Default for BandsFrame {
    fn default() -> Self {
        Self {
            sub_bass: 0.0,
            bass: 0.0,
            low_mid: 0.0,
            mid: 0.0,
            high_mid: 0.0,
            treble: 0.0,
        }
    }
}

impl BandsFrame {
    fn get(&self, name: &str) -> f32 {
        match name {
            "sub_bass" => self.sub_bass,
            "bass" => self.bass,
            "low_mid" => self.low_mid,
            "mid" => self.mid,
            "high_mid" => self.high_mid,
            "treble" => self.treble,
            _ => 0.0,
        }
    }

    fn set(&mut self, name: &str, value: f32) {
        match name {
            "sub_bass" => self.sub_bass = value,
            "bass" => self.bass = value,
            "low_mid" => self.low_mid = value,
            "mid" => self.mid = value,
            "high_mid" => self.high_mid = value,
            "treble" => self.treble = value,
            _ => {}
        }
    }
}

#[derive(Serialize)]
struct TelemetryFrame {
    schema_version: &'static str,
    timestamp_ms: u128,
    source: &'static str,
    sample_rate_hz: u32,
    bands: BandsFrame,
    energy_rms: f32,
    mood_slow: f32,
    beat_impulse: f32,
    bpm_estimate: Option<f32>,
    spectrum_bins_u8_b64: String,
    waveform_bins_u8_b64: String,
    fft_compute_us: u64,
    capture_underruns: u64,
    capture_discontinuities: u64,
    capture_sample_frames_total: u64,
}

fn clamp01(v: f32) -> f32 {
    v.clamp(0.0, 1.0)
}

fn alpha_at_rate(alpha: f32, dt: f32) -> f32 {
    1.0 - (1.0 - alpha).powf((dt * 60.0).max(0.1))
}

fn median(xs: &[f32]) -> f32 {
    if xs.is_empty() {
        return 0.0;
    }
    let mut sorted = xs.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        sorted[mid]
    } else {
        (sorted[mid - 1] + sorted[mid]) / 2.0
    }
}

struct Dsp {
    fft_size: usize,
    fft: Arc<dyn Fft<f32>>,
    fft_input: Vec<Complex32>,
    fft_scratch: Vec<Complex32>,
    spectrum: Vec<u8>,
    norm: Vec<f32>,
    prev_norm: Vec<f32>,
    bands: BandsFrame,
    energy: f32,
    mood: f32,
    beat: f32,
    bpm: f32,
    flux_history: VecDeque<f32>,
    onset_intervals: VecDeque<f32>,
    last_beat_at_ms: Option<f32>,
    last_frame_at_ms: Option<f32>,
    logical_now_ms: f32,
}

fn scaled_band_range(spec: &BandSpec, bins: usize) -> Option<(usize, usize)> {
    let first = (spec.first * bins).div_ceil(1024);
    let end = (spec.last * bins / 1024).min(bins.saturating_sub(1));
    (first <= end).then_some((first, end))
}

impl Dsp {
    fn new(fft_size: usize) -> Result<Self> {
        if !(1024..=16384).contains(&fft_size) || !fft_size.is_power_of_two() {
            return Err(anyhow!(
                "fft-size must be a power of two between 1024 and 16384; 512 cannot resolve the canonical sub-bass band"
            ));
        }
        let mut planner = FftPlanner::new();
        let fft = planner.plan_fft_forward(fft_size);
        let bins = fft_size / 2;
        Ok(Self {
            fft_size,
            fft,
            fft_input: vec![Complex32::ZERO; fft_size],
            fft_scratch: vec![Complex32::ZERO; fft_size],
            spectrum: vec![0; 1024],
            norm: vec![0.0; bins],
            prev_norm: vec![0.0; bins],
            bands: BandsFrame::default(),
            energy: 0.0,
            mood: 0.0,
            beat: 0.0,
            bpm: 0.0,
            flux_history: VecDeque::with_capacity(44),
            onset_intervals: VecDeque::with_capacity(9),
            last_beat_at_ms: None,
            last_frame_at_ms: None,
            logical_now_ms: 0.0,
        })
    }

    fn process(
        &mut self,
        mono: &[f32],
        now_ms: f32,
        underruns: u64,
        discontinuities: u64,
        capture_sample_frames_total: u64,
        sample_rate_hz: u32,
    ) -> Result<(TelemetryFrame, u64)> {
        let dt = self
            .last_frame_at_ms
            .map(|last| ((now_ms - last) / 1000.0).clamp(0.004, 0.1))
            .unwrap_or(1.0 / 60.0);
        self.last_frame_at_ms = Some(now_ms);

        if mono.len() != self.fft_size {
            return Err(anyhow!(
                "mono input length {} does not match fft size {}",
                mono.len(),
                self.fft_size
            ));
        }

        let fft_started = Instant::now();
        for (dst, src) in self.fft_input.iter_mut().zip(mono.iter()) {
            *dst = Complex32::new(*src, 0.0);
        }
        self.fft
            .process_with_scratch(&mut self.fft_input, &mut self.fft_scratch);
        let fft_compute_us = fft_started.elapsed().as_micros() as u64;

        let bins = self.fft_size / 2;
        let scale = 4.0 / self.fft_size as f32;
        for i in 0..bins {
            let magnitude = self.fft_input[i].norm() * scale;
            self.norm[i] = clamp01(magnitude);
        }
        for out_bin in 0..1024 {
            let first = out_bin * bins / 1024;
            let last = ((out_bin + 1) * bins / 1024).max(first + 1).min(bins);
            let mut peak = 0.0f32;
            for value in self.norm.iter().take(last).skip(first) {
                peak = peak.max(*value);
            }
            self.spectrum[out_bin] = (peak * 255.0).round() as u8;
        }

        let mut rms_acc = 0.0f32;
        for sample in mono {
            rms_acc += sample * sample;
        }
        let rms = clamp01((rms_acc / mono.len() as f32).sqrt() * 2.4);
        let energy_alpha = alpha_at_rate(if rms > self.energy { 0.68 } else { 0.20 }, dt);
        self.energy += (rms - self.energy) * energy_alpha;

        for spec in BANDS {
            let Some((first, end)) = scaled_band_range(&spec, bins) else {
                continue;
            };
            let mut sum = 0.0;
            let mut count = 0usize;
            for value in self.norm.iter().take(end + 1).skip(first) {
                sum += *value;
                count += 1;
            }
            let target = clamp01(if count > 0 { sum / count as f32 } else { 0.0 } * 1.28);
            let current = self.bands.get(spec.name);
            let alpha = alpha_at_rate(
                if target > current {
                    spec.attack
                } else {
                    spec.release
                },
                dt,
            );
            self.bands
                .set(spec.name, clamp01(current + (target - current) * alpha));
        }

        let mut flux = 0.0f32;
        let flux_end = (21 * bins / 1024).min(bins.saturating_sub(1));
        for i in 1..=flux_end {
            flux += (self.norm[i] - self.prev_norm[i]).max(0.0);
        }
        let count = self.flux_history.len() as f32;
        let mean = if count > 0.0 {
            self.flux_history.iter().sum::<f32>() / count
        } else {
            0.0
        };
        let variance = if count > 0.0 {
            self.flux_history
                .iter()
                .map(|v| (v - mean) * (v - mean))
                .sum::<f32>()
                / count
        } else {
            0.0
        };
        let threshold = mean + 1.45 * variance.sqrt();
        let refractory_open = self
            .last_beat_at_ms
            .map(|last| now_ms - last >= 140.0)
            .unwrap_or(true);
        let onset =
            refractory_open && self.flux_history.len() >= 8 && flux > threshold && flux > 0.018;
        self.flux_history.push_back(flux);
        if self.flux_history.len() > 43 {
            self.flux_history.pop_front();
        }
        self.prev_norm.copy_from_slice(&self.norm);

        self.beat *= (-12.0 * dt).exp();
        if onset {
            if let Some(last) = self.last_beat_at_ms {
                if last > 0.0 {
                    let interval = (now_ms - last) / 1000.0;
                    let mut bpm = 60.0 / interval.max(0.2);
                    while bpm < 60.0 {
                        bpm *= 2.0;
                    }
                    while bpm > 180.0 {
                        bpm /= 2.0;
                    }
                    if (60.0..=180.0).contains(&bpm) {
                        self.onset_intervals.push_back(bpm);
                        if self.onset_intervals.len() > 8 {
                            self.onset_intervals.pop_front();
                        }
                        self.bpm = median(self.onset_intervals.make_contiguous());
                    }
                }
            }
            self.last_beat_at_ms = Some(now_ms);
            self.beat = 1.0;
        }

        let mood_target =
            clamp01(self.bands.bass * 0.36 + self.bands.mid * 0.26 + self.energy * 0.38);
        self.mood += (mood_target - self.mood) * (1.0 - (-dt / 3.5).exp());

        let mut waveform = [128u8; 1024];
        if !mono.is_empty() {
            for (i, out) in waveform.iter_mut().enumerate() {
                let index = (i as f32 / 1024.0 * mono.len() as f32) as usize;
                let sample = mono[index.min(mono.len() - 1)];
                *out = (sample.clamp(-1.0, 1.0) * 127.0 + 128.0).round() as u8;
            }
        }

        Ok((
            TelemetryFrame {
                schema_version: "soranix.audio.v1",
                timestamp_ms: now_epoch_ms(),
                source: "rust_wasapi_loopback",
                sample_rate_hz,
                bands: self.bands.clone(),
                energy_rms: clamp01(self.energy),
                mood_slow: clamp01(self.mood),
                beat_impulse: clamp01(self.beat),
                bpm_estimate: if self.bpm > 0.0 { Some(self.bpm) } else { None },
                spectrum_bins_u8_b64: BASE64.encode(&self.spectrum),
                waveform_bins_u8_b64: BASE64.encode(waveform),
                fft_compute_us,
                capture_underruns: underruns,
                capture_discontinuities: discontinuities,
                capture_sample_frames_total,
            },
            fft_compute_us,
        ))
    }

    fn logical_now(&mut self, dt_ms: f32) -> f32 {
        self.logical_now_ms += dt_ms;
        self.logical_now_ms
    }
}

fn now_epoch_ms() -> u128 {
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
    object.insert("event".to_string(), json!(event));
    object.insert("level".to_string(), json!(level));
    object.insert("timestamp_ms".to_string(), json!(now_epoch_ms()));
    if let serde_json::Value::Object(extra) = fields {
        object.extend(extra);
    }
    writeln!(out, "{}", serde_json::Value::Object(object))?;
    out.flush()?;
    Ok(())
}

struct SharedCapture {
    samples: Mutex<VecDeque<f32>>,
    capacity: usize,
    discontinuities: AtomicU64,
    timeouts: AtomicU64,
    sample_frames_total: AtomicU64,
}

impl SharedCapture {
    fn new(capacity: usize) -> Self {
        Self {
            samples: Mutex::new(VecDeque::with_capacity(capacity)),
            capacity,
            discontinuities: AtomicU64::new(0),
            timeouts: AtomicU64::new(0),
            sample_frames_total: AtomicU64::new(0),
        }
    }

    fn push_mono(&self, values: &[f32]) {
        self.sample_frames_total
            .fetch_add(values.len() as u64, Ordering::Relaxed);
        let mut queue = self.samples.lock().expect("capture sample mutex poisoned");
        for value in values {
            if queue.len() >= self.capacity {
                queue.pop_front();
            }
            queue.push_back(*value);
        }
    }

    fn latest_window(&self, len: usize) -> Vec<f32> {
        let queue = self.samples.lock().expect("capture sample mutex poisoned");
        let mut out = vec![0.0; len];
        let available = queue.len().min(len);
        let start = queue.len() - available;
        for (index, item) in queue.iter().skip(start).enumerate() {
            out[len - available + index] = *item;
        }
        out
    }
}

fn capture_loop(
    shared: Arc<SharedCapture>,
    init_tx: mpsc::Sender<Result<u32, String>>,
) -> Result<()> {
    match capture_loop_inner(shared, init_tx.clone()) {
        Ok(()) => Ok(()),
        Err(err) => {
            let _ = init_tx.send(Err(format!("{err:#}")));
            Err(err)
        }
    }
}

fn capture_loop_inner(
    shared: Arc<SharedCapture>,
    init_tx: mpsc::Sender<Result<u32, String>>,
) -> Result<()> {
    initialize_mta()
        .ok()
        .context("initialize COM multithreaded apartment")?;
    let enumerator = DeviceEnumerator::new().context("create WASAPI device enumerator")?;
    let device = enumerator
        .get_default_device(Direction::Render)
        .context("get default render endpoint for loopback capture")?;
    let mut audio_client = device
        .get_iaudioclient()
        .context("activate endpoint audio client")?;

    let sample_rate = 48_000u32;
    let channels = 2usize;
    let desired_format = WaveFormat::new(
        32,
        32,
        SampleType::Float,
        sample_rate as usize,
        channels,
        None,
    );
    let blockalign = desired_format.get_blockalign() as usize;
    let (_default_period, min_period) = audio_client
        .get_device_period()
        .context("query WASAPI device period")?;
    audio_client
        .initialize_client(
            &desired_format,
            Direction::Capture,
            StreamMode::EventsShared {
                autoconvert: true,
                buffer_duration_hns: min_period,
            },
            None,
        )
        .context("initialize shared-mode WASAPI loopback capture")?;
    let event = audio_client
        .set_get_eventhandle()
        .context("create WASAPI capture event")?;
    let buffer_frames = audio_client
        .get_buffer_size()
        .context("query WASAPI buffer size")? as usize;
    let capture_client = audio_client
        .get_audiocaptureclient()
        .context("create WASAPI capture client")?;

    audio_client
        .start_stream()
        .context("start WASAPI loopback capture")?;
    init_tx
        .send(Ok(sample_rate))
        .map_err(|_| anyhow!("failed to report capture initialization"))?;
    let mut raw = vec![0u8; (buffer_frames.max(1024) * blockalign).max(blockalign * 480)];
    let mut mono_scratch = Vec::with_capacity(4096);

    loop {
        loop {
            match capture_client.read_from_device(&mut raw) {
                Ok((frames, info)) => {
                    if info.flags.data_discontinuity || info.flags.timestamp_error {
                        shared.discontinuities.fetch_add(1, Ordering::Relaxed);
                    }
                    if frames > 0 {
                        mono_scratch.clear();
                        let bytes = frames as usize * blockalign;
                        for frame in raw[..bytes].chunks_exact(blockalign) {
                            let mut acc = 0.0f32;
                            for ch in 0..channels {
                                let offset = ch * 4;
                                acc += f32::from_le_bytes([
                                    frame[offset],
                                    frame[offset + 1],
                                    frame[offset + 2],
                                    frame[offset + 3],
                                ]);
                            }
                            mono_scratch.push(acc / channels as f32);
                        }
                        shared.push_mono(&mono_scratch);
                    }
                }
                Err(err) => {
                    let _ = audio_client.stop_stream();
                    return Err(err).context("read WASAPI loopback capture buffer");
                }
            }
            if capture_client
                .get_next_packet_size()
                .context("query queued WASAPI capture packet size")?
                .unwrap_or(0)
                == 0
            {
                break;
            }
        }

        if event.wait_for_event(1000).is_err() {
            shared.timeouts.fetch_add(1, Ordering::Relaxed);
        }
    }
}

fn validate_cli(cli: &Cli) -> Result<()> {
    if !cli.rate.is_finite() || !(30.0..=120.0).contains(&cli.rate) {
        return Err(anyhow!("rate must be finite and between 30 and 120 Hz"));
    }
    if let Some(duration) = cli.duration {
        if !duration.is_finite() || duration <= 0.0 {
            return Err(anyhow!("duration must be finite and positive"));
        }
    }
    Dsp::new(cli.fft_size)?;
    Ok(())
}

fn synthetic_window(
    fft_size: usize,
    sample_rate: f32,
    frequency: f32,
    start_frame: usize,
) -> Vec<f32> {
    let mut out = vec![0.0f32; fft_size];
    for (i, sample) in out.iter_mut().enumerate() {
        let t = (start_frame + i) as f32 / sample_rate;
        *sample = 0.8 * (2.0 * std::f32::consts::PI * frequency * t).sin();
    }
    out
}

fn self_test(fft_size: usize, rate: f64, out: &mut impl Write) -> Result<bool> {
    let sample_rate = 48_000.0f32;
    let bin_hz = sample_rate / fft_size as f32;
    let cases = [
        (
            "60hz",
            (60.0 / bin_hz).round().max(1.0) * bin_hz,
            "sub_bass",
        ),
        ("1khz", (1000.0 / bin_hz).round().max(1.0) * bin_hz, "mid"),
        (
            "10khz",
            (10_000.0 / bin_hz).round().max(1.0) * bin_hz,
            "treble",
        ),
    ];
    let mut all_passed = true;
    let mut results = Vec::new();
    let mut fft_times = Vec::new();

    for (case_name, actual_frequency, expected_band) in cases {
        let mut dsp = Dsp::new(fft_size)?;
        let mut frame_offset = 0usize;
        let step = fft_size / 4;
        let mut last_frame: Option<TelemetryFrame> = None;
        for _ in 0..90 {
            let window = synthetic_window(fft_size, sample_rate, actual_frequency, frame_offset);
            let now = dsp.logical_now(1000.0 / rate as f32);
            let (frame, fft_us) = dsp.process(&window, now, 0, 0, 0, sample_rate as u32)?;
            fft_times.push(fft_us);
            last_frame = Some(frame);
            frame_offset += step;
        }
        let frame = last_frame.ok_or_else(|| anyhow!("self-test produced no telemetry frame"))?;
        let observed = frame.bands.clone();
        let expected_value = observed.get(expected_band);
        let mut runner_up_name = "";
        let mut runner_up_value = -1.0f32;
        for spec in BANDS {
            if spec.name == expected_band {
                continue;
            }
            let value = observed.get(spec.name);
            if value > runner_up_value {
                runner_up_value = value;
                runner_up_name = spec.name;
            }
        }
        let isolation_ratio = expected_value / runner_up_value.max(0.0001);
        let band_width = BANDS
            .iter()
            .find(|spec| spec.name == expected_band)
            .and_then(|spec| scaled_band_range(spec, fft_size / 2))
            .map(|(first, end)| end - first + 1)
            .unwrap_or(1);
        let strength_floor = (1.28 / band_width as f32) * 0.25;
        let passed = expected_value > strength_floor && isolation_ratio >= 1.8;
        all_passed &= passed;
        results.push(json!({
            "case": case_name,
            "requested_frequency_hz": if case_name == "60hz" { 60.0 } else if case_name == "1khz" { 1000.0 } else { 10000.0 },
            "bin_center_frequency_hz": actual_frequency,
            "expected_band": expected_band,
            "expected_band_value": expected_value,
            "runner_up_band": runner_up_name,
            "runner_up_value": runner_up_value,
            "isolation_ratio": isolation_ratio,
            "strength_floor": strength_floor,
            "passed": passed,
        }));
    }

    fft_times.sort_unstable();
    let mean_fft_us = if fft_times.is_empty() {
        0
    } else {
        fft_times.iter().sum::<u64>() / fft_times.len() as u64
    };
    let p95_fft_us = fft_times
        .get((fft_times.len().saturating_sub(1)) * 95 / 100)
        .copied()
        .unwrap_or(0);
    let fft_passed = mean_fft_us <= 2000;
    all_passed &= fft_passed;

    print_event(
        out,
        if all_passed { "info" } else { "error" },
        "self_test",
        json!({
            "passed": all_passed,
            "fft_size": fft_size,
            "rate_hz": rate,
            "mean_fft_compute_us": mean_fft_us,
            "p95_fft_compute_us": p95_fft_us,
            "fft_compute_budget_us": 2000,
            "fft_compute_passed": fft_passed,
            "cases": results,
        }),
    )?;
    Ok(all_passed)
}

fn run_daemon(cli: &Cli, out: &mut impl Write) -> Result<()> {
    validate_cli(cli)?;
    print_event(
        out,
        "info",
        "daemon_starting",
        json!({
            "rate_hz": cli.rate,
            "fft_size": cli.fft_size,
            "source": "rust_wasapi_loopback",
        }),
    )?;

    let shared = Arc::new(SharedCapture::new(cli.fft_size * 8));
    let capture_shared = Arc::clone(&shared);
    let (init_tx, init_rx) = mpsc::channel::<Result<u32, String>>();
    let (done_tx, done_rx) = mpsc::channel::<Result<(), String>>();
    let capture_thread = thread::Builder::new()
        .name("soranix-wasapi-capture".to_string())
        .spawn(move || {
            let result = capture_loop(capture_shared, init_tx);
            if let Err(err) = &result {
                eprintln!(
                    "{}",
                    json!({
                        "event": "capture_error",
                        "level": "error",
                        "timestamp_ms": now_epoch_ms(),
                        "error": format!("{err:#}"),
                    })
                );
            }
            let _ = done_tx.send(result.map_err(|err| format!("{err:#}")));
        })
        .context("spawn WASAPI capture thread")?;

    let sample_rate = match init_rx.recv_timeout(Duration::from_secs(5)) {
        Ok(Ok(rate)) => rate,
        Ok(Err(err)) => return Err(anyhow!(err)),
        Err(err) => {
            return Err(anyhow!(
                "timed out waiting for WASAPI initialization: {err}"
            ))
        }
    };
    print_event(
        out,
        "info",
        "capture_started",
        json!({
            "sample_rate_hz": sample_rate,
            "mode": "wasapi_shared_loopback",
        }),
    )?;

    let mut dsp = Dsp::new(cli.fft_size)?;
    let period = Duration::from_secs_f64(1.0 / cli.rate);
    let started = Instant::now();
    let mut next_tick = started + period;
    let mut frames_emitted = 0u64;
    let mut fft_us_total = 0u64;
    let mut fft_us_max = 0u64;

    loop {
        let now_instant = Instant::now();
        if now_instant < next_tick {
            thread::sleep((next_tick - now_instant).min(Duration::from_millis(2)));
            continue;
        }
        if started.elapsed().as_secs_f64() >= cli.duration.unwrap_or(f64::INFINITY) {
            break;
        }

        match done_rx.try_recv() {
            Ok(Ok(())) => return Err(anyhow!("WASAPI capture stopped unexpectedly")),
            Ok(Err(err)) => return Err(anyhow!("WASAPI capture failed: {err}")),
            Err(mpsc::TryRecvError::Empty) => {}
            Err(mpsc::TryRecvError::Disconnected) => {
                return Err(anyhow!("WASAPI capture worker disconnected"))
            }
        }

        let now_ms = started.elapsed().as_secs_f32() * 1000.0;
        let window = shared.latest_window(cli.fft_size);
        let underruns = shared.timeouts.load(Ordering::Relaxed);
        let discontinuities = shared.discontinuities.load(Ordering::Relaxed);
        let (frame, fft_us) = dsp.process(
            &window,
            now_ms,
            underruns,
            discontinuities,
            shared.sample_frames_total.load(Ordering::Relaxed),
            sample_rate,
        )?;
        writeln!(out, "{}", serde_json::to_string(&frame)?)?;
        out.flush()?;
        frames_emitted += 1;
        fft_us_total += fft_us;
        fft_us_max = fft_us_max.max(fft_us);
        next_tick += period;
        if next_tick < Instant::now() - period {
            next_tick = Instant::now() + period;
        }
    }

    print_event(
        out,
        "info",
        "daemon_stopping",
        json!({
            "frames_emitted": frames_emitted,
            "mean_fft_compute_us": fft_us_total.checked_div(frames_emitted).unwrap_or(0),
            "max_fft_compute_us": fft_us_max,
            "capture_underruns": shared.timeouts.load(Ordering::Relaxed),
            "capture_discontinuities": shared.discontinuities.load(Ordering::Relaxed),
        }),
    )?;
    drop(capture_thread);
    Ok(())
}

fn real_main() -> Result<()> {
    let cli = Cli::parse();
    let stdout = std::io::stdout();
    let mut out = BufWriter::new(stdout.lock());

    if cli.dry_run || cli.self_test {
        validate_cli(&cli)?;
        if cli.dry_run {
            print_event(
                &mut out,
                "info",
                "dry_run",
                json!({
                    "rate_hz": cli.rate,
                    "fft_size": cli.fft_size,
                    "audio_device_opened": false,
                    "mode": "configuration_validation_plus_self_test",
                }),
            )?;
        }
        let passed = self_test(cli.fft_size, cli.rate, &mut out)?;
        if !passed {
            return Err(anyhow!("audio daemon self-test failed"));
        }
        return Ok(());
    }

    run_daemon(&cli, &mut out)
}

fn main() {
    if let Err(err) = real_main() {
        eprintln!(
            "{}",
            json!({
                "event": "daemon_error",
                "level": "error",
                "timestamp_ms": now_epoch_ms(),
                "error": format!("{err:#}"),
            })
        );
        std::process::exit(1);
    }
}
