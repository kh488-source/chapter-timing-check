# Changes

## 1.2.0-rc.1

- Extracted the shared Node module and added a stdin CLI with structured JSON reports and explicit exit codes.
- Closed a title-validation gap involving U+0085, Unicode separators, hidden formatting and controls that trimming had masked.
- Added a last-chapter check from the exported whole-second start to the unrounded cut end.
- Changed validation failures to structured errors with no partial chapter rows or text. A single trailing newline no longer consumes a marker line.
- Added reproducible single-file browser generation, content hashes, frame evidence, local packing tests and full-day reference checks.

## Earlier development build (1.1)

Single-file browser prototype with 29.97 drop-frame parsing, copyable chapter text and checks for the exclusive end. This is development history, not a claim of a prior public release.
