'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = filename => fs.readFileSync(path.join(__dirname, '..', filename), 'utf8');
const page = () => read('chapter-timing-check.html');
const scripts = () => Array.from(page().matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1]);

test('generated browser file matches sources and embeds exactly the shared engine', () => {
  execFileSync(process.execPath, [path.join(__dirname, '../tools/build.cjs'), '--check']);
  assert.equal(scripts().length, 2);
  assert.equal(scripts()[0], read('core.cjs'));
});

test('hash-only CSP covers both scripts and stylesheet; no known network or HTML sinks', () => {
  const html = page();
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none';/);
  assert.match(policy, /connect-src 'none';/);
  assert.doesNotMatch(policy, /unsafe-|https?:|data:/);
  for (const text of [...scripts(), html.match(/<style>([\s\S]*?)<\/style>/)[1]]) {
    assert.ok(policy.includes("'sha256-" + createHash('sha256').update(text).digest('base64') + "'"));
  }
  assert.doesNotMatch(html,
    /https?:\/\/|\bsrc\s*=|\bhref\s*=|XMLHttpRequest|\bfetch\s*\(|sendBeacon|innerHTML|localStorage|sessionStorage|indexedDB|document\.write|navigator\.clipboard/i);
});

// This harness exercises the actual embedded scripts, not a browser or a layout engine.
function simulatedPage() {
  const elements = {};
  const create = () => ({
    handlers: {}, children: [], textContent: '', value: '', disabled: false, className: '',
    addEventListener(name, fn) { this.handlers[name] = fn; },
    fire(name) { assert.equal(typeof this.handlers[name], 'function'); this.handlers[name](); },
    focus() { this.focused = true; },
    select() { this.selected = true; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; }
  });
  for (const match of page().matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    const id = match[1];
    assert.ok(!Object.hasOwn(elements, id), 'duplicate id: ' + id);
    elements[id] = create();
    elements[id].disabled = /\bdisabled\b/.test(match[0]);
  }
  const window = create();
  window.print = () => { window.prints = (window.prints || 0) + 1; };
  const context = vm.createContext({
    window, document: { getElementById: id => elements[id], createElement: create }
  });
  for (const source of scripts()) vm.runInContext(source, context, { timeout: 2000 });
  return { elements, window, engine: context.ChapterTiming };
}

test('simulated DOM: example matches CLI fixture, proof rows, select and print dispatch', () => {
  const { elements: e, window } = simulatedPage();
  assert.equal(e.demo.disabled, false);
  assert.equal(e.select.disabled, true);
  e.demo.fire('click');
  assert.equal(e.markers.value.trim(), read('examples/markers.txt').trim());
  assert.equal(e.result.value + '\n', read('examples/chapters.txt'));
  assert.equal(e.printable.textContent, e.result.value);
  assert.match(e.status.textContent, /^Pass/);
  assert.equal(e.proof.children.length, 3);
  assert.equal(e.select.disabled, false);
  assert.equal(e.print.disabled, false);
  e.select.fire('click');
  assert.equal(e.result.selected, true);
  e.print.fire('click');
  assert.equal(window.prints, 1);
});

test('simulated DOM: every edit and page restore clear export, proof and print data', () => {
  for (const target of ['start', 'end', 'markers', 'restore']) {
    const { elements: e, window } = simulatedPage();
    e.demo.fire('click');
    if (target === 'restore') window.fire('pageshow');
    else e[target].fire('input');
    assert.equal(e.result.value, '');
    assert.equal(e.printable.textContent, '');
    assert.equal(e.proof.children.length, 0);
    assert.equal(e.select.disabled, true);
    assert.equal(e.print.disabled, true);
    assert.equal(e.demo.disabled, true);
    e.reset.fire('click');
    for (const id of ['start', 'end', 'markers']) assert.equal(e[id].value, '');
    assert.equal(e.demo.disabled, false);
    assert.equal(e.start.focused, true);
  }
});

test('simulated DOM: skipped labels, hidden control and rounded-tail blockers are not exportable', () => {
  for (const problem of ['TIME_SKIPPED', 'UNSAFE_TEXT', 'SHORT_EXPORT_TAIL']) {
    const { elements: e } = simulatedPage();
    e.demo.fire('click');
    if (problem === 'TIME_SKIPPED') e.markers.value = e.markers.value.replace('00;02', '00;00');
    if (problem === 'UNSAFE_TEXT') e.markers.value += '\u0085note';
    if (problem === 'SHORT_EXPORT_TAIL') {
      e.start.value = '00:00:00;00';
      e.end.value = '00:00:30;16';
      e.markers.value = read('examples/short-tail.txt');
    }
    e.check.fire('click');
    assert.match(e.status.textContent, /^Blocked/);
    assert.ok(e.errors.children.some(li => li.textContent.includes(problem)));
    assert.equal(e.result.value, '');
    assert.equal(e.printable.textContent, '');
    assert.equal(e.select.disabled, true);
    assert.equal(e.print.disabled, true);
  }
});

test('embedded engine and CommonJS agree on a pass, rejected controls and malformed timing', () => {
  const { engine } = simulatedPage();
  const { review } = require('../core.cjs');
  const rows = read('examples/markers.txt');
  for (const value of [rows, '\u0085' + rows, rows.replace(';02', ';01'), null]) {
    const args = ['01:00:40;00', '01:01:40;02', value];
    assert.equal(JSON.stringify(engine.review(...args)), JSON.stringify(review(...args)));
  }
});
