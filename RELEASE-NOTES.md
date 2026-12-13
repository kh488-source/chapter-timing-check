# 1.2.0-rc.1 · verification and limitations

The main interface is the local CLI and CommonJS module on Linux x86-64 with Node 24. Compare the [accepted example](examples/accepted.json) with the [short-tail refusal](examples/blocked.json). The CLI works from source; no account or package registry is needed.

**Compatibility change:** blocked results no longer contain partial rows. They carry structured errors. Previously accepted text may now fail on a hidden control character or a short rounded tail. Review the source rather than stripping characters or inventing extra time.

## Automated checks

- Real CLI child processes and a local packed consumer, valid and invalid UTF-8, malformed labels, source limits and error redaction.
- Every nominal frame label in one day and a separate rounding-phase sweep. See [controls and scope](docs/timing.md).
- Exact equality between browser and Node engine text, inline content hashes, selected static checks and simulated DOM handlers. A simulated DOM does not test layout, browser security-policy enforcement, session restoration behavior, clipboard or printing.

## Native browser checklist · not yet verified

1. Open the generated HTML from disk in an offline desktop browser. Record the exact version, operating system and whether scripts start. No build or server is required.
2. Load the example. Verify three chapters at 00:00, 00:20 and 00:40; the cut is 1,800 frames, with three 600-frame spans.
3. Select for copy, paste into a local plain-text editor, inspect print preview, then cancel. Check keyboard focus and legibility at narrow widths.
4. Change the middle label to `01:01:00;00`. Output must clear immediately. Check timing: line 2 must report TIME_SKIPPED and copy and print controls must remain disabled.
5. Clear, then paste [the short-tail list](examples/short-tail.txt) with start `00:00:00;00`, exclusive end `00:00:30;16`. Check for SHORT_EXPORT_TAIL on line 3. Clear again and confirm no stale text remains.

No tested native Windows, macOS, mobile, editor import, media, publishing or platform behavior is claimed. No hosted CI run is represented.
