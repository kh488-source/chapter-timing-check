#!/bin/sh
# POSIX shell + Node 24 + npm + sha256sum. Creates one NEW directory outside the source.
# No downloads, global install, lifecycle hooks or cleanup of unrelated files.
set -eu
if [ "$#" -ne 1 ]; then echo "Usage: sh tools/offline-smoke.sh ../new-empty-run" >&2; exit 2; fi
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd -P)
parent=$(CDPATH= cd -- "$(dirname "$1")" && pwd -P)
scratch="$parent/$(basename "$1")"
case "$scratch/" in "$root/"*) echo "Choose a path outside the source folder." >&2; exit 2;; esac
umask 077
mkdir "$scratch"
mkdir "$scratch/cache" "$scratch/consumer"
: > "$scratch/empty-user.npmrc"
: > "$scratch/empty-global.npmrc"
unset NODE_PATH NODE_OPTIONS
export npm_config_cache="$scratch/cache"
export npm_config_userconfig="$scratch/empty-user.npmrc"
export npm_config_globalconfig="$scratch/empty-global.npmrc"
export npm_config_offline=true npm_config_ignore_scripts=true npm_config_update_notifier=false
export npm_config_audit=false npm_config_fund=false

cd "$root"
echo 'Offline source verification'
node --version
npm --version
node -e "if (process.versions.node.split('.')[0] !== '24') process.exit(1)"
node tools/build.cjs --check
node --test

echo 'Local tarball from source'
tarball=$(npm pack --silent --offline --ignore-scripts --pack-destination "$scratch")
cd "$scratch"
sha256sum "$tarball"
cd consumer
printf '%s\n' '{"name":"smoke-consumer","private":true}' > package.json
npm install --offline --ignore-scripts --no-audit --no-fund "../$tarball"
echo 'CommonJS consumer'
node <<'NODE'
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const lib = require('chapter-timing-check');
const fixtures = 'node_modules/chapter-timing-check/examples/';
assert.equal(lib.df('00:10:00;00'), 17982);
assert.throws(() => lib.df('00:01:00;01'), { code: 'TIME_SKIPPED' });
const receipt = lib.review('01:00:40;00','01:01:40;02',fs.readFileSync(fixtures + 'markers.txt','utf8'));
assert.deepEqual(receipt, JSON.parse(fs.readFileSync(fixtures + 'accepted.json')));
console.log('PASS module: independent consumer, skipped label and exact receipt');
NODE

echo 'Installed binary'
cli=./node_modules/.bin/chapter-timing-check
examples=node_modules/chapter-timing-check/examples
"$cli" --version
"$cli" --start '01:00:40;00' --end '01:01:40;02' < "$examples/markers.txt" > text.txt
cmp "$examples/chapters.txt" text.txt
cat text.txt
"$cli" --start '01:00:40;00' --end '01:01:40;02' --json < "$examples/markers.txt" > accepted.json
cmp "$examples/accepted.json" accepted.json
code=0
"$cli" --start '00:00:00;00' --end '00:00:30;16' --json < "$examples/short-tail.txt" > blocked.json || code=$?
test "$code" = 1
cmp "$examples/blocked.json" blocked.json
echo 'PASS binary: exact text, exact JSON, refusal exit 1'
(
  cd node_modules/chapter-timing-check
  echo 'Installed package: browser build parity and full tests'
  node tools/build.cjs --check
  node --test test/*.test.cjs
)
npm uninstall --offline --ignore-scripts --no-audit --no-fund chapter-timing-check
test ! -e node_modules/chapter-timing-check
test ! -e "$cli" && test ! -L "$cli"
echo 'PASS local uninstall: package and bin link absent'
