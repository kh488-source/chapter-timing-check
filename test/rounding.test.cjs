'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { review } = require('../core.cjs');

// Independent controls: walk labels rather than inverting the implementation's formula.
// Span two ordinary dropped minutes, a tenth minute and a nonzero cut origin.
function generateLabels(count) {
  const pad = value => String(value).padStart(2, '0');
  const result = [];
  for (let minute = 8; result.length < count; minute++) {
    for (let second = 0; second < 60; second++) {
      const first = second === 0 && minute % 10 !== 0 ? 2 : 0;
      for (let f = first; f < 30; f++) {
        result.push('01:' + pad(minute) + ':' + pad(second) + ';' + pad(f));
      }
    }
  }
  return result;
}

test('all 30,000 rounding phases: 299, 300 and 315 frame tails against an integer oracle', () => {
  const labels = generateLabels(31000);
  const head = labels[0] + ' A\n' + labels[300] + ' B\n';
  const counts = { 299: 0, 300: 0, 315: 0 };
  const phases = new Set();
  // gcd(1001, 30000) = 1. Every subsecond residue occurs once in 30,000 steps.
  for (let frame = 600; frame < 30600; frame++) {
    const elapsed = BigInt(frame) * 1001n;
    const floor = elapsed / 30000n;
    const remainder = elapsed % 30000n;
    phases.add(remainder);
    const rounded = remainder * 2n >= 30000n ? floor + 1n : floor;
    const text = head + labels[frame] + ' C';
    for (const span of [299, 300, 315]) {
      const actualEnd = elapsed + BigInt(span) * 1001n;
      const permitted = span >= 300 && actualEnd - rounded * 30000n >= 300000n;
      const report = review(labels[0], labels[frame + span], text);
      assert.equal(report.ok, permitted, 'offset ' + frame + ', span ' + span);
      if (permitted) {
        counts[span]++;
        assert.equal(report.rows[2].seconds, Number(rounded));
        assert.equal(report.durationFrames, frame + span);
      } else {
        assert.equal(report.output, '');
        assert.equal(report.errors[0].code, span < 300 ? 'SHORT_SPAN' : 'SHORT_EXPORT_TAIL');
      }
    }
  }
  assert.equal(phases.size, 30000);
  assert.deepEqual(counts, { 299: 0, 300: 15300, 315: 30000 });
});
