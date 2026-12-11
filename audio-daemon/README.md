# Soranix native audio daemon

`soranix-audio-daemon` is Soranix's native Windows system-audio telemetry process. It captures the default render endpoint through WASAPI shared-mode loopback, analyzes mono float PCM with `rustfft`, and writes one newline-delimited JSON object per telemetry frame to stdout.

The daemon is intentionally local-only: it opens no sockets, writes no audio files, and never sends captured audio anywhere.

## Build

```powershell
cargo build --release --manifest-path audio-daemon/Cargo.toml
```

For release packaging, copy the resulting executable to `audio-daemon/soranix-audio-daemon.exe`; `build.js` does this when the release binary exists.

## Validate without audio hardware

```powershell
cargo run --manifest-path audio-daemon/Cargo.toml -- --self-test
cargo run --manifest-path audio-daemon/Cargo.toml -- --dry-run
```

`--self-test` synthesizes bin-centered tones corresponding to the 60 Hz, 1 kHz, and 10 kHz verification cases and validates band dominance/isolation through the same FFT and envelope pipeline used by live capture. It also enforces the 2 ms FFT compute budget. `--dry-run` validates configuration and runs the same self-test without opening a capture device.

## Run

```powershell
audio-daemon\target\release\soranix-audio-daemon.exe --rate 60 --fft-size 2048
audio-daemon\target\release\soranix-audio-daemon.exe --rate 120 --duration 30
```

Options:

- `--rate`: telemetry rate, 30-120 Hz; default `60`.
- `--fft-size`: power-of-two FFT size from 1024 through 16384; default `2048`. Band edges are frequency-equivalent scalings of the canonical 2048-point map.
- `--duration`: optional stop time in seconds; omit it for continuous daemon operation.
- `--dry-run`: configuration validation plus self-test, no audio device.
- `--self-test`: synthetic DSP validation, no audio device.

## Validate a live Windows endpoint

```powershell
node scripts\validate-audio-daemon-live.js --json
node scripts\validate-audio-daemon-live.js --duration 1800 --expect-audio --json
```

The short command validates endpoint startup, NDJSON schema, emission count/rate jitter, FFT compute, and capture counters for ten seconds. The long command is the production 30-minute stress gate; play continuous music while it runs so `--expect-audio` can require nonzero energy plus zero capture underruns and discontinuities.

## Output contract

Telemetry lines contain:

```json
{
  "schema_version": "soranix.audio.v1",
  "timestamp_ms": 0,
  "source": "rust_wasapi_loopback",
  "sample_rate_hz": 48000,
  "bands": {
    "sub_bass": 0,
    "bass": 0,
    "low_mid": 0,
    "mid": 0,
    "high_mid": 0,
    "treble": 0
  },
  "energy_rms": 0,
  "mood_slow": 0,
  "beat_impulse": 0,
  "bpm_estimate": null,
  "spectrum_bins_u8_b64": "",
  "waveform_bins_u8_b64": "",
  "fft_compute_us": 0,
  "capture_underruns": 0,
  "capture_discontinuities": 0,
  "capture_sample_frames_total": 0
}
```

Lifecycle and diagnostic lines have an `event` field instead of `schema_version`. `capture_sample_frames_total` increases when newly captured PCM arrives, allowing the renderer to distinguish live silence from a stalled capture. Electron's `main.js` parses stdout NDJSON, forwards telemetry frames to the renderer as `native-audio-frame`, exposes `native-audio-status`, and kills the daemon before quitting.

## WASAPI behavior

The daemon enumerates the default render endpoint but initializes the audio client in capture direction. In shared mode this combination maps to `AUDCLNT_STREAMFLAGS_LOOPBACK`, producing loopback capture of system output. It requests 48 kHz stereo float32 with WASAPI format conversion enabled and uses event-driven shared-mode capture. Silent packets are zeroed by the `wasapi` crate; timestamp errors and discontinuities are counted in telemetry.
