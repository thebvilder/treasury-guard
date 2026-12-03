#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
NODE=$(command -v node)
if [[ -z "$NODE" ]]; then NODE="/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node"; fi
"$NODE" --env-file=.env src/server.mjs
