# Chapter Timing Check

Turn a plain-text marker list from a **29.97 drop-frame** cut into relative chapter timestamps, without uploading a video. The check refuses illegal frame labels, out-of-order starts and chapters that are too short, including the one that ends with the cut.

A ten-second final segment can become **less than ten seconds** when you round its start up for a description. This tool checks that edge before giving you anything to paste.

## Try it in a minute

From the extracted folder, use Node.js 24 and a POSIX shell. No dependencies or install step:

```sh
node bin/chapter-timing-check.cjs --start '01:00:40;00' --end '01:01:40;02' < examples/markers.txt
```

| [Absolute markers](examples/markers.txt) | [Actual output](examples/chapters.txt) |
| --- | --- |
| `01:00:40;00 First take` | `00:00 First take` |
| `01:01:00;02 Room tone` | `00:20 Room tone` |
| `01:01:20;02 Playback` | `00:40 Playback` |

The marker at minute 01 is legal: the counter skips two labels, not two frames. The first marker equals the timeline start. **End is exclusive**: supply the position immediately after the last visible frame, not the position of that frame.

Try a refusal:

```sh
node bin/chapter-timing-check.cjs --start '00:00:00;00' --end '00:00:30;16' < examples/short-tail.txt
```

Exit 1, no chapter text. The last marker is at 20.55 seconds and exports as `00:21`. The actual cut ends at 30.56 seconds. Correct the input if it was wrong, or merge chapters. Don't extend a label just to pass.

## Three ways to use it

- **CLI**: UTF-8 input on stdin, not a filename argument. Default: plain chapter text on stdout, problems on stderr. Add `--json` for a [report](examples/accepted.json) on stdout, including a [blocked report](examples/blocked.json) on validation failure. Exit 0 means accepted, 1 means blocked, 2 means usage or input failure. Check the exit code before using any output.
- **CommonJS**: call `review(start, end, markers)` from another local tool. No file access, network requests or global state in the Node module. See [input, errors and rounding](docs/timing.md).
- **Browser preview**: open [chapter-timing-check.html](chapter-timing-check.html) from disk with JavaScript enabled. Choose **Load example**, then **Select for copy** and use your usual copy key. Editing clears the result. The file is self-contained. Only its embedded code and simulated controls have been tested, not an actual browser, clipboard or printer.

```js
const { review } = require('./core.cjs');
const text = require('node:fs').readFileSync('examples/markers.txt', 'utf8');
const report = review('01:00:40;00', '01:01:40;02', text);
if (report.ok) console.log(report.output);
else console.error(report.errors);
```

## What belongs here

Use a locked, same-day **30000/1001 fps drop-frame** edit and one `HH:MM:SS;FF Title` per line. Use at least three markers in increasing order. Each chapter needs ten seconds. Limits: 200 lines, 120 Unicode code points per title, 40,000 UTF-16 units total.

These are conservative text checks, not an editor integration. No video parsing, embedded chapters, XML, EDL, CSV, non-drop-frame, midnight rollover or other frame rates. The tool cannot tell whether the supplied cut matches a file, check channel eligibility, predict how a platform rounds, or guarantee chapter display. Verify the pasted text against the finished video.

## Install, verify, remove

Supported verification target: Linux x86-64, Node 24. Tested locally with Node 24.24.0 and npm 11.21.3. To run directly, unpack the folder; remove that folder when finished. To install a local package instead, run the first command in the source folder, then use the resulting tarball in a separate consumer project:

```sh
npm pack --offline --ignore-scripts
# In the consumer project, substitute the actual path to the file:
npm install --offline --no-audit --no-fund --ignore-scripts /path/to/chapter-timing-check-1.2.0-rc.1.tgz
./node_modules/.bin/chapter-timing-check --help
npm uninstall --offline --no-audit --no-fund --ignore-scripts chapter-timing-check
```

For a complete disposable consumer test, run `sh tools/offline-smoke.sh ../new-chapter-run` from the source folder with a **new** sibling directory name. It leaves receipts and the tarball there. No registry package is required.

See [tests and maintenance](CONTRIBUTING.md), [safety](SECURITY.md), [release notes](RELEASE-NOTES.md) and [provenance](PROVENANCE.md).

Licensed under the [MIT License](LICENSE). Registry publication is intentionally disabled.
