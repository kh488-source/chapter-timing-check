'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { df } = require('../core.cjs');

test('known anchors from independently formatted FFmpeg frame positions', () => {
  const controls = [
    ['00:00:00;00', 0], ['00:00:59;29', 1799], ['00:01:00;02', 1800],
    ['00:01:59;29', 3597], ['00:02:00;02', 3598], ['00:08:20;16', 15000],
    ['00:09:59;29', 17981], ['00:10:00;00', 17982],
    ['00:59:59;29', 107891], ['01:00:00;00', 107892],
    ['01:00:40;00', 109092], ['01:01:00;02', 109692], ['01:01:20;02', 110292],
    ['01:01:40;02', 110892], ['12:00:00;00', 1294704], ['23:59:59;29', 2589407]
  ];
  for (const [label, frame] of controls) assert.equal(df(label), frame, label);
});

test('one full label day is contiguous and agrees with an independent FFmpeg digest', () => {
  const pad = Array.from({ length: 60 }, (_, n) => String(n).padStart(2, '0'));
  let next = 0;
  let skipped = 0;
  const digest = createHash('sha256');
  // Odometer, not the formula in df(). Try every nominal label, including illegal ones.
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m++) {
      for (let s = 0; s < 60; s++) {
        const prefix = pad[h] + ':' + pad[m] + ':' + pad[s] + ';';
        for (let f = 0; f < 30; f++) {
          const label = prefix + pad[f];
          if (m % 10 !== 0 && s === 0 && f < 2) {
            assert.throws(() => df(label), { code: 'TIME_SKIPPED' }, label);
            skipped++;
          } else {
            assert.equal(df(label), next++, label);
            digest.update(label + '\n');
          }
        }
      }
    }
  }
  assert.equal(next, 2589408);
  assert.equal(skipped, 2592);
  // av_timecode_make_string, 30000/1001, drop-frame, zero start. See docs/timing.md.
  assert.equal(digest.digest('hex'), 'bbf838324cc97798b79d8ef820bc63a106e9e2f4c6d8236bd96930b4f77adc80');
});
