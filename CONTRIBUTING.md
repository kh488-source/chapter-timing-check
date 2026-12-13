# Changes and issue reports

For a timing problem, give the smallest **synthetic** reproducer: tool version, runtime and operating system, timeline start, exclusive end, three invented markers, expected output or error code, and actual result. State how the expected answer was derived. Do not share a real client cut or transcript. Use the reporting route in [SECURITY.md](SECURITY.md) for sensitive problems.

## Change the shared engine once

1. Add a failing case to `test/`. Keep the old expectation unless the timing contract explicitly changes.
2. Edit `core.cjs` for timing or `web/` for the page. Never patch the generated HTML alone.
3. Run `node tools/build.cjs`, then `node tools/build.cjs --check && node --test`. Node 24 is sufficient. The full-day and phase tests are included.
4. For release checks, use `sh tools/offline-smoke.sh ../new-chapter-run` on Linux with Node 24, npm, a POSIX shell, `cmp` and `sha256sum`. It requires a new path, packs from source, installs locally into a disposable project, checks both interfaces and uninstalls. It never installs globally.
5. Confirm each changed example against actual CLI output. For browser changes follow the [manual checklist](RELEASE-NOTES.md). Avoid new network calls, external assets and dependencies.

## Maintenance target

Keep the supported rate narrow. Triage incorrect accepted output before cosmetic requests. Review each report against a synthetic fixture and independent control, then add a regression before changing code. Recheck Node support, platform guidance, public references and native-browser coverage before each release. If no maintainer is available, state that rather than promise a response time.

[Manual CI example](docs/manual-ci.yml.example) is documentation, not an installed workflow. It is limited to a manually selected public default branch with no write token, uploads, dependencies or publish step. Reassess runner availability, trust, access and cost before enabling anything.
