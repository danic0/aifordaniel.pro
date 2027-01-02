"""Encrypts the private pages. usage: build.py <src> <site> <keys.json>
src/home -> one encrypted file opened by /index.html;  src/dira -> /apartment48/ (every file encrypted, opened by a service worker).
keys.json holds the passwords and keys. It must never enter the public repo."""
import sys, os, re, json, base64, hmac, hashlib, secrets, shutil, mimetypes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
SRC, SITE, KEYS = sys.argv[1:4]; HERE = os.path.dirname(os.path.abspath(__file__)); N = 600000
AL = 'abcdefghjkmnpqrstuvwxyz23456789'
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary'}
keys = json.load(open(KEYS)) if os.path.exists(KEYS) else {}
for i in ('home', 'dira'):
    keys.setdefault(i, {'password': '-'.join(''.join(secrets.choice(AL) for _ in range(4)) for _ in range(3)), 'key': secrets.token_hex(32), 'salt': secrets.token_hex(16)})
fd = os.open(KEYS, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600); os.write(fd, json.dumps(keys, indent=1).encode()); os.close(fd)
def seal(k, d, iv=None): iv = iv or secrets.token_bytes(12); return iv + AESGCM(k).encrypt(iv, d, None)
def lock(i, one=None):
    q = keys[i]; w = hashlib.pbkdf2_hmac('sha256', q['password'].replace('-', '').encode(), bytes.fromhex(q['salt']), N, 32)
    return json.dumps({'id': i, 'salt': q['salt'], 'n': N, 'key': seal(w, bytes.fromhex(q['key'])).hex(), 'one': one})
def door(i, one=None): return open(HERE + '/door.html', encoding='utf-8').read().replace('/*LOCK*/', lock(i, one))
rd = lambda p: open(p, 'rb').read()
# home: everything the page needs goes inside one file
h = rd(SRC + '/home/index.html').decode(); b = SRC + '/home/'
h = h.replace('<script src="/gate.js"></script>\n', '')
h = re.sub(r'<link[^>]*href="(sc/[^"]+\.css)"[^>]*>', lambda m: '<style>' + rd(b + m[1]).decode() + '</style>', h)
h = re.sub(r'<script src="(sc/[^"]+)"></script>', lambda m: '<script>' + rd(b + m[1]).decode().replace('</script', '<\\/script') + '</script>', h)
h = re.sub(r'\b(?:assets|img)/[\w.-]+\.(?:webp|jpg|png)', lambda m: 'data:%s;base64,%s' % (TYPES[os.path.splitext(m[0])[1]], base64.b64encode(rd(b + m[0])).decode()), h)
assert not re.search(r'gate\.js|"(?:sc|img|assets)/', h)
open(SITE + '/home.bin', 'wb').write(seal(bytes.fromhex(keys['home']['key']), h.encode())); open(SITE + '/index.html', 'w', encoding='utf-8').write(door('home', 'home.bin'))
# dira
out = SITE + '/apartment48'; shutil.rmtree(out, ignore_errors=True); os.makedirs(out + '/d'); k = bytes.fromhex(keys['dira']['key']); man = {}
for r, _, fs in os.walk(SRC + '/dira'):
    for f in fs:
        p = os.path.join(r, f); rel = os.path.relpath(p, SRC + '/dira'); d = rd(p)
        if f.endswith('.html'): d = re.sub(rb'<script src="/gate.js"></script>\n?', b'', d)
        # name and iv come from the content, so a file that did not change stays the same file in git
        tag = hmac.new(k, rel.encode() + b'\0' + d, hashlib.sha256).digest(); n = tag[:12].hex() + '.bin'
        open(f'{out}/d/{n}', 'wb').write(seal(k, d, tag[12:24])); man[rel.replace(os.sep, '/')] = [n, TYPES[os.path.splitext(f)[1]]]
open(out + '/m.bin', 'wb').write(seal(k, json.dumps(man).encode())); open(out + '/index.html', 'w', encoding='utf-8').write(door('dira'))
open(out + '/sw.js', 'w', encoding='utf-8').write(open(HERE + '/sw.js', encoding='utf-8').read().replace('/*ID*/', 'dira'))
os.makedirs(out + '/gallery'); open(out + '/gallery/index.html', 'w').write('<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../">')
os.makedirs(out + '/design'); open(out + '/design/index.html', 'w').write('<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../">')   # without the key, back to the door
os.makedirs(out + '/pro'); open(out + '/pro/index.html', 'w').write('<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../">')   # without the key, back to the door
for p, t in (('/dira', '/apartment48/'), ('/dira/gallery', '/apartment48/gallery/')):   # the address used for a few hours
    os.makedirs(SITE + p, exist_ok=True); open(SITE + p + '/index.html', 'w', encoding='utf-8').write(f'<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>כניסה</title><script>location.replace("{t}" + location.search + location.hash)</script></head><body></body></html>\n')
print(len(man), 'files')
