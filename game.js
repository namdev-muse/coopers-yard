// The Cooper's Yard v1.0.0 — 3D barrel-making puzzle (Three.js
// 0.160.0 via jsdelivr importmap). The sim lives in physics.js;
// this file is scene, UI, sound and input only.
import * as THREE from 'three';
import {
  VERSION, LEVELS, levelByN, createState, applyAction, hoopCheck,
  effectiveBow,
} from './physics.js?v=1.0.0';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';

// ---------- save / settings ----------
const save = JSON.parse(localStorage.getItem('coopers-yard-save') || '{"ranks":{},"unlocked":1}');
const settings = JSON.parse(localStorage.getItem('coopers-yard-settings') ||
  '{"sound":true,"volume":80,"reduceShake":false,"reduceFlash":false}');
function persist() {
  localStorage.setItem('coopers-yard-save', JSON.stringify(save));
  localStorage.setItem('coopers-yard-settings', JSON.stringify(settings));
}

// ---------- audio (Web Audio, no assets) ----------
let audioCtx = null;
let masterGain = null;
function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  masterGain.gain.value = settings.sound ? settings.volume / 100 : 0;
}
function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
  if (!settings.sound) return;
  ensureAudio();
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(masterGain);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, filterFreq, gain = 0.2, type = 'lowpass', delay = 0) {
  if (!settings.sound) return;
  ensureAudio();
  const t0 = audioCtx.currentTime + delay;
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = type; filter.frequency.value = filterFreq;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(masterGain);
  src.start(t0);
}
const sfx = {
  tick: () => tone(660, 0.05, 'triangle', 0.05),
  place: () => { tone(120, 0.16, 'sine', 0.5, 62); noiseBurst(0.09, 900, 0.25); },
  discard: () => { noiseBurst(0.14, 1600, 0.2); tone(210, 0.1, 'triangle', 0.12, 140, 0.05); },
  pull: () => { noiseBurst(0.22, 700, 0.18, 'bandpass'); tone(90, 0.18, 'sine', 0.3, 60, 0.08); },
  steam: () => noiseBurst(0.55, 3800, 0.16, 'highpass'),
  deny: () => { tone(140, 0.12, 'square', 0.06); tone(118, 0.14, 'square', 0.06, null, 0.09); },
  hoop: () => {
    [523, 784, 1046, 1568].forEach((f, i) => tone(f, 0.7, 'triangle', 0.14 / (i + 1)));
    noiseBurst(0.08, 5200, 0.12, 'highpass');
  },
  win: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.13)),
  lost: () => { tone(220, 0.5, 'triangle', 0.16, 165); tone(165, 0.7, 'triangle', 0.14, 110, 0.3); },
};

// ---------- renderer / scene ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9a877, 22, 55);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const CAM_BASE = new THREE.Vector3(0.55, 5.6, 10.6);
const CAM_LOOK = new THREE.Vector3(0.55, 1.85, 0);

const hemi = new THREE.HemisphereLight(0xcfe0ee, 0x9a7a54, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc98a, 2.9);
sun.position.set(9, 10, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -6;
sun.shadow.camera.far = 40;
sun.shadow.bias = -0.0004;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x9db8d6, 0.5);
fill.position.set(-8, 5, 7);
scene.add(fill);
// Warm rim from behind the shed roofline so stave edges and hoop
// iron separate from the plank wall at every hour of the arc.
const rim = new THREE.DirectionalLight(0xffb36b, 0.85);
rim.position.set(-4, 8, -9);
scene.add(rim);
const lantern = new THREE.PointLight(0xffa050, 12, 12, 2);
lantern.position.set(-3.4, 3.6, -3.4);
scene.add(lantern);

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  showBanner('The yard flickers — restoring…');
});
canvas.addEventListener('webglcontextrestored', () => hideBanner());

// ---------- procedural textures ----------
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
// Deterministic pseudo-random for dressing (never the sim).
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}
function woodTexture(base, streak, lean) {
  return canvasTexture(192, 384, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rand = seeded(base.length * 977 + lean * 131);
    // Long grain: many fine leaning streaks, light and dark.
    for (let i = 0; i < 110; i++) {
      const x = rand() * w;
      g.strokeStyle = rand() > 0.72 ? '#e8c491' : streak;
      g.globalAlpha = 0.07 + rand() * 0.26;
      g.lineWidth = 0.6 + rand() * 2.2;
      g.beginPath();
      g.moveTo(x, -6);
      g.bezierCurveTo(x + lean * 10, h * 0.33, x - lean * 7, h * 0.66, x + lean * 12, h + 6);
      g.stroke();
    }
    // Pore flecks along the grain.
    g.fillStyle = streak;
    for (let i = 0; i < 260; i++) {
      g.globalAlpha = 0.08 + rand() * 0.2;
      g.fillRect(rand() * w, rand() * h, 1.4, 3 + rand() * 7);
    }
    // Knots with growth rings.
    for (let i = 0; i < 3; i++) {
      const x = 26 + rand() * (w - 52), y = 40 + rand() * (h - 80);
      for (let r = 3; r > 0; r--) {
        g.globalAlpha = 0.16 + (3 - r) * 0.14;
        g.strokeStyle = streak; g.lineWidth = 1.7;
        g.beginPath();
        g.ellipse(x, y, (4 + rand() * 3) * r, (7 + rand() * 4) * r, lean * 0.2, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 0.55;
      g.fillStyle = streak;
      g.beginPath(); g.ellipse(x, y, 2.6, 4.2, lean * 0.2, 0, Math.PI * 2); g.fill();
    }
    // Edge shading so each stave reads as its own board.
    const edge = g.createLinearGradient(0, 0, w, 0);
    edge.addColorStop(0, 'rgba(46,26,8,0.42)');
    edge.addColorStop(0.14, 'rgba(46,26,8,0)');
    edge.addColorStop(0.86, 'rgba(46,26,8,0)');
    edge.addColorStop(1, 'rgba(46,26,8,0.42)');
    g.globalAlpha = 1;
    g.fillStyle = edge; g.fillRect(0, 0, w, h);
  });
}
const groundTex = canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#7d6244'; g.fillRect(0, 0, w, h);
  const rand = seeded(4242);
  // Broad worn patches first, then fine grit — never leopard spots.
  for (let i = 0; i < 90; i++) {
    g.fillStyle = ['#71603f', '#8a6f4c', '#665334', '#93795a'][Math.floor(rand() * 4)];
    g.globalAlpha = 0.10 + rand() * 0.16;
    g.beginPath();
    g.ellipse(rand() * w, rand() * h, 26 + rand() * 70, 14 + rand() * 34, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = ['#6b543a', '#93795a', '#5d4830', '#a08660'][Math.floor(rand() * 4)];
    g.globalAlpha = 0.14 + rand() * 0.34;
    g.beginPath();
    g.ellipse(rand() * w, rand() * h, 0.8 + rand() * 3.2, 0.6 + rand() * 1.8, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Straw flecks trodden into the yard dirt.
  g.strokeStyle = '#c9a86a';
  for (let i = 0; i < 240; i++) {
    g.globalAlpha = 0.10 + rand() * 0.26;
    g.lineWidth = 1;
    const x = rand() * w, y = rand() * h, a = rand() * Math.PI;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * (5 + rand() * 9), y + Math.sin(a) * (5 + rand() * 9));
    g.stroke();
  }
  g.globalAlpha = 1;
});
groundTex.repeat.set(9, 9);
const plankTex = canvasTexture(512, 256, (g, w, h) => {
  g.fillStyle = '#6d543a'; g.fillRect(0, 0, w, h);
  const rand = seeded(777);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = (r * h) / rows;
    // Weathered boards: grey-brown range, each board its own tone,
    // with butt joints so the wall is built, not striped.
    g.fillStyle = ['#7c6244', '#6e563c', '#86704e', '#75603f'][r % 4];
    g.fillRect(0, y, w, h / rows - 3);
    const joint = rand() * w;
    g.fillStyle = 'rgba(40,26,12,0.55)';
    g.fillRect(joint, y, 2.5, h / rows - 3);
    for (let i = 0; i < 80; i++) {
      g.strokeStyle = rand() > 0.8 ? '#a68a5f' : '#4e3822';
      g.globalAlpha = 0.07 + rand() * 0.2;
      g.lineWidth = 0.8 + rand() * 1.5;
      const yy = y + rand() * (h / rows - 6);
      g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy + (rand() - 0.5) * 5); g.stroke();
    }
    // Nail heads near the joints.
    g.globalAlpha = 0.8;
    g.fillStyle = '#2e2a26';
    for (const nx of [joint - 14, joint + 16, (joint + w / 2) % w]) {
      g.beginPath(); g.arc(nx, y + h / rows / 2, 2.2, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#382818';
    g.fillRect(0, y + h / rows - 3, w, 3);
    g.fillStyle = 'rgba(232,196,145,0.20)';
    g.fillRect(0, y, w, 1.6);
  }
});
plankTex.repeat.set(3, 1.6);
// Brick for the steam-box plinth + firebox.
const brickTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#5d4a3a'; g.fillRect(0, 0, w, h);
  const rand = seeded(31337);
  const bh = 32, bw = 84;
  for (let row = 0; row < h / bh; row++) {
    const off = row % 2 ? -bw / 2 : 0;
    for (let x = off; x < w; x += bw) {
      g.fillStyle = ['#8a5138', '#7c4630', '#955c3e', '#6e3f2c'][Math.floor(rand() * 4)];
      g.fillRect(x + 3, row * bh + 3, bw - 6, bh - 6);
      g.fillStyle = 'rgba(255,220,180,0.13)';
      g.fillRect(x + 3, row * bh + 3, bw - 6, 3);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = rand() > 0.5 ? 'rgba(40,20,10,0.25)' : 'rgba(255,214,170,0.16)';
        g.fillRect(x + 5 + rand() * (bw - 10), row * bh + 5 + rand() * (bh - 10), 2.4, 1.8);
      }
    }
  }
});
brickTex.repeat.set(1.6, 1.2);
// Shingles for the shed roof.
const shingleTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#46351f'; g.fillRect(0, 0, w, h);
  const rand = seeded(60606);
  const sh = 42, sw = 52;
  for (let row = 0; row < h / sh + 1; row++) {
    const off = row % 2 ? -sw / 2 : 0;
    for (let x = off; x < w; x += sw) {
      g.fillStyle = ['#5d4830', '#52402a', '#685236', '#4a3823'][Math.floor(rand() * 4)];
      g.fillRect(x + 2, row * sh, sw - 4, sh + 8);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(x + 2, row * sh + sh + 3, sw - 4, 5);
      for (let i = 0; i < 12; i++) {
        g.strokeStyle = 'rgba(30,20,8,0.35)';
        g.lineWidth = 1;
        const xx = x + 5 + rand() * (sw - 10);
        g.beginPath(); g.moveTo(xx, row * sh + 3); g.lineTo(xx + (rand() - 0.5) * 4, row * sh + sh); g.stroke();
      }
    }
  }
});
shingleTex.repeat.set(7, 1.4);
// Chalkboard: slate green with chalk smudges and a ghost of old
// order tallies.
const chalkTex = canvasTexture(256, 320, (g, w, h) => {
  g.fillStyle = '#2c3e36'; g.fillRect(0, 0, w, h);
  const rand = seeded(1212);
  for (let i = 0; i < 46; i++) {
    g.fillStyle = 'rgba(243,234,214,0.05)';
    g.beginPath();
    g.ellipse(rand() * w, rand() * h, 18 + rand() * 52, 6 + rand() * 16, rand() * 0.8 - 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(243,234,214,0.5)';
  g.lineWidth = 2.4;
  for (let row = 0; row < 4; row++) {
    const y = 52 + row * 62;
    for (let t = 0; t < 4 + row; t++) {
      const x = 34 + t * 17;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 30); g.stroke();
    }
    g.beginPath(); g.moveTo(30, y + 28); g.lineTo(30 + (4 + row) * 17, y - 2); g.stroke();
    g.beginPath(); g.arc(196, y + 15, 15, 0, Math.PI * 2); g.stroke();
  }
});
chalkTex.wrapS = chalkTex.wrapT = THREE.ClampToEdgeWrapping;
// Lit window panes: warm gradient, a hanging lamp silhouette and
// shelf jars read through the glass.
const windowTex = canvasTexture(192, 256, (g, w, h) => {
  const grad = g.createRadialGradient(w * 0.5, h * 0.42, 12, w * 0.5, h * 0.5, w * 0.95);
  grad.addColorStop(0, '#ffe3ae');
  grad.addColorStop(0.55, '#f5b96a');
  grad.addColorStop(1, '#c47a34');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(90,48,16,0.75)';
  g.fillRect(w * 0.485, 0, 5, h * 0.3);
  g.beginPath(); g.moveTo(w * 0.36, h * 0.42); g.lineTo(w * 0.64, h * 0.42);
  g.lineTo(w * 0.56, h * 0.29); g.lineTo(w * 0.44, h * 0.29); g.closePath(); g.fill();
  g.fillRect(0, h * 0.8, w, 7);
  for (const [jx, jw, jh] of [[0.12, 0.16, 0.2], [0.36, 0.13, 0.15], [0.62, 0.18, 0.24], [0.84, 0.12, 0.14]]) {
    g.fillRect(w * jx, h * 0.8 - h * jh, w * jw, h * jh);
    g.fillRect(w * jx + w * jw * 0.25, h * 0.8 - h * jh - 9, w * jw * 0.5, 9);
  }
});
windowTex.wrapS = windowTex.wrapT = THREE.ClampToEdgeWrapping;

// ---------- materials ----------
const MAT = {
  oakL: new THREE.MeshStandardMaterial({ map: woodTexture('#b07c44', '#7a5226', -1), roughness: 0.82 }),
  oakR: new THREE.MeshStandardMaterial({ map: woodTexture('#a8743c', '#6e4820', 1), roughness: 0.82 }),
  oakInner: new THREE.MeshStandardMaterial({ map: woodTexture('#8a5f30', '#5e3f1c', 0), roughness: 0.92 }),
  oakEdge: new THREE.MeshStandardMaterial({ color: 0x9a6c38, roughness: 0.9 }),
  endGrain: new THREE.MeshStandardMaterial({ map: woodTexture('#c99a5e', '#9a6c38', 0), roughness: 0.95 }),
  darkWood: new THREE.MeshStandardMaterial({ map: woodTexture('#6e4a26', '#452c12', 0), roughness: 0.9 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.42, metalness: 0.88 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.32, metalness: 0.9 }),
  // Ghost staves are chalk guides, not glass: a whisper of fill
  // under a dashed chalk outline of the commissioned bow.
  ghost: new THREE.MeshBasicMaterial({ color: 0xf3ead6, transparent: true, opacity: 0.045, depthWrite: false }),
  ghostEdge: new THREE.LineDashedMaterial({
    color: 0xf3ead6, transparent: true, opacity: 0.55, dashSize: 0.09, gapSize: 0.06,
  }),
  ground: new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }),
  shed: new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.95 }),
  roof: new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 1 }),
  brick: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.98 }),
  chalkboard: new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.95 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xb08d5a, roughness: 1 }),
  clay: new THREE.MeshStandardMaterial({ color: 0x9a5c40, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x44583a, roughness: 1 }),
  hill: new THREE.MeshStandardMaterial({ color: 0x51604e, roughness: 1 }),
  shaving: new THREE.MeshStandardMaterial({ color: 0xd9b87c, roughness: 0.9, side: THREE.DoubleSide }),
};
function staveMaterials(stave, steamedTint) {
  const outer = (stave.grain === 'L' ? MAT.oakL : MAT.oakR).clone();
  if (steamedTint) { outer.emissive = new THREE.Color(0x4a2c10); }
  return [MAT.oakEdge, MAT.oakEdge, MAT.endGrain, MAT.endGrain, outer, MAT.oakInner];
}

// ---------- stave geometry ----------
const BARREL = { x: 0.55, baseY: 1.18, h: 2.5, r: 1.02 };
const SLOT_ANGLES = [-150, -90, -30, 30, 90, 150].map((d) => (d * Math.PI) / 180);
const BELLY = [0, 0.05, 0.15, 0.27];
const STAVE_WIDTHS = [0, 0.8, 1.0, 1.22];
const geoCache = new Map();
function staveGeometry(bow, width) {
  const key = bow + '/' + width;
  if (geoCache.has(key)) return geoCache.get(key);
  const geo = new THREE.BoxGeometry(STAVE_WIDTHS[width], BARREL.h, 0.09, 4, 18, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = y / BARREL.h + 0.5;
    const belly = BELLY[bow] * Math.pow(Math.sin(Math.PI * t), 1.15);
    const r = BARREL.r + belly + z;
    const theta = x / BARREL.r;
    pos.setXYZ(i, Math.sin(theta) * r, y, Math.cos(theta) * r);
  }
  geo.computeVertexNormals();
  geoCache.set(key, geo);
  return geo;
}
function makeStaveMesh(stave) {
  const mesh = new THREE.Mesh(
    staveGeometry(stave.bow, stave.width), staveMaterials(stave, stave.steamed));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- yard dressing ----------
const skyGeo = new THREE.SphereGeometry(60, 24, 12);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color(0x3d5a73) },
    bottom: { value: new THREE.Color(0xf2b879) },
  },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP;' +
    'void main(){ float t = clamp(normalize(vP).y * 1.6 + 0.25, 0.0, 1.0);' +
    ' gl_FragColor = vec4(mix(bottom, top, pow(t, 0.75)), 1.0); }',
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

const ground = new THREE.Mesh(new THREE.CircleGeometry(48, 40), MAT.ground);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function box(w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  return m;
}
// Timber shed backdrop: plank wall, posts, roof beams, window.
box(38, 6.4, 0.3, MAT.shed, 0, 3.2, -5.4);
for (const px of [-12, -8, -4, 0, 4, 8, 12]) box(0.42, 6.4, 0.42, MAT.darkWood, px, 3.2, -5.1);
box(38, 0.5, 0.5, MAT.darkWood, 0, 6.15, -5.05);
const roof = box(38, 0.18, 4.6, MAT.roof, 0, 7.15, -3.6);
roof.rotation.x = 0.32;
for (const px of [-7, -3.5, 0, 3.5, 7]) {
  const beam = box(0.3, 0.3, 4.4, MAT.darkWood, px, 6.7, -3.7);
  beam.rotation.x = 0.32;
}
const windowGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.5, 1.9),
  new THREE.MeshBasicMaterial({ map: windowTex }));
windowGlow.position.set(-3.4, 3.9, -5.22);
scene.add(windowGlow);
box(1.74, 0.14, 0.12, MAT.darkWood, -3.4, 4.92, -5.16);
box(1.9, 0.13, 0.34, MAT.darkWood, -3.4, 2.88, -5.08); // sill
box(0.12, 2.1, 0.1, MAT.darkWood, -3.4, 3.9, -5.18);
box(1.56, 0.09, 0.08, MAT.darkWood, -3.4, 3.9, -5.18);
box(0.13, 2.1, 0.12, MAT.darkWood, -4.2, 3.9, -5.16);
box(0.13, 2.1, 0.12, MAT.darkWood, -2.6, 3.9, -5.16);
// Clay pots on the sill.
for (const [px, ps] of [[-3.95, 1], [-2.85, 0.72]]) {
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * ps, 0.09 * ps, 0.26 * ps, 12), MAT.clay);
  pot.position.set(px, 3.08, -5.05);
  pot.castShadow = true;
  scene.add(pot);
  const herb = new THREE.Mesh(new THREE.SphereGeometry(0.15 * ps, 10, 8), MAT.leaf);
  herb.position.set(px, 3.28, -5.05);
  herb.scale.y = 0.75;
  scene.add(herb);
}
// Distant hills + tree line above the roofline (fills the portrait
// sky band with a horizon, not blank gradient).
for (const [hx, hr, hh] of [[-17, 15, 6.5], [2, 19, 8], [19, 14, 5.5]]) {
  const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 24), MAT.hill);
  hill.position.set(hx, hh / 2 - 0.4, -24);
  scene.add(hill);
}
{
  const rand = seeded(8080);
  for (let i = 0; i < 16; i++) {
    const tx = -19 + i * 2.5 + (rand() - 0.5) * 1.4;
    const th = 2.6 + rand() * 2.2;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.1, 7), MAT.darkWood);
    trunk.position.set(tx, 0.55, -11.5 - rand() * 2.5);
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), MAT.leaf);
    crown.position.set(tx, 1.1 + th / 2, trunk.position.z);
    crown.scale.set(0.95 + rand() * 0.5, th / 2, 0.9);
    scene.add(crown);
  }
}
// Spare hoops hanging on the shed wall + a rope coil: the wall
// works for a living, it is not a backdrop flat.
for (const [hx, hy, hr, hm] of [[5.9, 4.35, 0.62, MAT.iron], [7.15, 4.1, 0.5, MAT.brass], [6.55, 3.05, 0.44, MAT.iron]]) {
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.035, 8, 36), hm);
  hoop.position.set(hx, hy, -5.14);
  hoop.castShadow = true;
  scene.add(hoop);
  box(0.09, 0.09, 0.22, MAT.darkWood, hx, hy + hr, -5.18);
}
for (let i = 0; i < 3; i++) {
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.34 - i * 0.015, 0.055, 8, 28), MAT.rope);
  coil.position.set(-6.9, 3.6, -5.12 + i * 0.07);
  scene.add(coil);
}
// Shelf with jugs and a lantern, right of the window.
box(2.3, 0.1, 0.42, MAT.darkWood, -0.9, 3.32, -5.05);
box(0.1, 0.5, 0.36, MAT.darkWood, -1.9, 3.05, -5.08);
box(0.1, 0.5, 0.36, MAT.darkWood, 0.1, 3.05, -5.08);
for (const [jx, js, jm] of [[-1.65, 1, MAT.clay], [-1.2, 0.75, MAT.brass], [-0.35, 0.9, MAT.clay]]) {
  const jug = new THREE.Mesh(new THREE.SphereGeometry(0.21 * js, 14, 10), jm);
  jug.position.set(jx, 3.55, -5.05);
  jug.scale.y = 1.18;
  jug.castShadow = true;
  scene.add(jug);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * js, 0.1 * js, 0.16, 10), jm);
  neck.position.set(jx, 3.82, -5.05);
  scene.add(neck);
}
// Ladder leaning to the roof, left of the former.
{
  const ladder = new THREE.Group();
  for (const lx of [-0.26, 0.26]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 5.6, 0.06), MAT.darkWood);
    rail.position.set(lx, 2.8, 0);
    rail.castShadow = true;
    ladder.add(rail);
  }
  for (let i = 0; i < 9; i++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 8), MAT.oakEdge);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, 0.5 + i * 0.58, 0);
    ladder.add(rung);
  }
  ladder.position.set(-8.3, 0, -4.35);
  ladder.rotation.x = -0.16;
  scene.add(ladder);
}
// Hanging tools on the shed wall (saw + adze silhouettes).
const saw = box(1.5, 0.34, 0.05, MAT.iron, 3.1, 4.1, -5.18);
saw.rotation.z = -0.18;
box(0.34, 0.5, 0.09, MAT.darkWood, 2.25, 4.32, -5.18);
const adze = box(0.16, 1.3, 0.16, MAT.darkWood, 4.6, 3.9, -5.18);
adze.rotation.z = 0.25;
box(0.62, 0.2, 0.08, MAT.iron, 4.42, 4.5, -5.18);
// Chalk order board leaning by the shed.
const leanBoard = box(1.9, 2.5, 0.09, MAT.chalkboard, -5.6, 1.35, -4.2, 0.35);
leanBoard.rotation.x = -0.14;
box(2.05, 0.14, 0.12, MAT.darkWood, -5.6, 2.62, -4.35, 0.35);

// Bench under the former.
box(4.4, 0.22, 3.0, MAT.darkWood, BARREL.x, 0.98, 0);
for (const [lx, lz] of [[-1.9, -1.25], [1.9, -1.25], [-1.9, 1.25], [1.9, 1.25]]) {
  box(0.3, 0.9, 0.3, MAT.darkWood, BARREL.x + lx, 0.45, lz);
}
box(4.0, 0.14, 0.24, MAT.darkWood, BARREL.x, 0.32, 1.25);
// Bench-top tools: mallet, drawknife, a chalk stub — the former
// is a workplace, not a plinth.
{
  const malletHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 14), MAT.darkWood);
  malletHead.rotation.z = Math.PI / 2;
  malletHead.rotation.y = 0.5;
  malletHead.position.set(BARREL.x - 1.72, 1.23, 1.02);
  malletHead.castShadow = true;
  scene.add(malletHead);
  const malletGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 10), MAT.oakEdge);
  malletGrip.rotation.z = Math.PI / 2 - 0.5;
  malletGrip.position.set(BARREL.x - 1.38, 1.16, 1.22);
  malletGrip.castShadow = true;
  scene.add(malletGrip);
  const blade = box(0.66, 0.035, 0.13, MAT.iron, BARREL.x + 1.78, 1.12, 0.95, -0.4);
  blade.castShadow = true;
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10), MAT.darkWood);
    grip.position.set(BARREL.x + 1.78 + s * 0.36, 1.16, 0.95 - s * 0.15);
    grip.rotation.x = 0.5;
    scene.add(grip);
  }
  const chalk = box(0.2, 0.045, 0.045,
    new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 1 }),
    BARREL.x - 1.15, 1.12, 1.3, 0.7);
  chalk.castShadow = false;
  // A spare hoop leaning on the bench leg.
  const leanHoop = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.04, 8, 40), MAT.iron);
  leanHoop.position.set(BARREL.x - 2.45, 0.8, 1.15);
  leanHoop.rotation.set(0.22, 0.5, 0);
  leanHoop.castShadow = true;
  scene.add(leanHoop);
  // Crate of stave offcuts + water bucket, foreground left/right.
  const crate = box(1.05, 0.62, 0.8, MAT.shed, -3.35, 0.31, 2.35, 0.3);
  crate.castShadow = true;
  for (let i = 0; i < 4; i++) {
    const off = box(0.16, 1.05, 0.05, MAT.oakEdge, -3.55 + i * 0.17, 0.95, 2.3 - i * 0.04, 0.3);
    off.rotation.z = -0.14 + i * 0.07;
  }
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.27, 0.52, 16, 1, true),
    new THREE.MeshStandardMaterial({ map: woodTexture('#7a5636', '#4e3418', 0), roughness: 0.9, side: THREE.DoubleSide }));
  bucket.position.set(3.15, 0.26, 3.15);
  bucket.castShadow = true;
  scene.add(bucket);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.31, 16),
    new THREE.MeshStandardMaterial({ color: 0x39586b, roughness: 0.15, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(3.15, 0.47, 3.15);
  scene.add(water);
  const bucketHoop = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.02, 6, 28), MAT.iron);
  bucketHoop.rotation.x = Math.PI / 2;
  bucketHoop.position.set(3.15, 0.44, 3.15);
  scene.add(bucketHoop);
}

// Finished barrels (authored: staves + hoops + head).
function finishedBarrel(x, z, ry, scale = 1) {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const stave = makeStaveMesh({ bow: 2, width: 2, grain: i % 2 ? 'R' : 'L' });
    stave.rotation.y = (i * Math.PI) / 4;
    stave.scale.set(0.82, 1, 0.82);
    g.add(stave);
  }
  for (const hy of [-0.95, 0, 0.95]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(BARREL.r * 0.82 + (hy === 0 ? 0.15 : 0.05), 0.045, 8, 40), MAT.iron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    hoop.castShadow = true;
    g.add(hoop);
  }
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.07, 24), MAT.endGrain);
  head.position.y = BARREL.h / 2 - 0.04;
  g.add(head);
  g.position.set(x, (BARREL.h / 2) * scale, z);
  g.rotation.y = ry;
  g.scale.setScalar(scale);
  return g;
}
// The finished stack grows with the orders on the board: two
// barrels stand in the yard from the start, and every ranked
// order adds one more (progression visible in the world).
const finishedGroup = new THREE.Group();
scene.add(finishedGroup);
const FINISHED_SPOTS = [
  [-4.7, -3.1, 0.4, 1], [-3.5, -3.5, 1.2, 0.86],
  [8.1, -3.4, 0.9, 1], [7.6, -2.1, 0.2, 0.78],
  [-5.9, -2.5, 0.9, 0.82], [-4.1, -2.3, 0.1, 0.74],
  [8.8, -2.5, 0.5, 0.84], [-3.0, -4.0, 0.7, 0.92],
  [-6.6, -3.6, 0.2, 0.95], [9.2, -3.9, 1.1, 0.9],
  [-5.2, -4.1, 0.6, 0.8], [8.5, -4.4, 0.3, 0.8],
];
let finishedCount = 0;
function rebuildFinishedStack() {
  while (finishedGroup.children.length) {
    finishedGroup.remove(finishedGroup.children[0]);
  }
  const ranked = Object.keys(save.ranks).length;
  finishedCount = Math.min(FINISHED_SPOTS.length, 2 + ranked);
  for (let i = 0; i < finishedCount; i++) {
    const [x, z, ry, scale] = FINISHED_SPOTS[i];
    finishedGroup.add(finishedBarrel(x, z, ry, scale));
  }
}
rebuildFinishedStack();

// Steam box with chimney (right, behind the rack): a brick
// firebox plinth under an oak steaming chest, arched mouth with
// logs and living flame — not a lit rectangle.
const STEAM_BOX = new THREE.Vector3(5.85, 0, -2.35);
const steamGroup = new THREE.Group();
steamGroup.position.copy(STEAM_BOX);
steamGroup.rotation.y = -0.3;
scene.add(steamGroup);
function steamPart(mesh, x, y, z) {
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  steamGroup.add(mesh);
  return mesh;
}
steamPart(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 1.25), MAT.brick), 0, 0.48, 0);
steamPart(new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 1.15), MAT.darkWood), 0, 1.48, 0);
steamPart(new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.15, 1.32), MAT.oakEdge), 0, 2.08, 0);
// Iron bands + riveted door on the chest.
for (const by of [1.12, 1.85]) {
  steamPart(new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.09, 1.19), MAT.iron), 0, by, 0);
}
steamPart(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.8, 0.05), MAT.iron), -0.38, 1.48, 0.6);
const doorRing = steamPart(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 20), MAT.brass),
  -0.38, 1.42, 0.66);
doorRing.rotation.x = 0.25;
const chimney = steamPart(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 1.45, 12), MAT.iron),
  0.48, 2.8, -0.22);
steamPart(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.16, 12), MAT.iron), 0.48, 3.56, -0.22);
// Arched firebox mouth: black arch, ember bed, crossed logs,
// three flame tongues animated in the loop.
const archShape = new THREE.Shape();
archShape.moveTo(-0.34, 0);
archShape.lineTo(-0.34, 0.34);
archShape.absarc(0, 0.34, 0.34, Math.PI, 0, true);
archShape.lineTo(0.34, 0);
archShape.closePath();
const fireMouth = new THREE.Mesh(new THREE.ShapeGeometry(archShape),
  new THREE.MeshBasicMaterial({ color: 0x180b04 }));
fireMouth.position.set(0.28, 0.14, 0.635);
steamGroup.add(fireMouth);
const emberTex = canvasTexture(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(w / 2, h * 0.92, 6, w / 2, h * 0.85, w * 0.62);
  grad.addColorStop(0, 'rgba(255,214,140,1)');
  grad.addColorStop(0.45, 'rgba(240,120,40,0.85)');
  grad.addColorStop(1, 'rgba(120,40,8,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
});
emberTex.wrapS = emberTex.wrapT = THREE.ClampToEdgeWrapping;
const emberGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66),
  new THREE.MeshBasicMaterial({ map: emberTex, transparent: true, depthWrite: false }));
emberGlow.position.set(0.28, 0.46, 0.645);
steamGroup.add(emberGlow);
for (const [lx, lrz] of [[0.14, 0.5], [0.42, -0.45], [0.28, 0.08]]) {
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.52, 9), MAT.darkWood);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = lrz;
  log.position.set(lx, 0.22, 0.66);
  steamGroup.add(log);
}
const flames = [];
for (const [fx, fs, fc] of [[0.16, 1.05, 0xf07b28], [0.3, 1.45, 0xffa63e], [0.43, 0.9, 0xf07b28]]) {
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11 * fs, 0.52 * fs, 10),
    new THREE.MeshBasicMaterial({
      color: fc, transparent: true, opacity: 0.82,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  flame.position.set(fx, 0.48, 0.67);
  flame.userData.baseY = 0.48;
  flame.userData.phase = fx * 17;
  steamGroup.add(flame);
  flames.push(flame);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.055 * fs, 0.3 * fs, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffe3ae, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  core.position.set(fx, 0.42, 0.68);
  core.userData.baseY = 0.42;
  core.userData.phase = fx * 23;
  steamGroup.add(core);
  flames.push(core);
}
const fireLight = new THREE.PointLight(0xff8a3c, 3.5, 6.5, 2);
fireLight.position.set(STEAM_BOX.x - 0.2, 0.9, STEAM_BOX.z + 1.1);
scene.add(fireLight);

// Stave rack (right-front): frame the queue leans against.
const RACK = { x: 4.25, z: 0.35, ry: -0.42 };
const rackGroup = new THREE.Group();
rackGroup.position.set(RACK.x, 0, RACK.z);
rackGroup.rotation.y = RACK.ry;
scene.add(rackGroup);
for (const px of [-1.15, 1.15]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), MAT.darkWood);
  post.position.set(px, 1.25, -0.42);
  post.castShadow = true;
  rackGroup.add(post);
}
const rackBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.16), MAT.darkWood);
rackBar.position.set(0, 2.28, -0.42);
rackBar.castShadow = true;
rackGroup.add(rackBar);
const rackFoot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.5), MAT.darkWood);
rackFoot.position.set(0, 0.07, 0.1);
rackGroup.add(rackFoot);
const rackRail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.11, 0.11), MAT.darkWood);
rackRail.position.set(0, 0.62, -0.3);
rackGroup.add(rackRail);
for (const px of [-1.15, 1.15]) {
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.7, 0.11), MAT.darkWood);
  brace.position.set(px, 0.85, 0.05);
  brace.rotation.x = 0.62;
  brace.castShadow = true;
  rackGroup.add(brace);
}

// Offcut pile (discards land here).
const OFFCUT = new THREE.Vector3(2.5, 0.12, 2.9);
{
  const rand = seeded(99);
  for (let i = 0; i < 7; i++) {
    const off = new THREE.Mesh(new THREE.BoxGeometry(0.5 + rand() * 0.5, 0.07, 0.22), MAT.oakEdge);
    off.position.set(OFFCUT.x + (rand() - 0.5) * 1.1, 0.06 + i * 0.045, OFFCUT.z + (rand() - 0.5) * 0.8);
    off.rotation.y = rand() * Math.PI;
    off.castShadow = true; off.receiveShadow = true;
    scene.add(off);
  }
}
// Wood shavings scattered on the ground.
{
  const rand = seeded(2026);
  const curl = new THREE.TorusGeometry(0.09, 0.022, 5, 10, Math.PI * 1.3);
  const shavings = new THREE.InstancedMesh(curl, MAT.shaving, 80);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 80; i++) {
    const a = rand() * Math.PI * 2, r = 1.6 + rand() * 4.6;
    dummy.position.set(BARREL.x + Math.cos(a) * r, 0.03, Math.sin(a) * r * 0.72 + 0.7);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.updateMatrix();
    shavings.setMatrixAt(i, dummy.matrix);
  }
  shavings.receiveShadow = true;
  scene.add(shavings);
}

// ---------- the former (barrel under construction) ----------
const former = new THREE.Group();
former.position.set(BARREL.x, BARREL.baseY, 0);
scene.add(former);
let formerTurn = 0;       // current rotation (radians)
let formerTurnTarget = 0; // Q/E target
const headDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.09, 28), MAT.endGrain);
headDisc.position.y = 0.02;
headDisc.receiveShadow = true;
former.add(headDisc);
for (const hy of [0.22, BARREL.h - 0.22]) {
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(BARREL.r + 0.07, 0.05, 8, 44), MAT.iron);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = hy;
  hoop.castShadow = true;
  former.add(hoop);
  // Brass rivets where the hoop is joined, one per slot.
  for (let i = 0; i < 6; i++) {
    const a = SLOT_ANGLES[i] + Math.PI / 6;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), MAT.brass);
    rivet.position.set(Math.sin(a) * (BARREL.r + 0.12), hy, Math.cos(a) * (BARREL.r + 0.12));
    former.add(rivet);
  }
}
// Chalk seam mark: a brass diamond at the seam (between slots 6
// and 1) so hoop tension has a visible home on the former.
{
  const seam = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), MAT.brass);
  seam.position.set(0, BARREL.h + 0.16, BARREL.r + 0.18);
  seam.scale.y = 1.5;
  former.add(seam);
  const headRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 8, 36), MAT.iron);
  headRing.rotation.x = Math.PI / 2;
  headRing.position.y = 0.08;
  former.add(headRing);
}
// Guide rods at slot boundaries.
for (let i = 0; i < 6; i++) {
  const a = SLOT_ANGLES[i] + Math.PI / 6;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, BARREL.h + 0.24, 8), MAT.iron);
  rod.position.set(Math.sin(a) * (BARREL.r + 0.1), BARREL.h / 2, Math.cos(a) * (BARREL.r + 0.1));
  former.add(rod);
}
// The driven hoop (hidden until the win).
const drivenHoop = new THREE.Mesh(new THREE.TorusGeometry(BARREL.r + 0.3, 0.06, 8, 44), MAT.iron);
drivenHoop.rotation.x = Math.PI / 2;
drivenHoop.position.y = BARREL.h + 1.1;
drivenHoop.castShadow = true;
drivenHoop.visible = false;
former.add(drivenHoop);

// Slot number markers (chalk discs above the rim).
function markerSprite(n) {
  const tex = canvasTexture(128, 128, (g) => {
    g.fillStyle = 'rgba(38,52,46,0.92)';
    g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#f3ead6'; g.lineWidth = 5;
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#f3ead6';
    g.font = 'bold 62px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), 64, 68);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(0.46, 0.46, 1);
  return sprite;
}
const markers = [];
for (let i = 0; i < 6; i++) {
  const a = SLOT_ANGLES[i];
  const marker = markerSprite(i + 1);
  marker.position.set(Math.sin(a) * (BARREL.r + 0.32), BARREL.h + 0.34, Math.cos(a) * (BARREL.r + 0.32));
  marker.userData.slot = i;
  former.add(marker);
  markers.push(marker);
}
// Selected-slot ring on the bench around the slot foot.
const selectRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.5, 0.024, 8, 32),
  new THREE.MeshBasicMaterial({ color: 0xd9a84e }));
selectRing.rotation.x = Math.PI / 2;
former.add(selectRing);

// ---------- particles (steam wisps + bursts) ----------
const puffTex = canvasTexture(64, 64, (g) => {
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,250,240,0.85)');
  grad.addColorStop(1, 'rgba(255,250,240,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
});
puffTex.wrapS = puffTex.wrapT = THREE.ClampToEdgeWrapping;

const WISPS = 42;
const wispGeo = new THREE.BufferGeometry();
const wispPos = new Float32Array(WISPS * 3);
const wispSeed = [];
{
  const rand = seeded(5150);
  for (let i = 0; i < WISPS; i++) wispSeed.push({ p: rand(), sway: rand() * 6.28, speed: 0.10 + rand() * 0.08 });
}
wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
const wisps = new THREE.Points(wispGeo, new THREE.PointsMaterial({
  map: puffTex, size: 0.85, transparent: true, opacity: 0.32, depthWrite: false,
}));
scene.add(wisps);

// Dust motes drifting through the yard light.
const MOTES = 90;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(MOTES * 3);
const moteSeed = [];
{
  const rand = seeded(777001);
  for (let i = 0; i < MOTES; i++) {
    moteSeed.push({
      x: -6 + rand() * 13, y: 0.4 + rand() * 4.6, z: -4 + rand() * 7,
      phase: rand() * 6.28, drift: 0.05 + rand() * 0.1,
    });
  }
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
  map: puffTex, size: 0.07, transparent: true, opacity: 0.5,
  color: 0xffe0ae, depthWrite: false,
}));
motes.frustumCulled = false;
scene.add(motes);
// Low sun glow above the roofline.
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: puffTex, color: 0xffc98a, transparent: true, opacity: 0.55, depthWrite: false,
}));
sunGlow.position.set(15, 8.5, -20);
sunGlow.scale.set(17, 17, 1);
scene.add(sunGlow);

const BURSTS = 160;
const burstGeo = new THREE.BufferGeometry();
const burstPos = new Float32Array(BURSTS * 3);
const burstVel = new Float32Array(BURSTS * 3);
const burstLife = new Float32Array(BURSTS);
burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
const burstPoints = new THREE.Points(burstGeo, new THREE.PointsMaterial({
  map: puffTex, size: 0.34, transparent: true, opacity: 0.55, depthWrite: false,
  color: 0xe8d9bc,
}));
burstPoints.frustumCulled = false;
scene.add(burstPoints);
let burstCursor = 0;
function burst(origin, count, spread, up) {
  for (let n = 0; n < count; n++) {
    const i = burstCursor;
    burstCursor = (burstCursor + 1) % BURSTS;
    burstPos[i * 3] = origin.x; burstPos[i * 3 + 1] = origin.y; burstPos[i * 3 + 2] = origin.z;
    burstVel[i * 3] = (Math.random() - 0.5) * spread;
    burstVel[i * 3 + 1] = up * (0.5 + Math.random());
    burstVel[i * 3 + 2] = (Math.random() - 0.5) * spread;
    burstLife[i] = 0.55 + Math.random() * 0.5;
  }
}

// Expanding chalk/brass ring on the bench — place and hoop
// impacts land with a visible shockwave, not just particles.
function shockRing(pos, color, maxR, dur = 0.55) {
  if (settings.reduceFlash) return;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.022, 8, 44),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = Math.PI / 2;
  ring.position.copy(pos);
  ring.scale.setScalar(0.25);
  scene.add(ring);
  tween(dur, (t) => {
    const e = easeOut(t);
    ring.scale.setScalar(0.25 + (maxR - 0.25) * e);
    ring.material.opacity = 0.85 * (1 - t);
  }, () => { scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); });
}
// Marker pop: the slot number stamps when its stave sits true.
function popMarker(slot) {
  const marker = markers[slot];
  tween(0.42, (t) => {
    const s = 0.46 * (1 + Math.sin(t * Math.PI) * 0.45);
    marker.scale.set(s, s, 1);
  }, () => marker.scale.set(0.46, 0.46, 1));
}

// ---------- tweens ----------
const tweens = [];
function tween(dur, onUpdate, onDone) {
  tweens.push({ t: 0, dur, onUpdate, onDone });
}
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// ---------- game state / screens ----------
let screen = 'menu'; // menu | play | win | lost (overlays: how/settings/pause)
let sim = createState(1);
let selected = 2; // front-left slot
let trauma = 0;
let hoverSlot = -1;
const DEMO_BOWS = [2, 3, 2, 3, 2, 3];

const staveGroup = new THREE.Group(); // placed + ghost staves, in former space
former.add(staveGroup);
const rackStaves = new THREE.Group();
scene.add(rackStaves);
let clickTargets = [];

function slotWorldPos(i, y = BARREL.baseY + BARREL.h / 2) {
  const a = SLOT_ANGLES[i] + formerTurn;
  return new THREE.Vector3(
    BARREL.x + Math.sin(a) * (BARREL.r + 0.1), y, Math.cos(a) * (BARREL.r + 0.1));
}
function rackStaveTransform(index) {
  // Leaning staves on the rack: front stave foremost (index 0),
  // each next one stepped back, dropped and fanned a touch so the
  // queue reads as separate boards, not one flat wall of oak.
  const local = new THREE.Vector3(
    -0.72 + index * 0.46, 0.88 - index * 0.035, 0.3 - index * 0.19);
  const world = local.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), RACK.ry)
    .add(new THREE.Vector3(RACK.x, 0, RACK.z));
  return { pos: world, ry: RACK.ry + index * 0.07, lean: -0.17, fan: -0.05 + index * 0.045 };
}

function syncScene() {
  // Clear previous stave meshes (geometries/materials are shared
  // or cloned per stave; dispose clones only).
  for (const group of [staveGroup, rackStaves]) {
    while (group.children.length) {
      const child = group.children.pop();
      group.remove(child);
    }
  }
  clickTargets = [];
  const level = levelByN(sim.level);
  const inMenu = screen === 'menu';
  for (let i = 0; i < 6; i++) {
    const placed = inMenu
      ? { bow: DEMO_BOWS[i], width: 2, grain: i % 2 ? 'R' : 'L' }
      : sim.slots[i];
    if (placed) {
      const mesh = makeStaveMesh(placed);
      mesh.position.y = BARREL.h / 2;
      mesh.rotation.y = SLOT_ANGLES[i];
      mesh.userData.slot = i;
      staveGroup.add(mesh);
      if (!inMenu) clickTargets.push(mesh);
    } else if (!inMenu) {
      const ghost = new THREE.Mesh(staveGeometry(neededBow(level, i), 2), MAT.ghost);
      ghost.position.y = BARREL.h / 2;
      ghost.rotation.y = SLOT_ANGLES[i];
      ghost.userData.slot = i;
      staveGroup.add(ghost);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(staveGeometry(neededBow(level, i), 2), 24), MAT.ghostEdge);
      edges.computeLineDistances();
      edges.position.copy(ghost.position);
      edges.rotation.copy(ghost.rotation);
      staveGroup.add(edges);
      clickTargets.push(ghost);
    }
    const matched = !inMenu && sim.slots[i] && effectiveBow(sim, i, level.rules) === level.target[i];
    markers[i].material.color.set(inMenu ? 0xffffff : matched ? 0xffd98a : 0xffffff);
    markers[i].visible = !inMenu;
  }
  clickTargets.push(...markers.filter((m) => m.visible));
  // Selected ring under the chosen slot.
  const sa = SLOT_ANGLES[selected];
  selectRing.position.set(Math.sin(sa) * (BARREL.r + 0.12), 0.06, Math.cos(sa) * (BARREL.r + 0.12));
  selectRing.visible = screen === 'play';
  // Rack queue: front stave + next three leaning behind it.
  if (!inMenu && sim.front) {
    const queue = [sim.front];
    for (let k = 1; k <= 3 && sim.queueIdx + k < level.queue.length; k++) {
      queue.push(level.queue[sim.queueIdx + k]);
    }
    queue.forEach((stave, index) => {
      const mesh = makeStaveMesh(stave);
      const tr = rackStaveTransform(index);
      mesh.position.copy(tr.pos);
      mesh.rotation.set(tr.lean, tr.ry, tr.fan, 'YXZ');
      mesh.scale.setScalar(index === 0 ? 0.6 : 0.56);
      if (index === 0) {
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.55, 0.03, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0xd9a84e }));
        halo.rotation.x = Math.PI / 2;
        halo.position.set(tr.pos.x, 0.06, tr.pos.z);
        rackStaves.add(halo);
        // Brass tally tag pinned to the front stave: this one is next.
        const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 16), MAT.brass);
        const tagLocal = new THREE.Vector3(0, 0.62, 0.16)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), tr.ry);
        tag.position.copy(tr.pos).add(tagLocal);
        tag.rotation.set(Math.PI / 2 + tr.lean, tr.ry, 0, 'YXZ');
        rackStaves.add(tag);
      }
      rackStaves.add(mesh);
    });
  }
  drivenHoop.visible = sim.status === 'won' && !inMenu;
  if (drivenHoop.visible && drivenHoop.position.y > BARREL.h / 2 + 0.05) {
    drivenHoop.position.y = BARREL.h / 2;
  }
}

// ---------- HUD sync ----------
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const pips = (bow) => '●'.repeat(bow) + '○'.repeat(3 - bow);
const WIDTH_WORDS = ['', 'narrow', 'standard', 'wide'];

// Fitted bow a slot needs: card bow, plus one proud at the seam
// under hoop tension.
function neededBow(level, i) {
  return level.target[i] +
    (level.rules && level.rules.hoopTension && (i === 0 || i === 5) ? 1 : 0);
}
const RULE_DEFS = [
  { key: 'width', label: 'Width', teach: 7, roman: 'VII' },
  { key: 'grain', label: 'Grain', teach: 8, roman: 'VIII' },
  { key: 'hoopTension', label: 'Hoop tension', teach: 9, roman: 'IX' },
];
function syncRuleChips(level) {
  const verdict = hoopCheck(sim);
  const filled = sim.slots.filter(Boolean).length;
  const chips = RULE_DEFS.map((def) => {
    const active = !!(level.rules && level.rules[def.key]);
    if (!active) {
      return level.n < def.teach
        ? `<span class="chip sealed" title="Sealed until Order ${def.roman}">${def.label} · ?</span>`
        : `<span class="chip rests" title="Not binding on this order">${def.label} · rests</span>`;
    }
    let text, cls = 'chip bound';
    if (def.key === 'width') {
      text = `Width ${verdict.widthSum}/${level.rules.width}`;
      if (filled === 6) cls += verdict.widthOk ? ' ok' : ' warn';
    } else if (def.key === 'grain') {
      text = verdict.grainLeaks.length
        ? `Grain leaks ×${verdict.grainLeaks.length}` : 'Grain alternates';
      cls += verdict.grainLeaks.length ? ' warn' : (filled === 6 ? ' ok' : '');
    } else {
      const proud = [0, 5].filter((i) => sim.slots[i] &&
        effectiveBow(sim, i, level.rules) === level.target[i]).length;
      text = `Seam proud ${proud}/2`;
      if (filled === 6) cls += proud === 2 ? ' ok' : ' warn';
    }
    return `<span class="${cls}">${text}</span>`;
  });
  $('rule-chips').innerHTML = chips.join('');
}

function syncHud() {
  const level = levelByN(sim.level);
  $('order-name').textContent = level.name;
  $('order-sub').textContent = `${level.yard} · Order ${ROMAN[level.n - 1]} · par ${level.par}`;
  $('hint').textContent = level.hint;
  syncRuleChips(level);
  $('moves-count').textContent = String(sim.moves);
  $('moves-count').style.color =
    sim.moves > level.par + 3 ? '#e07b39' : sim.moves > level.par ? '#e8c98a' : '';
  $('moves-sub').textContent = `par ${level.par} · of ${level.budget}`;
  const diagram = $('ring-diagram');
  diagram.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const chip = document.createElement('div');
    const fitted = sim.slots[i];
    chip.className = 'slot-chip' +
      (fitted && effectiveBow(sim, i, level.rules) === level.target[i] ? ' matched' : '') +
      (i === selected ? ' selected' : '');
    const a = SLOT_ANGLES[i];
    chip.style.left = `${50 + 37 * Math.sin(a)}%`;
    chip.style.top = `${50 + 34 * Math.cos(a)}%`;
    chip.innerHTML =
      `<span class="slot-no">SLOT ${i + 1}</span>` +
      `<span class="pips target-pips" title="card bow">${pips(level.target[i])}</span>` +
      `<span class="pips fitted-pips" title="fitted bow">${fitted ? pips(fitted.bow) : '— — —'}</span>` +
      `<span class="slot-meta">${fitted ? `w${fitted.width} ${fitted.grain === 'L' ? '↙' : '↘'}` : (level.rules && level.rules.hoopTension && (i === 0 || i === 5) ? 'seam' : '·')}</span>`;
    diagram.appendChild(chip);
  }
  const front = $('front-stave');
  if (sim.front) {
    front.innerHTML =
      `Front stave <span class="pips">${pips(sim.front.bow)}</span> bow ${sim.front.bow}` +
      ` · ${WIDTH_WORDS[sim.front.width]} · grain ${sim.front.grain === 'L' ? '↙' : '↘'}` +
      (sim.front.steamed ? ' <span class="steamed-tag">(steamed)</span>' : '');
    const next = [];
    for (let k = 1; k <= 3 && sim.queueIdx + k < level.queue.length; k++) {
      const q = level.queue[sim.queueIdx + k];
      next.push(`${pips(q.bow)} w${q.width}${q.grain === 'L' ? '↙' : '↘'}`);
    }
    const remaining = level.queue.length - sim.queueIdx - 1;
    $('next-staves').textContent = next.length
      ? `Next on the rack: ${next.join(' · ')}${remaining > 3 ? `  (+${remaining - 3} more)` : ''}`
      : 'The rack behind it is bare.';
  } else {
    front.textContent = 'The rack is bare.';
    $('next-staves').textContent = 'Hoop it, or pull and think again.';
  }
}

function setReadout(text) { $('readout').textContent = text; }
let bannerTimer = null;
function showBanner(text, ms = 1600) {
  const banner = $('banner');
  banner.textContent = text;
  banner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  if (ms > 0) bannerTimer = setTimeout(hideBanner, ms);
}
function hideBanner() { $('banner').classList.add('hidden'); }

let lampBase = 12;
let fireBase = 3.5;
function applyLevelPalette(level) {
  skyMat.uniforms.top.value.set(level.sky[0]);
  skyMat.uniforms.bottom.value.set(level.sky[1]);
  scene.fog.color.set(level.fog);
  sun.color.set(level.sun);
  MAT.ground.color.set(level.ground).lerp(new THREE.Color(0xffffff), 0.55);
  // The yard relights as the orders run into dusk: the sun sinks
  // west and low, the lantern and steam-box fire take over.
  if (level.sunAt) sun.position.set(level.sunAt[0], level.sunAt[1], 6);
  sun.intensity = level.sunI !== undefined ? level.sunI : 2.9 - (level.n - 1) * 0.22;
  hemi.intensity = level.hemiI !== undefined ? level.hemiI : 1.15 - (level.n - 1) * 0.07;
  lampBase = level.lamp || 12;
  lantern.intensity = lampBase;
  fireBase = 3.5 + Math.min(level.n - 1, 10) * 0.7;
  fireLight.intensity = fireBase;
}

// ---------- actions ----------
function flyStave(stave, from, to, dur, spin = 0) {
  const mesh = makeStaveMesh(stave);
  mesh.position.copy(from.pos);
  mesh.rotation.set(from.lean || 0, from.ry || 0, 0, 'YXZ');
  mesh.scale.setScalar(0.92);
  scene.add(mesh);
  const fromPos = from.pos.clone();
  const fromRy = from.ry || 0;
  tween(dur, (t) => {
    const e = easeInOut(t);
    mesh.position.lerpVectors(fromPos, to.pos, e);
    mesh.position.y += Math.sin(e * Math.PI) * 0.55;
    mesh.rotation.y = fromRy + ((to.ry || 0) - fromRy) * e + spin * e;
    mesh.rotation.x = (from.lean || 0) * (1 - e);
    const s = 0.92 + 0.08 * e;
    mesh.scale.setScalar(s);
  }, () => scene.remove(mesh));
  return mesh;
}

function doAction(action) {
  if (screen !== 'play') return { ok: false, denial: 'No order is open.' };
  const before = sim;
  const res = applyAction(sim, action);
  if (!res.ok) {
    setReadout(res.denial);
    sfx.deny();
    if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.12);
    return { ok: false, denial: res.denial };
  }
  sim = res.state;
  const level = levelByN(sim.level);
  const ev = res.event;
  if (ev.type === 'place') {
    selected = ev.slot;
    const from = rackStaveTransform(0);
    const to = { pos: new THREE.Vector3(BARREL.x, BARREL.baseY + BARREL.h / 2, 0),
      ry: SLOT_ANGLES[ev.slot] + formerTurn };
    flyStave(ev.stave, from, to, 0.34);
    sfx.place();
    if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.18);
    const matched = effectiveBow(sim, ev.slot, level.rules) === level.target[ev.slot];
    const seamNote = level.rules && level.rules.hoopTension &&
      (ev.slot === 0 || ev.slot === 5) ? ' (seam: fitted proud)' : '';
    setReadout(matched
      ? `Slot ${ev.slot + 1} sits true to the card${seamNote}.`
      : `Slot ${ev.slot + 1} is fitted — bow ${ev.stave.bow}, the slot wants ${neededBow(level, ev.slot)}${seamNote}.`);
    setTimeout(() => burst(slotWorldPos(ev.slot, BARREL.baseY + 0.3), 14, 1.4, 0.7), 300);
    setTimeout(() => {
      shockRing(slotWorldPos(ev.slot, BARREL.baseY + 0.08), matched ? 0xd9a84e : 0xf3ead6, 0.85, 0.45);
      if (matched) popMarker(ev.slot);
    }, 320);
  } else if (ev.type === 'discard') {
    const from = rackStaveTransform(0);
    flyStave(ev.stave, from, { pos: OFFCUT.clone().setY(0.5), ry: 1.2 }, 0.4, 2.4);
    sfx.discard();
    setReadout('To the offcut pile. The next stave comes forward.');
  } else if (ev.type === 'steam') {
    const tr = rackStaveTransform(0);
    burst(tr.pos.clone().setY(1.7), settings.reduceFlash ? 10 : 40, 1.3, 1.9);
    burst(new THREE.Vector3(STEAM_BOX.x - 0.4, 2.3, STEAM_BOX.z + 0.5),
      settings.reduceFlash ? 6 : 22, 0.9, 1.5);
    shockRing(tr.pos.clone().setY(0.07), 0xf3ead6, 0.8, 0.5);
    sfx.steam();
    setReadout(`Steam swells the stave to bow ${ev.stave.bow}. It will not take a second steaming.`);
  } else if (ev.type === 'pull') {
    selected = ev.slot;
    const from = { pos: slotWorldPos(ev.slot), ry: SLOT_ANGLES[ev.slot] + formerTurn };
    flyStave(ev.stave, from, { pos: OFFCUT.clone().setY(0.5), ry: 0.6 }, 0.42, -2.0);
    sfx.pull();
    setReadout(`Slot ${ev.slot + 1} is bare again. The pulled stave is spent.`);
  } else if (ev.type === 'hoop') {
    sfx.hoop();
    if (!settings.reduceShake) trauma = Math.min(1, trauma + 0.4);
    drivenHoop.visible = true;
    drivenHoop.position.y = BARREL.h + 1.1;
    const startY = drivenHoop.position.y;
    tween(0.55, (t) => {
      drivenHoop.position.y = startY + (BARREL.h / 2 - startY) * easeOut(t);
    });
    burst(new THREE.Vector3(BARREL.x, BARREL.baseY + BARREL.h / 2, 0),
      settings.reduceFlash ? 8 : 42, 2.8, 1.2);
    setTimeout(() => {
      shockRing(new THREE.Vector3(BARREL.x, BARREL.baseY + 0.1, 0), 0xd9a84e, 2.1, 0.7);
      for (let i = 0; i < 6; i++) setTimeout(() => popMarker(i), i * 70);
    }, 480);
    setReadout('The hoop drives home and holds.');
    showBanner('The hoop holds!');
    const prevRank = save.ranks[level.n];
    const rankOrder = { S: 3, A: 2, B: 1 };
    if (!prevRank || rankOrder[sim.rank] > rankOrder[prevRank]) save.ranks[level.n] = sim.rank;
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, level.n + 1));
    persist();
    rebuildFinishedStack();
    setTimeout(() => {
      sfx.win();
      screen = 'win';
      $('win-stamp').textContent = sim.rank;
      $('win-title').textContent = level.n >= LEVELS.length
        ? 'The yard is yours' : 'The hoop holds';
      $('win-line').textContent =
        `${level.name} hooped in ${sim.moves} moves against par ${level.par} — rank ${sim.rank}.` +
        (level.n >= LEVELS.length ? ' Every order on the board is done.' : '');
      $('next-btn').style.display = level.n >= LEVELS.length ? 'none' : '';
      show('win');
      buildOrderCards();
    }, settings.reduceFlash ? 450 : 1050);
  } else if (ev.type === 'hoop-late') {
    setReadout('The hoop holds — but the light went first.');
  }
  if (sim.status === 'lost') {
    sfx.lost();
    const lostText = sim.lostReason === 'budget'
      ? `Out of moves at ${sim.moves} of ${level.budget}. The order waits for tomorrow's light.`
      : 'The rack is bare and the barrel will not hoop. Start again — the queue is the same.';
    setReadout(lostText);
    showBanner(sim.lostReason === 'budget' ? 'Out of moves' : 'The rack is bare');
    setTimeout(() => {
      screen = 'lost';
      $('lost-title').textContent = sim.lostReason === 'budget' ? 'The light is gone' : 'The rack is bare';
      $('lost-line').textContent = lostText;
      show('lost');
    }, settings.reduceFlash ? 450 : 1000);
  }
  void before;
  syncScene();
  syncHud();
  return { ok: true, event: ev.type, status: sim.status, rank: sim.rank };
}

// ---------- screens ----------
function show(name) {
  for (const id of ['menu', 'how', 'settings', 'pause', 'win', 'lost']) {
    $(id).classList.toggle('hidden', id !== name);
  }
  $('hud').classList.toggle('hidden', name === 'menu');
}
function buildOrderCards() {
  const wrap = $('order-cards');
  wrap.innerHTML = '';
  for (const level of LEVELS) {
    const unlocked = unlockAll || level.n <= save.unlocked;
    const card = document.createElement('button');
    card.className = 'order-card';
    card.disabled = !unlocked;
    const rank = save.ranks[level.n];
    card.innerHTML =
      `<span class="oc-no">Order ${ROMAN[level.n - 1]}</span>` +
      `<span class="oc-name">${level.name}</span>` +
      `<span class="oc-meta">${unlocked ? `${level.yard} · par ${level.par}` : 'sealed on the board'}</span>` +
      `<span class="oc-rank${rank ? '' : ' none'}">${rank || '·'}</span>`;
    card.style.animationDelay = `${0.08 + level.n * 0.045}s`;
    card.addEventListener('click', () => { sfx.tick(); startOrder(level.n); });
    wrap.appendChild(card);
  }
}
function startOrder(n) {
  sim = createState(n);
  screen = 'play';
  selected = 2;
  formerTurn = 0;
  formerTurnTarget = 0;
  drivenHoop.visible = false;
  drivenHoop.position.y = BARREL.h + 1.1;
  applyLevelPalette(levelByN(n));
  show('none');
  setReadout('The former waits. Fit the front stave.');
  hideBanner();
  syncScene();
  syncHud();
}
function toMenu() {
  screen = 'menu';
  applyLevelPalette(LEVELS[0]);
  buildOrderCards();
  show('menu');
  syncScene();
}

// ---------- input ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pickSlot(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(clickTargets, false);
  return hits.length ? hits[0].object.userData.slot : -1;
}
canvas.addEventListener('pointermove', (event) => {
  if (screen !== 'play') return;
  hoverSlot = pickSlot(event);
  canvas.style.cursor = hoverSlot >= 0 ? 'pointer' : '';
});
canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  if (screen !== 'play') return;
  const slot = pickSlot(event);
  if (slot < 0) return;
  selected = slot;
  if (sim.slots[slot]) doAction({ type: 'pull', slot });
  else doAction({ type: 'place', slot });
});

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') { settings.sound = !settings.sound; syncSettings(); persist(); ensureAudio(); return; }
  if (!$('how').classList.contains('hidden') || !$('settings').classList.contains('hidden')) {
    if (k === 'escape' || k === 'enter') show(screen === 'menu' ? 'menu' : 'none');
    return;
  }
  if (!$('pause').classList.contains('hidden')) {
    if (k === 'p' || k === 'escape' || k === 'enter') show('none');
    return;
  }
  if (screen === 'menu') {
    if (k === 'enter' || k === ' ') { event.preventDefault(); startOrder(Math.min(save.unlocked, LEVELS.length)); }
    return;
  }
  if (screen === 'win' || screen === 'lost') {
    if (k === 'r') startOrder(sim.level);
    else if (k === 'escape') toMenu();
    else if (k === 'enter' && screen === 'win' && sim.level < LEVELS.length) startOrder(sim.level + 1);
    return;
  }
  // play
  if (k === 'arrowleft' || k === 'arrowup') {
    selected = (selected + 5) % 6; sfx.tick(); syncScene(); syncHud();
  } else if (k === 'arrowright' || k === 'arrowdown') {
    selected = (selected + 1) % 6; sfx.tick(); syncScene(); syncHud();
  } else if (k >= '1' && k <= '6') {
    selected = Number(k) - 1; sfx.tick(); syncScene(); syncHud();
  } else if (k === ' ') {
    event.preventDefault();
    if (sim.slots[selected]) {
      setReadout(`Slot ${selected + 1} already holds a stave. Pull it first if it is wrong.`);
      sfx.deny();
    } else doAction({ type: 'place', slot: selected });
  } else if (k === 's') doAction({ type: 'steam' });
  else if (k === 'x') doAction({ type: 'discard' });
  else if (k === 'backspace' || k === 'delete') {
    event.preventDefault();
    doAction({ type: 'pull', slot: selected });
  } else if (k === 'enter') doAction({ type: 'hoop' });
  else if (k === 'q') { formerTurnTarget += Math.PI / 3; sfx.tick(); }
  else if (k === 'e') { formerTurnTarget -= Math.PI / 3; sfx.tick(); }
  else if (k === 'r') startOrder(sim.level);
  else if (k === 'p') show('pause');
  else if (k === 'escape') toMenu();
});

$('steam-btn').addEventListener('click', () => doAction({ type: 'steam' }));
$('discard-btn').addEventListener('click', () => doAction({ type: 'discard' }));
$('pull-btn').addEventListener('click', () => doAction({ type: 'pull', slot: selected }));
$('hoop-btn').addEventListener('click', () => doAction({ type: 'hoop' }));
$('restart-btn').addEventListener('click', () => startOrder(sim.level));
$('pause-btn').addEventListener('click', () => show('pause'));
$('mute-btn').addEventListener('click', () => {
  settings.sound = !settings.sound; syncSettings(); persist(); ensureAudio();
});
$('menu-btn').addEventListener('click', toMenu);
$('play-btn').addEventListener('click', () => {
  sfx.tick();
  startOrder(Math.min(save.unlocked, LEVELS.length));
});
$('how-btn').addEventListener('click', () => show('how'));
$('settings-btn').addEventListener('click', () => show('settings'));
$('resume-btn').addEventListener('click', () => show('none'));
$('pause-menu-btn').addEventListener('click', toMenu);
$('next-btn').addEventListener('click', () => startOrder(Math.min(LEVELS.length, sim.level + 1)));
$('win-menu-btn').addEventListener('click', toMenu);
$('retry-btn').addEventListener('click', () => startOrder(sim.level));
$('lost-menu-btn').addEventListener('click', toMenu);
for (const btn of document.querySelectorAll('.close-btn')) {
  btn.addEventListener('click', () => show(screen === 'menu' ? 'menu' : 'none'));
}
for (const btn of document.querySelectorAll('button')) {
  btn.addEventListener('mouseenter', () => { if (settings.sound && audioCtx) sfx.tick(); });
}

// ---------- settings wiring ----------
function syncSettings() {
  $('set-sound').checked = settings.sound;
  $('set-volume').value = settings.volume;
  $('set-shake').checked = settings.reduceShake;
  $('set-flash').checked = settings.reduceFlash;
  $('mute-btn').textContent = settings.sound ? 'Snd' : 'Off';
  if (masterGain) masterGain.gain.value = settings.sound ? settings.volume / 100 : 0;
}
$('set-sound').addEventListener('change', (e) => { settings.sound = e.target.checked; syncSettings(); persist(); });
$('set-volume').addEventListener('input', (e) => { settings.volume = Number(e.target.value); syncSettings(); persist(); });
$('set-shake').addEventListener('change', (e) => { settings.reduceShake = e.target.checked; persist(); });
$('set-flash').addEventListener('change', (e) => { settings.reduceFlash = e.target.checked; persist(); });

// ---------- resize / loop ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.8 ? 47 : camera.aspect < 1.2 ? 50 : 42;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let elapsed = 0;
let fpsEma = 60;
let menuPull = 1;
function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  if (rawDt > 0) fpsEma += (1 / rawDt - fpsEma) * 0.05;
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;
  // Former turn (Q/E, and a slow showcase turn in the menu).
  if (screen === 'menu') formerTurnTarget += dt * 0.12;
  formerTurn += (formerTurnTarget - formerTurn) * Math.min(1, dt * 6);
  former.rotation.y = formerTurn;
  // Steam wisps from the chimney.
  for (let i = 0; i < WISPS; i++) {
    const seed = wispSeed[i];
    seed.p += dt * seed.speed;
    if (seed.p > 1) seed.p -= 1;
    const p = seed.p;
    wispPos[i * 3] = STEAM_BOX.x + 0.52 + Math.sin(elapsed * 0.7 + seed.sway) * 0.22 * p - p * 0.7;
    wispPos[i * 3 + 1] = 3.68 + p * 2.6;
    wispPos[i * 3 + 2] = STEAM_BOX.z - 0.07 + Math.cos(elapsed * 0.5 + seed.sway) * 0.18 * p;
  }
  wispGeo.attributes.position.needsUpdate = true;
  for (let i = 0; i < MOTES; i++) {
    const seed = moteSeed[i];
    motePos[i * 3] = seed.x + Math.sin(elapsed * seed.drift + seed.phase) * 0.7;
    motePos[i * 3 + 1] = seed.y + Math.sin(elapsed * seed.drift * 0.7 + seed.phase * 2) * 0.35;
    motePos[i * 3 + 2] = seed.z + Math.cos(elapsed * seed.drift * 0.8 + seed.phase) * 0.5;
  }
  moteGeo.attributes.position.needsUpdate = true;
  // Fire flicker (gentle; stilled by reduce-flashing).
  fireLight.intensity = settings.reduceFlash
    ? fireBase
    : fireBase * (0.92 + Math.sin(elapsed * 11) * 0.09 + Math.sin(elapsed * 23) * 0.05);
  lantern.intensity = lampBase * (0.96 + Math.sin(elapsed * 7) * 0.04);
  // Firebox flames breathe (stilled by reduce-flashing).
  for (const flame of flames) {
    const flick = settings.reduceFlash ? 1
      : 1 + Math.sin(elapsed * 13 + flame.userData.phase) * 0.16 +
        Math.sin(elapsed * 29 + flame.userData.phase * 2) * 0.08;
    flame.scale.set(2 - flick > 1.15 ? 1.15 : 2 - flick, flick, 1);
    flame.position.y = flame.userData.baseY + (flick - 1) * 0.14;
    flame.rotation.z = settings.reduceFlash ? 0
      : Math.sin(elapsed * 9 + flame.userData.phase) * 0.09;
  }
  emberGlow.material.opacity = settings.reduceFlash ? 0.9
    : 0.86 + Math.sin(elapsed * 17) * 0.1;
  // Bursts.
  for (let i = 0; i < BURSTS; i++) {
    if (burstLife[i] <= 0) { burstPos[i * 3 + 1] = -10; continue; }
    burstLife[i] -= dt;
    burstPos[i * 3] += burstVel[i * 3] * dt;
    burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
    burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
    burstVel[i * 3 + 1] -= dt * 0.6;
  }
  burstGeo.attributes.position.needsUpdate = true;
  // Tweens.
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const t = Math.min(1, tw.t / tw.dur);
    tw.onUpdate(t);
    if (t >= 1) { tweens.splice(i, 1); if (tw.onDone) tw.onDone(); }
  }
  // Camera: idle sway + trauma shake (decaying, squared).
  trauma = Math.max(0, trauma - dt * 1.6);
  const shake = settings.reduceShake ? 0 : trauma * trauma * 0.22;
  const portrait = camera.aspect < 0.8;
  // Menu pulls back and up so the live yard frames the order
  // board; starting an order eases the camera into the bench.
  menuPull += ((screen === 'menu' ? 1 : 0) - menuPull) * Math.min(1, dt * 2.4);
  camera.position.set(
    CAM_BASE.x + Math.sin(elapsed * 0.13) * 0.14 + (Math.random() - 0.5) * shake,
    (portrait ? 7.0 : CAM_BASE.y + menuPull * 0.9) +
      Math.sin(elapsed * 0.09) * 0.08 + (Math.random() - 0.5) * shake,
    (portrait ? 14.6 : CAM_BASE.z + menuPull * 2.1) + (Math.random() - 0.5) * shake);
  camera.lookAt(CAM_LOOK.x, portrait ? 2.7 : CAM_LOOK.y + menuPull * 0.35, CAM_LOOK.z);
  // Selected ring pulse.
  if (selectRing.visible) {
    const s = 1 + Math.sin(elapsed * 4) * 0.05;
    selectRing.scale.set(s, s, 1);
  }
  renderer.render(scene, camera);
}

// ---------- init / test hook ----------
applyLevelPalette(LEVELS[0]);
buildOrderCards();
syncSettings();
const startLevel = Number(params.get('level'));
if (startLevel >= 1 && startLevel <= LEVELS.length) {
  startOrder(startLevel);
} else {
  toMenu();
}
animate();

window.__cooper = {
  version: VERSION,
  state: () => ({
    version: VERSION,
    screen,
    level: sim.level,
    moves: sim.moves,
    par: levelByN(sim.level).par,
    budget: levelByN(sim.level).budget,
    status: sim.status,
    rank: sim.rank,
    selected,
    slots: sim.slots.map((s) => (s ? s.bow : 0)),
    target: [...levelByN(sim.level).target],
    front: sim.front ? sim.front.bow : 0,
    hoopable: hoopCheck(sim).ok,
    rules: levelByN(sim.level).rules || {},
    widthSum: hoopCheck(sim).widthSum,
    grainLeaks: hoopCheck(sim).grainLeaks.length,
    finishedBarrels: finishedCount,
    fps: Math.round(fpsEma),
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    readout: $('readout').textContent,
  }),
  act: (action) => doAction(action),
  start: (n) => startOrder(n),
  menu: () => toMenu(),
};
