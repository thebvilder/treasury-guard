#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
umask 077
python3 - <<'PY'
from pathlib import Path
from urllib.parse import urlparse,parse_qs
import getpass,os,tempfile
p=Path('.env')
url=getpass.getpass('Paste Neon PostgreSQL connection string (hidden): ').strip()
parsed=urlparse(url)
if parsed.scheme not in ('postgres','postgresql') or not parsed.hostname or not parsed.hostname.endswith('.neon.tech') or not parsed.username or not parsed.password or parse_qs(parsed.query).get('sslmode') not in (['require'],['verify-full']):
    raise SystemExit('Expected a Neon PostgreSQL connection string with TLS. Nothing saved.')
if any(c in url for c in '\r\n \t'): raise SystemExit('Invalid connection string.')
old=p.read_text() if p.exists() else Path('.env.example').read_text()
lines=[x for x in old.splitlines() if not x.startswith('DATABASE_URL=')]
fd,tmp=tempfile.mkstemp(prefix='.env.',dir='.')
with os.fdopen(fd,'w') as f:f.write('DATABASE_URL='+url+'\n'+'\n'.join(lines)+'\n')
os.replace(tmp,p);os.chmod(p,0o600)
print('Database connection string saved privately.')
PY
