'use strict';

(function () {
  const el = id => document.getElementById(id);
  const inputs = ['start', 'end', 'markers'].map(el);
  const output = el('result');
  const status = el('status');
  const errors = el('errors');
  const proof = el('proof');

  function stale() {
    status.className = '';
    status.textContent = 'Not checked. Run Check timing after any edits.';
    output.value = '';
    el('printable').textContent = '';
    el('select').disabled = true;
    el('print').disabled = true;
    el('demo').disabled = inputs.some(item => item.value.length > 0);
    el('evidence').hidden = true;
    el('length').textContent = '';
    errors.replaceChildren();
    proof.replaceChildren();
  }

  function node(tag, text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }

  function check() {
    stale();
    const report = ChapterTiming.review(...inputs.map(item => item.value));
    if (!report.ok) {
      status.className = 'blocked';
      status.textContent = 'Blocked. Fix these items and check again.';
      for (const issue of report.errors) {
        const where = issue.line ? 'Line ' + issue.line : issue.field;
        errors.append(node('li', where + ': ' + issue.message + ' [' + issue.code + ']'));
      }
      return;
    }
    status.className = 'pass';
    status.textContent = 'Pass. ' + report.rows.length + ' chapters meet the checked timing rules.';
    output.value = report.output;
    el('printable').textContent = report.output;
    el('select').disabled = false;
    el('print').disabled = false;
    el('length').textContent = 'Cut: ' + report.durationFrames + ' frames · offsets and spans in frames';
    for (const row of report.rows) {
      const tr = document.createElement('tr');
      tr.append(node('td', row.tc), node('td', String(row.frames)), node('td', String(row.spanFrames)));
      proof.append(tr);
    }
    el('evidence').hidden = false;
  }

  inputs.forEach(item => item.addEventListener('input', stale));
  window.addEventListener('pageshow', stale);
  el('check').addEventListener('click', check);
  el('demo').addEventListener('click', () => {
    if (inputs.some(item => item.value.length)) return;
    el('start').value = '01:00:40;00';
    el('end').value = '01:01:40;02';
    el('markers').value = '01:00:40;00 First take\n01:01:00;02 Room tone\n01:01:20;02 Playback';
    check();
  });
  el('reset').addEventListener('click', () => {
    for (const item of inputs) item.value = '';
    stale();
    el('start').focus();
  });
  el('select').addEventListener('click', () => { output.focus(); output.select(); });
  el('print').addEventListener('click', () => window.print());

  stale();
  el('check').disabled = false;
  el('reset').disabled = false;
})();
