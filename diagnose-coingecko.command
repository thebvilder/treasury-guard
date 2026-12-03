#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
NODE=$(command -v node)
if [[ -z "$NODE" ]]; then NODE="/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node"; fi
unset COINGECKO_API_KEY
"$NODE" --env-file=.env scripts/diagnose-key.mjs
