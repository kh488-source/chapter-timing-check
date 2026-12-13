'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const sample = name => fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');
const rows = sample('markers.txt');
const args = ['--start', '01:00:40;00', '--end', '01:01:40;02'];
const cli = path.join(__dirname, '..', 'bin', 'chapter-timing-check.cjs');
function run(input = rows, flags = args) {
  const child = spawnSync(process.execPath, [cli, ...flags], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

test('CLI emits only chapter text and one final LF on success', () => {
  const { stdout, stderr, status } = run();
  assert.equal(status, 0);
  assert.equal(stdout, sample('chapters.txt'));
  assert.equal(stderr, '');
});

test('JSON on both outcomes is exactly the core result, including frame evidence', () => {
  const { review } = require('../core.cjs');
  for (const bad of [false, true]) {
    const text = bad ? rows.replace(';02', ';00') : rows;
    const { stdout, stderr, status } = run(text, ['--json', ...args]);
    assert.equal(status, bad ? 1 : 0);
    assert.equal(stderr, '');
    assert.deepEqual(JSON.parse(stdout), review(args[1], args[3], text));
  }
});

test('short exported tail: nonzero exit, no accidental partial stdout, actionable stderr', () => {
  const { stdout, stderr, status } = run(sample('short-tail.txt'),
    ['--start', '00:00:00;00', '--end', '00:00:30;16']);
  assert.equal(status, 1);
  assert.equal(stdout, '');
  assert.match(stderr, /line 3.*SHORT_EXPORT_TAIL.*00:21/);
});

test('UTF-8 BOM, CRLF and intervening Unicode survive; one extra BOM blocks', () => {
  const text = '\ufeff' + rows.replaceAll('\n', '\r\n').replace('Room tone', 'بوابة 🎞️');
  assert.equal(run(text).stdout, sample('chapters.txt').replace('Room tone', 'بوابة 🎞️'));
  assert.equal(run('\ufeff' + text).status, 1);
});

test('diagnostics never echo bad titles or control characters', () => {
  for (const char of ['\u0085', '\u2028', '\ue000\u009b', '\x1b']) {
    const { stdout, stderr, status } = run(rows.replace('Room tone', 'SENSITIVE' + char + 'note'));
    assert.equal(status, 1);
    assert.equal(stdout, '');
    assert.match(stderr, /line 2.*UNSAFE_TEXT/);
    assert.doesNotMatch(stderr, /SENSITIVE|[\u0085\u2028\u009b\x1b]/);
  }
});

test('invalid UTF-8 and too many raw bytes have distinct exit 2, not a partial JSON report', () => {
  for (const bad of [Buffer.from([0xc1, 0xbf]), Buffer.from([0xf0, 0x9f]), Buffer.alloc(120001, 32)]) {
    const { status, stdout, stderr } = run(bad, [...args, '--json']);
    assert.equal(status, 2);
    assert.equal(stdout, '');
    assert.match(stderr, /UTF-8|120,000/);
  }
  const long = run(' '.repeat(40001));
  assert.equal(long.status, 1);
  assert.match(long.stderr, /INPUT_SIZE/);
});

test('unknown, duplicate and missing flags fail safely without echoing arguments', () => {
  for (const flags of [[], ['--start'], args.slice(0, 2), [...args, 'PRIVATE_PATH'],
    [...args, '--end', '01:00:00;00'], [...args, '--json', '--json'], [...args, '--help'],
    ['--start', '--end', '00:01:00;02']]) {
    const { status, stdout, stderr } = run(rows, flags);
    assert.equal(status, 2);
    assert.equal(stdout, '');
    assert.match(stderr, /Usage:/);
    assert.doesNotMatch(stderr, /PRIVATE_PATH/);
  }
});

test('help and version work without an input file', () => {
  const help = run('', ['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:.*--start.*--end/);
  const version = run('', ['--version']);
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), require('../package.json').version);
});

test('checked-in JSON examples are actual CLI receipts, not illustrative shapes', () => {
  assert.equal(run(rows, [...args, '--json']).stdout, sample('accepted.json'));
  const bad = run(sample('short-tail.txt'), ['--start', '00:00:00;00', '--end', '00:00:30;16', '--json']);
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, sample('blocked.json'));
});
