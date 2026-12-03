#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
umask 077
python3 - <<'PY'
from pathlib import Path
import getpass, os, re
p=Path('.env')
key=getpass.getpass('Paste CoinGecko API key (hidden): ').strip()
if not re.fullmatch(r'[A-Za-z0-9_-]+',key):
    raise SystemExit('Invalid or empty key. Nothing saved.')
old=p.read_text() if p.exists() else Path('.env.example').read_text()
lines=[line for line in old.splitlines() if not line.startswith('COINGECKO_API_KEY=')]
tmp=Path('.env.tmp')
fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as f:
    f.write('COINGECKO_API_KEY='+key+'\n'+'\n'.join(lines)+'\n')
os.replace(tmp,p)
os.chmod(p,0o600)
print('API key saved privately. Do not share your .env file.')
PY
if [[ $? != 0 ]]; then exit 1; fi
NODE=$(command -v node)
if [[ -z "$NODE" ]]; then NODE="/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node"; fi
if [[ -x "$NODE" ]]; then
  "$NODE" --env-file=.env scripts/check-market.mjs
else
  echo "Node.js unavailable; key saved. Live test pending."
fi
