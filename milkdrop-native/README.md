# Soranix native MilkDrop escalation renderer

`soranix-milkdrop-native` is the first native escalation stage for MilkDrop presets that cannot be translated faithfully enough for Soranix's WebGL2/Butterchurn path.

It uses the pure-Rust `lactea` MilkDrop/projectM-compatible engine on `wgpu`, renders headlessly, reads frames back, checks that the result is nonblank/nonuniform, writes a final PPM frame, and emits structured JSON. This is deliberately zero-Docker and has no libprojectM system-library install requirement.

## Current scope

Implemented now:

- recursive `.milk`, `.milk2`, and `.prjm` input discovery;
- ingestion of Soranix `quarantine.json` files;
- MilkDrop 2/3/projectM automatic compatibility selection through `lactea`;
- deterministic synthetic stereo music input;
- headless GPU rendering and nonblocking frame read-back;
- final-frame PPM evidence plus `native-render-report.json`;
- CLI arguments, `--dry-run`, structured JSON logging, and nonzero failure status.

Still intentionally separate from live playback: direct shared-GPU texture import into Electron. Frames are currently read back for validation, not yet streamed into Soranix's compositor in real time.

## Build

```powershell
cargo build --release --manifest-path milkdrop-native/Cargo.toml
```

## Validate the deterministic smoke preset

```powershell
node scripts/validate-milkdrop-native.js --json
```

The validation renders `fixtures/soranix-native-smoke.milk` at 160x90 and writes evidence under `milkdrop-native/target/validation-smoke/`. On machines without a discrete GPU, Windows may use the Microsoft Basic Render Driver; on the RTX workstation the high-performance adapter should be used.

Dry validation without opening a GPU:

```powershell
milkdrop-native\target\release\soranix-milkdrop-native.exe --preset milkdrop-native\fixtures\soranix-native-smoke.milk --dry-run
```

## Render quarantined presets

After Soranix has scanned local presets, its quarantine file is normally:

```text
%LOCALAPPDATA%\Soranix\presets\milkdrop\quarantine.json
```

Run:

```powershell
milkdrop-native\target\release\soranix-milkdrop-native.exe `
  --quarantine "$env:LOCALAPPDATA\Soranix\presets\milkdrop\quarantine.json" `
  --frames 120 --width 640 --height 360 `
  --output-dir milkdrop-native\target\quarantine-render
```

The report contains one `preset_result` event per file with load/render errors, mean RGB, nonblank pixel percentage, color diversity, frame timing, and the final-frame image path when requested.
