'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { df, renderSeconds, review } = require('../core.cjs');

const zero = '00:00:00;00';
const end = '00:00:30;00';
const rows = zero + ' A\n00:00:10;00 B\n00:00:20;00 C';
const check = (text, until = end, start = zero) => review(start, until, text);
const sample = name => fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');

function blocked(result, code, line) {
  assert.equal(result.ok, false);
  assert.equal(result.output, '');
  assert.deepEqual(result.rows, []);
  assert.ok(result.errors.some(e => e.code === code && (line === undefined || e.line === line)),
    'Expected ' + code + ' but got ' + JSON.stringify(result.errors));
}

test('U+0085 never creates a second export line, even at a title edge', () => {
  for (const title of ['A\u0085B', '\u0085B', 'B\u0085']) {
    const result = check(rows.replace(' B', ' ' + title));
    assert.equal(result.ok, false);
    assert.equal(result.output, '');
    blocked(result, 'UNSAFE_TEXT', 2);
  }
});

test('a hidden C0, DEL, C1, lone CR, Unicode separator or directional override cannot survive trimming', () => {
  for (const char of ['\0', '\x0b', '\x0c', '\r', '\x1b', '\x7f', '\u0080', '\u009f',
    '\u2028', '\u2029', '\u202e', '\u2067', '\ud800', '\u200b', '\ufffd', '\ufeff']) {
    blocked(check(rows + char), 'UNSAFE_TEXT', 3);
    blocked(check(' ' + char + rows), 'UNSAFE_TEXT', 1); // A BOM at byte zero is permitted.
    blocked(check(rows.replace(' B', ' B' + char + 'C')), 'UNSAFE_TEXT', 2);
  }
  blocked(check(rows + '\t'), 'UNSAFE_TEXT', 3);
});

test('angle brackets, blank, timestamp-like and invisible-only titles are not titles', () => {
  for (const bad of ['<img>', 'text>', '  ', '\u2800', '\ufe0f', '\u200d', '00:30 Repeat',
    '1:01:22 Start', '１:２２ Alternate', '\u200d00:10 Duplicate', '02:03;19']) {
    blocked(check(rows.replace(' B', ' ' + bad)), 'TITLE', 2);
  }
});

test('Unicode titles, emoji joins, literal ampersands and quote marks stay plain text', () => {
  const title = '证据 🎬 · 👩‍🚀 & "بداية"';
  const result = check(rows.replace(' B', ' ' + title));
  assert.equal(result.output, '00:00 A\n00:10 ' + title + '\n00:20 C');
  assert.equal(result.rows[1].label, title);
  assert.equal(check(rows + '🌙'.repeat(119)).ok, true);
  blocked(check(rows + '🌙'.repeat(120)), 'TITLE', 3);
});

test('one leading BOM, CRLF, one final newline and flexible ASCII separators', () => {
  const text = '\ufeff' + rows.replaceAll(' ', '\t ').replaceAll('\n', '\r\n') + '\r\n';
  assert.equal(check(text).output, '00:00 A\n00:10 B\n00:20 C');
  blocked(check('\ufeff' + text), 'UNSAFE_TEXT', 1);
  blocked(check(rows.replaceAll('\n', '\r')), 'UNSAFE_TEXT', 1);
  assert.equal(check('\n\t' + rows).rows[0].line, 2);
});

test('bounded source: UTF-16 units and physical lines include blanks', () => {
  assert.equal(check(rows.padEnd(40000)).ok, true);
  blocked(check(rows.padEnd(40001)), 'INPUT_SIZE');
  assert.equal(check('\n'.repeat(197) + rows + '\n').ok, true);
  blocked(check('\n'.repeat(198) + rows), 'LINE_COUNT');
  blocked(check(null), 'INPUT_TYPE');
  blocked(check({ toString() { throw new Error('No coercion'); } }), 'INPUT_TYPE');
});

test('exact handoff crossing a skipped minute from a nonzero start', () => {
  const result = review('01:00:40;00', '01:01:40;02', sample('markers.txt'));
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.durationFrames, 1800);
  assert.equal(result.output + '\n', sample('chapters.txt'));
  assert.deepEqual(result.rows.map(r => r.frames), [0, 600, 1200]);
  assert.deepEqual(result.rows.map(r => r.seconds), [0, 20, 40]);
  assert.deepEqual(result.rows.map(r => r.spanFrames), [600, 600, 600]);
});

test('three markers, first at the cut start, and no duplicate or descending markers', () => {
  blocked(check(''), 'TOO_FEW');
  blocked(check(rows.split('\n').slice(0, 2).join('\n')), 'TOO_FEW');
  blocked(check(rows.replace(zero, '00:00:00;01')), 'FIRST_MARKER', 1);
  blocked(check(rows.replace('10;00', '00;00')), 'ORDER', 2);
  blocked(check(rows.replace('10;00', '21;00')), 'ORDER', 3);
  blocked(check(rows.replace('00:00:10;00', 'bad')), 'MARKER_SYNTAX', 2);
});

test('before start, at or after exclusive end, missing end and rollover fail', () => {
  blocked(check(rows, end, '00:00:00;01'), 'OUTSIDE_CUT', 1);
  blocked(check(rows, '00:00:20;00'), 'OUTSIDE_CUT', 3);
  blocked(check(rows, '00:00:19;29'), 'OUTSIDE_CUT', 3);
  blocked(check(rows, ''), 'TIME_SYNTAX');
  blocked(check(rows, zero), 'CUT_ORDER');
  blocked(check(rows, end, '23:59:59;29'), 'CUT_ORDER');
});

test('299 frames fails despite a ten-second display; 300 clears on this alignment', () => {
  assert.equal(check(rows).ok, true);
  blocked(check(rows.replace('10;00', '09;29')), 'SHORT_SPAN', 1);
  blocked(check(rows, '00:00:29;29'), 'SHORT_SPAN', 3);
  const shifted = rows.replaceAll('00:00:', '01:00:');
  blocked(review('01:00:00;00', '01:00:30;00', shifted.replace('20;00', '20;01')), 'SHORT_SPAN', 3);
});

test('a nominal ten-second tail must also survive rounding the exported start up', () => {
  const failing = check(sample('short-tail.txt'), '00:00:30;16');
  assert.equal(failing.ok, false);
  blocked(failing, 'SHORT_EXPORT_TAIL', 3);
  assert.equal(check(sample('short-tail.txt'), '00:00:30;29').ok, false); // 929 frames = 30.998 s
  assert.equal(check(sample('short-tail.txt'), '00:00:31;00').ok, true);
});

test('strict drop-frame grammar; no implicit trim or number coercion', () => {
  for (const value of ['01:00:00:00', '1:00:00;00', zero + ' ', '\n' + zero,
    zero + '\u0085', ' 00:00:00;00', zero + '\n', null, 0, [zero], {}]) {
    assert.throws(() => df(value), { code: 'TIME_SYNTAX' });
  }
  for (const value of ['24:00:00;00', '00:60:00;00', '00:00:60;00', '00:00:00;30']) {
    assert.throws(() => df(value), { code: 'TIME_RANGE' });
  }
  assert.throws(() => df('00:01:00;00'), { code: 'TIME_SKIPPED' });
  assert.throws(() => df('00:01:00;01'), { code: 'TIME_SKIPPED' });
  blocked(check(rows.replace('00:00:10;00', '00:11:00;01')), 'TIME_SKIPPED', 2);
  blocked(check(rows, '01:01:00;01'), 'TIME_SKIPPED');
});

test('nearest whole seconds, exact halfway rounds up, hour prefix only if needed', () => {
  // The second marker is 15000 frames = 500.5 seconds, not 500.
  const list = zero + ' First\n00:08:20;16 Half\n00:10:00;00 Tenth\n01:00:00;00 Hour';
  const result = check(list, '01:00:20;00');
  assert.equal(result.output, '00:00 First\n08:21 Half\n10:00 Tenth\n1:00:00 Hour');
  assert.equal(check(list.replace('20;16', '20;15'), '01:00:20;00').rows[1].seconds, 500);
  assert.equal(renderSeconds(3661), '1:01:01');
  for (const bad of [-1, Infinity, 1.5, 86400, NaN, '60']) assert.throws(() => renderSeconds(bad), RangeError);
});

test('every non-structural C0/C1 code point inside a title is refused, not replaced', () => {
  for (let code = 0; code < 160; code++) {
    if (code >= 32 && code < 127) continue;
    const marker = rows.replace(' B', ' B' + String.fromCodePoint(code) + 'X');
    blocked(check(marker), code === 10 ? 'MARKER_SYNTAX' : 'UNSAFE_TEXT', code === 10 ? 3 : 2);
  }
});

test('200 valid markers accepted without truncating long chapter lists', () => {
  const text = Array.from({ length: 200 }, (_, i) =>
    String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0') + ':10;02 Part ' + i
  ).join('\n');
  const result = review('00:00:10;02', '03:20:00;00', text + '\n');
  assert.equal(result.ok, true);
  assert.equal(result.rows.at(-1).line, 200);
  assert.match(result.output, /3:19:00 Part 199$/);
  blocked(review('00:00:10;02', '03:20:00;00', text + '\n\n'), 'LINE_COUNT');
});

test('last possible same-day boundary does not wrap or produce a 24-hour export', () => {
  const until = '23:59:59;29';
  const text = rows + '\n23:59:49;00 Last';
  assert.equal(review(zero, until, text).output.split('\n').at(-1), '23:59:49 Last');
  blocked(review(zero, until, text.replace('49;00', '59;28')), 'SHORT_SPAN', 4);
});
