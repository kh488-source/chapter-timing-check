'use strict';

// Single source for CommonJS and the generated offline page.
(function () {
  const rate = 30000;
  const tick = 1001;
  const tenSeconds = 10 * rate;
  const maxInput = 40000;
  const maxLines = 200;

  function invalid(code, message) {
    throw Object.assign(new RangeError(message), { code });
  }

  function df(value) {
    const match = typeof value === 'string' && value.length === 11 &&
      /^(\d\d):(\d\d):(\d\d);(\d\d)$/.exec(value);
    if (!match) invalid('TIME_SYNTAX', 'Use HH:MM:SS;FF, with a semicolon and no surrounding text.');
    const h = Number(match[1]);
    const m = Number(match[2]);
    const s = Number(match[3]);
    const f = Number(match[4]);
    if (h > 23 || m > 59 || s > 59 || f > 29) {
      invalid('TIME_RANGE', 'Use hours 00–23, minutes and seconds 00–59, frames 00–29.');
    }
    if (s === 0 && f < 2 && m % 10 !== 0) {
      invalid('TIME_SKIPPED', 'This minute skips ;00 and ;01 at second 00. Check the original marker.');
    }
    const minutes = h * 60 + m;
    const nominal = (minutes * 60 + s) * 30 + f;
    const droppedLabels = 2 * (minutes - Math.floor(minutes / 10));
    return nominal - droppedLabels;
  }

  function nearestSecond(frames) {
    return Math.floor((frames * tick + rate / 2) / rate);
  }

  function renderSeconds(seconds) {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds >= 86400) {
      throw new RangeError('Expected whole seconds within one day.');
    }
    const pad = n => String(n).padStart(2, '0');
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return (hours ? hours + ':' : '') + pad(minutes) + ':' + pad(seconds % 60);
  }

  function unsafe(text) {
    // Keep language and emoji joins. Never trim away a disallowed character first.
    return /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\ufffd]/u.test(text.replace(/[\u200c\u200d]/g, ''));
  }

  function validTitle(label) {
    if (/[<>]/.test(label) || Array.from(label).length > 120) return false;
    // For detection only. Do not transliterate, normalize or rewrite displayed titles.
    const visible = label.replace(/[\p{Default_Ignorable_Code_Point}\p{M}\u2800]/gu, '').trimStart();
    return visible.length > 0 && !/^\p{Nd}+[:：]\p{Nd}{2}/u.test(visible);
  }

  function review(start, end, source) {
    const errors = [];
    const rows = [];
    const blocked = () => ({ ok: false, errors, rows: [], output: '', durationFrames: null });
    function problem(field, line, code, message) {
      errors.push({ field, line, code, message });
    }
    function parseTime(field, line, value) {
      try {
        return df(value);
      } catch (err) {
        if (!(err instanceof RangeError) || !err.code) throw err;
        problem(field, line, err.code, err.message);
        return null;
      }
    }

    const a = parseTime('start', null, start);
    const b = parseTime('end', null, end);
    if (a !== null && b !== null && a >= b) {
      problem('end', null, 'CUT_ORDER', 'End must be after start. Midnight rollover is not supported.');
    }
    if (typeof source !== 'string') {
      problem('markers', null, 'INPUT_TYPE', 'Supply the marker list as text.');
      return blocked();
    }
    if (source.length > maxInput) {
      problem('markers', null, 'INPUT_SIZE', 'Use at most 40,000 UTF-16 units.');
      return blocked();
    }
    const lines = source.replace(/^\ufeff/, '').split(/\r?\n/);
    if (lines.at(-1) === '') lines.pop();
    if (lines.length > maxLines) {
      problem('markers', null, 'LINE_COUNT', 'Use at most 200 lines, including blanks.');
      return blocked();
    }
    if (errors.length) return blocked();

    for (const [index, raw] of lines.entries()) {
      const line = index + 1;
      if (/^[ \t]*$/.test(raw)) continue;
      const flag = (code, message) => problem('markers', line, code, message);
      if (unsafe(raw.replace(/\t/g, ''))) {
        flag('UNSAFE_TEXT', 'Remove control characters, hidden formatting, bad Unicode or extra line separators.');
        continue;
      }
      const match = /^[ \t]*(\d\d:\d\d:\d\d;\d\d)[ \t]+(.*)$/u.exec(raw);
      if (!match) {
        flag('MARKER_SYNTAX', 'Use HH:MM:SS;FF followed by a space and a title.');
        continue;
      }
      const [, tc, title] = match;
      if (title.includes('\t')) {
        flag('UNSAFE_TEXT', 'Use tabs only before the timecode or between timecode and title.');
        continue;
      }
      const label = title.trim();
      if (!validTitle(label)) {
        flag('TITLE', 'Use a visible title of up to 120 code points, without angle brackets or a leading timestamp.');
        continue;
      }
      const position = parseTime('markers', line, tc);
      if (position === null) continue;
      if (position < a || position >= b) {
        flag('OUTSIDE_CUT', 'Place the marker at or after start and strictly before the exclusive end.');
        continue;
      }
      const frames = position - a;
      rows.push({ line, tc, label, frames, seconds: nearestSecond(frames) });
    }
    // Sequence checks only make sense when no line is missing.
    if (errors.length) return blocked();
    if (rows.length < 3) problem('markers', null, 'TOO_FEW', 'Supply at least three chapter starts.');
    if (rows.length && rows[0].frames !== 0) {
      problem('markers', rows[0].line, 'FIRST_MARKER', 'First marker must equal the timeline start.');
    }
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].frames <= rows[i - 1].frames) {
        problem('markers', rows[i].line, 'ORDER', 'Markers must increase strictly, with no duplicates.');
      }
    }
    if (errors.length) return blocked();

    const durationFrames = b - a;
    for (const [i, row] of rows.entries()) {
      const next = rows[i + 1];
      const span = (next ? next.frames : durationFrames) - row.frames;
      const displayedEnd = next ? next.seconds : nearestSecond(durationFrames);
      row.spanFrames = span;
      const last = !next;
      const name = last ? 'Final chapter' : 'Chapter';
      if (span * tick < tenSeconds || displayedEnd - row.seconds < 10) {
        problem('markers', row.line, 'SHORT_SPAN',
          name + ' has ' + span + ' frames. Check the cut: at least 300 frames and 10 displayed seconds are required.');
      } else if (last && durationFrames * tick < (row.seconds + 10) * rate) {
        // The output contains a rounded start, but the actual video does not end on a rounded boundary.
        problem('markers', row.line, 'SHORT_EXPORT_TAIL',
          'Final chapter at ' + renderSeconds(row.seconds) + ' leaves under 10 seconds to the actual end. ' +
          'Check the exclusive end or merge chapters. Do not invent extra time.');
      }
    }
    if (errors.length) return blocked();
    const output = rows.map(row => renderSeconds(row.seconds) + ' ' + row.label).join('\n');
    return { ok: true, errors, rows, output, durationFrames };
  }

  const api = Object.freeze({ df, renderSeconds, review });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.ChapterTiming = api;
})();
