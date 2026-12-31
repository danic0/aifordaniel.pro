const SALT = '030feecc7b45ab1abebf6ddba8b6687f', KEY = '072a9266b14cf294f0addc785cad8826c7570676d954e438aa0a282d5535115c';
const VISIT = 2 * 60 * 1000, T0 = 'peek_t', OPEN = 'peek_k';
const $ = id => document.getElementById(id);

/* the first entry is remembered in two places, so a refresh does not start a new visit */
const box = {
  get(k) { let v = null; try { v = localStorage.getItem(k); } catch (e) {} if (v) return v; const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); return m ? m[1] : null; },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} document.cookie = `${k}=${v}; max-age=31536000; path=${location.pathname}; samesite=lax`; }
};
let free = box.get(OPEN) === KEY, start = +box.get(T0) || 0, house = null, shut = false, tick = 0;
const left = () => { const p = Date.now() - start; return p < 0 ? 0 : VISIT - p; };

/* visit counter: a random number per browser and what happened. No name, no address. ?me=1 leaves this browser out, ?me=0 counts it again */
const me = new URLSearchParams(location.search).get('me'); if (me === '1' || me === '0') { box.set('peek_me', me); history.replaceState(null, '', location.pathname); }
function note(e) {
  if (location.hostname !== 'aifordaniel.pro' || box.get('peek_me') === '1') return;
  let v = box.get('peek_v'); if (!/^[0-9a-f]{16}$/.test(v || '')) { v = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''); box.set('peek_v', v); }
  fetch('https://qvibizfwjcxrmrxdcpse.supabase.co/rest/v1/bayit_visits', { method: 'POST', keepalive: true, headers: { apikey: 'sb_publishable_Wx7w1psSEU7A5CYq_RwFrg_QOFg5ssa', 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ v, e, d: matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop' }) }).catch(() => {});
}

async function derive(pw) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(SALT.match(/../g), h => parseInt(h, 16));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, raw, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function close() {
  if (shut || free) return; shut = true; clearInterval(tick); if (house) note('end');
  document.body.className = 'shut'; $('clock').hidden = $('bar').hidden = $('intro').hidden = true;
  $('stage').style.opacity = 0; document.body.style.background = '#17181b';            // the light goes out first, then the door
  setTimeout(() => { if (house) house.dispose(); house = null; $('lock').hidden = false; $('pw').focus(); }, house ? 1600 : 0);
}
let said = '';
function count() {
  const ms = left(); if (ms <= 0) return close();
  const s = Math.ceil(ms / 1000); $('left').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const w = 20 * (1 - ms / VISIT); $('leaf').setAttribute('d', `M2 2H${2 + w}V30H2Z`);  // the door in the icon closes as time passes
  $('clock').classList.toggle('last', s <= 30);
  const say = s <= 30 ? 'נשארו 30 שניות' : s <= 60 ? 'נשארה דקה' : ''; if (say !== said) $('said').textContent = said = say;
}
function begin() {
  if (!free) { if (!start) { start = Date.now(); box.set(T0, start); note('enter'); } else note('back'); $('clock').hidden = false; count(); tick = setInterval(count, 250); if (shut) return; } else note('back');
  $('intro').hidden = true; document.body.classList.remove('intro'); $('bar').hidden = false; house.enter();
}
for (const ev of ['pageshow', 'visibilitychange', 'focus']) addEventListener(ev, () => { if (start && !free && left() <= 0) close(); });

$('form').onsubmit = async e => {
  e.preventDefault(); const b = $('open'), v = $('pw').value.trim().toLowerCase(); if (!v || b.disabled) return;
  b.disabled = true; b.textContent = 'בודק'; $('err').textContent = '';
  let ok = false; try { ok = await derive(v) === KEY; } catch (err) {}
  b.disabled = false; b.textContent = 'פתיחה';
  if (ok) { box.set(OPEN, KEY); note('unlock'); setTimeout(() => location.reload(), 300); } else { $('err').textContent = 'הסיסמה לא נכונה'; $('pw').select(); }
};

note('open');
if (start && !free && left() <= 0) close();                                             // nothing of the house is loaded after the visit
else {
  if (free) document.querySelector('#intro p').textContent = 'הדלת פתוחה, אפשר להישאר כמה שרוצים';
  else if (start) document.querySelector('#intro p').textContent = 'הביקור שלכם כבר התחיל, והשעון ממשיך לרוץ';
  if (start && !free) tick = setInterval(() => { if (left() <= 0) close(); }, 500);
  $('enter').onclick = () => { clearInterval(tick); begin(); };
  try {
    const { open } = await import('./house.js');
    const h = await open(p => { $('load').textContent = 'מדליקים את האור ' + p + '%'; });
    if (shut) h.dispose(); else { house = h; $('load').textContent = 'כניסה'; $('enter').disabled = false; }
  } catch (err) { console.error(err); $('load').textContent = 'לא נטען. לנסות שוב'; $('enter').disabled = false; $('enter').onclick = () => location.reload(); }
}
