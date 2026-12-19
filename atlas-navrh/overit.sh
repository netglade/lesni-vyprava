#!/bin/sh
set -eu
cd "$(dirname "$0")"
base=$(pwd)
src="$base/../houbarska-vyprava"
work=$(mktemp -d /private/tmp/les-atlas-kontrola-XXXXXX)
echo "$work"
cp -R "$src/dist" "$src/scripts" "$src/package.json" "$src/test" "$work/"
ln -s "$src/node_modules" "$work/node_modules"
cp navrh/*.js "$work/dist/"
cd "$work"
node scripts/offline.mjs "$base/../Lesni-vyprava-atlas-navrh.html"
node --experimental-vm-modules scripts/check-offline.mjs "$base/../Lesni-vyprava-atlas-navrh.html"
npm test
