#!/usr/bin/env node
'use strict';

const { review } = require('../core.cjs');
const { version } = require('../package.json');

const help = [
  "Usage: chapter-timing-check --start 'HH:MM:SS;FF' --end 'HH:MM:SS;FF' [--json] < markers.txt",
  '29.97 drop-frame only. End is exclusive: the position after the last visible frame.',
  'Read UTF-8 markers on standard input. Supply one timecode, space and title per line.',
  'Use --help or --version alone. Exit: 0 accepted, 1 blocked, 2 usage or input failure.'
].join('\n');

function parse(flags) {
  const options = {};
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (flag === '--json' && !options.json) {
      options.json = true;
    } else if (flag === '--start' || flag === '--end') {
      const key = flag.slice(2);
      const value = flags[++i];
      if (Object.hasOwn(options, key) || !value || value.startsWith('--')) return null;
      options[key] = value;
    } else return null;
  }
  return options.start && options.end ? options : null;
}

async function readInput() {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    // 40,000 UTF-16 units * at most 3 bytes per unit in well-formed UTF-8.
    if (bytes > 120000) throw new RangeError('Input exceeds 120,000 bytes.');
    chunks.push(chunk);
  }
  // Preserve any leading BOM for the shared parser to handle exactly once.
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  return decoder.decode(Buffer.concat(chunks));
}

async function main(flags) {
  if (flags.length === 1 && ['--help', '--version'].includes(flags[0])) {
    console.log(flags[0] === '--help' ? help : version);
    return 0;
  }
  const options = parse(flags);
  if (!options || process.stdin.isTTY) {
    console.error(help);
    return 2;
  }
  let input;
  try {
    input = await readInput();
  } catch (error) {
    console.error(error instanceof RangeError ? error.message : 'Cannot read input as UTF-8.');
    return 2;
  }

  const result = review(options.start, options.end, input);
  if (options.json) console.log(JSON.stringify(result));
  else if (result.ok) console.log(result.output);
  else for (const issue of result.errors) {
    const location = issue.line ? 'line ' + issue.line : issue.field;
    console.error(location + ' [' + issue.code + '] ' + issue.message);
  }
  return result.ok ? 0 : 1;
}

process.stdout.on('error', () => { process.exitCode = 2; });
main(process.argv.slice(2)).then(
  status => { if (!process.exitCode) process.exitCode = status; },
  () => { console.error('Unexpected failure. No validated output.'); process.exitCode = 2; }
);
