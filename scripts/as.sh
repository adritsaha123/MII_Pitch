#!/usr/bin/env bash
# Request a preview page as a test member: scripts/as.sh <1|2|none> </path> [curl options]
export MSYS_NO_PATHCONV=1
who=$1; path=$2; shift 2
c=(); [ "$who" != none ] && c=(-H "Cookie: $(node -p "JSON.parse(require('fs').readFileSync('data/session-$who.json')).cookie")")
npx -y vercel@69.10.0 curl "https://mii-pitch-tracker-preview.vercel.app$path" -- -s "${c[@]}" "$@"
