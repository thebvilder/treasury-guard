#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
umask 077
python3 - <<'PY'
from pathlib import Path
import getpass, os, re, tempfile
p=Path('.env')
key=getpass.getpass('Paste Groq API key (hidden): ').strip()
if not re.fullmatch(r'gsk_[A-Za-z0-9_-]+',key): raise SystemExit('Invalid key format. Nothing saved.')
old=p.read_text() if p.exists() else Path('.env.example').read_text()
lines=[x for x in old.splitlines() if not x.startswith(('GROQ_API_KEY=','AI_PROVIDER='))]
fd,tmp=tempfile.mkstemp(prefix='.env.',dir='.')
with os.fdopen(fd,'w') as f: f.write('AI_PROVIDER=groq\nGROQ_API_KEY='+key+'\n'+'\n'.join(lines)+'\n')
os.replace(tmp,p)
os.chmod(p,0o600)
print('Groq key saved privately. No API requests made.')
PY
