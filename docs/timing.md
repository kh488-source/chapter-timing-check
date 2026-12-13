# Timing and data contract

## Cut and markers

- The cut is `[start, end)`. Both labels must be on the same 24-hour counter, with the end strictly later. A cut ending at midnight needs a different workflow.
- Start and end are exactly eleven ASCII characters, `HH:MM:SS;FF`. No whitespace. Hours 00–23, minutes and seconds 00–59, frames 00–29. The semicolon is required; it does not detect the project's actual timebase.
- Use a text string. CLI input must be valid UTF-8. One initial BOM is allowed. Use LF or CRLF; a browser may normalize pasted line endings before JavaScript sees them. The CLI rejects a bare CR. One final newline does not add a line. Blank space/tab lines are ignored as markers but count toward the 200-line limit.
- Limit: 40,000 UTF-16 code units before trimming, including a BOM and line endings. The CLI additionally stops reading above 120,000 raw bytes. Tabs or ASCII spaces may precede the marker or separate it from the title.
- Titles are trimmed of surrounding whitespace. Use 1–120 Unicode code points, not bytes or grapheme clusters. No angle brackets, tabs within a title, C0/C1 controls (including U+0085), lone surrogates, U+FFFD, directional formatting, Unicode line/paragraph separators or other format characters except ZWNJ/ZWJ joins. Nonprinting-only titles and leading timestamp lookalikes such as `1:23` are rejected. If a real title starts with a time, give it a descriptive prefix.
- Structural newlines delimit markers. Review the number of chapters and their titles: a syntactically valid extra line is another marker, not a detectable accident.

## Why integer frames

[Apple TN2310, About Timecodes](https://developer.apple.com/library/archive/technotes/tn2310/_index.html) describes the NTSC label skip. At second 00 of every minute except multiples of ten, labels ;00 and ;01 do not exist. The transition is `00:00:59;29 → 00:01:00;02`; at a tenth minute it is `00:09:59;29 → 00:10:00;00`. No actual video frames disappear.

For hours H, minutes M, seconds S and frames F:

```text
minutes = 60H + M
index   = 30 × (60 × minutes + S) + F − 2 × (minutes − floor(minutes / 10))
offset  = index(marker) − index(start)
seconds = floor((offset × 1001 + 15000) / 30000)
```

Using the 30000/1001 rate in [Apple QA1447](https://developer.apple.com/library/archive/qa/qa1447/_index.html), a real second is 30,000 ticks; a frame is 1,001 ticks. The formula rounds relative positions to nearest whole seconds, ties upward. Do not round two absolute labels before subtracting. The integer operands stay within JavaScript's exact safe range for the supported day.

[YouTube's manual chapter guidance](https://support.google.com/youtube/answer/9884579?hl=en-GB) motivates the zero start, ascending list, minimum count of three and ten-second floor. This tool additionally requires:

1. First label exactly at start. Every marker must be in the cut.
2. True span: at least 300,000 ticks between consecutive starts and from the last to the exclusive end. 299 frames give about 9.98 seconds; 300 give 10.01.
3. Displayed gaps: consecutive rounded timestamps must differ by at least ten seconds, including a rounded cut-end check.
4. Exported tail: the exact end must be at least ten seconds after the **rounded** last start. For a 616-frame last offset and 916-frame end, the true tail is 300 frames, and the displayed gap is 31 − 21 = 10. But 916 × 1,001 − 21 × 30,000 = 286,916 ticks, under ten seconds. This conservative policy blocks the export without claiming a platform would reject it.

## API and exits

`df(label)` returns an absolute zero-based frame index. Invalid labels throw a `RangeError` with a time code below. `renderSeconds(integer)` formats 0–86399 as MM:SS or H:MM:SS. `review(start, end, markers)` returns the same object as CLI `--json`:

- Passing: `ok: true`, empty `errors`, a newline-joined `output` string without a final newline, `durationFrames` for the cut, and `rows` in source order. Each row has one-based `line`, absolute `tc`, trimmed `label`, relative `frames`, rounded `seconds` and `spanFrames`. Plain CLI output adds a final LF.
- Blocked: `ok: false`, `errors` with `field`, one-based `line` or null, `code` and `message`. No partial list: `rows: []`, `output: ""`, `durationFrames: null`. Check labels and syntax first; dependent sequence and span errors appear only after those pass.
- Exit 2: bad flags, unsupported interactive input, byte cap, invalid UTF-8, or other I/O failure. Do not parse stdout in that case.

| Codes | What to check |
| --- | --- |
| TIME_SYNTAX, TIME_RANGE, TIME_SKIPPED | Original drop-frame label and project timebase |
| CUT_ORDER, OUTSIDE_CUT | Start and exclusive end |
| INPUT_TYPE, INPUT_SIZE, LINE_COUNT | Text and limits |
| MARKER_SYNTAX, TITLE, UNSAFE_TEXT | Separator, visibility, hidden controls or ambiguous second timestamp |
| TOO_FEW, FIRST_MARKER, ORDER | Number, start and order of markers |
| SHORT_SPAN, SHORT_EXPORT_TAIL | True gaps and actual remaining time after rounding |

## Independent controls

`test/day.test.cjs` enumerates all 2,592,000 nominal labels in a 24-hour counter. It checks each ordinal, rejects 2,592 impossible labels, and compares the ordered 2,589,408 accepted labels to a SHA-256 reference generated separately with FFmpeg's [libavutil timecode API](https://ffmpeg.org/doxygen/7.1/timecode_8h.html), version 59.39.100. That reference uses the opposite direction: frame number to label.

To regenerate the reference independently, initialize `av_timecode_init` with rate 30000/1001, drop-frame flag only, start 0. Call `av_timecode_make_string` on frame numbers from zero until, but not including, `24:00:00;00`. Hash each ASCII label followed by one LF, including the last. No FFmpeg binary or library is needed for ordinary tests. Expected digest:

```text
bbf838324cc97798b79d8ef820bc63a106e9e2f4c6d8236bd96930b4f77adc80
```

`test/rounding.test.cjs` separately walks through every subsecond residue using a nonzero start and a BigInt oracle. It checks 299-, 300- and 315-frame tails at all 30,000 phases. A 300-frame final chapter passes 15,300 phases under the conservative export rule. That is a mathematical count, not a prediction about real edits.
