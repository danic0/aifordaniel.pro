import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';

const $ = id => document.getElementById(id);
const SMALL = matchMedia('(pointer: coarse)').matches || innerWidth < 820;
const V = '?v=1';
const TEX = {   // picture, width of one repeat (cm), relief
  plaster: ['plaster', 110], tile: ['floor', 320], tileGray: ['bath', 240], parquet: ['planks', 170], deck: ['deck', 240], woodWarm: ['walnut', 100], oakLight: ['oakv', 100], doorOak: ['oakv', 100],
  quartz: ['quartz', 60], backing: ['marble', 230], fabricGray: ['boucle', 34], fabricBeige: ['boucle', 30], fabricDark: ['linen', 24], linen: ['linen', 26], duvet: ['linen', 30],
  terracotta: ['linen', 22], mustard: ['linen', 22], sage: ['linen', 22], sheer: ['linen', 34], rug: ['rug', 62]
};
const SKY = { day: { z: 0x5b8fd0, h: 0xdfe6ec, g: 0xb3ada3, e: 1, glow: 1.6, sun: 180 }, night: { z: 0x05080f, h: 0x141b28, g: 0x0b0c10, e: 0.35, glow: 0, sun: 0 } };

export async function open(progress) {
  const data = await fetch('m/s.json' + V).then(r => r.json());
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, SMALL ? 1.5 : 2)); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const el = renderer.domElement; $('stage').appendChild(el);
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 200);
  const controls = new OrbitControls(camera, el); controls.target.set(0, 0.3, 0); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 5; controls.maxDistance = 45; controls.maxPolarAngle = Math.PI / 2 - 0.04; controls.enabled = false; controls.enablePan = false;
  const hemi = new THREE.HemisphereLight(0xfff3df, 0xd8c7a6, 0.6), sun = new THREE.DirectionalLight(0xffeccc, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(SMALL ? 1536 : 4096); sun.shadow.radius = 3; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 50 }); scene.add(hemi, sun, sun.target);

  /* ---- materials ---- */
  const MAT = {}, tl = new THREE.TextureLoader(), U = { uLm: { value: null }, uTint: { value: null }, uLamp: { value: new THREE.Color() }, uOpen: { value: new THREE.Color() }, uSunB: { value: new THREE.Color() } };
  const patch = m => {   // light that was computed ahead of time, mixed for the hour
    if (!m.isMeshStandardMaterial || m.userData.lit) return; m.userData.lit = 1;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lm, lt; varying vec4 vLm, vLt;').replace('#include <project_vertex>', '#include <project_vertex>\nvLm = lm; vLt = lt;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vLm, vLt; uniform sampler2D uLm, uTint; uniform vec3 uLamp, uOpen, uSunB;`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
  vec4 tn = vec4(0.5, 0.5, 0.5, 0.0); vec3 bk;
  if (vLm.w < 0.5) { bk = vLm.rgb; if (vLt.r + vLt.g > 0.01) tn = vLt; }
  else if (vLm.z > 0.5) { vec4 q = texture2D(uLm, vLm.xy); bk = q.rgb; tn = vec4(texture2D(uTint, vLm.xy).rgb, q.a); }
  else bk = vec3(0.35, 0.3, 0.92);
  bk = bk * bk * vec3(1.0, 2.4, 1.0); irradiance = vec3(0.0);
  iblIrradiance = PI * (uLamp * pow(bk.g, 0.8) + uOpen * bk.b + uSunB * tn.a * tn.a * 0.25) * mix(vec3(1.0), tn.rgb * 2.0, 0.5);
  radiance = mix(radiance, vec3(dot(radiance, vec3(0.3, 0.55, 0.15))), 0.75) * clamp(bk.b * 1.3, 0.04, 1.0);
#endif`);
    };
  };
  for (const [k, d] of Object.entries(data.mats)) {
    const m = MAT[k] = d.cc != null ? new THREE.MeshPhysicalMaterial({ clearcoat: d.cc, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial();
    m.color.setHex(d.c); m.emissive.setHex(d.em); Object.assign(m, { roughness: d.r, metalness: d.me, envMapIntensity: d.e, opacity: d.o, transparent: d.t, side: d.d, depthWrite: d.w, emissiveIntensity: d.ei }); if (d.ss != null) m.shadowSide = d.ss; patch(m);
  }
  const cache = new Map(), pic = (f, srgb) => { if (!cache.has(f)) cache.set(f, tl.loadAsync('t/' + f + '.webp' + V).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(SMALL ? 4 : 12, renderer.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; })); return cache.get(f); };
  const surfaces = Promise.all(Object.entries(TEX).map(async ([k, [f]]) => { const m = MAT[k], d = data.mats[k]; if (!m) return;
    [m.map, m.normalMap, m.roughnessMap] = await Promise.all([pic(f, true), d.n ? pic(f + '_n') : null, d.rm ? pic(f + '_r') : null]); if (d.n) m.normalScale.setScalar(d.n); }));
  const strip = async () => {
    const im = await createImageBitmap(await (await fetch(`m/lightmap${SMALL ? '_m' : ''}.webp` + V)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas'), h = im.height / 4, w = c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close();
    const a = new Uint8Array(w * h * 4); for (let k = 0; k < 4; k++) { const d = x.getImageData(0, k * h, w, h).data; for (let i = 0; i < d.length; i += 4) a[i + k] = d[i]; }
    const t = new THREE.DataTexture(a, w, h); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uLm.value = t;
  };
  const [bin, glb, tint, art] = await Promise.all([fetch('m/g.bin' + V).then(r => r.arrayBuffer()),
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync((SMALL ? 'm/h_m.glb' : 'm/h.glb') + V, e => { if (e.total) progress(Math.min(99, Math.round(e.loaded / e.total * 100))); }),
    tl.loadAsync('m/tint.webp' + V), tl.loadAsync('m/art.webp' + V), strip(), surfaces]);
  tint.flipY = false; tint.generateMipmaps = false; tint.minFilter = THREE.LinearFilter; U.uTint.value = tint; art.flipY = false; art.colorSpace = THREE.SRGBColorSpace; MAT.art.map = art;

  /* ---- walls and floors ---- */
  const F = new Float32Array(bin);
  for (const p of data.parts) {
    const g = new THREE.BufferGeometry(); for (const [k, [o, n]] of Object.entries(p.a)) g.setAttribute(k, new THREE.BufferAttribute(F.subarray(o, o + p.n * n), n));
    const m = new THREE.Mesh(g, MAT[p.m] || new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.95, envMapIntensity: 0 })); m.castShadow = !!p.c; m.receiveShadow = !!p.r; scene.add(m);
  }
  /* ---- doors, windows and furniture ---- */
  const list = []; glb.scene.updateMatrixWorld(true); glb.scene.traverse(o => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    let name = o.name; for (let p = o; p && !name.includes('__'); p = p.parent) name = p.name;
    const [where, k0 = 'PH'] = name.split('__'), k = k0.replace(/_\d+$/, ''), own = k !== 'PH' && MAT[k], g = o.geometry, c = g.attributes.color;
    if (where === 'roof') { o.visible = false; continue; }
    if (c) { const n = c.count, a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = c.getX(i) * 255 + 0.5; a[i * 4 + 1] = c.getY(i) * 255 + 0.5; a[i * 4 + 2] = c.getZ(i) * 255 + 0.5; } g.setAttribute('lm', new THREE.BufferAttribute(a, 4, true)); g.deleteAttribute('color'); }
    if (g.attributes.color_1) { g.setAttribute('lt', g.attributes.color_1); g.deleteAttribute('color_1'); }
    if (own) {
      const uv = g.attributes.uv; if (TEX[k] && uv) { const s = 100 / TEX[k][1], a = new Float32Array(uv.count * 2); for (let i = 0; i < uv.count; i++) { a[i * 2] = uv.getX(i) * s; a[i * 2 + 1] = uv.getY(i) * s; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); }
      o.material = own;
    } else { const m = o.material; m.vertexColors = false; m.envMapIntensity = 0.55; if (m.map) m.map.anisotropy = SMALL ? 2 : 8; if (m.transparent) { m.transparent = false; m.alphaTest = 0.5; } patch(m); }
    o.castShadow = !['glass', 'tumbler', 'led', 'lampShade', 'art'].includes(k); o.receiveShadow = true;
  }
  scene.add(glb.scene);
  { // the table the house stands on
    const s = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.ShadowMaterial({ opacity: 0.2 })); s.rotation.x = -Math.PI / 2; s.position.y = -0.121; s.receiveShadow = true;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), gr = (a, b, d, e) => { const q = x.createLinearGradient(a, b, d, e); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.32, '#000'); q.addColorStop(0.68, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); return q; };
    x.fillStyle = gr(20, 0, 236, 0); x.fillRect(0, 0, 256, 256); x.globalCompositeOperation = 'destination-in'; x.fillStyle = gr(0, 20, 0, 236); x.fillRect(0, 0, 256, 256);
    const t = new THREE.Mesh(new THREE.PlaneGeometry(20.5, 20), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.4, depthWrite: false })); t.rotation.x = -Math.PI / 2; t.position.y = -0.12; scene.add(s, t);
  }

  /* ---- day and evening ---- */
  function sky(dir, p) {
    const W = 256, H = 128, a = new Float32Array(W * H * 4), z = new THREE.Color(p.z), h = new THREE.Color(p.h), g = new THREE.Color(p.g), c = new THREE.Color(); let i = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const th = (y + 0.5) / H * Math.PI, e = Math.cos(th), ph = (x + 0.5) / W * Math.PI * 2, d = Math.sin(th) * Math.cos(ph) * dir.x + e * dir.y + Math.sin(th) * Math.sin(ph) * dir.z;
      if (e >= 0) c.copy(h).lerp(z, Math.pow(e, 0.55)); else c.copy(h).lerp(g, Math.min(1, -e * 3));
      const m = p.e + (d > 0.9 ? p.glow * Math.pow((d - 0.9) / 0.1, 3) : 0) + (d > 0.9995 ? p.sun : 0); a[i++] = c.r * m; a[i++] = c.g * m; a[i++] = c.b * m; a[i++] = 1; }
    const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const r = pmrem.fromEquirectangular(t).texture; t.dispose(); return r;
  }
  const envs = {}; let mode = 'day', awake = 0; const wake = (ms = 1200) => { awake = Math.max(awake, performance.now() + ms); };
  function light(m) {
    mode = m; const L = data.light[m]; sun.position.fromArray(L.sun); sun.color.fromArray(L.sc); sun.intensity = L.si; hemi.intensity = L.hemi; renderer.toneMappingExposure = L.exp;
    U.uLamp.value.fromArray(L.lamp); U.uOpen.value.fromArray(L.open); U.uSunB.value.fromArray(L.sunB); MAT.led.emissiveIntensity = L.led; MAT.lampShade.emissiveIntensity = L.shade;
    scene.environment = envs[m] = envs[m] || sky(sun.position.clone().normalize(), SKY[m]); scene.environmentIntensity = L.env; scene.background = new THREE.Color().fromArray(L.bg); renderer.shadowMap.needsUpdate = true;
    $('day').setAttribute('aria-pressed', m === 'day'); $('night').setAttribute('aria-pressed', m === 'night'); document.body.dataset.light = m; wake(1500);
  }
  light('day');
  const composer = new EffectComposer(renderer), ao = new N8AOPass(scene, camera, innerWidth, innerHeight);
  Object.assign(ao.configuration, { aoRadius: 0.32, distanceFalloff: 0.6, intensity: 2.2, color: new THREE.Color(0x2a2520), gammaCorrection: false, screenSpaceRadius: false }); ao.setQualityMode('Medium');
  composer.addPass(ao); composer.addPass(new OutputPass()); composer.addPass(new SMAAPass(innerWidth, innerHeight));

  /* ---- where the camera stands ---- */
  const fit = () => Math.min(2.3, Math.max(1, 1.36 / (innerWidth / innerHeight))), home = () => new THREE.Vector3(3, 14.6, 12.4).multiplyScalar(fit());
  let fly = null, intro = true;
  function frame() {   // leave the calm side of the picture to the words
    camera.aspect = pCam.aspect = innerWidth / innerHeight;
    if (intro && innerWidth > 760) camera.setViewOffset(innerWidth, innerHeight, innerWidth * 0.11, 0, innerWidth, innerHeight);
    else if (intro) camera.setViewOffset(innerWidth, innerHeight, 0, -innerHeight * 0.1, innerWidth, innerHeight); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  /* ---- rooms: a round picture you stand inside ---- */
  const pScene = new THREE.Scene(), pCam = new THREE.PerspectiveCamera(72, 1, 0.05, 100); pCam.rotation.order = 'YXZ';
  const ball = new THREE.SphereGeometry(40, 96, 48); ball.scale(-1, 1, 1); ball.rotateY(Math.PI / 2);
  { const p = ball.attributes.position, uv = ball.attributes.uv; for (let i = 0; i < p.count; i++) { const u = uv.getX(i), a = (u - 0.5) * Math.PI * 2, e = (uv.getY(i) - 0.5) * Math.PI; p.setXYZ(i, Math.sin(a) * Math.cos(e) * 40, Math.sin(e) * 40, -Math.cos(a) * Math.cos(e) * 40); } }
  const face = o => { const m = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, transparent: true, depthWrite: false, depthTest: false })); m.renderOrder = o; m.frustumCulled = false; pScene.add(m); return m; };
  const A = face(0), B = face(1); B.visible = false;
  const rings = new THREE.Group(); pScene.add(rings); const G1 = new THREE.CircleGeometry(0.17, 40), G2 = new THREE.RingGeometry(0.17, 0.215, 48), G3 = new THREE.CircleGeometry(0.42, 24);
  const R = { id: null, on: false, yaw: 0, pitch: 0, vy: 0, vp: 0, fov: 72, fade: 0, seq: 0, drag: null, pts: new Map(), pinch: 0, hot: null }, shots = new Map(), S = data.spots;
  const BIG = SMALL || renderer.capabilities.maxTextureSize < 8192 ? '_m' : '', url = (id, s) => `p/${id}_${mode}${s}.webp` + V;
  const shot = u => { if (!shots.has(u)) shots.set(u, tl.loadAsync(u).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }).catch(e => { shots.delete(u); throw e; })); return shots.get(u); };
  async function go(id, turn = true) {
    const n = ++R.seq, s = S[id]; let t; wake(4000);
    try { t = await shot(url(id, '_s')); } catch (e) { return; } if (n !== R.seq || dead) return;
    if (!R.on) { R.on = true; controls.enabled = false; R.fov = innerWidth > innerHeight ? 68 : 82; document.body.classList.add('room'); $('back').hidden = $('room').hidden = false; $('tour').hidden = true; }
    B.material.map = A.material.map; B.visible = !!B.material.map; B.material.opacity = 1; B.material.needsUpdate = true; R.fade = B.visible ? performance.now() : 0;
    A.material.map = t; A.material.needsUpdate = true;
    if (R.id !== id) { R.id = id; R.vy = R.vp = 0; if (turn) { R.yaw = s.yaw; R.pitch = s.pitch; } rings.clear(); R.hot = null;
      for (const [k, x = S[k].x, z = S[k].z] of s.to) { const g = new THREE.Group(); g.position.set(x - s.x, -1.53, z - s.z); g.rotation.x = -Math.PI / 2; g.userData.id = k;
        for (const [geo, o] of [[G1, 0.35], [G2, 0.95], [G3, 0]]) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: o, toneMapped: false, depthTest: false, depthWrite: false })); m.renderOrder = 5; g.add(m); } rings.add(g); } }
    $('room').value = id; wake(1500); const big = url(id, BIG);
    shot(big).then(b => { if (n !== R.seq || dead) return; A.material.map = b; A.material.needsUpdate = true; for (const [u, q] of shots) if (u !== big && !u.includes('_s.')) { shots.delete(u); q.then(x => { if (B.material.map !== x) x.dispose(); }).catch(() => {}); } wake(600); for (const [k] of s.to) shot(url(k, '_s')).catch(() => {}); }).catch(() => {});
  }
  function leave() { R.on = false; R.seq++; R.id = null; A.material.map = B.material.map = null; B.visible = false; document.body.classList.remove('room'); $('back').hidden = $('room').hidden = true; $('tour').hidden = false; controls.enabled = true; el.style.cursor = ''; frame(); wake(1500); }

  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), pick = e => { ray.setFromCamera(v2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), pCam); const h = ray.intersectObjects(rings.children, true)[0]; return h ? h.object.parent : null; };
  el.addEventListener('pointerdown', e => { wake(); if (!R.on) return; e.stopImmediatePropagation(); el.setPointerCapture(e.pointerId); R.pts.set(e.pointerId, [e.clientX, e.clientY]); R.vy = R.vp = 0; R.drag = { moved: 0 }; }, true);
  el.addEventListener('pointermove', e => { wake(); if (!R.on) return; e.stopImmediatePropagation(); const o = R.pts.get(e.pointerId);
    if (!o) { R.hot = pick(e); el.style.cursor = R.hot ? 'pointer' : 'grab'; return; }
    const dx = e.clientX - o[0], dy = e.clientY - o[1]; R.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (R.pts.size === 2) { const [a, b] = [...R.pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (R.pinch) R.fov = Math.max(35, Math.min(95, R.fov * R.pinch / d)); R.pinch = d; R.drag.moved = 99; return; }
    const k = pCam.fov * Math.PI / 180 / innerHeight; R.vy = dx * k; R.vp = dy * k; R.yaw += R.vy; R.pitch += R.vp; if (R.drag) R.drag.moved += Math.abs(dx) + Math.abs(dy); }, true);
  const up = e => { if (!R.pts.delete(e.pointerId) || !R.on) return; e.stopImmediatePropagation(); R.pinch = 0; if (R.pts.size) return; const d = R.drag; R.drag = null; if (d && d.moved < 7 && e.type === 'pointerup') { const h = pick(e); if (h) go(h.userData.id, false); } };
  el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true);
  el.addEventListener('wheel', e => { wake(); if (!R.on) return; e.preventDefault(); e.stopImmediatePropagation(); R.fov = Math.max(35, Math.min(95, R.fov + e.deltaY * 0.03)); }, { capture: true, passive: false });
  const keys = {}, kd = e => { if (e.target.closest && e.target.closest('select,input')) return; keys[e.code] = true; wake(); if (e.code === 'Escape' && R.on) leave(); }, ku = e => { keys[e.code] = false; }; addEventListener('keydown', kd); addEventListener('keyup', ku);

  /* ---- names above the rooms ---- */
  const pins = []; for (const [id, s] of Object.entries(S)) { if (s.pin) { const b = document.createElement('button'); b.textContent = s.n; b.onclick = () => go(id); $('pins').appendChild(b); pins.push([b, new THREE.Vector3(s.pin[0], 1.2, s.pin[1])]); } $('room').add(new Option(s.n, id)); }
  $('room').onchange = e => { go(e.target.value); e.target.blur(); }; $('tour').onclick = () => go('salon'); $('back').onclick = leave;
  $('day').onclick = () => { light('day'); if (R.on) go(R.id, false); }; $('night').onclick = () => { light('night'); if (R.on) go(R.id, false); };
  const size = () => { frame(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); wake(); }; addEventListener('resize', size);

  let dead = false, last = performance.now(); const q = new THREE.Vector3();
  camera.position.copy(home()); frame(); controls.update(); try { await renderer.compileAsync(scene, camera); } catch (e) {} wake(2500);
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (R.on) {
      const k = (a, b) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0), ky = k('ArrowLeft', 'ArrowRight'), kp = k('ArrowUp', 'ArrowDown');
      if (!R.fade && !R.drag && !ky && !kp && Math.abs(R.vy) + Math.abs(R.vp) < 0.0002 && now > awake) return;
      if (!R.drag) { R.yaw += R.vy; R.pitch += R.vp; R.vy *= 0.92; R.vp *= 0.92; }
      R.yaw += ky * 1.4 * dt; R.pitch = Math.max(-1.25, Math.min(1.2, R.pitch + kp * 0.9 * dt)); let z = 0;
      if (R.fade) { const f = Math.min(1, Math.max(0, (now - R.fade) / 550)); B.material.opacity = 1 - f * f * (3 - 2 * f); z = (1 - f) * 3; if (f >= 1) { R.fade = 0; B.visible = false; B.material.map = null; } }
      pCam.fov = R.fov + z; pCam.rotation.set(R.pitch, R.yaw, 0); pCam.updateProjectionMatrix(); for (const g of rings.children) g.children[0].material.opacity = g === R.hot ? 0.75 : 0.35;
      renderer.render(pScene, pCam); return;
    }
    if (fly) { fly.t = Math.min(1, fly.t + dt * 1.1); camera.position.lerpVectors(fly.a, fly.b, 1 - Math.pow(1 - fly.t, 3)); wake(200); if (fly.t >= 1) { fly = null; controls.enabled = true; } }
    controls.update(); if (now > awake) return;
    if (SMALL) renderer.render(scene, camera); else composer.render();
    if (!intro) for (const [b, p] of pins) { q.copy(p).project(camera); b.style.transform = `translate(${((q.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - q.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -50%)`; }
  });
  controls.addEventListener('change', () => wake(700));

  return {
    enter() { intro = false; frame(); fly = { t: 0, a: camera.position.clone().multiplyScalar(1.12), b: home() }; wake(2500); },
    dispose() {
      dead = true; renderer.setAnimationLoop(null); removeEventListener('resize', size); removeEventListener('keydown', kd); removeEventListener('keyup', ku); controls.dispose();
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const p of shots.values()) p.then(t => t.dispose()).catch(() => {}); shots.clear();
      renderer.dispose(); renderer.forceContextLoss(); el.remove(); $('pins').replaceChildren();
    }
  };
}
