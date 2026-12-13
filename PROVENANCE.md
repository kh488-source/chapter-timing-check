# Source and reference inventory

This is an AI-assisted revision of an earlier single-file Chapter Timing Check development build. It is not a clean-room reimplementation. The earlier build supplied the timing approach, browser workflow, visual structure and regression cases. No commit history or outside usage is implied.

| Files | Origin |
| --- | --- |
| `core.cjs` | Earlier JavaScript timing engine refactored into a shared module; stricter input rules, structured errors and actual-end export check added |
| `web/` | Adapted local HTML, CSS and event handlers with revised controls, proof table and stale-result handling |
| `tools/build.cjs`, `chapter-timing-check.html` | Local generator and deterministic assembly of the engine and web sources; inline hashes derived from those exact bytes |
| `bin/`, `package.json`, `tools/offline-smoke.sh` | New local CLI, metadata and verification tooling |
| `test/` | Adapted scenarios plus new adversarial, CLI, shared-engine, full-day and rounding checks |
| `examples/` | Synthetic labels and titles; text and JSON outputs verified against the CLI |
| Project documentation, notices, attributes and inert CI example | Prepared for this revision |

## External inputs

No runtime or development packages are declared. No third-party libraries, media, fonts, icons, footage, screenshots, editor projects, customer notes or binary tools are distributed. The CLI and tests use built-in Node modules. The optional local packaging test uses the system shell, npm and basic local utilities.

The timecode rule, rational rate and chapter policy are referenced in [timing.md](docs/timing.md). The FFmpeg comparison used a separately installed system library to generate numerical anchors and a digest of timecode labels. No FFmpeg source, executable or library is included or linked at runtime. These checks do not certify an editor, platform or third-party product.
