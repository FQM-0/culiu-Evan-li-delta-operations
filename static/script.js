/* =========================================================
   三角洲行动 · 零号大坝
   DELTA OPERATIONS — 程序化 3D 战术射击 Demo
   结构：工具 / 贴图 / 场景 / 枪械 / 战斗 / 敌人 / 流程与界面
   ========================================================= */
(function () {
  'use strict';

  const T = THREE;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  const rand = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const deg = Math.PI / 180;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');

  function angleLerp(a, b, t) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  /* =========================================================
     01 · 渲染器与场景基础
     ========================================================= */
  const canvas = $('game-canvas');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  } catch (err) {
    $('loading-text').textContent = '当前浏览器无法启用 WebGL，请使用最新版 Chrome / Edge / Safari 打开。';
    throw err;
  }
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.38;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const MAX_ANISO = Math.min(16, renderer.capabilities.getMaxAnisotropy());

  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xb5a48f, 0.0046);
  const camera = new T.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.04, 700);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const SUN_DIR = new T.Vector3(-0.52, 0.62, 0.46).normalize();

  /* =========================================================
     02 · 程序化贴图工厂
     ========================================================= */
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function canvasTex(c, repeatX, repeatY, srgb) {
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(repeatX === undefined ? 1 : repeatX, repeatY === undefined ? 1 : repeatY);
    t.anisotropy = MAX_ANISO;
    if (srgb !== false) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  function rep(t, x, y) {
    const c = t.clone();
    c.wrapS = c.wrapT = T.RepeatWrapping;
    c.repeat.set(x, y);
    c.needsUpdate = true;
    return c;
  }

  function addNoise(ctx, w, h, amount) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amount;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }

  function rgba(r, g, b, a) { return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }

  function crackPath(ctx, x, y, len, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let cx = x, cy = y;
    const steps = Math.floor(len / 9);
    for (let i = 0; i < steps; i++) {
      cx += rand(-7, 7); cy += rand(4, 13);
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  function texConcrete(base) {
    const S = 512;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = base || '#8c8b84';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) {
      const px = rand(S), py = rand(S), r = rand(40, 150);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      const dark = Math.random() < 0.6;
      g.addColorStop(0, dark ? 'rgba(52,50,45,.13)' : 'rgba(225,222,210,.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (let i = 0; i < 9000; i++) {
      const v = Math.random() < 0.5 ? 30 : 225;
      x.fillStyle = rgba(v, v, v - 6, rand(0.03, 0.16));
      const s = rand(0.6, 2.2);
      x.fillRect(rand(S), rand(S), s, s);
    }
    // 模板接缝
    x.fillStyle = 'rgba(22,22,20,.42)'; x.fillRect(0, 0, S, 3); x.fillRect(0, 0, 3, S);
    x.fillStyle = 'rgba(235,232,220,.16)'; x.fillRect(0, 3, S, 2); x.fillRect(3, 0, 2, S);
    x.fillStyle = 'rgba(24,24,22,.28)'; x.fillRect(0, S / 2 - 1, S, 2);
    // 裂缝
    for (let i = 0; i < 5; i++) crackPath(x, rand(S), rand(S * 0.5), rand(60, 190), 1.2, 'rgba(26,25,23,.5)');
    // 水渍
    for (let i = 0; i < 16; i++) {
      const px = rand(S), py = rand(S * 0.3), hh = rand(60, 260), ww = rand(2, 10);
      const g = x.createLinearGradient(0, py, 0, py + hh);
      g.addColorStop(0, 'rgba(44,38,30,.22)'); g.addColorStop(1, 'rgba(44,38,30,0)');
      x.fillStyle = g; x.fillRect(px, py, ww, hh);
    }
    addNoise(x, S, S, 28);
    return canvasTex(c);
  }

  function texAsphalt() {
    const S = 512;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#3f4244'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) {
      const px = rand(S), py = rand(S), r = rand(60, 170);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, Math.random() < 0.55 ? 'rgba(18,20,22,.22)' : 'rgba(150,152,150,.1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (let i = 0; i < 24000; i++) {
      const v = randi(70, 190);
      x.fillStyle = rgba(v, v + 2, v + 3, rand(0.08, 0.4));
      const s = rand(0.6, 2.4);
      x.fillRect(rand(S), rand(S), s, s);
    }
    // 沥青修补块
    x.fillStyle = 'rgba(26,28,30,.3)';
    for (let i = 0; i < 4; i++) x.fillRect(rand(S), rand(S), rand(50, 130), rand(30, 80));
    for (let i = 0; i < 6; i++) crackPath(x, rand(S), rand(S * 0.6), rand(70, 220), 1.3, 'rgba(14,15,16,.62)');
    // 轮胎痕
    for (let i = 0; i < 5; i++) {
      x.strokeStyle = 'rgba(12,13,14,.22)'; x.lineWidth = rand(4, 11);
      x.beginPath(); x.moveTo(rand(S), 0); x.bezierCurveTo(rand(S), S * 0.3, rand(S), S * 0.7, rand(S), S); x.stroke();
    }
    addNoise(x, S, S, 22);
    return canvasTex(c);
  }

  function texCorrugated() {
    const S = 256;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    const img = x.createImageData(S, S), d = img.data;
    const ridges = 20;
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const ph = (px / S) * ridges * Math.PI * 2;
        let v = 198 + Math.sin(ph) * 30 + Math.pow(Math.max(0, Math.sin(ph - 0.9)), 8) * 34;
        v -= Math.pow(Math.max(0, Math.sin(ph + 0.8)), 6) * 46;
        const n = (Math.random() - 0.5) * 14;
        const seam = (py < 2 || Math.abs(py - 128) < 1.5) ? -34 : 0;
        const val = clamp(v + n + seam, 0, 255);
        const i = (py * S + px) * 4;
        d[i] = val; d[i + 1] = val; d[i + 2] = val - 2; d[i + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    // 铆钉
    x.fillStyle = 'rgba(40,40,38,.5)';
    for (let r = 0; r < S; r += 64) {
      for (let k = 0; k < S; k += 32) {
        x.beginPath(); x.arc(k + 16, r + 6, 2, 0, Math.PI * 2); x.fill();
      }
    }
    // 锈迹
    for (let i = 0; i < 14; i++) {
      const px = rand(S), py = rand(S * 0.4), hh = rand(30, 160);
      const g = x.createLinearGradient(0, py, 0, py + hh);
      g.addColorStop(0, 'rgba(122,66,30,.34)'); g.addColorStop(1, 'rgba(122,66,30,0)');
      x.fillStyle = g; x.fillRect(px, py, rand(2, 7), hh);
    }
    for (let i = 0; i < 800; i++) {
      x.fillStyle = rgba(randi(40, 110), randi(30, 70), 20, rand(0.03, 0.18));
      x.fillRect(rand(S), rand(S), rand(1, 4), rand(1, 3));
    }
    return canvasTex(c);
  }

  function texCamo(base, colors, seed) {
    const S = 256;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, S, S);
    const blobs = 96;
    for (let i = 0; i < blobs; i++) {
      const px = rand(S), py = rand(S);
      const rx = rand(14, 46), ry = rand(8, 24), rot = rand(Math.PI);
      x.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      x.globalAlpha = rand(0.75, 1);
      for (let ox = -S; ox <= S; ox += S) {
        for (let oy = -S; oy <= S; oy += S) {
          if (px + ox < -60 || px + ox > S + 60 || py + oy < -60 || py + oy > S + 60) continue;
          x.beginPath();
          x.ellipse(px + ox, py + oy, rx, ry, rot + ox * 0.01, 0, Math.PI * 2);
          x.fill();
        }
      }
    }
    x.globalAlpha = 1;
    addNoise(x, S, S, 20);
    return canvasTex(c);
  }

  function texWood() {
    const S = 256;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#5e3417'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 150; i++) {
      const y = rand(S), amp = rand(1, 5), freq = rand(0.015, 0.05);
      x.strokeStyle = Math.random() < 0.5 ? rgba(28, 14, 6, rand(0.1, 0.34)) : rgba(158, 104, 56, rand(0.06, 0.22));
      x.lineWidth = rand(0.6, 2.6);
      x.beginPath();
      for (let px = 0; px <= S; px += 8) {
        const py = y + Math.sin(px * freq + i) * amp;
        if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const px = rand(S), py = rand(S);
      x.strokeStyle = 'rgba(38,18,7,.55)';
      for (let k = 0; k < 4; k++) { x.lineWidth = 1.4; x.beginPath(); x.ellipse(px, py, 4 + k * 4, 2 + k * 2, 0.2, 0, Math.PI * 2); x.stroke(); }
    }
    addNoise(x, S, S, 16);
    return canvasTex(c);
  }

  function texBrick() {
    const S = 512;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#9a8a78'; x.fillRect(0, 0, S, S);
    const rows = 16, bh = S / rows, bw = S / 8;
    const tones = ['#9c6248', '#8e5442', '#a5674e', '#8a5442', '#96604a', '#a05a44'];
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * bw * 0.5;
      for (let i = -1; i < 9; i++) {
        const px = i * bw + off, py = r * bh;
        x.fillStyle = tones[randi(0, tones.length - 1)];
        x.fillRect(px + 2, py + 2, bw - 4, bh - 4);
        x.fillStyle = 'rgba(255,235,215,.09)'; x.fillRect(px + 2, py + 2, bw - 4, 2);
        x.fillStyle = 'rgba(24,12,8,.22)'; x.fillRect(px + 2, py + bh - 4, bw - 4, 2);
        x.fillStyle = rgba(30, 18, 12, rand(0.03, 0.14));
        x.fillRect(px + rand(4, bw - 12), py + rand(4, bh - 8), rand(3, 12), rand(2, 6));
      }
    }
    for (let i = 0; i < 1200; i++) {
      x.fillStyle = rgba(36, 24, 16, rand(0.04, 0.2));
      x.fillRect(rand(S), rand(S), rand(1, 4), rand(1, 3));
    }
    addNoise(x, S, S, 18);
    return canvasTex(c);
  }

  function texCrate() {
    const S = 512;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#8a673a'; x.fillRect(0, 0, S, S);
    const planks = 5, ph = S / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * ph;
      x.fillStyle = p % 2 ? '#8f6c3e' : '#836035';
      x.fillRect(0, y0, S, ph);
      for (let i = 0; i < 80; i++) {
        x.strokeStyle = Math.random() < 0.5 ? 'rgba(50,30,12,.2)' : 'rgba(220,175,110,.14)';
        x.lineWidth = rand(0.5, 2);
        const yy = y0 + rand(ph);
        x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(S * 0.3, yy + rand(-5, 5), S * 0.7, yy + rand(-5, 5), S, yy + rand(-4, 4)); x.stroke();
      }
      x.fillStyle = 'rgba(24,14,6,.65)'; x.fillRect(0, y0, S, 4);
      x.fillStyle = 'rgba(234,200,150,.16)'; x.fillRect(0, y0 + 4, S, 2);
      // 钉子
      for (const nx of [26, S - 26]) {
        x.fillStyle = 'rgba(28,26,24,.75)'; x.beginPath(); x.arc(nx, y0 + 18, 3.2, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.arc(nx, y0 + ph - 18, 3.2, 0, Math.PI * 2); x.fill();
      }
    }
    // 金属包角
    x.strokeStyle = '#3d3f3c'; x.lineWidth = 14; x.strokeRect(7, 7, S - 14, S - 14);
    x.strokeStyle = 'rgba(200,200,190,.18)'; x.lineWidth = 2; x.strokeRect(14, 14, S - 28, S - 28);
    // 喷码
    x.save();
    x.fillStyle = 'rgba(26,24,20,.72)';
    x.font = '900 62px "DIN Alternate", "Arial Narrow", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('G.T.I.', S * 0.5, S * 0.36);
    x.font = '700 30px "DIN Alternate", Arial, sans-serif';
    x.fillText('5.56 MM · 840 RDS', S * 0.5, S * 0.52);
    x.font = '700 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    x.fillText('零号大坝 · 军需物资', S * 0.5, S * 0.65);
    x.strokeStyle = 'rgba(26,24,20,.6)'; x.lineWidth = 4; x.strokeRect(S * 0.2, S * 0.27, S * 0.6, S * 0.46);
    x.restore();
    addNoise(x, S, S, 22);
    // 磨损
    for (let i = 0; i < 400; i++) { x.fillStyle = rgba(40, 28, 14, rand(0.05, 0.2)); x.fillRect(rand(S), rand(S), rand(1, 6), rand(1, 3)); }
    return canvasTex(c);
  }

  function texSand() {
    const S = 256;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#8c795a'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 22; i++) {
      const px = rand(S), py = rand(S), r = rand(20, 70);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, Math.random() < 0.5 ? 'rgba(58,46,30,.22)' : 'rgba(200,180,140,.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (let i = 0; i < 7000; i++) {
      const v = randi(60, 220);
      x.fillStyle = rgba(v, v - 10, v - 40, rand(0.08, 0.35));
      const s = rand(0.7, 2.4); x.fillRect(rand(S), rand(S), s, s);
    }
    addNoise(x, S, S, 26);
    return canvasTex(c);
  }

  function texBurlap() {
    const S = 256;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#94805e'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 4) {
      x.fillStyle = `rgba(50,40,24,${rand(0.08, 0.22)})`; x.fillRect(0, i, S, 1.4);
      x.fillStyle = `rgba(225,205,160,${rand(0.05, 0.16)})`; x.fillRect(i, 0, 1.2, S);
    }
    for (let i = 0; i < 20; i++) {
      const px = rand(S), py = rand(S), r = rand(20, 60);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(70,52,30,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    addNoise(x, S, S, 26);
    return canvasTex(c);
  }

  function texMetal() {
    const S = 256;
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#b9b9b3'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 45; i++) {
      const px = rand(S), py = rand(S), r = rand(16, 70);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, Math.random() < 0.6 ? 'rgba(46,42,36,.3)' : 'rgba(240,240,232,.2)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    for (let i = 0; i < 90; i++) {
      x.strokeStyle = Math.random() < 0.6 ? `rgba(40,36,30,${rand(0.1, 0.35)})` : `rgba(245,245,238,${rand(0.1, 0.3)})`;
      x.lineWidth = rand(0.5, 2);
      const px = rand(S), py = rand(S), len = rand(8, 70), a = rand(Math.PI);
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
    }
    // 锈斑
    for (let i = 0; i < 10; i++) {
      const px = rand(S), py = rand(S), r = rand(6, 28);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(122,66,30,.4)'); g.addColorStop(1, 'rgba(122,66,30,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    addNoise(x, S, S, 18);
    return canvasTex(c);
  }

  function texHazard() {
    const c = makeCanvas(256, 64), x = c.getContext('2d');
    x.fillStyle = '#d8a627'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#16181a';
    for (let i = -64; i < 300; i += 48) {
      x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 24, 64); x.lineTo(i + 56, 0); x.lineTo(i + 32, 0); x.closePath(); x.fill();
    }
    for (let i = 0; i < 100; i++) { x.fillStyle = rgba(50, 40, 24, rand(0.05, 0.3)); x.fillRect(rand(256), rand(64), rand(2, 8), rand(1, 4)); }
    addNoise(x, 256, 64, 24);
    return canvasTex(c);
  }

  function addGrime(x, w, h, amt) {
    const n = amt === undefined ? 1 : amt;
    for (let i = 0; i < 22 * n; i++) {
      const px = rand(w), py = rand(h * 0.35), hh = rand(h * 0.25, h * 0.7);
      const g = x.createLinearGradient(0, py, 0, py + hh);
      g.addColorStop(0, 'rgba(46,32,20,.26)'); g.addColorStop(1, 'rgba(46,32,20,0)');
      x.fillStyle = g; x.fillRect(px, py, rand(2, 9), hh);
    }
    for (let i = 0; i < 240 * n; i++) {
      x.fillStyle = rgba(24, 22, 18, rand(0.04, 0.2));
      x.fillRect(rand(w), rand(h), rand(1, 5), rand(1, 4));
    }
  }

  function makeSign(w, h, bg, drawFn, grimeAmt) {
    const c = makeCanvas(w, h), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    drawFn(x, w, h);
    addGrime(x, w, h, grimeAmt === undefined ? 1 : grimeAmt);
    return canvasTex(c);
  }

  const TEX = {};
  TEX.concrete = texConcrete('#8b8a83');
  TEX.concreteDark = texConcrete('#6c6e6a');
  TEX.asphalt = texAsphalt();
  TEX.corr = texCorrugated();
  TEX.camoOlive = texCamo('#4e5640', ['#39412f', '#66684a', '#2c3128', '#5b6144']);
  TEX.camoTan = texCamo('#897858', ['#6e6046', '#a3906c', '#4f4738', '#7b6c50']);
  TEX.camoDark = texCamo('#30343a', ['#212429', '#474c53', '#181a1e', '#3a3f46']);
  TEX.wood = texWood();
  TEX.brick = texBrick();
  TEX.crate = texCrate();
  TEX.sand = texSand();
  TEX.burlap = texBurlap();
  TEX.metal = texMetal();
  TEX.hazard = texHazard();

  // —— 标牌 ——在
  TEX.signDam = makeSign(1024, 180, '#1a211f', (x, w, h) => {
    x.strokeStyle = 'rgba(232,179,79,.75)'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#f1f3ee'; x.font = '900 96px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('零号大坝', 40, h * 0.52);
    x.fillStyle = '#e8b34f'; x.font = '700 40px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('ZERO DAM', 470, h * 0.38);
    x.fillStyle = '#b8c6c0'; x.font = '700 24px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('G.T.I.  RESTRICTED AREA · SECTOR 07', 470, h * 0.68);
    x.fillStyle = '#7d8d87'; x.font = '700 20px "DIN Alternate",sans-serif'; x.textAlign = 'right';
    x.fillText('封锁区 · 未经授权禁止进入', w - 34, h * 0.82);
  }, 1.2);
  TEX.signWarehouse = makeSign(768, 150, '#20261f', (x, w, h) => {
    x.fillStyle = '#e8b34f'; x.fillRect(0, 0, w, 10);
    x.fillStyle = '#f0f2ec'; x.font = '900 78px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('01 号仓库', 28, h * 0.5);
    x.fillStyle = '#b8c6bc'; x.font = '700 30px "DIN Alternate","Arial Narrow",sans-serif'; x.textAlign = 'right';
    x.fillText('WAREHOUSE 01 · LOGISTICS', w - 28, h * 0.54);
  }, 1);
  TEX.signCommand = makeSign(768, 132, '#1a2224', (x, w, h) => {
    x.strokeStyle = 'rgba(116,227,187,.6)'; x.lineWidth = 5; x.strokeRect(7, 7, w - 14, h - 14);
    x.fillStyle = '#f2f5f0'; x.font = '900 70px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('指挥中心', 30, h * 0.5);
    x.fillStyle = '#74e3bb'; x.font = '700 30px "DIN Alternate","Arial Narrow",sans-serif'; x.textAlign = 'right';
    x.fillText('COMMAND CENTER', w - 30, h * 0.52);
  }, 1);
  TEX.signRestricted = makeSign(512, 160, '#d9d5c8', (x, w, h) => {
    x.fillStyle = '#b63227'; x.fillRect(0, 0, w, 42); x.fillRect(0, h - 42, w, 42);
    x.fillStyle = '#efede4'; x.font = '900 25px "DIN Alternate","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('RESTRICTED AREA · 禁止通行', w / 2, 22);
    x.fillText('G.T.I. MILITARY CONTROL · 军事管制', w / 2, h - 20);
    x.fillStyle = '#1e2222'; x.font = '900 54px "PingFang SC","Microsoft YaHei",sans-serif';
    x.fillText('禁区 · 禁止通行', w / 2, h / 2 + 2);
  }, 1.1);
  TEX.signSpace = makeSign(1024, 180, '#101a24', (x, w, h) => {
    x.strokeStyle = 'rgba(126,190,255,.7)'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#f1f5f8'; x.font = '900 92px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('航天基地', 40, h * 0.52);
    x.fillStyle = '#7ec2ff'; x.font = '700 40px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('SPACE PORT', 470, h * 0.38);
    x.fillStyle = '#a8c0d4'; x.font = '700 24px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('LAUNCH SITE 09 · G.T.I. AEROSPACE', 470, h * 0.68);
    x.fillStyle = '#7790a4'; x.font = '700 20px "DIN Alternate",sans-serif'; x.textAlign = 'right';
    x.fillText('航天发射场 · 一号工位', w - 34, h * 0.82);
  }, 1.0);
  TEX.signBakkesh = makeSign(1024, 180, '#2a1c11', (x, w, h) => {
    x.strokeStyle = 'rgba(232,170,90,.75)'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#f6ead6'; x.font = '900 92px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('巴克什古城', 40, h * 0.52);
    x.fillStyle = '#eab05d'; x.font = '700 40px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('BAKKESH', 520, h * 0.38);
    x.fillStyle = '#d2b48c'; x.font = '700 24px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('OLD TOWN · DESERT DISTRICT', 520, h * 0.68);
    x.fillStyle = '#a88a68'; x.font = '700 20px "DIN Alternate",sans-serif'; x.textAlign = 'right';
    x.fillText('古城街区 · 巴扎集市', w - 34, h * 0.82);
  }, 1.2);
  TEX.signAsala = makeSign(1024, 180, '#231a12', (x, w, h) => {
    x.strokeStyle = 'rgba(232,170,90,.75)'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#f3e6cf'; x.font = '900 92px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('阿萨拉前哨', 40, h * 0.52);
    x.fillStyle = '#eab05d'; x.font = '700 40px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('ASALA OUTPOST', 560, h * 0.38);
    x.fillStyle = '#d2b48c'; x.font = '700 24px "DIN Alternate","Arial Narrow",sans-serif';
    x.fillText('FORWARD OPERATING BASE · 2035', 560, h * 0.68);
    x.fillStyle = '#a88a68'; x.font = '700 20px "DIN Alternate",sans-serif'; x.textAlign = 'right';
    x.fillText('阿萨拉战区 · 反恐前线', w - 34, h * 0.82);
  }, 1.2);

  function makeStencil(text, sub, color) {
    const c = makeCanvas(1024, 256), x = c.getContext('2d');
    x.clearRect(0, 0, 1024, 256);
    x.fillStyle = color || 'rgba(236,236,226,.82)';
    x.font = '900 132px "DIN Alternate","Arial Narrow",Arial,sans-serif';
    x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText(text, 34, 112);
    x.font = '700 40px "PingFang SC","Microsoft YaHei",sans-serif';
    x.fillText(sub || '', 40, 206);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = MAX_ANISO; t.needsUpdate = true;
    return t;
  }
  TEX.stencilWhite = makeStencil('G.T.I. LOGISTICS', '零号大坝 · 物资转运', 'rgba(235,235,225,.8)');
  TEX.stencilDark = makeStencil('ZERO DAM 07', '封锁区 · 军需仓储', 'rgba(24,26,24,.68)');
  TEX.stencilRed = makeStencil('CAUTION · 07', '弹药 / 危险品', 'rgba(190,52,38,.8)');

  // —— 特效贴图 ——
  function makeRadialTex(size, stops) {
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach((s) => g.addColorStop(s[0], s[1]));
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return canvasTex(c, 1, 1);
  }
  TEX.glow = makeRadialTex(128, [[0, 'rgba(255,236,200,1)'], [0.25, 'rgba(255,200,130,.65)'], [0.6, 'rgba(255,160,80,.16)'], [1, 'rgba(255,140,60,0)']]);
  TEX.dust = makeRadialTex(64, [[0, 'rgba(255,240,215,.9)'], [0.5, 'rgba(255,235,205,.35)'], [1, 'rgba(255,230,200,0)']]);
  TEX.shadow = makeRadialTex(128, [[0, 'rgba(0,0,0,.72)'], [0.55, 'rgba(0,0,0,.42)'], [1, 'rgba(0,0,0,0)']]);
  TEX.smoke = (function () {
    const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
    for (let i = 0; i < 16; i++) {
      const px = S / 2 + rand(-22, 22), py = S / 2 + rand(-22, 22), r = rand(18, 42);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(210,205,196,.26)'); g.addColorStop(1, 'rgba(200,195,188,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    return canvasTex(c, 1, 1);
  })();
  TEX.muzzle = (function () {
    const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    for (let i = 0; i < 9; i++) {
      const a = rand(Math.PI * 2), len = rand(28, 60), wdt = rand(5, 13);
      const g = x.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(0.4, 'rgba(255,170,70,.7)'); g.addColorStop(1, 'rgba(255,110,20,0)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(Math.cos(a + 1.57) * wdt, Math.sin(a + 1.57) * wdt);
      x.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      x.lineTo(Math.cos(a - 1.57) * wdt, Math.sin(a - 1.57) * wdt);
      x.closePath(); x.fill();
    }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 34);
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.35, 'rgba(255,214,130,.9)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 34, 0, Math.PI * 2); x.fill();
    return canvasTex(c, 1, 1);
  })();
  TEX.hole = (function () {
    const S = 64, c = makeCanvas(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(6,6,6,.96)'); g.addColorStop(0.2, 'rgba(12,12,12,.9)'); g.addColorStop(0.42, 'rgba(24,22,20,.5)'); g.addColorStop(1, 'rgba(30,28,25,0)');
    x.fillStyle = g; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(10,10,10,.55)'; x.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const a = rand(Math.PI * 2);
      x.beginPath(); x.moveTo(32 + Math.cos(a) * 5, 32 + Math.sin(a) * 5); x.lineTo(32 + Math.cos(a) * rand(12, 26), 32 + Math.sin(a) * rand(12, 26)); x.stroke();
    }
    return canvasTex(c, 1, 1);
  })();

  /* =========================================================
     03 · 天空、环境与光照
     ========================================================= */
  const skyUniforms = {
    uSunDir: { value: SUN_DIR.clone() }, uTime: { value: 0 },
    uZenith: { value: new T.Vector3(0.13, 0.25, 0.42) }, uMid: { value: new T.Vector3(0.40, 0.53, 0.67) },
    uHorizon: { value: new T.Vector3(0.86, 0.72, 0.57) }, uGlow: { value: new T.Vector3(1.0, 0.55, 0.26) },
    uSunTint: { value: new T.Vector3(1.0, 0.78, 0.52) }, uCloudA: { value: new T.Vector3(0.34, 0.38, 0.46) },
    uCloudB: { value: new T.Vector3(0.99, 0.86, 0.72) }, uHaze: { value: new T.Vector3(0.76, 0.69, 0.61) }
  };
  const skyMaterial = new T.ShaderMaterial({
    uniforms: skyUniforms,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      'varying vec3 vDir;',
      'void main(){',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vDir = wp.xyz - cameraPosition;',
      '  vec4 p = projectionMatrix * viewMatrix * wp;',
      '  gl_Position = p.xyww;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'precision highp float;',
      'uniform vec3 uSunDir; uniform float uTime;',
      'uniform vec3 uZenith, uMid, uHorizon, uGlow, uSunTint, uCloudA, uCloudB, uHaze;',
      'varying vec3 vDir;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);',
      '  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), f.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), f.x), f.y); }',
      'float fbm(vec2 p){ float v = 0.0; float a = 0.5; for(int i=0;i<5;i++){ v += a*noise(p); p = p*2.03 + vec2(13.1, 7.7); a *= 0.5; } return v; }',
      'void main(){',
      '  vec3 dir = normalize(vDir);',
      '  float h = dir.y;',
      '  vec3 sun = normalize(uSunDir);',
      '  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));',
      '  col = mix(col, uZenith, smoothstep(0.16, 0.74, h));',
      '  float sd = max(dot(dir, sun), 0.0);',
      '  col += uGlow * pow(sd, 6.0) * 0.40;',
      '  col += uSunTint * pow(sd, 48.0) * 0.55;',
      '  vec2 uv = dir.xz / (max(h, 0.03) + 0.16) * 0.85;',
      '  float t = uTime * 0.004;',
      '  float f = fbm(uv * 0.75 + vec2(t, 0.0));',
      '  float f2 = fbm(uv * 1.9 + vec2(-t * 0.6, 3.0));',
      '  float cloud = smoothstep(0.46, 0.78, f * 0.72 + f2 * 0.34);',
      '  vec3 cloudLit = mix(uCloudA, uCloudB, smoothstep(0.05, 0.5, h));',
      '  cloudLit += uGlow * pow(sd, 4.0) * 0.42;',
      '  col = mix(col, cloudLit, cloud * 0.86 * smoothstep(0.0, 0.1, h));',
      '  col += vec3(1.0, 0.93, 0.8) * smoothstep(0.9992, 0.9997, dot(dir, sun)) * (1.0 - cloud) * 1.5;',
      '  col = mix(uHaze, col, smoothstep(-0.03, 0.06, h));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  const skyDome = new T.Mesh(new T.SphereGeometry(460, 48, 24), skyMaterial);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const hemiLight = new T.HemisphereLight(0xbdd3ee, 0x6a5c4a, 1.02);
  scene.add(hemiLight);

  const sunLight = new T.DirectionalLight(0xffd0a0, 4.4);
  sunLight.position.set(-38, 46, 28);
  sunLight.target.position.set(0, 0, -10);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -48;
  sunLight.shadow.camera.right = 48;
  sunLight.shadow.camera.top = 48;
  sunLight.shadow.camera.bottom = -48;
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 140;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.055;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fillLight = new T.DirectionalLight(0x9ab8dd, 0.58);
  fillLight.position.set(30, 22, 24);
  scene.add(fillLight);

  // 用程序化天空生成 PBR 环境反射贴图（金属与玻璃真实感的关键）
  (function buildEnvironment() {
    const pmrem = new T.PMREMGenerator(renderer);
    const envScene = new T.Scene();
    const envSky = new T.Mesh(new T.SphereGeometry(60, 32, 16), skyMaterial);
    envScene.add(envSky);
    const ground = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshBasicMaterial({ color: 0x3a352c }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2;
    envScene.add(ground);
    const soft = new T.MeshBasicMaterial({ color: 0xfff1dd });
    const p1 = new T.Mesh(new T.PlaneGeometry(26, 14), soft);
    p1.position.set(16, 22, 20); p1.lookAt(0, 0, 0); envScene.add(p1);
    const soft2 = new T.MeshBasicMaterial({ color: 0xbfd8ff });
    const p2 = new T.Mesh(new T.PlaneGeometry(20, 20), soft2);
    p2.position.set(-24, 18, -10); p2.lookAt(0, 0, 0); envScene.add(p2);
    const envRT = pmrem.fromScene(envScene, 0.035, 0.1, 100);
    scene.environment = envRT.texture;
    pmrem.dispose();
  })();

  /* =========================================================
     04 · 场景：零号大坝封锁区
     ========================================================= */
  TEX.chain = (function () {
    const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    x.strokeStyle = 'rgba(186,194,190,.92)';
    x.lineWidth = 2.2;
    for (let i = -S; i < S * 2; i += 16) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke();
      x.beginPath(); x.moveTo(i, S); x.lineTo(i + S, 0); x.stroke();
    }
    return canvasTex(c, 1, 1);
  })();
  TEX.flag = (function () {
    const c = makeCanvas(256, 160), x = c.getContext('2d');
    x.fillStyle = '#27352f'; x.fillRect(0, 0, 256, 160);
    x.strokeStyle = '#74e3bb'; x.lineWidth = 7; x.strokeRect(8, 8, 240, 144);
    x.strokeStyle = '#d8e2dc'; x.lineWidth = 9;
    x.beginPath(); x.moveTo(128, 26); x.lineTo(180, 112); x.lineTo(76, 112); x.closePath(); x.stroke();
    x.fillStyle = '#e8b34f'; x.fillRect(122, 64, 12, 36); x.fillRect(110, 76, 36, 12);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = MAX_ANISO; t.needsUpdate = true;
    return t;
  })();

  const world = {
    colliders: [],
    mapRects: [],
    surfaces: [],
    beacons: [],
    smoke: [],
    dust: null,
    dustVel: null,
    dustArea: null,
    root: new T.Group()
  };
  scene.add(world.root);

  function addCollider(minX, maxX, minZ, maxZ, y1, type, y0) {
    world.colliders.push({ minX, maxX, minZ, maxZ, y0: y0 || 0, y1: y1 || 3 });
    if (type !== 'boundary' && type !== 'wall') world.mapRects.push({ minX, maxX, minZ, maxZ, type: type || 'prop' });
  }

  // —— 行走表面：水平楼板 + 沿 Z 方向的斜坡（楼梯） ——
  function addFlat(minX, maxX, minZ, maxZ, y) {
    world.surfaces.push({ t: 'flat', minX, maxX, minZ, maxZ, y });
  }
  function addRampZ(minX, maxX, minZ, maxZ, y0, y1) {
    world.surfaces.push({ t: 'ramp', minX, maxX, minZ, maxZ, y0, y1 });
  }
  function surfaceAt(s, x, z) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) return -Infinity;
    if (s.t === 'flat') return s.y;
    const k = (z - s.minZ) / Math.max(0.0001, s.maxZ - s.minZ);
    return lerp(s.y0, s.y1, clamp(k, 0, 1));
  }
  // 返回 (x,z) 处不高于 maxY 的最高可站立表面（地面为 0）
  function supportAt(x, z, maxY) {
    let best = maxY >= 0 ? 0 : -Infinity;
    const list = world.surfaces;
    for (let i = 0; i < list.length; i++) {
      const y = surfaceAt(list[i], x, z);
      if (y <= maxY + 0.001 && y > best) best = y;
    }
    return best;
  }
  function addColliderRot(cx, cz, w, d, rotDeg, y1, type) {
    const odd = Math.abs((rotDeg % 180 + 180) % 180 - 90) < 1;
    const hw = (odd ? d : w) / 2, hd = (odd ? w : d) / 2;
    addCollider(cx - hw, cx + hw, cz - hd, cz + hd, y1, type);
  }

  function addBox(parent, w, h, d, mat, x, y, z, o) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    o = o || {};
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.cast !== false;
    m.receiveShadow = o.recv !== false;
    parent.add(m);
    return m;
  }
  function addCyl(parent, rTop, rBot, h, seg, mat, x, y, z, o) {
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBot, h, seg || 12), mat);
    m.position.set(x || 0, y || 0, z || 0);
    o = o || {};
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.cast !== false;
    m.receiveShadow = o.recv !== false;
    parent.add(m);
    return m;
  }
  function addPlane(parent, w, h, mat, x, y, z, o) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    m.position.set(x || 0, y || 0, z || 0);
    o = o || {};
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = !!o.cast;
    m.receiveShadow = o.recv !== false;
    parent.add(m);
    return m;
  }
  function addBlob(parent, x, z, sx, sz, opacity, y) {
    const mat = new T.MeshBasicMaterial({ map: TEX.shadow, transparent: true, opacity: opacity === undefined ? 0.55 : opacity, depthWrite: false });
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y === undefined ? 0.02 : y, z);
    m.scale.set(sx, sz, 1);
    m.renderOrder = 1;
    parent.add(m);
    return m;
  }
  function addGlowSprite(parent, x, y, z, s, opacity) {
    const mat = new T.SpriteMaterial({
      map: TEX.glow, color: 0xffd9a4, transparent: true, opacity: opacity === undefined ? 0.8 : opacity,
      blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
    });
    const sp = new T.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(s, s, 1);
    parent.add(sp);
    return sp;
  }

  function texMat(tex, rx, ry, o) {
    o = o || {};
    const t = rep(tex, rx, ry);
    const m = new T.MeshStandardMaterial({
      map: t,
      color: o.color !== undefined ? o.color : 0xffffff,
      roughness: o.rough !== undefined ? o.rough : 0.82,
      metalness: o.metal !== undefined ? o.metal : 0.05,
      envMapIntensity: o.env !== undefined ? o.env : 1
    });
    if (o.bump) { m.bumpMap = t; m.bumpScale = o.bump; }
    if (o.emissive !== undefined) { m.emissive = new T.Color(o.emissive); m.emissiveIntensity = o.ei !== undefined ? o.ei : 1; }
    if (o.transparent) { m.transparent = true; m.opacity = o.opacity; }
    if (o.side) m.side = o.side;
    return m;
  }
  function signMat(tex, emissive) {
    return new T.MeshStandardMaterial({
      map: tex, roughness: 0.68, metalness: 0.15,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: emissive === undefined ? 0.14 : emissive
    });
  }

  const MATS = {
    concrete: texMat(TEX.concrete, 2.5, 2.5, { rough: 0.93, bump: 0.04 }),
    concreteSmooth: texMat(TEX.concrete, 2, 2, { rough: 0.9, bump: 0.025, color: 0xc4c2ba }),
    concreteApron: texMat(TEX.concrete, 14, 1.6, { rough: 0.92, bump: 0.035, color: 0xb9b7ae }),
    asphalt: texMat(TEX.asphalt, 24, 22, { rough: 0.93, bump: 0.04 }),
    dirt: texMat(TEX.sand, 42, 42, { rough: 1, bump: 0.04 }),
    corrWall: texMat(TEX.corr, 8, 4, { color: 0x78817a, metal: 0.45, rough: 0.52, bump: 0.07 }),
    corrRoof: texMat(TEX.corr, 10, 10, { color: 0x4d555a, metal: 0.55, rough: 0.5, bump: 0.05 }),
    door: texMat(TEX.corr, 1.6, 1.4, { color: 0x80898b, metal: 0.6, rough: 0.45, bump: 0.07 }),
    gate: texMat(TEX.corr, 3.2, 2.2, { color: 0x3a4348, metal: 0.62, rough: 0.46, bump: 0.08 }),
    barrier: texMat(TEX.concrete, 1.3, 1.3, { rough: 0.9, bump: 0.04, color: 0xc9c7bd }),
    hazard: texMat(TEX.hazard, 3, 0.6, { rough: 0.62, metal: 0.2 }),
    hazardLong: texMat(TEX.hazard, 8, 0.5, { rough: 0.62, metal: 0.2 }),
    crate: texMat(TEX.crate, 1, 1, { rough: 0.86, bump: 0.03 }),
    sandbag: texMat(TEX.burlap, 1.6, 0.8, { rough: 0.96, bump: 0.05 }),
    truck: texMat(TEX.metal, 1.6, 1.6, { color: 0x56614a, metal: 0.45, rough: 0.52, bump: 0.03 }),
    truckDark: texMat(TEX.metal, 1.2, 1.2, { color: 0x24282a, metal: 0.6, rough: 0.5 }),
    barrelOlive: texMat(TEX.metal, 1, 1, { color: 0x4f5a42, metal: 0.55, rough: 0.48, bump: 0.03 }),
    barrelOrange: texMat(TEX.metal, 1, 1, { color: 0xa5522b, metal: 0.5, rough: 0.5, bump: 0.03 }),
    barrelBlue: texMat(TEX.metal, 1, 1, { color: 0x3d5364, metal: 0.5, rough: 0.5, bump: 0.03 }),
    steelDark: new T.MeshStandardMaterial({ color: 0x2e3336, metalness: 0.78, roughness: 0.46 }),
    steelPainted: new T.MeshStandardMaterial({ color: 0x4c564a, metalness: 0.42, roughness: 0.56 }),
    steelGray: new T.MeshStandardMaterial({ color: 0x7b8487, metalness: 0.72, roughness: 0.42 }),
    steelYellow: new T.MeshStandardMaterial({ color: 0xb08f33, metalness: 0.38, roughness: 0.52 }),
    pipeGreen: new T.MeshStandardMaterial({ color: 0x455a52, metalness: 0.55, roughness: 0.48 }),
    pipeBlue: new T.MeshStandardMaterial({ color: 0x445866, metalness: 0.6, roughness: 0.45 }),
    rubber: new T.MeshStandardMaterial({ color: 0x161819, metalness: 0.05, roughness: 0.95 }),
    tarp: texMat(TEX.burlap, 2.2, 2.2, { color: 0x5f6148, rough: 0.95 }),
    glass: new T.MeshStandardMaterial({ color: 0x101c24, metalness: 0.9, roughness: 0.1, envMapIntensity: 1.5, emissive: 0x243848, emissiveIntensity: 0.35 }),
    glassLit: new T.MeshStandardMaterial({ color: 0x5a4324, metalness: 0.3, roughness: 0.25, emissive: 0xffb45e, emissiveIntensity: 1.5 }),
    lamp: new T.MeshBasicMaterial({ color: 0xfff0cf, toneMapped: false }),
    lampCool: new T.MeshBasicMaterial({ color: 0xcfe8ff, toneMapped: false }),
    beacon: new T.MeshBasicMaterial({ color: 0xff3a2b, toneMapped: false }),
    lampHousing: new T.MeshStandardMaterial({ color: 0x272b2c, metalness: 0.7, roughness: 0.45 }),
    paintYellow: new T.MeshBasicMaterial({ color: 0xc8a23c, transparent: true, opacity: 0.72 }),
    paintWhite: new T.MeshBasicMaterial({ color: 0xd8d5c6, transparent: true, opacity: 0.62 }),
    puddle: new T.MeshStandardMaterial({ color: 0x171c21, metalness: 0.95, roughness: 0.045, transparent: true, opacity: 0.72, envMapIntensity: 1.7, depthWrite: false }),
    signDam: signMat(TEX.signDam, 0.18),
    signWarehouse: signMat(TEX.signWarehouse, 0.16),
    signCommand: signMat(TEX.signCommand, 0.2),
    signRestricted: signMat(TEX.signRestricted, 0.16),
    signSpace: signMat(TEX.signSpace, 0.2),
    signBakkesh: signMat(TEX.signBakkesh, 0.18),
    signAsala: signMat(TEX.signAsala, 0.18),
    stencilWhite: new T.MeshStandardMaterial({ map: TEX.stencilWhite, transparent: true, roughness: 0.7, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    stencilDark: new T.MeshStandardMaterial({ map: TEX.stencilDark, transparent: true, roughness: 0.75, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    stencilRed: new T.MeshStandardMaterial({ map: TEX.stencilRed, transparent: true, roughness: 0.7, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    chain: new T.MeshStandardMaterial({ map: rep(TEX.chain, 30, 2.4), transparent: true, alphaTest: 0.2, side: T.DoubleSide, metalness: 0.5, roughness: 0.55 }),
    flag: new T.MeshStandardMaterial({ map: TEX.flag, side: T.DoubleSide, roughness: 0.85, metalness: 0 })
  };
  const containerMats = {
    tan: texMat(TEX.corr, 3.2, 1.1, { color: 0xb28052, metal: 0.48, rough: 0.56, bump: 0.085 }),
    olive: texMat(TEX.corr, 3.2, 1.1, { color: 0x62705a, metal: 0.48, rough: 0.56, bump: 0.085 }),
    rust: texMat(TEX.corr, 3.2, 1.1, { color: 0x914d37, metal: 0.45, rough: 0.6, bump: 0.085 }),
    blue: texMat(TEX.corr, 3.2, 1.1, { color: 0x546a77, metal: 0.5, rough: 0.54, bump: 0.085 })
  };

  /* ---------- 地面、标线与积水 ---------- */
  function buildGround() {
    const g = new T.Group(); world.root.add(g);
    addPlane(g, 620, 620, MATS.dirt, 0, -0.05, -20, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 82, 74, MATS.asphalt, 0, 0, -3.5, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 82, 6.2, MATS.concreteApron, 0, 0.012, -36.6, { rx: -Math.PI / 2, cast: false });
    // 中央通道虚线
    for (let z = 29; z > -33; z -= 4.4) {
      addPlane(g, 0.16, 2.2, MATS.paintYellow, 0, 0.016, z, { rx: -Math.PI / 2, cast: false, recv: false });
    }
    // 出生区斑马线
    for (let i = 0; i < 6; i++) {
      addPlane(g, 0.42, 2.6, MATS.paintWhite, -2.5 + i * 1.0, 0.017, 20.4, { rx: -Math.PI / 2, cast: false, recv: false });
    }
    // 仓库前黄色停车线
    for (let i = 0; i < 5; i++) {
      addPlane(g, 0.12, 4.0, MATS.paintYellow, -18.2, 0.016, -19.5 + i * 3.4, { rx: -Math.PI / 2, cast: false, recv: false });
    }
    // 水洼
    const puddles = [[2.4, 16.6, 2.0, 1.05], [-5.6, 3.9, 1.5, 0.8], [15.4, -8.2, 2.2, 1.1], [-15.2, -19.4, 1.7, 0.9], [4.2, -12.6, 1.3, 0.7]];
    puddles.forEach((p) => {
      const m = new T.Mesh(new T.CircleGeometry(1, 28), MATS.puddle);
      m.rotation.x = -Math.PI / 2;
      m.position.set(p[0], 0.022, p[1]);
      m.scale.set(p[2], p[3], 1);
      m.renderOrder = 2;
      g.add(m);
    });
  }

  /* ---------- 大坝 ---------- */
  function buildDam() {
    const g = new T.Group(); g.position.set(0, 0, 0); world.root.add(g);
    const damMat = texMat(TEX.concrete, 24, 6.5, { rough: 0.93, bump: 0.06, color: 0xb9b6ac });
    const damDark = texMat(TEX.concrete, 4, 4, { rough: 0.92, bump: 0.04, color: 0x8f908a });
    const H = 36;
    addBox(g, 152, H, 12, damMat, 0, H / 2, -53, { cast: true });
    addCollider(-76, 76, -59, -47, H, 'boundary');
    // 扶壁
    for (let i = 0; i < 11; i++) {
      const x = -60 + i * 12;
      addBox(g, 2.6, H, 3.0, damDark, x, H / 2, -46.2, { cast: true });
    }
    addCollider(-76, 76, -47.4, -44.6, H, 'boundary');
    // 顶部道路、护墙与栏杆
    addBox(g, 154, 1.2, 5.4, damDark, 0, H + 0.2, -47.6, { cast: false });
    addBox(g, 154, 0.9, 0.5, damDark, 0, H + 1.2, -45.2, { cast: false });
    for (let i = 0; i < 31; i++) {
      addCyl(g, 0.07, 0.07, 1.5, 6, MATS.steelDark, -75 + i * 5, H + 1.9, -45.0, { cast: false });
    }
    addBox(g, 154, 0.09, 0.09, MATS.steelDark, 0, H + 2.6, -45.0, { cast: false });
    addBox(g, 154, 0.07, 0.07, MATS.steelDark, 0, H + 2.05, -45.0, { cast: false });
    // 泄洪闸
    [-25, -8.5, 8.5, 25].forEach((gx, gi) => {
      addBox(g, 11.5, 13.5, 0.7, MATS.gate, gx, 7.6, -46.86, { cast: false });
      for (let r = 0; r < 6; r++) {
        addBox(g, 11.7, 0.38, 0.34, MATS.steelDark, gx, 2.3 + r * 2.2, -46.5, { cast: false });
      }
      addBox(g, 0.5, 14.2, 0.5, damDark, gx - 5.9, 7.6, -46.4, { cast: false });
      addBox(g, 0.5, 14.2, 0.5, damDark, gx + 5.9, 7.6, -46.4, { cast: false });
      addBox(g, 12.6, 0.5, 0.9, damDark, gx, 14.8, -46.4, { cast: false });
      // 顶部启闭机房与警示灯
      addBox(g, 2.2, 1.6, 2.0, MATS.steelPainted, gx - 4.6, 16.2, -46.3, { cast: false });
      addBox(g, 2.2, 1.6, 2.0, MATS.steelPainted, gx + 4.6, 16.2, -46.3, { cast: false });
      if (gi % 2 === 0) {
        const b = addBox(g, 0.34, 0.34, 0.34, MATS.beacon, gx, 17.4, -46.2, { cast: false });
        world.beacons.push({ mat: b.material, phase: gi, base: 1 });
        addGlowSprite(g, gx, 17.4, -45.9, 3.2, 0.45).material.color.setHex(0xff5038);
      }
    });
    // 检修走道
    addBox(g, 152, 0.45, 2.0, MATS.steelPainted, 0, 18.4, -46.1, { cast: false });
    for (let i = 0; i < 51; i++) {
      addBox(g, 0.06, 1.1, 0.06, MATS.steelDark, -75 + i * 3, 19.2, -45.15, { cast: false });
    }
    addBox(g, 152, 0.07, 0.07, MATS.steelDark, 0, 19.75, -45.15, { cast: false });
    // 大坝标牌
    addPlane(g, 27, 4.75, MATS.signDam, 0, 25.6, -44.56, { ry: 0, cast: false, recv: false });
    addBox(g, 28, 5.6, 0.25, MATS.steelDark, 0, 25.6, -44.72, { cast: false });
    addBox(g, 28.6, 0.3, 0.9, MATS.steelDark, 0, 22.65, -44.6, { cast: false });
    addBox(g, 28.6, 0.3, 0.9, MATS.steelDark, 0, 28.55, -44.6, { cast: false });
    // 巨大的输水钢管
    [-38, -35, -32].forEach((px) => {
      addCyl(g, 1.08, 1.08, 21, 20, MATS.pipeBlue, px, 10.5, -46.0, { cast: true });
      addCyl(g, 1.22, 1.22, 0.5, 20, MATS.steelDark, px, 6.5, -46.0, { cast: false });
      addCyl(g, 1.22, 1.22, 0.5, 20, MATS.steelDark, px, 15.5, -46.0, { cast: false });
      addCyl(g, 1.08, 1.08, 0.6, 20, MATS.steelDark, px, 21.1, -46.0, { cast: false, rx: Math.PI / 2 });
    });
    addCyl(g, 1.08, 1.08, 28, 20, MATS.pipeBlue, -25, 22.6, -46.0, { rz: Math.PI / 2, cast: false });
    // 坝顶控制室与天线
    addBox(g, 11, 4.2, 6, damDark, 47, H + 2.6, -51, { cast: false });
    addBox(g, 11.8, 0.4, 6.8, MATS.corrRoof, 47, H + 4.9, -51, { cast: false });
    addBox(g, 4.2, 1.3, 0.15, MATS.glassLit, 46, H + 2.8, -47.95, { cast: false });
    addCyl(g, 0.09, 0.09, 9, 6, MATS.steelDark, 50.5, H + 9.4, -51, { cast: false });
    addBox(g, 3.4, 0.08, 0.08, MATS.steelDark, 50.5, H + 11.2, -51, { cast: false });
    addBox(g, 2.2, 0.08, 0.08, MATS.steelDark, 50.5, H + 10.2, -51, { cast: false });
    // 坝底基座与警示带
    addBox(g, 152, 2.4, 6.4, damDark, 0, 1.2, -43.2, { cast: false });
    addPlane(g, 152, 0.7, MATS.hazardLong, 0, 2.44, -40.05, { rx: -Math.PI / 2, cast: false, recv: false });
    // 坝体壁灯
    [-42, -20, 0, 20, 42].forEach((lx, i) => {
      addBox(g, 0.55, 0.8, 0.35, MATS.lampHousing, lx, 16.2, -46.7, { cast: false });
      addBox(g, 0.4, 0.55, 0.08, i % 2 ? MATS.lamp : MATS.lampCool, lx, 16.15, -46.5, { cast: false });
      addGlowSprite(g, lx, 16.1, -46.2, 4.2, 0.42);
    });
  }

  /* ---------- 北侧围栏 ---------- */
  function buildNorthFence() {
    const g = new T.Group(); world.root.add(g);
    const z = -39.9;
    for (let x = -39; x <= 39; x += 3.25) {
      addCyl(g, 0.055, 0.065, 2.7, 6, MATS.steelDark, x, 1.35, z, { cast: true });
      addBox(g, 0.09, 0.09, 0.09, MATS.steelDark, x, 2.72, z, { cast: false, ry: Math.PI / 4 });
    }
    addBox(g, 79, 0.075, 0.075, MATS.steelDark, 0, 2.55, z, { cast: false });
    addBox(g, 79, 0.06, 0.06, MATS.steelDark, 0, 0.25, z, { cast: false });
    const mesh = addPlane(g, 79, 2.45, MATS.chain, 0, 1.38, z, { cast: false, recv: false });
    mesh.material.side = T.DoubleSide;
    addCollider(-40, 40, z - 0.25, z + 0.25, 2.7, 'boundary');
    // 禁止通行牌
    [-22, 0, 22].forEach((x) => {
      addPlane(g, 2.4, 0.75, MATS.signRestricted, x, 1.55, z + 0.07, { cast: false, recv: false });
    });
    // 铁丝网顶部
    for (let x = -38; x <= 38; x += 1.0) {
      addCyl(g, 0.11, 0.11, 0.9, 5, MATS.steelGray, x, 2.78, z, { rz: Math.PI / 2, cast: false });
    }
  }

  /* ---------- 01 号仓库 ---------- */
  function buildWarehouse() {
    const g = new T.Group(); g.position.set(0, 0, 0); world.root.add(g);
    const cx = -29, cz = -10, W = 18, D = 24, H = 9.6;
    addBox(g, W, H, D, MATS.corrWall, cx, H / 2, cz, { cast: true });
    addBox(g, W + 0.34, 1.2, D + 0.34, MATS.concrete, cx, 0.6, cz, { cast: true });
    addBox(g, W + 1.3, 0.5, D + 1.3, MATS.corrRoof, cx, H + 0.25, cz, { cast: true });
    addBox(g, W + 1.5, 0.28, 0.3, MATS.steelDark, cx, H + 0.58, cz + D / 2 + 0.55, { cast: false });
    addBox(g, W + 1.5, 0.28, 0.3, MATS.steelDark, cx, H + 0.58, cz - D / 2 - 0.55, { cast: false });
    // 角柱
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
      addBox(g, 0.42, H + 0.1, 0.42, MATS.steelPainted, cx + c[0] * W / 2, H / 2, cz + c[1] * D / 2, { cast: true });
    });
    // 屋顶通风器
    [-16, -10, -4].forEach((vz) => {
      addCyl(g, 0.55, 0.55, 1.0, 14, MATS.steelGray, cx - 3, H + 1.0, vz, { cast: false });
      addCyl(g, 0.72, 0.72, 0.16, 14, MATS.steelDark, cx - 3, H + 1.56, vz, { cast: false });
    });
    // 东立面（面向院子）
    const fx = cx + W / 2 + 0.06;
    // 卷帘门 x2
    [-14.6, -5.4].forEach((dz) => {
      addBox(g, 0.16, 5.4, 5.2, MATS.door, fx, 2.85, dz, { cast: false });
      addBox(g, 0.42, 5.8, 0.34, MATS.steelPainted, fx + 0.1, 2.9, dz - 2.75, { cast: false });
      addBox(g, 0.42, 5.8, 0.34, MATS.steelPainted, fx + 0.1, 2.9, dz + 2.75, { cast: false });
      addBox(g, 0.46, 0.46, 5.9, MATS.steelPainted, fx + 0.1, 5.85, dz, { cast: false });
      addPlane(g, 5.0, 0.42, MATS.hazard, fx + 0.1, 5.48, dz, { ry: Math.PI / 2, cast: false, recv: false });
      addBox(g, 0.5, 0.2, 5.2, MATS.steelDark, fx + 0.12, 5.32, dz, { cast: false });
      addBlob(g, fx + 1.2, dz, 5.8, 2.6, 0.3, 0.024);
    });
    // 人员门与门灯
    addBox(g, 0.14, 2.35, 1.15, MATS.steelPainted, fx, 1.2, -9.9, { cast: false });
    addBox(g, 0.16, 0.12, 0.16, MATS.steelGray, fx + 0.08, 1.15, -9.55, { cast: false });
    // 高窗
    [-19.2, -17.2, 0.2].forEach((wz) => {
      addBox(g, 0.12, 1.2, 1.55, MATS.glass, fx, 6.9, wz, { cast: false });
      addBox(g, 0.18, 1.36, 0.1, MATS.steelDark, fx + 0.02, 6.9, wz - 0.82, { cast: false });
      addBox(g, 0.18, 1.36, 0.1, MATS.steelDark, fx + 0.02, 6.9, wz + 0.82, { cast: false });
    });
    // 仓库招牌
    addBox(g, 0.22, 2.1, 8.9, MATS.steelDark, fx + 0.02, 7.2, -9.9, { cast: false });
    addPlane(g, 8.5, 1.72, MATS.signWarehouse, fx + 0.15, 7.2, -9.9, { ry: Math.PI / 2, cast: false, recv: false });
    // 壁灯
    [-17.0, -3.0].forEach((lz) => {
      addBox(g, 0.35, 0.4, 0.42, MATS.lampHousing, fx + 0.12, 5.1, lz, { cast: false });
      addBox(g, 0.08, 0.28, 0.3, MATS.lamp, fx + 0.32, 5.1, lz, { cast: false });
      addGlowSprite(g, fx + 0.6, 5.05, lz, 3.2, 0.55);
    });
    // 落水管与电箱
    addCyl(g, 0.11, 0.11, H + 0.3, 8, MATS.steelDark, fx + 0.15, H / 2 + 0.2, 1.2, { cast: false });
    addCyl(g, 0.11, 0.11, H + 0.3, 8, MATS.steelDark, fx + 0.15, H / 2 + 0.2, -21.2, { cast: false });
    addBox(g, 0.28, 1.1, 0.8, MATS.steelGray, fx + 0.12, 2.0, -20.4, { cast: false });
    // 南立面
    const fz = cz + D / 2 + 0.06;
    addPlane(g, 11.5, 2.9, MATS.stencilDark, cx + 1.2, 7.2, fz + 0.02, { cast: false, recv: false });
    [-33.6, -30.8, -28, -25.2].forEach((wx) => {
      addBox(g, 1.55, 1.2, 0.12, wx === -28 ? MATS.glassLit : MATS.glass, wx, 6.9, fz, { cast: false });
      addBox(g, 0.1, 1.36, 0.18, MATS.steelDark, wx - 0.82, 6.9, fz + 0.02, { cast: false });
      addBox(g, 0.1, 1.36, 0.18, MATS.steelDark, wx + 0.82, 6.9, fz + 0.02, { cast: false });
    });
    addBox(g, 0.16, 5.2, 4.8, MATS.door, cx - 3, 2.75, fz, { cast: false });
    addPlane(g, 4.8, 0.42, MATS.hazard, cx - 3, 5.38, fz + 0.04, { cast: false, recv: false });
    addBlob(g, cx, cz, W + 7, D + 6, 0.34, 0.019);
    addCollider(cx - W / 2 - 0.1, cx + W / 2 + 0.1, cz - D / 2 - 0.1, cz + D / 2 + 0.1, H + 0.5, 'building');
  }

  /* ---------- 指挥中心 ---------- */
  function buildCommandCenter() {
    const g = new T.Group(); world.root.add(g);
    const cx = 29, cz = -8, W = 18, D = 22, H = 11.2;
    const wallMat = texMat(TEX.concrete, 3.2, 2.4, { rough: 0.9, bump: 0.035, color: 0xb6b2a6 });
    addBox(g, W, H, D, wallMat, cx, H / 2, cz, { cast: true });
    addBox(g, W + 0.3, 1.3, D + 0.3, MATS.concrete, cx, 0.65, cz, { cast: true });
    // 层间腰线
    addBox(g, W + 0.35, 0.3, D + 1.5, MATS.concreteSmooth, cx, 4.35, cz, { cast: false });
    addBox(g, W + 1.5, 0.3, D + 0.35, MATS.concreteSmooth, cx, 4.35, cz, { cast: false });
    addBox(g, W + 0.35, 0.3, D + 0.35, MATS.concreteSmooth, cx, 8.2, cz, { cast: false });
    // 女儿墙
    addBox(g, W + 0.5, 0.75, 0.4, MATS.concreteSmooth, cx, H + 0.37, cz - D / 2, { cast: false });
    addBox(g, W + 0.5, 0.75, 0.4, MATS.concreteSmooth, cx, H + 0.37, cz + D / 2, { cast: false });
    addBox(g, 0.4, 0.75, D + 0.5, MATS.concreteSmooth, cx - W / 2, H + 0.37, cz, { cast: false });
    addBox(g, 0.4, 0.75, D + 0.5, MATS.concreteSmooth, cx + W / 2, H + 0.37, cz, { cast: false });

    // 西立面窗（两排）
    const fx = cx - W / 2 - 0.055;
    const winZ1 = [-16.4, -13.0, -2.2, 1.0];
    const winZ2 = [-16.4, -13.0, -9.6, -2.2, 1.0];
    winZ1.forEach((wz, i) => addWindowX(g, fx, 2.2, wz, i === 2));
    winZ2.forEach((wz, i) => addWindowX(g, fx, 6.35, wz, i === 1 || i === 3));
    // 南立面窗
    const fz = cz + D / 2 + 0.055;
    [-2.0, 2.6].forEach((wx, i) => addWindowZ(g, wx + cx, 2.2, fz, i === 1));
    [-2.0, 2.6, 6.2].forEach((wx, i) => addWindowZ(g, wx + cx, 6.35, fz, i === 0));

    // 入口雨棚与台阶
    addBox(g, 3.4, 0.26, 5.6, MATS.concreteSmooth, 18.4, 4.45, -6.2, { cast: true });
    addBox(g, 3.5, 0.42, 5.7, MATS.steelDark, 18.4, 4.66, -6.2, { cast: false });
    addCyl(g, 0.13, 0.13, 4.3, 10, MATS.steelPainted, 17.0, 2.2, -8.5, { cast: true });
    addCyl(g, 0.13, 0.13, 4.3, 10, MATS.steelPainted, 17.0, 2.2, -3.9, { cast: true });
    addBox(g, 0.7, 0.18, 5.2, MATS.concreteSmooth, 19.45, 0.52, -6.2, { cast: false });
    addBox(g, 0.7, 0.36, 5.2, MATS.concreteSmooth, 18.95, 0.34, -6.2, { cast: false });
    addBox(g, 0.7, 0.18, 5.2, MATS.concreteSmooth, 18.45, 0.16, -6.2, { cast: false });
    addBox(g, 0.14, 2.5, 2.1, MATS.gate, fx - 0.06, 1.45, -6.2, { cast: false });
    addBox(g, 0.1, 1.1, 0.16, MATS.steelGray, fx - 0.16, 1.4, -5.6, { cast: false });
    // 指挥中心招牌
    addBox(g, 0.24, 1.7, 7.6, MATS.steelDark, fx - 0.02, 5.55, -6.2, { cast: false });
    addPlane(g, 7.2, 1.24, MATS.signCommand, fx - 0.16, 5.55, -6.2, { ry: -Math.PI / 2, cast: false, recv: false });
    addBox(g, 0.12, 0.2, 0.5, MATS.lamp, 17.1, 4.32, -6.2, { cast: false });
    addGlowSprite(g, 17.1, 4.05, -6.2, 4.4, 0.6);

    // 南侧室外钢梯
    const stMat = MATS.steelPainted;
    for (let i = 0; i < 12; i++) {
      addBox(g, 1.0, 0.1, 0.34, stMat, 21.3 + i * 0.27, 0.28 + i * 0.31, 3.7, { cast: true });
    }
    addBox(g, 0.14, 4.6, 0.22, stMat, 24.2, 2.1, 3.35, { rz: -0.76, cast: false });
    addBox(g, 0.14, 4.6, 0.22, stMat, 24.2, 2.1, 4.1, { rz: -0.76, cast: false });
    addBox(g, 2.0, 0.14, 1.5, stMat, 26.0, 4.06, 3.75, { cast: true });
    for (const rz of [3.1, 4.4]) {
      addCyl(g, 0.04, 0.04, 1.1, 6, MATS.steelDark, 26.9, 4.62, rz, { cast: false });
      addCyl(g, 0.04, 0.04, 1.1, 6, MATS.steelDark, 25.2, 4.62, rz, { cast: false });
      addBox(g, 1.8, 0.05, 0.05, MATS.steelDark, 26.05, 5.15, rz, { cast: false });
    }
    addCollider(cx - W / 2 - 0.15, cx + W / 2 + 0.15, cz - D / 2 - 0.15, cz + D / 2 + 0.15, H + 0.8, 'building');
    addCollider(18.2, 20.0, -8.8, -3.6, 4.4, 'cover');
    addCollider(20.6, 27.1, 3.05, 4.5, 4.6, 'cover');

    // 屋顶设备
    addBox(g, 3.4, 1.5, 2.2, MATS.steelGray, 24.5, H + 1.1, -14.5, { cast: true });
    addBox(g, 3.0, 1.3, 2.0, MATS.steelGray, 30, H + 1.0, -12.5, { cast: true });
    for (let i = 0; i < 4; i++) addBox(g, 2.6, 0.08, 0.08, MATS.steelDark, 24.5, H + 0.9 + i * 0.22, -13.38, { cast: false });
    addCyl(g, 1.1, 1.1, 2.2, 16, MATS.pipeBlue, 33, H + 1.55, -15, { cast: true });
    addCyl(g, 1.18, 1.18, 0.16, 16, MATS.steelDark, 33, H + 2.66, -15, { cast: false });
    // 天线与雷达
    addCyl(g, 0.06, 0.1, 7.2, 6, MATS.steelDark, 34.5, H + 4.1, -13.2, { cast: false });
    addBox(g, 2.6, 0.07, 0.07, MATS.steelDark, 34.5, H + 6.6, -13.2, { cast: false });
    addBox(g, 1.8, 0.07, 0.07, MATS.steelDark, 34.5, H + 5.8, -13.2, { cast: false });
    const dish = new T.Mesh(new T.SphereGeometry(1.55, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2.5), MATS.steelGray);
    dish.material = new T.MeshStandardMaterial({ color: 0xd9d6ca, metalness: 0.35, roughness: 0.45, side: T.DoubleSide });
    dish.position.set(25.5, H + 2.3, -10.5);
    dish.rotation.set(-1.05, 0.5, 0.25);
    dish.castShadow = true;
    g.add(dish);
    addCyl(g, 0.07, 0.07, 1.8, 8, MATS.steelDark, 25.5, H + 1.45, -10.5, { cast: false });
    addCyl(g, 1.6, 1.6, 0.25, 18, MATS.concrete, 25.5, H + 0.85, -10.5, { cast: false });
    // 旗杆与旗帜
    addCyl(g, 0.055, 0.075, 6.6, 8, MATS.steelGray, 36.4, H + 3.5, -17.2, { cast: false });
    addCyl(g, 0.16, 0.16, 0.2, 10, MATS.steelDark, 36.4, H + 0.85, -17.2, { cast: false });
    const flag = addPlane(g, 2.3, 1.4, MATS.flag, 35.2, H + 5.75, -17.2, { cast: false, recv: false });
    flag.geometry.translate(1.15, 0, 0);
    flag.position.x = 36.4; flag.rotation.y = 0.12;
    // 屋顶警示灯
    const rb = addCyl(g, 0.14, 0.14, 0.26, 8, MATS.beacon, 34.5, H + 7.85, -13.2, { cast: false });
    world.beacons.push({ mat: rb.material, phase: 0.4, base: 1 });
    addGlowSprite(g, 34.5, H + 7.85, -13.2, 3.0, 0.42).material.color.setHex(0xff5038);

    // 入口两盏暖色聚光
    [17.15, 17.15].forEach((lx, i) => {
      const sl = new T.SpotLight(0xffd09a, 120, 17, 0.72, 0.75, 2);
      sl.position.set(lx, 4.2, i === 0 ? -8.2 : -4.2);
      sl.target.position.set(14.5, 0, -6.2);
      g.add(sl); g.add(sl.target);
    });
    addBlob(g, cx, cz, W + 8, D + 7, 0.36, 0.019);
  }
  function addWindowX(parent, x, y, z, lit) {
    addBox(parent, 0.14, 1.55, 2.0, lit ? MATS.glassLit : MATS.glass, x, y, z, { cast: false });
    addBox(parent, 0.22, 1.75, 0.12, MATS.steelDark, x - 0.02, y, z - 1.06, { cast: false });
    addBox(parent, 0.22, 1.75, 0.12, MATS.steelDark, x - 0.02, y, z + 1.06, { cast: false });
    addBox(parent, 0.22, 0.12, 2.2, MATS.steelDark, x - 0.02, y + 0.84, z, { cast: false });
    addBox(parent, 0.22, 0.12, 2.2, MATS.steelDark, x - 0.02, y - 0.84, z, { cast: false });
    addBox(parent, 0.2, 1.55, 0.07, MATS.steelDark, x - 0.03, y, z, { cast: false });
    addBox(parent, 0.3, 0.16, 2.3, MATS.concreteSmooth, x - 0.04, y - 0.95, z, { cast: false });
  }
  function addWindowZ(parent, x, y, z, lit) {
    addBox(parent, 2.0, 1.55, 0.14, lit ? MATS.glassLit : MATS.glass, x, y, z, { cast: false });
    addBox(parent, 0.12, 1.75, 0.22, MATS.steelDark, x - 1.06, y, z + 0.02, { cast: false });
    addBox(parent, 0.12, 1.75, 0.22, MATS.steelDark, x + 1.06, y, z + 0.02, { cast: false });
    addBox(parent, 2.2, 0.12, 0.22, MATS.steelDark, x, y + 0.84, z + 0.02, { cast: false });
    addBox(parent, 2.2, 0.12, 0.22, MATS.steelDark, x, y - 0.84, z + 0.02, { cast: false });
    addBox(parent, 2.3, 0.16, 0.3, MATS.concreteSmooth, x, y - 0.95, z + 0.04, { cast: false });
  }

  /* ---------- 可进入建筑（真实门窗洞口 / 室内楼梯 / 可上二层） ---------- */
  const _bldStyles = {};
  function styleMats(style) {
    if (_bldStyles[style]) return _bldStyles[style];
    let S;
    if (style === 'brick') {
      S = {
        wall: texMat(TEX.brick, 3.4, 2.6, { rough: 0.94, bump: 0.05, color: 0xe8ddd2 }),
        trim: texMat(TEX.concrete, 2, 2, { color: 0xc9c3b6, rough: 0.9 }),
        sill: texMat(TEX.concrete, 2, 1, { color: 0xbcb5a6, rough: 0.92 }),
        frame: texMat(TEX.wood, 1.2, 2.4, { color: 0x6d5136, rough: 0.8 }),
        roof: texMat(TEX.concrete, 4, 4, { color: 0x6f6a62, rough: 0.92 }),
        floor: texMat(TEX.wood, 2.6, 2.6, { color: 0xb39a74, rough: 0.86 }),
        stair: texMat(TEX.wood, 1.4, 1.4, { color: 0x8a6c48, rough: 0.84 }),
        glass: MATS.glass
      };
    } else if (style === 'plaster') {
      S = {
        wall: texMat(TEX.concrete, 3, 2.4, { color: 0xd9d0bd, rough: 0.95, bump: 0.02 }),
        trim: texMat(TEX.concrete, 2, 2, { color: 0xbdb5a4, rough: 0.9 }),
        sill: texMat(TEX.concrete, 2, 1, { color: 0xcfc7b5, rough: 0.92 }),
        frame: MATS.steelDark,
        roof: texMat(TEX.concrete, 4, 4, { color: 0x7c7a74, rough: 0.92 }),
        floor: texMat(TEX.concrete, 2.6, 2.6, { color: 0xa8a296, rough: 0.88 }),
        stair: texMat(TEX.concrete, 1.3, 1.3, { color: 0xb0aba0, rough: 0.86 }),
        glass: MATS.glass
      };
    } else if (style === 'sand') {
      S = {
        wall: texMat(TEX.sand, 3.4, 2.4, { color: 0xe0bf90, rough: 0.97, bump: 0.03 }),
        trim: texMat(TEX.wood, 1.4, 2.2, { color: 0x6b4f34, rough: 0.82 }),
        sill: texMat(TEX.sand, 2, 1, { color: 0xc9a878, rough: 0.95 }),
        frame: texMat(TEX.wood, 1.2, 2.4, { color: 0x5c4228, rough: 0.82 }),
        roof: texMat(TEX.sand, 4, 4, { color: 0xb99a72, rough: 0.96 }),
        floor: texMat(TEX.sand, 2.8, 2.8, { color: 0xb2946c, rough: 0.94 }),
        stair: texMat(TEX.sand, 1.3, 1.3, { color: 0xa88a62, rough: 0.94 }),
        glass: MATS.glass
      };
    } else if (style === 'metal') {
      S = {
        wall: texMat(TEX.corr, 5, 2.4, { color: 0x88928f, metal: 0.46, rough: 0.5, bump: 0.07 }),
        trim: MATS.steelDark,
        sill: MATS.steelGray,
        frame: MATS.steelDark,
        roof: texMat(TEX.corr, 6, 6, { color: 0x525b5e, metal: 0.55, rough: 0.48, bump: 0.05 }),
        floor: texMat(TEX.metal, 2.8, 2.8, { color: 0x727a7c, metal: 0.42, rough: 0.56 }),
        stair: texMat(TEX.metal, 1.4, 1.4, { color: 0x7b8486, metal: 0.45, rough: 0.52 }),
        glass: MATS.glass
      };
    } else if (style === 'panel') {
      S = {
        wall: texMat(TEX.corr, 5, 2.6, { color: 0xa9b3b5, metal: 0.34, rough: 0.55, bump: 0.05 }),
        trim: texMat(TEX.concrete, 2, 2, { color: 0xb9bfc0, rough: 0.86 }),
        sill: MATS.concreteSmooth,
        frame: MATS.steelDark,
        roof: texMat(TEX.corr, 6, 6, { color: 0x5e686c, metal: 0.5, rough: 0.5, bump: 0.05 }),
        floor: texMat(TEX.concrete, 2.8, 2.8, { color: 0x99a0a1, rough: 0.82 }),
        stair: texMat(TEX.metal, 1.4, 1.4, { color: 0x8b9496, metal: 0.42, rough: 0.52 }),
        glass: MATS.glass
      };
    } else {
      S = {
        wall: texMat(TEX.concrete, 3.2, 2.4, { color: 0xbdbaae, rough: 0.92, bump: 0.035 }),
        trim: MATS.concreteSmooth,
        sill: texMat(TEX.concrete, 2, 1, { color: 0xc6c2b6, rough: 0.92 }),
        frame: MATS.steelDark,
        roof: texMat(TEX.concrete, 4, 4, { color: 0x777670, rough: 0.92 }),
        floor: texMat(TEX.concrete, 2.6, 2.6, { color: 0xa5a298, rough: 0.88 }),
        stair: texMat(TEX.concrete, 1.3, 1.3, { color: 0xb0aca0, rough: 0.86 }),
        glass: MATS.glass
      };
    }
    _bldStyles[style] = S;
    return S;
  }

  const _signPlates = {};
  function signPlate(text, sub, bg, fg) {
    const key = text + '|' + sub + '|' + (bg || '') + '|' + (fg || '');
    if (_signPlates[key]) return _signPlates[key];
    const tex = makeSign(720, 160, bg || '#1b2224', (x, w, h) => {
      x.strokeStyle = fg || '#74e3bb'; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12);
      x.fillStyle = '#f2f5f0'; x.font = '900 70px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText(text, 24, h * 0.5);
      x.fillStyle = fg || '#e8b34f'; x.font = '700 24px "DIN Alternate","Arial Narrow",sans-serif'; x.textAlign = 'right';
      x.fillText(sub || '', w - 24, h * 0.62);
    }, 0.9);
    const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15 });
    _signPlates[key] = mat;
    return mat;
  }

  function buildEnterable(cfg) {
    const C = Object.assign({
      x: 0, z: 0, w: 10, d: 8.4, floors: 1, floorH: 3.3, h: 4.0, style: 'concrete',
      door: 'south', doorOffset: 0, doorW: 1.65, doorH: 2.35, windows: true, lit: true,
      props: true, sign: null, signSub: '', signBg: '', signFg: '', stairSide: 'west',
      awning: false, lightColor: 0xffe0b4, lightIntensity: 15, lamp: true, roofUnit: true
    }, cfg);
    const g = new THREE.Group(); world.root.add(g);
    const SM = styleMats(C.style);
    const WT = 0.34;
    const x0 = C.x - C.w / 2, x1 = C.x + C.w / 2, z0 = C.z - C.d / 2, z1 = C.z + C.d / 2;
    const two = C.floors >= 2;
    const floorH = C.floorH;
    const totalH = two ? floorH + 3.5 : C.h;
    const ix0 = x0 + WT, ix1 = x1 - WT, iz0 = z0 + WT, iz1 = z1 - WT;

    // ---- 墙体分段（含真实门窗洞口，碰撞与视觉一致） ----
    function piece(orient, fixed, a0, a1, yb, yt) {
      if (a1 - a0 < 0.04 || yt - yb < 0.04) return;
      const len = a1 - a0, hh = yt - yb, mid = (a0 + a1) / 2, yc = (yb + yt) / 2;
      if (orient === 'x') {
        addBox(g, len, hh, WT, SM.wall, mid, yc, fixed, { cast: false });
        addCollider(mid - len / 2, mid + len / 2, fixed - WT / 2, fixed + WT / 2, yt, 'wall', yb);
      } else {
        addBox(g, WT, hh, len, SM.wall, fixed, yc, mid, { cast: false });
        addCollider(fixed - WT / 2, fixed + WT / 2, mid - len / 2, mid + len / 2, yt, 'wall', yb);
      }
    }
    function glassPane(orient, fixed, c, yb, yt, w) {
      const gh = yt - yb, yc = (yb + yt) / 2;
      const m = Math.random() < 0.26 ? MATS.glassLit : SM.glass;
      if (orient === 'x') {
        addBox(g, w - 0.08, gh - 0.08, 0.06, m, c, yc, fixed, { cast: false });
        addBox(g, 0.06, gh, WT + 0.06, SM.frame, c, yc, fixed, { cast: false });
        addBox(g, w, gh * 0.42, 0.05, SM.frame, c, yc, fixed, { cast: false });
        addBox(g, w + 0.2, 0.11, WT + 0.16, SM.sill, c, yb - 0.03, fixed, { cast: false });
      } else {
        addBox(g, 0.06, gh - 0.08, w - 0.08, m, fixed, yc, c, { cast: false });
        addBox(g, WT + 0.06, gh, 0.06, SM.frame, fixed, yc, c, { cast: false });
        addBox(g, 0.05, gh * 0.42, w, SM.frame, fixed, yc, c, { cast: false });
        addBox(g, WT + 0.16, 0.11, w + 0.2, SM.sill, fixed, yb - 0.03, c, { cast: false });
      }
    }
    function doorFrame(orient, fixed, c, w, top) {
      const fm = SM.frame;
      if (orient === 'x') {
        addBox(g, 0.15, top, WT + 0.1, fm, c - w / 2, top / 2, fixed, { cast: false });
        addBox(g, 0.15, top, WT + 0.1, fm, c + w / 2, top / 2, fixed, { cast: false });
        addBox(g, w + 0.34, 0.17, WT + 0.14, fm, c, top + 0.02, fixed, { cast: false });
        addBox(g, w, 0.09, WT + 0.44, SM.sill, c, 0.045, fixed, { cast: false });
      } else {
        addBox(g, WT + 0.1, top, 0.15, fm, fixed, top / 2, c - w / 2, { cast: false });
        addBox(g, WT + 0.1, top, 0.15, fm, fixed, top / 2, c + w / 2, { cast: false });
        addBox(g, WT + 0.14, 0.17, w + 0.34, fm, fixed, top + 0.02, c, { cast: false });
        addBox(g, WT + 0.44, 0.09, w, SM.sill, fixed, 0.045, c, { cast: false });
      }
    }
    const winRows = [];
    if (C.windows) {
      winRows.push([1.02, 2.16]);
      if (two) winRows.push([floorH + 1.02, floorH + 2.16]);
    }
    function wallRun(orient, fixed, a0, a1, isDoorWall, doorC) {
      const ops = [];
      const len = a1 - a0;
      if (winRows.length) {
        const n = Math.max(1, Math.floor((len - 1.2) / 3.3));
        for (let i = 0; i < n; i++) {
          const c = a0 + (i + 0.5) * len / n;
          if (isDoorWall && Math.abs(c - doorC) < C.doorW / 2 + 1.15) continue;
          for (const r of winRows) ops.push({ c, w: 1.32, bottom: r[0], top: r[1], kind: 'window' });
        }
      }
      if (isDoorWall) ops.push({ c: doorC, w: C.doorW, bottom: 0, top: C.doorH, kind: 'door' });
      ops.sort((p, q) => p.c - q.c);
      let cur = a0;
      for (const op of ops) {
        const o0 = clamp(op.c - op.w / 2, a0, a1), o1 = clamp(op.c + op.w / 2, a0, a1);
        if (o0 > cur + 0.04) piece(orient, fixed, cur, o0, 0, totalH);
        if (op.bottom > 0.04) piece(orient, fixed, o0, o1, 0, op.bottom);
        if (op.top < totalH - 0.04) piece(orient, fixed, o0, o1, op.top, totalH);
        if (op.kind === 'window') glassPane(orient, fixed, op.c, op.bottom, op.top, op.w);
        else doorFrame(orient, fixed, op.c, op.w, op.top);
        cur = Math.max(cur, o1);
      }
      if (cur < a1 - 0.04) piece(orient, fixed, cur, a1, 0, totalH);
    }
    const dSide = C.door;
    const doorC = (dSide === 'south' || dSide === 'north') ? clamp(C.x + C.doorOffset, x0 + 1.3, x1 - 1.3) : clamp(C.z + C.doorOffset, z0 + 1.3, z1 - 1.3);
    wallRun('x', z1 - WT / 2, x0, x1, dSide === 'south', doorC);
    wallRun('x', z0 + WT / 2, x0, x1, dSide === 'north', doorC);
    wallRun('z', x1 - WT / 2, z0 + WT, z1 - WT, dSide === 'east', doorC);
    wallRun('z', x0 + WT / 2, z0 + WT, z1 - WT, dSide === 'west', doorC);
    // 墙角装饰柱
    [[x0, z0], [x0, z1], [x1, z0], [x1, z1]].forEach((p) => {
      addBox(g, 0.42, totalH + 0.06, 0.42, SM.trim, p[0], totalH / 2, p[1], { cast: false });
    });
    // 腰线
    if (two) {
      addBox(g, C.w + 0.16, 0.16, C.d + 0.16, SM.trim, C.x, floorH - 0.08, C.z, { cast: false });
    }

    // ---- 二层楼板 + 楼梯井 + 直跑楼梯 ----
    const side = dSide === 'west' ? 'east' : dSide === 'east' ? 'west' : C.stairSide;
    let holeZ0 = 0, holeZ1 = 0, sx0 = 0, sx1 = 0;
    if (two) {
      const run = 5.2;
      const stairW = 1.62;
      sx0 = side === 'west' ? ix0 + 0.14 : ix1 - 0.14 - stairW;
      sx1 = sx0 + stairW;
      holeZ0 = iz0 + 0.66;
      holeZ1 = holeZ0 + run + 0.32;
      const rise = floorH;
      const slabT = 0.24;
      const slabY = floorH - slabT / 2;
      const parts = [];
      if (holeZ1 < iz1 - 0.05) parts.push([ix0, ix1, holeZ1, iz1]);      // 南侧楼板
      if (holeZ0 > iz0 + 0.05) parts.push([ix0, ix1, iz0, holeZ0]);      // 北侧楼板（楼梯口平台）
      if (sx0 > ix0 + 0.05) parts.push([ix0, sx0, holeZ0, holeZ1]);      // 楼梯井西侧
      if (sx1 < ix1 - 0.05) parts.push([sx1, ix1, holeZ0, holeZ1]);      // 楼梯井东侧
      parts.forEach((p) => {
        addBox(g, p[1] - p[0], slabT, p[3] - p[2], SM.floor, (p[0] + p[1]) / 2, slabY, (p[2] + p[3]) / 2, { cast: false });
        addBox(g, p[1] - p[0] + 0.02, 0.05, 0.1, SM.trim, (p[0] + p[1]) / 2, floorH - slabT - 0.025, p[2] + 0.02, { cast: false });
        addCollider(p[0], p[1], p[2], p[3], floorH, 'wall', floorH - slabT);
        addFlat(p[0], p[1], p[2], p[3], floorH);
      });
      // 楼梯斜坡表面（南低北高）
      addRampZ(sx0, sx1, holeZ0, holeZ1, rise, 0);
      const N = 14, span = holeZ1 - holeZ0, stepD = span / N;
      const sm = SM.stair;
      for (let i = 0; i < N; i++) {
        const zc = holeZ1 - (i + 0.5) * stepD;
        const top = rise * (i + 0.5) / N;
        addBox(g, stairW, top, stepD + 0.012, sm, (sx0 + sx1) / 2, top / 2, zc, { cast: false });
      }
      // 扶手
      const railMat = MATS.steelDark;
      [sx0 + 0.06, sx1 - 0.06].forEach((rx) => {
        gLimb(g, [rx, 0.98, holeZ1 - 0.1], [rx, rise + 0.98, holeZ0 + 0.1], 0.026, railMat, 6);
        gLimb(g, [rx, 0.55, holeZ1 - 0.1], [rx, rise + 0.55, holeZ0 + 0.1], 0.018, railMat, 6);
        for (let k = 0; k <= 3; k++) {
          const kk = k / 3;
          const pz = lerp(holeZ1 - 0.12, holeZ0 + 0.12, kk);
          const py = rise * kk;
          addCyl(g, 0.022, 0.026, 0.98, 6, railMat, rx, py + 0.49, pz, { cast: false });
        }
      });
    }

    // ---- 屋顶、女儿墙、屋顶设备 ----
    addBox(g, C.w + 0.44, 0.3, C.d + 0.44, SM.roof, C.x, totalH + 0.15, C.z, { cast: true });
    addCollider(x0 - 0.22, x1 + 0.22, z0 - 0.22, z1 + 0.22, totalH + 0.32, 'wall', totalH);
    addBox(g, C.w + 0.5, 0.62, 0.28, SM.trim, C.x, totalH + 0.6, z0 - 0.08, { cast: false });
    addBox(g, C.w + 0.5, 0.62, 0.28, SM.trim, C.x, totalH + 0.6, z1 + 0.08, { cast: false });
    addBox(g, 0.28, 0.62, C.d + 0.5, SM.trim, x0 - 0.08, totalH + 0.6, C.z, { cast: false });
    addBox(g, 0.28, 0.62, C.d + 0.5, SM.trim, x1 + 0.08, totalH + 0.6, C.z, { cast: false });
    if (C.roofUnit) {
      const ux = C.x + C.w * 0.2, uz = C.z - C.d * 0.18;
      addBox(g, 1.9, 1.05, 1.5, MATS.steelGray, ux, totalH + 0.82, uz, { cast: true });
      addCyl(g, 0.34, 0.34, 0.14, 12, MATS.steelDark, ux - 0.45, totalH + 1.4, uz, { cast: false });
      addCyl(g, 0.34, 0.34, 0.14, 12, MATS.steelDark, ux + 0.45, totalH + 1.4, uz, { cast: false });
    }

    // ---- 门廊招牌 / 雨棚 ----
    const doorFace = dSide === 'south' ? z1 : dSide === 'north' ? z0 : dSide === 'east' ? x1 : x0;
    const outSign = dSide === 'south' ? 1 : dSide === 'north' ? -1 : dSide === 'east' ? 1 : -1;
    if (C.sign) {
      const sm = signPlate(C.sign, C.signSub, C.signBg, C.signFg);
      const sy = two ? 2.84 : Math.min(totalH - 0.85, 3.15);
      if (dSide === 'south' || dSide === 'north') {
        addBox(g, 3.1, 0.78, 0.1, MATS.steelDark, doorC, sy, doorFace + outSign * 0.05, { cast: false });
        addPlane(g, 2.96, 0.68, sm, doorC, sy, doorFace + outSign * 0.11, { ry: dSide === 'south' ? 0 : Math.PI, cast: false, recv: false });
      } else {
        addBox(g, 0.1, 0.78, 3.1, MATS.steelDark, doorFace + outSign * 0.05, sy, doorC, { cast: false });
        addPlane(g, 2.96, 0.68, sm, doorFace + outSign * 0.11, sy, doorC, { ry: outSign > 0 ? Math.PI / 2 : -Math.PI / 2, cast: false, recv: false });
      }
    }
    if (C.awning) {
      const am = MATS.tarp;
      const ay = Math.min(totalH - 0.6, 2.82);
      if (dSide === 'south') {
        addBox(g, C.doorW + 1.5, 0.07, 1.5, am, doorC, ay, z1 + 0.72, { rx: 0.24, cast: true });
        addCyl(g, 0.035, 0.04, ay, 6, SM.frame, doorC - (C.doorW + 1.2) / 2, ay / 2, z1 + 1.38, { cast: false });
        addCyl(g, 0.035, 0.04, ay, 6, SM.frame, doorC + (C.doorW + 1.2) / 2, ay / 2, z1 + 1.38, { cast: false });
      } else if (dSide === 'west' || dSide === 'east') {
        const xx = dSide === 'east' ? x1 + 0.72 : x0 - 0.72;
        addBox(g, 1.5, 0.07, C.doorW + 1.5, am, xx, ay, doorC, { rz: outSign * -0.24, cast: true });
        const px = dSide === 'east' ? x1 + 1.38 : x0 - 1.38;
        addCyl(g, 0.035, 0.04, ay, 6, SM.frame, px, ay / 2, doorC - (C.doorW + 1.2) / 2, { cast: false });
        addCyl(g, 0.035, 0.04, ay, 6, SM.frame, px, ay / 2, doorC + (C.doorW + 1.2) / 2, { cast: false });
      }
    }

    // ---- 室内灯光 ----
    if (C.lit) {
      if (two) {
        const p1 = new T.PointLight(C.lightColor, C.lightIntensity * 0.62, 11, 1.7);
        p1.position.set(C.x, floorH - 0.55, C.z);
        g.add(p1);
        const p2 = new T.PointLight(C.lightColor, C.lightIntensity * 0.62, 11, 1.7);
        p2.position.set(C.x, totalH - 0.6, C.z);
        g.add(p2);
      } else {
        const pl = new T.PointLight(C.lightColor, C.lightIntensity, 13, 1.7);
        pl.position.set(C.x, Math.max(2.2, totalH - 0.55), C.z);
        g.add(pl);
      }
      if (C.lamp) {
        const lampY = two ? floorH - 0.33 : totalH - 0.24;
        addBox(g, 0.72, 0.07, 0.72, MATS.lampHousing, C.x, lampY + 0.04, C.z, { cast: false });
        addBox(g, 0.56, 0.04, 0.56, MATS.lamp, C.x, lampY - 0.02, C.z, { cast: false });
        if (two) addBox(g, 0.56, 0.04, 0.56, MATS.lamp, C.x, totalH - 0.28, C.z, { cast: false });
      }
    }

    // ---- 室内家具（掩体） ----
    if (C.props) {
      const ox = side === 'west' ? ix1 - 0.5 : ix0 + 0.5;
      // 储物柜
      const cz = iz0 + (side === 'west' ? 1.0 : 1.0);
      addBox(g, 0.86, 1.85, 0.5, SM.trim, ox, 0.925, cz, { cast: true });
      addBox(g, 0.8, 0.06, 0.03, MATS.steelDark, ox, 1.55, cz + (side === 'west' ? 0.26 : -0.26), { cast: false });
      addCollider(ox - 0.44, ox + 0.44, cz - 0.26, cz + 0.26, 1.86, 'cover');
      // 桌子
      const tx = C.x + (side === 'west' ? 1.9 : -1.9), tz = iz1 - 1.35;
      addBox(g, 1.5, 0.08, 0.82, SM.stair, tx, 0.76, tz, { cast: true });
      [[-0.65, -0.32], [0.65, -0.32], [-0.65, 0.32], [0.65, 0.32]].forEach((p) => {
        addBox(g, 0.07, 0.74, 0.07, MATS.steelDark, tx + p[0], 0.37, tz + p[1], { cast: false });
      });
      addCollider(tx - 0.76, tx + 0.76, tz - 0.42, tz + 0.42, 0.82, 'cover');
      // 木箱
      const cx = side === 'west' ? Math.max(ix0 + 0.8, C.x - 1.4) : Math.min(ix1 - 0.8, C.x + 1.4);
      const ccz = iz1 - 1.25;
      addBox(g, 0.86, 0.86, 0.86, MATS.crate, cx, 0.43, ccz, { cast: true, ry: 0.12 });
      addCollider(cx - 0.45, cx + 0.45, ccz - 0.45, ccz + 0.45, 0.88, 'cover');
      if (two) {
        const ux = side === 'west' ? ix1 - 0.75 : ix0 + 0.75;
        const uz = iz0 + 1.05;
        addBox(g, 0.9, 0.72, 0.9, MATS.crate, ux, floorH + 0.36, uz, { cast: true, ry: 0.2 });
        addCollider(ux - 0.48, ux + 0.48, uz - 0.48, uz + 0.48, floorH + 0.74, 'cover', floorH);
        addBox(g, 1.1, 0.72, 0.56, SM.trim, C.x - (side === 'west' ? 1.4 : -1.4), floorH + 0.36, iz1 - 0.8, { cast: true });
        addCollider(C.x - (side === 'west' ? 1.4 : -1.4) - 0.58, C.x - (side === 'west' ? 1.4 : -1.4) + 0.58, iz1 - 1.1, iz1 - 0.5, floorH + 0.74, 'cover', floorH);
      }
    }

    addBlob(g, C.x, C.z, C.w + 4.5, C.d + 4.5, 0.34, 0.019);
    world.mapRects.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, type: 'building' });
    return g;
  }

  /* ---------- 集装箱 ---------- */
  function buildContainer(x, z, rotDeg, colorId, stack, stencilKey) {
    const g = new T.Group();
    const rot = rotDeg * deg;
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    world.root.add(g);
    const CW = 6.1, CH = 2.56, CD = 2.44;
    const mat = containerMats[colorId] || containerMats.tan;
    const frameMat = new T.MeshStandardMaterial({
      color: colorId === 'tan' ? 0x5d4a37 : colorId === 'olive' ? 0x3a4436 : colorId === 'rust' ? 0x4c2c22 : 0x323f47,
      metalness: 0.5, roughness: 0.6
    });
    const stMat = stencilKey === 'dark' ? MATS.stencilDark : stencilKey === 'red' ? MATS.stencilRed : MATS.stencilWhite;
    const count = stack || 1;
    for (let s = 0; s < count; s++) {
      const y0 = s * (CH + 0.04);
      addBox(g, CW, CH, CD, mat, 0, y0 + CH / 2, 0, { cast: true });
      // 顶部与底部横梁
      addBox(g, CW + 0.12, 0.16, CD + 0.1, frameMat, 0, y0 + 0.08, 0, { cast: false });
      addBox(g, CW + 0.12, 0.16, CD + 0.1, frameMat, 0, y0 + CH - 0.08, 0, { cast: false });
      // 四角立柱
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
        addBox(g, 0.17, CH + 0.05, 0.17, frameMat, c[0] * (CW / 2 - 0.045), y0 + CH / 2, c[1] * (CD / 2 - 0.045), { cast: false });
      });
      // 长边侧的竖向加强筋
      for (let i = -2; i <= 2; i++) {
        addBox(g, 0.1, CH - 0.35, 0.06, frameMat, i * 1.05, y0 + CH / 2, CD / 2 + 0.015, { cast: false });
        addBox(g, 0.1, CH - 0.35, 0.06, frameMat, i * 1.05, y0 + CH / 2, -CD / 2 - 0.015, { cast: false });
      }
      // 端部箱门（局部 +X 端）
      const dx = CW / 2 + 0.012;
      addBox(g, 0.07, CH - 0.32, CD / 2 - 0.05, frameMat, dx, y0 + CH / 2, CD / 4 - 0.01, { cast: false });
      addBox(g, 0.07, CH - 0.32, CD / 2 - 0.05, frameMat, dx, y0 + CH / 2, -CD / 4 + 0.01, { cast: false });
      for (const lz of [-0.72, -0.3, 0.3, 0.72]) {
        addCyl(g, 0.035, 0.035, CH - 0.3, 6, MATS.steelGray, dx + 0.06, y0 + CH / 2, lz, { cast: false });
        addBox(g, 0.08, 0.07, 0.26, MATS.steelGray, dx + 0.07, y0 + 1.2, lz + 0.06, { cast: false });
      }
      // 侧面喷码
      addPlane(g, 4.6, 1.15, stMat, -0.45, y0 + 1.45, CD / 2 + 0.04, { cast: false, recv: false });
      addPlane(g, 4.6, 1.15, stMat, -0.45, y0 + 1.45, -CD / 2 - 0.04, { ry: Math.PI, cast: false, recv: false });
    }
    addBlob(g, 0, 0, CW + 2.6, CD + 2.6, 0.46, 0.021);
    addColliderRot(x, z, CW + 0.3, CD + 0.25, rotDeg, count * (CH + 0.04), 'container');
    return g;
  }

  /* ---------- 水泥防撞墩 ---------- */
  let barrierGeo = null;
  function buildBarrier(x, z, rotDeg) {
    if (!barrierGeo) {
      const shape = new T.Shape();
      shape.moveTo(-0.32, 0); shape.lineTo(0.32, 0); shape.lineTo(0.32, 0.14); shape.lineTo(0.13, 0.32);
      shape.lineTo(0.09, 0.9); shape.lineTo(-0.09, 0.9); shape.lineTo(-0.13, 0.32); shape.lineTo(-0.32, 0.14);
      shape.closePath();
      barrierGeo = new T.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false, steps: 1 });
      barrierGeo.translate(0, 0, -1.3);
      barrierGeo.rotateY(Math.PI / 2);
    }
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotDeg * deg;
    world.root.add(g);
    const m = new T.Mesh(barrierGeo, MATS.barrier);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    addBox(g, 2.5, 0.05, 0.12, MATS.hazard, 0, 0.915, 0, { cast: false });
    addBox(g, 0.2, 0.03, 0.2, MATS.steelDark, -0.85, 0.925, 0, { cast: false });
    addBox(g, 0.2, 0.03, 0.2, MATS.steelDark, 0.85, 0.925, 0, { cast: false });
    addBlob(g, 0, 0, 3.4, 1.4, 0.4, 0.022);
    addColliderRot(x, z, 2.7, 0.68, rotDeg, 0.95, 'cover');
  }

  /* ---------- 沙袋墙（实例化） ---------- */
  function buildSandbagWall(x, z, len, rotDeg) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotDeg * deg;
    world.root.add(g);
    const bagsPerRow = Math.max(2, Math.round(len / 0.5));
    const rows = 4;
    const count = bagsPerRow * rows;
    const geo = new T.SphereGeometry(0.3, 10, 8);
    geo.scale(1.0, 0.46, 0.62);
    const inst = new T.InstancedMesh(geo, MATS.sandbag, count);
    inst.castShadow = true; inst.receiveShadow = true;
    const dummy = new T.Object3D();
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const n = bagsPerRow - (r % 2);
      for (let i = 0; i < n; i++) {
        const px = (i - (n - 1) / 2) * (len / bagsPerRow) + rand(-0.02, 0.02);
        const py = 0.14 + r * 0.225;
        dummy.position.set(px, py, rand(-0.07, 0.07));
        dummy.rotation.set(rand(-0.08, 0.08), rand(-0.25, 0.25), rand(-0.1, 0.1));
        dummy.scale.setScalar(rand(0.94, 1.06));
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);
    addColliderRot(x, z, len + 0.15, 0.52, rotDeg, 1.05, 'cover');
  }

  /* ---------- 木箱堆 ---------- */
  function buildCrateCluster(x, z, rotDeg, preset) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotDeg * deg;
    world.root.add(g);
    const S = 1.15;
    const layout = preset || [[-0.62, 0, 0], [0.62, 0.05, 0], [-0.05, 0.1, 1.0]];
    layout.forEach((c) => {
      const m = addBox(g, S, 1.0, S, MATS.crate, c[0], c[2] + 0.5, c[1], { ry: rand(-0.05, 0.05), cast: true });
      addBox(g, S + 0.06, 0.09, S + 0.06, MATS.steelPainted, c[0], c[2] + 0.96, c[1], { cast: false });
      addBox(g, S + 0.06, 0.09, S + 0.06, MATS.steelPainted, c[0], c[2] + 0.06, c[1], { cast: false });
      m.userData.crate = true;
    });
    addBlob(g, 0, 0, 3.2, 2.2, 0.42, 0.023);
    addColliderRot(x, z, 2.55, 1.5, rotDeg, 2.0, 'prop');
  }

  /* ---------- 油桶 ---------- */
  function buildBarrels(x, z, colors) {
    const mats = { olive: MATS.barrelOlive, orange: MATS.barrelOrange, blue: MATS.barrelBlue };
    (colors || ['olive', 'olive']).forEach((c, i) => {
      const bx = x + (i === 0 ? 0 : (i === 1 ? 0.68 : -0.45));
      const bz = z + (i === 0 ? 0 : (i === 1 ? 0.15 : 0.62));
      addCyl(world.root, 0.29, 0.29, 0.9, 16, mats[c] || mats.olive, bx, 0.45, bz, { cast: true });
      addCyl(world.root, 0.305, 0.305, 0.055, 16, MATS.steelDark, bx, 0.86, bz, { cast: false });
      addCyl(world.root, 0.305, 0.305, 0.055, 16, MATS.steelDark, bx, 0.46, bz, { cast: false });
      addCyl(world.root, 0.305, 0.305, 0.055, 16, MATS.steelDark, bx, 0.08, bz, { cast: false });
      addCyl(world.root, 0.05, 0.05, 0.03, 8, MATS.steelGray, bx + 0.12, 0.905, bz, { cast: false });
      addBlob(world.root, bx, bz, 1.1, 1.1, 0.42, 0.024);
    });
    addCollider(x - 0.42, x + 0.98, z - 0.42, z + 1.45, 0.95, 'prop');
  }

  /* ---------- 军用卡车 ---------- */
  function buildTruck(tx, tz, rotDeg) {
    const px = tx === undefined ? -9 : tx, pz = tz === undefined ? 0.5 : tz;
    const g = new T.Group();
    g.position.set(px, 0, pz);
    if (rotDeg) g.rotation.y = rotDeg * deg;
    world.root.add(g);
    // 底盘与车架
    addBox(g, 2.05, 0.42, 5.3, MATS.truckDark, 0, 0.82, 0, { cast: true });
    // 车头
    addBox(g, 2.05, 1.15, 1.55, MATS.truck, 0, 1.62, 1.72, { cast: true });
    addBox(g, 2.0, 0.62, 1.1, MATS.truck, 0, 1.42, 2.72, { cast: true, rx: 0.06 });
    addBox(g, 2.06, 0.3, 0.3, MATS.truckDark, 0, 0.92, 3.24, { cast: true });
    addBox(g, 1.7, 0.46, 0.08, MATS.steelDark, 0, 1.52, 3.3, { cast: false });
    for (let i = 0; i < 5; i++) addBox(g, 1.6, 0.045, 0.1, MATS.steelGray, 0, 1.36 + i * 0.09, 3.32, { cast: false });
    // 挡风玻璃与侧窗
    addBox(g, 1.76, 0.62, 0.08, MATS.glass, 0, 2.06, 2.42, { cast: false, rx: -0.28 });
    addBox(g, 0.06, 0.52, 0.82, MATS.glass, 1.035, 2.0, 1.82, { cast: false });
    addBox(g, 0.06, 0.52, 0.82, MATS.glass, -1.035, 2.0, 1.82, { cast: false });
    addBox(g, 2.1, 0.1, 1.7, MATS.truck, 0, 2.3, 1.74, { cast: true });
    // 车灯
    addBox(g, 0.32, 0.2, 0.08, MATS.lamp, 0.72, 1.55, 3.34, { cast: false });
    addBox(g, 0.32, 0.2, 0.08, MATS.lamp, -0.72, 1.55, 3.34, { cast: false });
    addGlowSprite(g, 0.72, 1.55, 3.45, 1.6, 0.55);
    addGlowSprite(g, -0.72, 1.55, 3.45, 1.6, 0.55);
    // 后视镜
    addBox(g, 0.26, 0.2, 0.06, MATS.truckDark, 1.26, 2.02, 2.2, { cast: false });
    addBox(g, 0.26, 0.2, 0.06, MATS.truckDark, -1.26, 2.02, 2.2, { cast: false });
    // 货厢与帆布篷
    addBox(g, 2.15, 0.5, 3.1, MATS.truck, 0, 1.25, -1.0, { cast: true });
    addBox(g, 2.1, 0.08, 3.05, MATS.truckDark, 0, 1.52, -1.0, { cast: false });
    addBox(g, 2.12, 1.1, 2.95, MATS.tarp, 0, 2.08, -1.0, { cast: true });
    const tarpTop = addCyl(g, 1.06, 1.06, 2.9, 14, MATS.tarp, 0, 2.58, -1.0, { rx: Math.PI / 2, cast: true });
    tarpTop.scale.set(1, 1, 0.52);
    for (let i = 0; i < 4; i++) addBox(g, 2.16, 0.06, 0.07, MATS.truckDark, 0, 2.1, -2.1 + i * 0.74, { cast: false });
    // 车轮
    [[-1.02, 2.0], [1.02, 2.0], [-1.02, -0.6], [1.02, -0.6], [-1.02, -1.7], [1.02, -1.7]].forEach((w) => {
      addCyl(g, 0.5, 0.5, 0.36, 18, MATS.rubber, w[0], 0.5, w[1], { rz: Math.PI / 2, cast: true });
      addCyl(g, 0.24, 0.24, 0.38, 12, MATS.steelGray, w[0] * 1.02, 0.5, w[1], { rz: Math.PI / 2, cast: false });
    });
    // 备胎与天线
    addCyl(g, 0.48, 0.48, 0.3, 18, MATS.rubber, 0, 1.95, -2.72, { rx: Math.PI / 2, cast: false });
    addCyl(g, 0.025, 0.025, 2.2, 6, MATS.steelDark, 0.9, 3.0, 1.2, { cast: false });
    addBlob(g, 0, 0, 3.6, 6.8, 0.5, 0.022);
    const odd = rotDeg && Math.abs((rotDeg % 180 + 180) % 180 - 90) < 1;
    const hw = odd ? 2.85 : 1.22, hd = odd ? 1.22 : 2.85;
    addCollider(px - hw, px + hw, pz - hd, pz + hd, 2.9, 'cover');
  }

  /* ---------- 瞭望塔 ---------- */
  function buildWatchtower(x, z, rotDeg) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotDeg * deg;
    world.root.add(g);
    const legY = 4.4;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
      addBox(g, 0.18, legY + 0.3, 0.18, MATS.steelPainted, c[0] * 1.05, (legY + 0.3) / 2, c[1] * 1.05, { cast: true });
    });
    // 交叉支撑
    [-1, 1].forEach((s) => {
      addBox(g, 0.1, 4.3, 0.1, MATS.steelPainted, 0, 2.1, s * 1.05, { rz: 0.5, cast: false });
      addBox(g, 0.1, 4.3, 0.1, MATS.steelPainted, 0, 2.1, s * 1.05, { rz: -0.5, cast: false });
      addBox(g, 0.1, 4.3, 0.1, MATS.steelPainted, s * 1.05, 2.1, 0, { rx: 0.5, cast: false });
      addBox(g, 0.1, 4.3, 0.1, MATS.steelPainted, s * 1.05, 2.1, 0, { rx: -0.5, cast: false });
    });
    // 平台与护栏
    addBox(g, 3.1, 0.16, 3.1, MATS.steelDark, 0, legY + 0.2, 0, { cast: true });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      addBox(g, 3.0, 0.09, 0.09, MATS.steelPainted, Math.sin(a) * 1.45, legY + 1.2, Math.cos(a) * 1.45, { ry: a, cast: false });
      addBox(g, 3.0, 0.07, 0.07, MATS.steelPainted, Math.sin(a) * 1.45, legY + 0.75, Math.cos(a) * 1.45, { ry: a, cast: false });
    }
    // 屋顶
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
      addBox(g, 0.1, 2.3, 0.1, MATS.steelPainted, c[0] * 1.4, legY + 2.35, c[1] * 1.4, { cast: false });
    });
    addBox(g, 3.6, 0.14, 3.6, MATS.corrRoof, 0, legY + 3.55, 0, { cast: true, rx: 0.05 });
    // 三面挡板
    addBox(g, 3.0, 1.1, 0.08, MATS.corrWall, 0, legY + 0.85, -1.42, { cast: false });
    addBox(g, 0.08, 1.1, 3.0, MATS.corrWall, -1.42, legY + 0.85, 0, { cast: false });
    addBox(g, 0.08, 1.1, 3.0, MATS.corrWall, 1.42, legY + 0.85, 0, { cast: false });
    // 沙袋
    const sand = addBox(g, 2.8, 0.42, 0.34, MATS.sandbag, 0, legY + 0.48, 1.34, { cast: false });
    sand.rotation.x = 0.06;
    // 探照灯
    addBox(g, 0.6, 0.42, 0.5, MATS.lampHousing, 0.95, legY + 2.55, 1.2, { rx: 0.5, cast: false });
    addCyl(g, 0.19, 0.19, 0.06, 12, MATS.lamp, 0.95, legY + 2.4, 1.44, { rx: Math.PI / 2 + 0.5, cast: false });
    addGlowSprite(g, 0.95, legY + 2.35, 1.6, 3.4, 0.62);
    // 爬梯
    for (let i = 0; i < 11; i++) addBox(g, 0.72, 0.05, 0.05, MATS.steelGray, -1.05, 0.45 + i * 0.4, 1.24, { cast: false });
    addBox(g, 0.06, 4.4, 0.06, MATS.steelPainted, -1.42, 2.2, 1.24, { cast: false });
    addBox(g, 0.06, 4.4, 0.06, MATS.steelPainted, -0.68, 2.2, 1.24, { cast: false });
    addBlob(g, 0, 0, 4.6, 4.6, 0.34, 0.022);
    addCollider(x - 1.3, x + 1.3, z - 1.3, z + 1.3, 4.4, 'cover');
  }

  /* ---------- 灯杆 ---------- */
  function buildLamp(x, z, rotDeg) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotDeg * deg;
    world.root.add(g);
    addCyl(g, 0.09, 0.13, 7.4, 10, MATS.steelDark, 0, 3.7, 0, { cast: true });
    addCyl(g, 0.22, 0.28, 0.4, 10, MATS.concrete, 0, 0.2, 0, { cast: true });
    addBox(g, 1.7, 0.1, 0.12, MATS.steelDark, 0.8, 7.3, 0, { cast: false });
    addBox(g, 0.85, 0.16, 0.42, MATS.lampHousing, 1.55, 7.22, 0, { cast: false });
    addBox(g, 0.68, 0.05, 0.3, MATS.lamp, 1.55, 7.12, 0, { cast: false });
    addGlowSprite(g, 1.55, 7.0, 0, 4.6, 0.6);
    addCollider(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 7, 'prop');
  }

  /* ---------- 围墙与大门 ---------- */
  function buildBoundary() {
    const g = new T.Group(); world.root.add(g);
    const wallMat = texMat(TEX.concrete, 16, 1.2, { rough: 0.93, bump: 0.05, color: 0xa8a69c });
    // 南墙（带大门）
    addBox(g, 34, 3.4, 0.55, wallMat, -22, 1.7, 33.6, { cast: true });
    addBox(g, 34, 3.4, 0.55, wallMat, 22, 1.7, 33.6, { cast: true });
    addBox(g, 10, 4.6, 0.8, wallMat, -5.2, 2.3, 33.6, { cast: true });
    addBox(g, 10, 4.6, 0.8, wallMat, 5.2, 2.3, 33.6, { cast: true });
    addBox(g, 10.4, 0.9, 1.0, MATS.concreteSmooth, 0, 5.0, 33.6, { cast: true });
    for (let i = 0; i < 6; i++) {
      addBox(g, 0.4, 4.4, 0.4, MATS.concreteSmooth, -22 + i * 8.8, 2.2, 33.75, { cast: false });
    }
    // 大门（关闭状态）
    const gx0 = -4.6, gx1 = 4.6;
    addBox(g, 4.5, 4.2, 0.2, MATS.gate, gx0 + 2.3, 2.15, 33.55, { cast: false });
    addBox(g, 4.5, 4.2, 0.2, MATS.gate, gx1 - 2.3, 2.15, 33.55, { cast: false });
    addBox(g, 9.2, 0.24, 0.28, MATS.hazard, 0, 0.9, 33.4, { cast: false });
    addBox(g, 9.2, 0.24, 0.28, MATS.hazard, 0, 3.4, 33.4, { cast: false });
    addBox(g, 0.16, 4.2, 0.16, MATS.steelDark, 0, 2.15, 33.4, { cast: false });
    addBlob(g, 0, 34.6, 12, 2.4, 0.4, 0.022);
    addCollider(-40, -5, 33.2, 34, 3.6, 'boundary');
    addCollider(5, 40, 33.2, 34, 3.6, 'boundary');
    // 东墙
    addBox(g, 0.55, 3.4, 73.2, wallMat, 40.2, 1.7, -3.2, { cast: true });
    addCollider(39.9, 40.5, -40, 33.6, 3.6, 'boundary');
    // 西墙
    addBox(g, 0.55, 3.4, 73.2, wallMat, -40.2, 1.7, -3.2, { cast: true });
    addCollider(-40.5, -39.9, -40, 33.6, 3.6, 'boundary');
    // 墙顶铁丝
    for (let z = -38; z <= 32; z += 1.2) {
      addCyl(g, 0.1, 0.1, 0.8, 5, MATS.steelGray, 40.2, 3.75, z, { rz: Math.PI / 2, cast: false });
      addCyl(g, 0.1, 0.1, 0.8, 5, MATS.steelGray, -40.2, 3.75, z, { rz: Math.PI / 2, cast: false });
    }
    // 墙面告示
    addPlane(g, 2.6, 0.82, MATS.signRestricted, 24, 2.0, 33.3, { ry: Math.PI, cast: false, recv: false });
  }

  /* ---------- 远景 / 浮尘 / 烟柱 通用构件 ---------- */
  function makeMountains(peaks, colorA, colorB) {
    const g = new T.Group(); world.root.add(g);
    const m1 = new T.MeshStandardMaterial({ color: colorA, roughness: 1, metalness: 0, flatShading: true });
    const m2 = new T.MeshStandardMaterial({ color: colorB, roughness: 1, metalness: 0, flatShading: true });
    peaks.forEach((p, i) => {
      const geo = new T.ConeGeometry(1, 1, 8, 3);
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const y = pos.getY(k);
        if (y < 0.46) {
          pos.setX(k, pos.getX(k) * (0.8 + Math.random() * 0.45));
          pos.setZ(k, pos.getZ(k) * (0.8 + Math.random() * 0.45));
          pos.setY(k, y + (Math.random() - 0.5) * 0.07);
        }
      }
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, i % 2 ? m2 : m1);
      m.position.set(p[0], p[3] / 2 - 2.5, p[1]);
      m.scale.set(p[2], p[3], p[2] * 0.82);
      m.rotation.y = rand(Math.PI);
      g.add(m);
    });
  }
  const PEAKS_RING = [
    [-135, -175, 105, 82], [-58, -205, 140, 102], [35, -190, 120, 86], [118, -195, 145, 106], [196, -140, 115, 78],
    [-205, -120, 112, 72], [-128, -108, 74, 44], [-22, -132, 95, 40], [96, -120, 86, 50], [186, -72, 86, 56],
    [-212, -18, 92, 58], [228, -12, 100, 66], [-190, 70, 110, 58], [200, 86, 120, 66]
  ];

  function makeDust(count, minX, maxX, minZ, maxZ, color, maxY) {
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand(minX, maxX); pos[i * 3 + 1] = rand(0.2, maxY || 9.5); pos[i * 3 + 2] = rand(minZ, maxZ);
      vel.push([rand(-0.16, 0.16), rand(-0.02, 0.05), rand(-0.12, 0.12)]);
    }
    const dg = new T.BufferGeometry();
    dg.setAttribute('position', new T.BufferAttribute(pos, 3));
    const dm = new T.PointsMaterial({ map: TEX.dust, size: 0.085, transparent: true, opacity: 0.5, depthWrite: false, color: color || 0xffe2bd, sizeAttenuation: true });
    world.dust = new T.Points(dg, dm);
    world.dust.frustumCulled = false;
    world.dustVel = vel;
    world.dustArea = { minX, maxX, minZ, maxZ, maxY: maxY || 9.5 };
    scene.add(world.dust);
  }

  function makeSmoke(cols) {
    cols.forEach((cfg, ci) => {
      const col = { x: cfg[0], y: cfg[1], z: cfg[2], speed: cfg[3], puffs: [] };
      for (let i = 0; i < 11; i++) {
        const mat = new T.SpriteMaterial({ map: TEX.smoke, color: cfg[4] || (ci === 0 ? 0x9a9389 : 0x8e9496), transparent: true, opacity: 0, depthWrite: false });
        const sp = new T.Sprite(mat);
        scene.add(sp);
        col.puffs.push({ sp, phase: i / 11, sway: rand(0.2, 0.9), off: rand(-0.4, 0.4) });
      }
      world.smoke.push(col);
    });
  }

  /* ---------- 远山、浮尘与烟柱（零号大坝） ---------- */
  function buildNature() {
    makeMountains(PEAKS_RING, 0x5a656c, 0x4a565c);
    makeDust(280, -38, 38, -38, 32, 0xffe2bd, 9.5);
    makeSmoke([[-17.2, 0.8, 6.6, 0.95], [36, 0.8, -36.5, 1.25]]);
  }

  /* ---------- 环形围墙（航天基地 / 巴克什古城） ---------- */
  function buildPerimeter(o) {
    const g = new T.Group(); world.root.add(g);
    const h = o.h || 3.8, th = 0.6, mat = o.mat || MATS.concrete;
    const x0 = o.minX, x1 = o.maxX, z0 = o.minZ, z1 = o.maxZ;
    const gateW = o.gateW === undefined ? 10 : o.gateW;
    const gateX = o.gateX || 0;
    addBox(g, th, h, z1 - z0 + th, mat, x0, h / 2, (z0 + z1) / 2, { cast: true });
    addCollider(x0 - th / 2, x0 + th / 2, z0 - 1, z1 + 1, h + 0.5, 'boundary');
    addBox(g, th, h, z1 - z0 + th, mat, x1, h / 2, (z0 + z1) / 2, { cast: true });
    addCollider(x1 - th / 2, x1 + th / 2, z0 - 1, z1 + 1, h + 0.5, 'boundary');
    addBox(g, x1 - x0 + th, h, th, mat, (x0 + x1) / 2, h / 2, z0, { cast: true });
    addCollider(x0 - 1, x1 + 1, z0 - th / 2, z0 + th / 2, h + 0.5, 'boundary');
    const gl = gateX - gateW / 2, gr = gateX + gateW / 2;
    if (gl > x0 + 0.5) {
      addBox(g, gl - x0, h, th, mat, (x0 + gl) / 2, h / 2, z1, { cast: true });
      addCollider(x0 - 1, gl, z1 - th / 2, z1 + th / 2, h + 0.5, 'boundary');
    }
    if (gr < x1 - 0.5) {
      addBox(g, x1 - gr, h, th, mat, (gr + x1) / 2, h / 2, z1, { cast: true });
      addCollider(gr, x1 + 1, z1 - th / 2, z1 + th / 2, h + 0.5, 'boundary');
    }
    // 门柱与门楣
    const trim = o.trim || mat;
    addBox(g, 1.15, h + 1.9, 1.15, trim, gl - 0.32, (h + 1.9) / 2, z1, { cast: true });
    addBox(g, 1.15, h + 1.9, 1.15, trim, gr + 0.32, (h + 1.9) / 2, z1, { cast: true });
    addBox(g, gateW + 2.4, 0.95, 1.25, trim, gateX, h + 1.4, z1, { cast: true });
    addCollider(gl - 0.9, gl + 0.26, z1 - 0.6, z1 + 0.6, h + 1.9, 'boundary');
    addCollider(gr - 0.26, gr + 0.9, z1 - 0.6, z1 + 0.6, h + 1.9, 'boundary');
    if (o.signMat) {
      addBox(g, gateW * 0.82, 1.25, 0.12, MATS.steelDark, gateX, h + 1.4, z1 + 0.66, { cast: false });
      addPlane(g, gateW * 0.8, 1.12, o.signMat, gateX, h + 1.4, z1 + 0.73, { cast: false, recv: false });
    }
    // 压顶与垛口
    addBox(g, x1 - x0 + 0.6, 0.24, th + 0.34, trim, (x0 + x1) / 2, h + 0.12, z0, { cast: false });
    addBox(g, th + 0.34, 0.24, z1 - z0 + 0.6, trim, x0, h + 0.12, (z0 + z1) / 2, { cast: false });
    addBox(g, th + 0.34, 0.24, z1 - z0 + 0.6, trim, x1, h + 0.12, (z0 + z1) / 2, { cast: false });
    if (o.crenel) {
      for (let z = z0 + 1.1; z < z1 - 0.5; z += 2.4) {
        addBox(g, 0.8, 0.62, 0.76, mat, x0, h + 0.55, z, { cast: false });
        addBox(g, 0.8, 0.62, 0.76, mat, x1, h + 0.55, z, { cast: false });
      }
      for (let x = x0 + 1.1; x < x1 - 0.5; x += 2.4) {
        if (Math.abs(x - gateX) > gateW / 2 + 0.5) addBox(g, 0.76, 0.62, 0.8, mat, x, h + 0.55, z0, { cast: false });
      }
    }
  }

  function buildZeroDam() {
    buildGround();
    buildDam();
    buildNorthFence();
    buildWarehouse();
    buildCommandCenter();
    // 集装箱
    buildContainer(-12, -10.5, 0, 'tan', 2, 'dark');
    buildContainer(-6.5, -26, 90, 'rust', 1, 'red');
    buildContainer(8.5, -17, 90, 'blue', 1, 'white');
    buildContainer(11.5, -25, 0, 'olive', 1, 'white');
    buildContainer(33, -24, 90, 'tan', 2, 'dark');
    buildContainer(-25, 12, 90, 'tan', 1, 'dark');
    buildContainer(25, 15, 0, 'rust', 1, 'red');
    buildContainer(-18, -31, 0, 'blue', 1, 'white');
    buildContainer(11, 6, 0, 'olive', 1, 'white');
    buildContainer(-9, 14, 90, 'blue', 1, 'dark');
    buildContainer(32, 8, 0, 'olive', 1, 'white');
    // 防撞墩
    [[-3.4, 19.2, 0], [4.2, 10.6, 90], [-14.5, 4.2, 0], [16.2, -0.6, 90], [-20.6, 18.2, 90], [5.8, 19.0, 0],
      [0.3, 1.4, 0], [-3.2, -5.4, 90], [4.2, -12.2, 0], [-2.2, -20.2, 0], [16.4, -12.6, 90], [21.2, 20.6, 90],
      [-18.6, 20.6, 0], [7.6, -32.6, 90]].forEach((b) => buildBarrier(b[0], b[1], b[2]));
    // 沙袋
    buildSandbagWall(-5.9, 25.4, 3.4, 0);
    buildSandbagWall(5.9, 25.4, 3.4, 0);
    buildSandbagWall(18.7, -2.6, 3.2, 90);
    buildSandbagWall(-2.6, -31.4, 3.2, 0);
    // 木箱
    buildCrateCluster(-16.7, 4.0, 0);
    buildCrateCluster(-17.0, -14.6, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(16.8, 6.0, 90);
    buildCrateCluster(2.6, -30.2, 0, [[-0.62, 0, 0], [0.62, 0.05, 0], [-0.05, 0.1, 1.0]]);
    buildCrateCluster(19.8, 21.6, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-20.8, 13.6, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-4.6, 6.2, 90, [[0, 0, 0]]);
    // 油桶
    buildBarrels(-17.2, -1.2, ['olive', 'orange']);
    buildBarrels(18.2, 13.0, ['olive', 'olive', 'blue']);
    buildBarrels(7.0, -30.6, ['orange', 'olive']);
    buildBarrels(-11.2, -21.2, ['blue', 'olive']);
    buildBarrels(28.6, 20.4, ['olive', 'orange']);
    buildBarrels(-11.8, 2.8, ['olive']);
    // 卡车
    buildTruck();
    // 瞭望塔
    buildWatchtower(-35, 21, -40);
    buildWatchtower(35, 23, 40);
    // 灯杆
    buildLamp(-19.2, 15.8, -20);
    buildLamp(18.8, 15.2, -160);
    buildLamp(-1.6, -33.8, -100);
    buildLamp(21.5, -31.5, 140);
    // 可进入建筑（可上二楼）
    buildEnterable({ x: -26, z: 23.5, w: 9, d: 7, floors: 2, floorH: 3.2, style: 'plaster', door: 'east', stairSide: 'west', sign: '前哨宿舍', signSub: 'BARRACKS 01' });
    buildEnterable({ x: -30, z: -33, w: 11, d: 7.6, floors: 2, floorH: 3.3, style: 'concrete', door: 'south', stairSide: 'east', sign: '检修站', signSub: 'MAINTENANCE' });
    buildEnterable({ x: 12.5, z: 24.5, w: 8.4, d: 6.4, floors: 1, h: 4.0, style: 'metal', door: 'south', sign: '军需库', signSub: 'SUPPLY DEPOT' });
    // 围墙与远山
    buildBoundary();
    buildNature();
  }

  /* ---------- 航天基地：火箭 + 发射塔 ---------- */
  function buildRocket(z) {
    const g = new T.Group(); g.position.set(0, 0, z); world.root.add(g);
    const white = new T.MeshStandardMaterial({ color: 0xe8ebec, metalness: 0.22, roughness: 0.44, envMapIntensity: 1.1 });
    const cream = new T.MeshStandardMaterial({ color: 0xd4d8d6, metalness: 0.2, roughness: 0.5 });
    const dark = new T.MeshStandardMaterial({ color: 0x262b2f, metalness: 0.62, roughness: 0.46 });
    const orange = new T.MeshStandardMaterial({ color: 0xb8672c, metalness: 0.3, roughness: 0.55 });
    const padMat = texMat(TEX.concrete, 5, 5, { color: 0xb4b8b6, rough: 0.86 });
    // 发射基座
    addCyl(g, 6.4, 7.0, 1.3, 32, padMat, 0, 0.65, 0, { cast: true });
    addCyl(g, 5.2, 5.2, 0.2, 32, MATS.hazard, 0, 1.42, 0, { cast: false });
    addCyl(g, 2.4, 3.4, 1.5, 20, dark, 0, 2.1, 0, { cast: true });
    addCollider(-6.6, 6.6, z - 6.6, z + 6.6, 1.45, 'prop');
    // 芯级
    const baseY = 3.0;
    addCyl(g, 2.0, 2.0, 20.5, 24, white, 0, baseY + 10.25, 0, { cast: true });
    [5.2, 10.4, 15.6, 20.6].forEach((yy) => addCyl(g, 2.06, 2.06, 0.42, 24, dark, 0, yy, 0, { cast: false }));
    addCyl(g, 2.07, 2.07, 0.95, 24, orange, 0, 21.6, 0, { cast: false });
    addCyl(g, 1.92, 1.98, 3.4, 24, cream, 0, baseY + 22.2, 0, { cast: true });
    addCyl(g, 2.12, 1.9, 0.5, 24, dark, 0, baseY + 24.15, 0, { cast: false });
    const nose = new T.Mesh(new T.ConeGeometry(1.92, 6.4, 24), white);
    nose.position.set(0, baseY + 27.6, 0); nose.castShadow = true; g.add(nose);
    addCyl(g, 0.06, 0.1, 6.4, 6, dark, 0, baseY + 33.8, 0, { cast: false });
    // 助推器 ×4
    [[-1.72, -1.72], [1.72, -1.72], [-1.72, 1.72], [1.72, 1.72]].forEach((p) => {
      addCyl(g, 0.66, 0.66, 13.5, 14, cream, p[0], baseY + 7.3, p[1], { cast: true });
      addCyl(g, 0.68, 0.68, 0.5, 14, dark, p[0], baseY + 1.2, p[1], { cast: false });
      const c = new T.Mesh(new T.ConeGeometry(0.66, 2.0, 14), orange);
      c.position.set(p[0], baseY + 14.9, p[1]); c.castShadow = true; g.add(c);
      addCyl(g, 0.45, 0.72, 0.9, 12, dark, p[0], baseY + 0.3, p[1], { cast: false });
    });
    addCyl(g, 1.15, 1.9, 1.5, 20, dark, 0, baseY - 0.55, 0, { cast: false });
    // 箭体标识
    addPlane(g, 3.1, 1.25, signPlate('中国航天', 'G.T.I. AEROSPACE', '#16222c', '#7ec2ff'), 0, baseY + 13.6, 2.04, { cast: false, recv: false });
    // 勤务塔
    const st = MATS.steelPainted, sd = MATS.steelDark;
    const tx = 6.2, tw = 2.6, th = 29;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
      addBox(g, 0.24, th, 0.24, st, tx + c[0] * tw / 2, th / 2, c[1] * tw / 2, { cast: true });
    });
    for (let lv = 0; lv < 7; lv++) {
      const y = 2.2 + lv * 4.4;
      addBox(g, tw + 0.5, 0.16, tw + 0.5, sd, tx, y, 0, { cast: false });
      addBox(g, tw + 0.5, 0.06, 0.06, sd, tx, y + 0.95, tw / 2, { cast: false });
      addBox(g, tw + 0.5, 0.06, 0.06, sd, tx, y + 0.95, -tw / 2, { cast: false });
      gLimb(g, [tx - tw / 2, y, tw / 2], [tx + tw / 2, y + 4.2, tw / 2], 0.07, st, 4);
      gLimb(g, [tx + tw / 2, y, -tw / 2], [tx - tw / 2, y + 4.2, -tw / 2], 0.07, st, 4);
      if (lv === 1 || lv === 3 || lv === 5) {
        addBox(g, 3.2, 0.14, 1.5, st, tx - tw / 2 - 1.6, y + 0.5, 0, { cast: true });
        addBox(g, 3.2, 0.5, 0.06, sd, tx - tw / 2 - 1.6, y + 0.86, 0.72, { cast: false });
        addBox(g, 3.2, 0.5, 0.06, sd, tx - tw / 2 - 1.6, y + 0.86, -0.72, { cast: false });
      }
    }
    addBox(g, 3.4, 0.18, 3.4, sd, tx, th + 0.1, 0, { cast: true });
    addCyl(g, 0.08, 0.14, 3.2, 6, sd, tx, th + 1.8, 0, { cast: false });
    const rb = addCyl(g, 0.16, 0.16, 0.3, 8, MATS.beacon, tx, th + 3.5, 0, { cast: false });
    world.beacons.push({ mat: rb.material, phase: 0.2, base: 1 });
    addGlowSprite(g, tx, th + 3.5, 0, 3.4, 0.45).material.color.setHex(0xff5038);
    addBox(g, 6.0, 0.6, 6.0, MATS.concrete, tx, 0.3, 0, { cast: true });
    addCollider(tx - 1.5, tx + 1.5, z - 1.5, z + 1.5, th, 'prop');
  }

  function buildSpaceCity() {
    const g = new T.Group(); world.root.add(g);
    addPlane(g, 620, 620, MATS.dirt, 0, -0.05, -20, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 96, 94, texMat(TEX.concrete, 22, 22, { rough: 0.88, bump: 0.03, color: 0xa9afb1 }), 0, 0, -4, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 9, 92, MATS.asphalt, 0, 0.012, -3, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 88, 8, MATS.asphalt, 0, 0.012, 16, { rx: -Math.PI / 2, cast: false });
    for (let z = 34; z > -36; z -= 3.6) addPlane(g, 0.18, 2.0, MATS.paintWhite, 0, 0.021, z, { rx: -Math.PI / 2, cast: false, recv: false });
    for (let x = -38; x < 40; x += 3.6) if (Math.abs(x) > 6.5) addPlane(g, 2.0, 0.18, MATS.paintWhite, x, 0.021, 16, { rx: -Math.PI / 2, cast: false, recv: false });
    // 发射区铺装
    const pad = new T.Mesh(new T.CircleGeometry(14.5, 56), texMat(TEX.concrete, 9, 9, { color: 0xbcc0be, rough: 0.84 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.022, -30); pad.receiveShadow = true; g.add(pad);
    const ring = new T.Mesh(new T.RingGeometry(13.6, 14.4, 56), MATS.hazard);
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.03, -30); g.add(ring);
    [[-6.4, 21, 1.9, 0.95], [8.2, 4.6, 1.5, 0.8], [-21, -13, 1.8, 0.9], [16, 28, 1.4, 0.7]].forEach((p) => {
      const m = new T.Mesh(new T.CircleGeometry(1, 26), MATS.puddle);
      m.rotation.x = -Math.PI / 2; m.position.set(p[0], 0.024, p[1]); m.scale.set(p[2], p[3], 1); m.renderOrder = 2; g.add(m);
    });
    buildRocket(-30);
    // 可进入建筑
    buildEnterable({ x: -28, z: -6, w: 18, d: 12, floors: 2, floorH: 4.0, style: 'panel', door: 'east', stairSide: 'west', sign: '总装测试厂房', signSub: 'ASSEMBLY HALL', signBg: '#141d26', signFg: '#7ec2ff' });
    buildEnterable({ x: 27, z: -8, w: 15, d: 11, floors: 2, floorH: 3.7, style: 'concrete', door: 'west', stairSide: 'east', sign: '指挥控制中心', signSub: 'MISSION CONTROL', signBg: '#141d26', signFg: '#7ec2ff' });
    buildEnterable({ x: -22, z: 24, w: 11, d: 8.4, floors: 2, floorH: 3.2, style: 'plaster', door: 'south', stairSide: 'west', sign: '宇航员公寓', signSub: 'CREW QUARTERS', signBg: '#141d26', signFg: '#7ec2ff' });
    buildEnterable({ x: 22, z: 25, w: 11, d: 8.4, floors: 2, floorH: 3.2, style: 'panel', door: 'south', stairSide: 'east', sign: '测控楼', signSub: 'TT&C STATION', signBg: '#141d26', signFg: '#7ec2ff' });
    // 集装箱
    buildContainer(-36, -22, 90, 'blue', 1, 'white');
    buildContainer(14, -24, 0, 'olive', 1, 'white');
    buildContainer(17, -15, 90, 'tan', 1, 'dark');
    buildContainer(-12, 8, 0, 'rust', 1, 'red');
    buildContainer(12, -2, 90, 'blue', 1, 'white');
    buildContainer(-8, 26, 0, 'tan', 1, 'dark');
    buildContainer(10, 27, 90, 'olive', 1, 'white');
    // 防撞墩
    [[-10, 6, 0], [10, 4, 90], [-13, -8, 0], [15, -14, 90], [-6, -19, 0], [8, -18, 90], [-28, 12, 0], [28, 12, 90],
      [-16, 22, 90], [16, 22, 0]].forEach((b) => buildBarrier(b[0], b[1], b[2]));
    // 沙袋
    buildSandbagWall(-5, 12, 3.0, 0);
    buildSandbagWall(6, -10, 3.0, 90);
    buildSandbagWall(-20, 14, 3.2, 0);
    buildSandbagWall(20, 10, 3.2, 0);
    buildSandbagWall(0, -16, 3.4, 0);
    // 木箱
    buildCrateCluster(-14, 18, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(13, 19, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-33, 8, 0, [[-0.62, 0, 0], [0.62, 0.05, 0], [-0.05, 0.1, 1.0]]);
    buildCrateCluster(34, 4, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(8, -12, 0, [[0, 0, 0]]);
    buildCrateCluster(-8, -10, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    // 油桶
    buildBarrels(-14, -20, ['olive', 'orange']);
    buildBarrels(15, -8, ['blue', 'olive']);
    buildBarrels(-34, 20, ['olive', 'olive']);
    buildBarrels(35, 22, ['orange', 'olive']);
    buildBarrels(6, 30, ['olive']);
    // 推进剂储罐
    [[-37, 12], [-37, 17.5]].forEach((p) => {
      addCyl(g, 1.5, 1.5, 7.5, 18, MATS.pipeBlue, p[0], 1.9, p[1], { rx: Math.PI / 2, cast: true });
      addCyl(g, 1.56, 1.56, 0.3, 18, MATS.steelDark, p[0], 1.9, p[1] - 2.4, { rx: Math.PI / 2, cast: false });
      addCyl(g, 1.56, 1.56, 0.3, 18, MATS.steelDark, p[0], 1.9, p[1] + 2.4, { rx: Math.PI / 2, cast: false });
      addBox(g, 2.2, 0.9, 3.4, MATS.concrete, p[0], 0.45, p[1], { cast: true });
      addCollider(p[0] - 1.6, p[0] + 1.6, p[1] - 3.9, p[1] + 3.9, 3.4, 'cover');
    });
    // 车辆
    buildTruck(-11, 13, 0);
    buildTruck(26, 6, 90);
    // 瞭望塔与灯杆
    buildWatchtower(-39, 30, -40);
    buildWatchtower(39, 30, 40);
    buildLamp(-8, 20.5, 0);
    buildLamp(8, 20.5, 180);
    buildLamp(-19, 6, -90);
    buildLamp(19.5, 8, 90);
    buildLamp(-16, -34, 30);
    buildLamp(16, -34, 150);
    // 围墙与远景
    buildPerimeter({
      minX: -42, maxX: 42, minZ: -42, maxZ: 34, h: 4.4, gateW: 10, gateX: 0, signMat: MATS.signSpace,
      mat: texMat(TEX.concrete, 16, 1.3, { rough: 0.92, bump: 0.04, color: 0xa4aab0 }), trim: MATS.concreteSmooth
    });
    makeMountains(PEAKS_RING, 0x55606e, 0x414c58);
    makeDust(260, -42, 42, -42, 34, 0xdfe9f5, 10);
    makeSmoke([[22, 0.8, 31, 0.9, 0xb9c2cb], [-40, 0.8, -34, 1.15, 0x9aa6b2]]);
  }

  /* ---------- 巴克什古城：集市摊位 / 宣礼塔 ---------- */
  function buildStall(x, z, rotDeg, cloth) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotDeg * deg; world.root.add(g);
    const wood = styleMats('sand').trim;
    [[-1.2, -0.7], [1.2, -0.7], [-1.2, 0.7], [1.2, 0.7]].forEach((p) => addCyl(g, 0.05, 0.06, 2.35, 6, wood, p[0], 1.17, p[1], { cast: true }));
    addBox(g, 2.95, 0.05, 1.95, cloth || MATS.tarp, 0, 2.38, 0, { rx: 0.06, cast: true });
    addBox(g, 2.7, 0.08, 1.1, wood, 0, 0.82, 0, { cast: true });
    addBox(g, 2.5, 0.7, 0.9, MATS.barrelOrange, 0, 0.45, 0, { cast: false });
    addBox(g, 0.5, 0.32, 0.55, MATS.crate, -0.8, 1.02, 0.1, { cast: false, ry: 0.2 });
    addBox(g, 0.42, 0.26, 0.42, MATS.crate, 0.6, 0.99, -0.1, { cast: false, ry: -0.15 });
    addBlob(g, 0, 0, 3.6, 2.6, 0.36, 0.022);
    addColliderRot(x, z, 2.6, 1.5, rotDeg, 1.0, 'cover');
  }

  function buildBakkesh() {
    const g = new T.Group(); world.root.add(g);
    addPlane(g, 620, 620, MATS.dirt, 0, -0.05, -20, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 78, 80, texMat(TEX.sand, 28, 28, { rough: 0.97, color: 0xd9b98c }), 0, 0, -2, { rx: -Math.PI / 2, cast: false });
    // 主街与广场
    addPlane(g, 6.6, 68, texMat(TEX.concrete, 2, 22, { rough: 0.93, color: 0xbfae92, bump: 0.02 }), 0, 0.012, -1.5, { rx: -Math.PI / 2, cast: false });
    const plaza = new T.Mesh(new T.CircleGeometry(8.6, 40), texMat(TEX.concrete, 6, 6, { rough: 0.93, color: 0xc7b699 }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0.018, -24); plaza.receiveShadow = true; g.add(plaza);
    // 民居与商铺（均可进入，民居可上二层）
    const rows = [
      { x: -13, z: 15, w: 10, d: 8.4, floors: 2, style: 'sand', sign: '民居', sub: 'RESIDENCE' },
      { x: -13, z: -7, w: 10, d: 8.4, floors: 2, style: 'brick', sign: '民居', sub: 'RESIDENCE' },
      { x: 13, z: 15, w: 10, d: 8.4, floors: 2, style: 'brick', sign: '民居', sub: 'RESIDENCE' },
      { x: 13, z: -7, w: 10, d: 8.4, floors: 2, style: 'sand', sign: '民居', sub: 'RESIDENCE' },
      { x: -26, z: 4, w: 8, d: 7, floors: 1, h: 4.0, style: 'sand', sign: '香料铺', sub: 'SPICE SHOP' },
      { x: -26, z: -17.5, w: 8, d: 7, floors: 1, h: 4.0, style: 'brick', sign: '铁匠铺', sub: 'BLACKSMITH' },
      { x: 26, z: 4, w: 8, d: 7, floors: 1, h: 4.0, style: 'brick', sign: '茶馆', sub: 'TEA HOUSE' },
      { x: 26, z: -17.5, w: 8, d: 7, floors: 1, h: 4.0, style: 'sand', sign: '地毯店', sub: 'CARPETS' }
    ];
    rows.forEach((r) => {
      buildEnterable({
        x: r.x, z: r.z, w: r.w, d: r.d, floors: r.floors, floorH: 3.2, h: r.h || 4.0, style: r.style,
        door: r.x < 0 ? 'east' : 'west', stairSide: r.x < 0 ? 'west' : 'east',
        sign: r.sign, signSub: r.sub, signBg: '#2b1c11', signFg: '#eab05d',
        awning: r.floors === 1, props: true, lightIntensity: 13, lightColor: 0xffcf94
      });
    });
    // 巴扎大厅
    buildEnterable({
      x: 0, z: -31, w: 18, d: 10, floors: 2, floorH: 3.6, style: 'sand', door: 'south', stairSide: 'east', doorW: 2.2,
      sign: '巴扎大厅', signSub: 'GRAND BAZAAR', signBg: '#2b1c11', signFg: '#eab05d', awning: true, lightIntensity: 18, lightColor: 0xffcb8a
    });
    // 宣礼塔
    const mg = new T.Group(); mg.position.set(-11.5, 0, -24); world.root.add(mg);
    const sandM = styleMats('sand');
    addCyl(mg, 1.5, 1.85, 17, 14, sandM.wall, 0, 8.5, 0, { cast: true });
    addCyl(mg, 2.1, 2.1, 0.3, 16, sandM.trim, 0, 12.2, 0, { cast: false });
    addCyl(mg, 2.3, 2.3, 0.26, 16, sandM.trim, 0, 13.1, 0, { cast: false });
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      addCyl(mg, 0.09, 0.09, 0.75, 5, sandM.trim, Math.cos(a) * 2.1, 12.7, Math.sin(a) * 2.1, { cast: false });
    }
    addCyl(mg, 0.75, 1.45, 2.2, 14, sandM.wall, 0, 14.4, 0, { cast: true });
    const dome = new T.Mesh(new T.SphereGeometry(1.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), MATS.steelYellow);
    dome.position.set(0, 15.45, 0); dome.castShadow = true; mg.add(dome);
    addCyl(mg, 0.045, 0.05, 2.1, 6, MATS.steelDark, 0, 17.9, 0, { cast: false });
    addCollider(-11.5 - 1.9, -11.5 + 1.9, -24 - 1.9, -24 + 1.9, 16, 'building');
    // 集市摊位（街口与广场）
    [[-4.9, 9.2, 90], [4.9, 9.2, 90], [-4.9, -12.6, 90], [4.9, -12.6, 90], [-6.6, -21, 24], [6.6, -21, -24]].forEach((s, i) => {
      buildStall(s[0], s[1], s[2], i % 2 ? MATS.tarp : MATS.barrelOrange);
    });
    // 掩体
    [[-5.5, 22.5, 0], [5.5, 22.5, 0], [-5.8, 3.2, 90], [5.8, -3.5, 90], [-6, -18.8, 0], [6, -18.8, 0], [-3, -27.6, 90], [3, -27.6, 90]].forEach((b) => buildBarrier(b[0], b[1], b[2]));
    buildSandbagWall(-4.6, 18.4, 3.0, 0);
    buildSandbagWall(4.6, 14.6, 3.0, 0);
    buildSandbagWall(-4.8, -4.2, 3.0, 90);
    buildSandbagWall(4.4, -9.8, 3.0, 90);
    buildSandbagWall(-18, -26, 3.4, 0);
    buildSandbagWall(18, -26, 3.4, 0);
    buildSandbagWall(0, -15.8, 3.4, 0);
    // 木箱与油桶
    buildCrateCluster(-5.2, 20.6, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(5.2, 6.2, 90, [[0, 0, 0]]);
    buildCrateCluster(-5.6, -3.4, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(5.6, -15.6, 0, [[-0.62, 0, 0], [0.62, 0.05, 0], [-0.05, 0.1, 1.0]]);
    buildCrateCluster(-19.5, 0.5, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(19.5, -0.5, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-30, 22, 0, [[-0.62, 0, 0], [0.62, 0.05, 0], [-0.05, 0.1, 1.0]]);
    buildCrateCluster(30, 22, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildBarrels(-6.2, 6.9, ['olive', 'orange']);
    buildBarrels(6.2, -5.3, ['blue', 'olive']);
    buildBarrels(-20, -29, ['olive', 'olive']);
    buildBarrels(20, -29, ['orange', 'olive']);
    // 瞭望塔与灯杆
    buildWatchtower(-28, 26, -40);
    buildWatchtower(28, 26, 40);
    buildLamp(-5.7, 19.5, 0);
    buildLamp(5.7, 12.5, 180);
    buildLamp(-5.7, -1.5, 0);
    buildLamp(5.7, -10, 180);
    buildLamp(-6.8, -24, 20);
    buildLamp(6.8, -24, 160);
    // 城墙
    buildPerimeter({
      minX: -36, maxX: 36, minZ: -38, maxZ: 32, h: 5.4, gateW: 9, gateX: 0, crenel: true, signMat: MATS.signBakkesh,
      mat: texMat(TEX.sand, 18, 1.5, { rough: 0.96, color: 0xd2b080 }), trim: texMat(TEX.sand, 18, 1, { rough: 0.95, color: 0xb99a70 })
    });
    makeMountains(PEAKS_RING, 0xb08a68, 0x96745a);
    makeDust(240, -36, 36, -38, 32, 0xffe1b8, 9);
    makeSmoke([[-33, 0.8, -35, 0.8, 0xb9a48e], [33, 0.8, -35, 0.9, 0xa89a8e]]);
  }

  /* ---------- 阿萨拉前哨：小型沙漠军事前哨（2035 阿萨拉战区） ---------- */
  function buildAsala() {
    const g = new T.Group(); world.root.add(g);
    // 更大的沙漠前哨：明亮卡通化的沙地、十字大道与集结场
    addPlane(g, 760, 760, MATS.dirt, 0, -0.05, -20, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 96, 90, texMat(TEX.sand, 30, 28, { rough: 0.95, color: 0xe4bd80 }), 0, 0, -4, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 7.2, 82, texMat(TEX.concrete, 2.5, 26, { rough: 0.92, color: 0xcdb78f, bump: 0.02 }), 0, 0.012, -2, { rx: -Math.PI / 2, cast: false });
    addPlane(g, 84, 6.4, texMat(TEX.concrete, 26, 2.2, { rough: 0.92, color: 0xd0b992, bump: 0.02 }), 0, 0.013, 2.5, { rx: -Math.PI / 2, cast: false });
    const helipad = new T.Mesh(new T.CircleGeometry(7.2, 44), texMat(TEX.concrete, 5, 5, { rough: 0.9, color: 0xc4b7a4 }));
    helipad.rotation.x = -Math.PI / 2; helipad.position.set(0, 0.02, -5); helipad.receiveShadow = true; g.add(helipad);
    const hpRing = new T.Mesh(new T.RingGeometry(6.3, 6.9, 44), MATS.hazard);
    hpRing.rotation.x = -Math.PI / 2; hpRing.position.set(0, 0.028, -5); g.add(hpRing);
    // 亮蓝色小水洼（偏卡通色彩）
    [[-10, 22, 1.8, 0.9], [15, 6, 1.5, 0.8], [-24, 2, 1.6, 0.8], [27, -30, 1.8, 0.9], [-30, -18, 1.5, 0.8]].forEach((p) => {
      const m = new T.Mesh(new T.CircleGeometry(1, 26), new T.MeshStandardMaterial({ color: 0x5fc3e8, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.78 }));
      m.rotation.x = -Math.PI / 2; m.position.set(p[0], 0.022, p[1]); m.scale.set(p[2], p[3], 1); g.add(m);
    });
    // 可进入建筑：核心区 4 栋 + 外圈 3 栋（全部可进可上楼）
    buildEnterable({ x: -14, z: -12, w: 12, d: 9, floors: 2, floorH: 3.4, style: 'concrete', door: 'south', stairSide: 'west', sign: '阿萨拉前哨', signSub: 'ASALA OUTPOST', signBg: '#231a12', signFg: '#eab05d' });
    buildEnterable({ x: 15, z: -10, w: 10, d: 7, floors: 1, h: 4.2, style: 'sand', door: 'south', sign: '兵营', signSub: 'BARRACKS', signBg: '#231a12', signFg: '#eab05d', awning: true });
    buildEnterable({ x: 14, z: 10, w: 9, d: 7, floors: 1, h: 4.0, style: 'metal', door: 'west', sign: '军械库', signSub: 'ARMORY', signBg: '#1c1a14', signFg: '#eab05d' });
    buildEnterable({ x: -14, z: 9, w: 9, d: 7.4, floors: 2, floorH: 3.2, style: 'sand', door: 'east', stairSide: 'west', sign: '哨站', signSub: 'CHECKPOINT', signBg: '#231a12', signFg: '#eab05d' });
    buildEnterable({ x: -33, z: -34, w: 13, d: 10, floors: 1, h: 4.8, style: 'metal', door: 'east', sign: '后勤仓库', signSub: 'LOGISTICS', signBg: '#1c1a14', signFg: '#eab05d' });
    buildEnterable({ x: 34, z: 13, w: 11, d: 9, floors: 2, floorH: 3.3, style: 'concrete', door: 'west', stairSide: 'east', sign: '营房 B', signSub: 'BARRACKS B', signBg: '#231a12', signFg: '#eab05d' });
    buildEnterable({ x: -34, z: 20, w: 9, d: 7, floors: 1, h: 4.0, style: 'sand', door: 'east', sign: '检查站', signSub: 'GATE POST', signBg: '#231a12', signFg: '#eab05d' });
    // 雷达站（地标）
    const rg = new T.Group(); rg.position.set(22, 0, -21); world.root.add(rg);
    const st = MATS.steelPainted, sd = MATS.steelDark;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => addBox(rg, 0.22, 11, 0.22, st, c[0] * 1.1, 5.5, c[1] * 1.1, { cast: true }));
    for (let i = 0; i < 3; i++) {
      const y = 2.4 + i * 3.4;
      addBox(rg, 2.7, 0.14, 2.7, sd, 0, y, 0, { cast: false });
      gLimb(rg, [-1.1, y, 1.1], [1.1, y + 3.2, 1.1], 0.06, st, 4);
      gLimb(rg, [1.1, y, -1.1], [-1.1, y + 3.2, -1.1], 0.06, st, 4);
    }
    addBox(rg, 3.2, 0.18, 3.2, sd, 0, 11.1, 0, { cast: true });
    addCyl(rg, 0.09, 0.09, 2.2, 8, sd, 0, 12.2, 0, { cast: false });
    const dish = new T.Mesh(new T.SphereGeometry(2.1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2.3), new T.MeshStandardMaterial({ color: 0xd6d2c4, metalness: 0.35, roughness: 0.48, side: T.DoubleSide }));
    dish.position.set(0, 13.0, 0); dish.rotation.set(-1.0, 0.6, 0.2); dish.castShadow = true; rg.add(dish);
    const rb = addCyl(rg, 0.13, 0.13, 0.26, 8, MATS.beacon, 0, 14.9, 0, { cast: false });
    world.beacons.push({ mat: rb.material, phase: 0.5, base: 1 });
    addGlowSprite(rg, 0, 14.9, 0, 2.8, 0.4).material.color.setHex(0xff5038);
    addBox(rg, 3.6, 0.6, 3.6, MATS.concrete, 0, 0.3, 0, { cast: true });
    addCollider(20.4, 23.6, -22.6, -19.4, 12, 'prop');
    // 集装箱与掩体（核心区 + 外圈扩展区）
    buildContainer(-24, -14, 90, 'tan', 1, 'dark');
    buildContainer(23, 2, 0, 'olive', 1, 'white');
    buildContainer(-6, -22, 0, 'rust', 1, 'red');
    buildContainer(8, 17, 90, 'blue', 1, 'white');
    buildContainer(-41, -6, 90, 'tan', 1, 'dark');
    buildContainer(40, -12, 90, 'blue', 1, 'white');
    buildContainer(-8, -41, 0, 'rust', 1, 'red');
    buildContainer(16, -38, 90, 'olive', 1, 'white');
    buildContainer(40, 28, 0, 'blue', 1, 'red');
    buildContainer(-18, 30, 90, 'olive', 1, 'white');
    buildContainer(30, -30, 0, 'tan', 1, 'dark');
    [[-4.5, 9, 0], [4.5, 9, 90], [-4.5, 5, 90], [4.5, 5, 0], [-6, -8, 90], [6, -8, 0], [-22, 8, 0], [23, 12, 90], [-8, 19, 0], [8, 22.6, 90],
     [-30, -8, 0], [30, -8, 90], [-30, 30, 0], [30, 26, 90], [-20, -28, 0], [18, -28, 90], [-40, 8, 0], [40, -26, 0], [8, 31, 0], [-8, -22, 90]].forEach((b) => buildBarrier(b[0], b[1], b[2]));
    buildSandbagWall(-5.8, 19.2, 3.2, 0);
    buildSandbagWall(5.8, 19.2, 3.2, 0);
    buildSandbagWall(-7, -2.5, 3.2, 90);
    buildSandbagWall(7, -2.5, 3.2, 90);
    buildSandbagWall(0, -9.5, 3.4, 0);
    buildSandbagWall(22, 14, 3.0, 0);
    buildSandbagWall(-9, 32.5, 3.4, 0);
    buildSandbagWall(10, 33.4, 3.4, 0);
    buildSandbagWall(-34, -22, 3.4, 0);
    buildSandbagWall(34, 0, 3.4, 0);
    buildCrateCluster(-3.6, 7.6, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(5, 13.5, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-21, -4, 0, [[-0.62, 0, 0], [0.62, 0.05, 0], [-0.05, 0.1, 1.0]]);
    buildCrateCluster(21, -4, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-23, 14, 0, [[0, 0, 0]]);
    buildCrateCluster(-36, 4, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(36, -18, 90, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(-6, -32, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildCrateCluster(28, 23, 0, [[-0.62, 0, 0], [0.62, 0.05, 0]]);
    buildBarrels(-19, 4, ['olive', 'orange']);
    buildBarrels(20, 16, ['blue', 'olive']);
    buildBarrels(-3, -16, ['olive', 'olive']);
    buildBarrels(6, -19, ['orange', 'olive']);
    buildBarrels(-42, 16, ['olive', 'blue']);
    buildBarrels(42, 32, ['orange', 'olive']);
    buildBarrels(6, -30, ['olive', 'orange']);
    buildBarrels(-30, -24, ['blue', 'olive']);
    // 车辆与瞭望塔、灯杆
    buildTruck(-7, 14, 90);
    buildTruck(24, 6, 0);
    buildTruck(-21, -35, 0);
    buildTruck(36, 24, 90);
    buildWatchtower(-26, 22, -40);
    buildWatchtower(26, 22, 40);
    buildWatchtower(-42, -42, -135);
    buildLamp(-4.2, 18.2, 0);
    buildLamp(4.2, 10.6, 180);
    buildLamp(-4.2, -6.4, 0);
    buildLamp(4.2, -16, 180);
    buildLamp(21.6, -12.5, 90);
    buildLamp(-4.2, 31, 0);
    buildLamp(4.2, -28, 180);
    buildLamp(-24, 2, 0);
    buildLamp(24, 17.5, 90);
    buildLamp(-28, -26, 0);
    buildLamp(32, -20, 0);
    // 油罐
    [[25, -8], [25, -13]].forEach((p) => {
      addCyl(g, 1.3, 1.3, 6.0, 16, MATS.pipeBlue, p[0], 1.7, p[1], { rx: Math.PI / 2, cast: true });
      addBox(g, 2.0, 0.8, 2.8, MATS.concrete, p[0], 0.4, p[1], { cast: true });
      addCollider(p[0] - 1.4, p[0] + 1.4, p[1] - 3.2, p[1] + 3.2, 3.0, 'cover');
    });
    // 外围沙墙（更大的场地）
    buildPerimeter({
      minX: -47, maxX: 47, minZ: -47, maxZ: 39, h: 5.0, gateW: 10, gateX: 0, crenel: true, signMat: MATS.signAsala,
      mat: texMat(TEX.sand, 26, 1.5, { rough: 0.95, color: 0xe0b47c }), trim: texMat(TEX.sand, 26, 1, { rough: 0.94, color: 0xc99a66 })
    });
    makeMountains(PEAKS_RING, 0xd0a273, 0xb88660);
    makeDust(300, -45, 45, -45, 37, 0xffe9c2, 10);
    makeSmoke([[27, 0.8, 20, 0.85, 0xc4b29e], [-28, 0.8, -28, 0.95, 0xb2a596], [40, 0.8, -36, 0.85, 0xc4b29e]]);
  }

  /* ---------- 地图配置 ---------- */
  const WORLD_BOUNDS = { minX: -38.5, maxX: 38.5, minZ: -38.2, maxZ: 31.8 };
  const GATE_POS = { x: 0, z: 26.5 };
  const SPAWN_POINTS = [];

  const MAP_ORDER = ['asala', 'zero_dam', 'space_city', 'bakkesh'];
  const MAPS = {
    asala: {
      id: 'asala', name: '阿萨拉前哨', en: 'ASALA OUTPOST / 2035', code: '阿萨拉战区', tag: '沙漠 · 前哨基地',
      desc: '2035 年阿萨拉战区反恐前线：明亮沙漠风格的大型前哨基地，7 栋可进入建筑（指挥碉堡、兵营、军械库、哨站、后勤仓库、营房 B、检查站）环绕停机坪与雷达站，外圈沙漠可自由绕行。',
      meta1: '7 栋可进入建筑', meta2: '大型沙漠战场',
      bounds: { minX: -44, maxX: 44, minZ: -44, maxZ: 36 },
      gate: { x: 0, z: 28 },
      spawns: [[-41, 22], [-41, -4], [-41, -40], [0, -41], [41, -40], [41, -2], [41, 20], [-18, 20], [18, 20], [-30, -2], [30, -2], [0, 10], [10, -36], [-10, -36], [36, 2], [-36, 14], [0, -20], [20, 30]],
      env: {
        fogColor: 0xdbe8f2, fogDensity: 0.0026, exposure: 1.48,
        hemiSky: 0xeef6ff, hemiGround: 0xcaa87c, hemiInt: 1.18,
        sunColor: 0xfff0c8, sunInt: 5.0, sunPos: [-50, 44, 30],
        fillColor: 0x9fc8ff, fillInt: 0.68,
        sunDir: [-0.58, 0.52, 0.42],
        zenith: [0.16, 0.42, 0.78], mid: [0.42, 0.66, 0.92], horizon: [1.0, 0.84, 0.62],
        glow: [1.0, 0.64, 0.34], sunTint: [1.0, 0.9, 0.72], cloudA: [0.78, 0.74, 0.74], cloudB: [1.0, 0.97, 0.9], haze: [0.82, 0.86, 0.9]
      },
      orbit: { cx: 0, cy: 9.5, cz: 30, rx: 13, rz: 7, ampY: 1.1, look: [0, 4.5, -10] },
      build: buildAsala
    },
    zero_dam: {
      id: 'zero_dam', name: '零号大坝', en: 'ZERO DAM / 07', code: '封锁区 07', tag: '大坝 · 工业区',
      desc: '封锁的大坝工业区：仓库、指挥中心、宿舍楼与检修站错落分布，可在集装箱与建筑二层之间打穿插。',
      meta1: '10 处掩体群', meta2: '3 栋可进入建筑',
      bounds: { minX: -38.5, maxX: 38.5, minZ: -38.2, maxZ: 31.8 },
      gate: { x: 0, z: 26.5 },
      spawns: [[-32, 8.5], [33.5, 20.5], [-8, -34.6], [16.5, -28.5], [33, -32], [2, -34.2], [34, 4.2], [-32, -28], [17.5, 25.5], [-15.5, 27.5], [24, 26.5], [-27, -25]],
      env: {
        fogColor: 0xb5a48f, fogDensity: 0.0046, exposure: 1.38,
        hemiSky: 0xbdd3ee, hemiGround: 0x6a5c4a, hemiInt: 1.02,
        sunColor: 0xffd0a0, sunInt: 4.4, sunPos: [-38, 46, 28],
        fillColor: 0x9ab8dd, fillInt: 0.58,
        sunDir: [-0.52, 0.62, 0.46],
        zenith: [0.13, 0.25, 0.42], mid: [0.40, 0.53, 0.67], horizon: [0.86, 0.72, 0.57],
        glow: [1.0, 0.55, 0.26], sunTint: [1.0, 0.78, 0.52], cloudA: [0.34, 0.38, 0.46], cloudB: [0.99, 0.86, 0.72], haze: [0.76, 0.69, 0.61]
      },
      orbit: { cx: -2, cy: 9.4, cz: 23.5, rx: 17, rz: 7, ampY: 0.9, look: [-2, 4.6, -16] },
      build: buildZeroDam
    },
    space_city: {
      id: 'space_city', name: '航天基地', en: 'SPACE PORT / 09', code: '发射场 09', tag: '航天 · 发射场',
      desc: '戈壁深处的航天发射场：巨型运载火箭与勤务塔耸立在发射区，总装厂房、指挥控制中心均可进入并登上二层。',
      meta1: '火箭发射工位', meta2: '4 栋可进入建筑',
      bounds: { minX: -41, maxX: 41, minZ: -41, maxZ: 33 },
      gate: { x: 0, z: 28.5 },
      spawns: [[-39, 20], [39, 20], [-40, -20], [40, -20], [-12, -38], [12, -38], [-9, -16], [10, -20], [-30, 8], [32, 6], [-14, 32], [15, 33]],
      env: {
        fogColor: 0xa9bdd0, fogDensity: 0.0036, exposure: 1.32,
        hemiSky: 0xc4dcf5, hemiGround: 0x6d6f70, hemiInt: 1.08,
        sunColor: 0xfff1dc, sunInt: 4.6, sunPos: [-42, 52, 30],
        fillColor: 0x9fc2e8, fillInt: 0.62,
        sunDir: [-0.46, 0.66, 0.52],
        zenith: [0.08, 0.19, 0.42], mid: [0.36, 0.55, 0.80], horizon: [0.82, 0.86, 0.90],
        glow: [1.0, 0.74, 0.48], sunTint: [1.0, 0.92, 0.78], cloudA: [0.56, 0.64, 0.75], cloudB: [0.98, 0.97, 0.95], haze: [0.74, 0.80, 0.86]
      },
      orbit: { cx: 0, cy: 13, cz: 26, rx: 22, rz: 9, ampY: 1.6, look: [0, 12, -28] },
      build: buildSpaceCity
    },
    bakkesh: {
      id: 'bakkesh', name: '巴克什古城', en: 'BAKKESH OLD TOWN', code: '沙漠街区', tag: '古城 · 集市',
      desc: '黄沙掩映的古城街区：主街两侧是两层民居与商铺，巷口有集市摊位，尽头是巴扎大厅与宣礼塔。',
      meta1: '16 处掩体', meta2: '9 栋可进入建筑',
      bounds: { minX: -34.5, maxX: 34.5, minZ: -36.5, maxZ: 30.8 },
      gate: { x: 0, z: 27 },
      spawns: [[-32, 25], [32, 25], [-32, 9], [32, 9], [-31, -31], [31, -31], [-4, -35], [4, -35], [-10, 21], [10, 21], [0, -22], [-20, 2]],
      env: {
        fogColor: 0xc9ab88, fogDensity: 0.005, exposure: 1.36,
        hemiSky: 0xe2cbb0, hemiGround: 0x8a6a4a, hemiInt: 1.0,
        sunColor: 0xffb877, sunInt: 4.7, sunPos: [-48, 34, 26],
        fillColor: 0xb8a8c8, fillInt: 0.5,
        sunDir: [-0.62, 0.46, 0.42],
        zenith: [0.15, 0.27, 0.47], mid: [0.50, 0.55, 0.67], horizon: [0.96, 0.74, 0.50],
        glow: [1.0, 0.52, 0.22], sunTint: [1.0, 0.84, 0.60], cloudA: [0.52, 0.44, 0.44], cloudB: [1.0, 0.86, 0.68], haze: [0.80, 0.66, 0.52]
      },
      orbit: { cx: 0, cy: 8.2, cz: 24, rx: 11, rz: 6, ampY: 1.0, look: [0, 4.6, -14] },
      build: buildBakkesh
    }
  };
  // 敌人出生点（运行时按地图重填）
  MAPS.zero_dam.spawns.forEach((s) => SPAWN_POINTS.push(s));
  let currentMapId = 'asala';

  function mapExposure() {
    const m = MAPS[currentMapId];
    return m && m.env ? m.env.exposure : 1.38;
  }

  function applyEnv(cfg) {
    const e = cfg.env;
    scene.fog.color.setHex(e.fogColor); scene.fog.density = e.fogDensity;
    renderer.toneMappingExposure = e.exposure;
    hemiLight.color.setHex(e.hemiSky); hemiLight.groundColor.setHex(e.hemiGround); hemiLight.intensity = e.hemiInt;
    sunLight.color.setHex(e.sunColor); sunLight.intensity = e.sunInt;
    sunLight.position.set(e.sunPos[0], e.sunPos[1], e.sunPos[2]);
    fillLight.color.setHex(e.fillColor); fillLight.intensity = e.fillInt;
    SUN_DIR.set(e.sunDir[0], e.sunDir[1], e.sunDir[2]).normalize();
    skyUniforms.uSunDir.value.copy(SUN_DIR);
    skyUniforms.uZenith.value.set(e.zenith[0], e.zenith[1], e.zenith[2]);
    skyUniforms.uMid.value.set(e.mid[0], e.mid[1], e.mid[2]);
    skyUniforms.uHorizon.value.set(e.horizon[0], e.horizon[1], e.horizon[2]);
    skyUniforms.uGlow.value.set(e.glow[0], e.glow[1], e.glow[2]);
    skyUniforms.uSunTint.value.set(e.sunTint[0], e.sunTint[1], e.sunTint[2]);
    skyUniforms.uCloudA.value.set(e.cloudA[0], e.cloudA[1], e.cloudA[2]);
    skyUniforms.uCloudB.value.set(e.cloudB[0], e.cloudB[1], e.cloudB[2]);
    skyUniforms.uHaze.value.set(e.haze[0], e.haze[1], e.haze[2]);
  }

  function clearWorld() {
    world.root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    while (world.root.children.length) world.root.remove(world.root.children[0]);
    if (world.dust) {
      scene.remove(world.dust);
      if (world.dust.geometry) world.dust.geometry.dispose();
      if (world.dust.material) world.dust.material.dispose();
      world.dust = null; world.dustVel = null; world.dustArea = null;
    }
    for (const col of world.smoke) {
      for (const p of col.puffs) { scene.remove(p.sp); if (p.sp.material) p.sp.material.dispose(); }
    }
    world.colliders.length = 0; world.mapRects.length = 0; world.surfaces.length = 0;
    world.beacons.length = 0; world.smoke.length = 0;
  }

  function applyMap(id) {
    const cfg = MAPS[id] || MAPS.zero_dam;
    if (game.phase === 'playing' || game.phase === 'paused' || game.phase === 'dead') return;
    if (currentMapId === cfg.id && world.root.children.length > 0) { game.map = cfg.id; return; }
    currentMapId = cfg.id;
    game.map = cfg.id;
    clearWorld();
    WORLD_BOUNDS.minX = cfg.bounds.minX; WORLD_BOUNDS.maxX = cfg.bounds.maxX;
    WORLD_BOUNDS.minZ = cfg.bounds.minZ; WORLD_BOUNDS.maxZ = cfg.bounds.maxZ;
    GATE_POS.x = cfg.gate.x; GATE_POS.z = cfg.gate.z;
    SPAWN_POINTS.length = 0;
    cfg.spawns.forEach((s) => SPAWN_POINTS.push(s));
    applyEnv(cfg);
    cfg.build();
    // 小地图比例与中心
    const spanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX, spanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    MAPC.scale = Math.min(292 / spanX, 292 / spanZ);
    MAPC.xMid = (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) / 2;
    MAPC.zMid = (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) / 2;
    buildMinimapBase();
    // HUD 文案
    const pt = document.querySelector('#minimap-panel .panel-title'); if (pt) pt.textContent = cfg.name;
    const pc = document.querySelector('#minimap-panel .panel-code'); if (pc) pc.textContent = cfg.en;
    setText($('pause-sub'), cfg.name + ' · 清剿行动');
    const tmn = $('title-map-name'); if (tmn) tmn.textContent = cfg.name + ' / ' + cfg.code;
    player.pos.set(GATE_POS.x, 0, GATE_POS.z);
    player.feetY = 0; player.vy = 0; player.grounded = true;
    saveGame();
  }

  /* =========================================================
     05 · 环境动态（浮尘 / 烟柱 / 警示灯）
     ========================================================= */
  function updateWorldFX(dt, time) {
    skyUniforms.uTime.value = time;
    // 浮尘
    if (world.dust) {
      const attr = world.dust.geometry.attributes.position;
      const arr = attr.array, vel = world.dustVel;
      for (let i = 0; i < vel.length; i++) {
        arr[i * 3] += (vel[i][0] + Math.sin(time * 0.4 + i) * 0.06) * dt;
        arr[i * 3 + 1] += vel[i][1] * dt;
        arr[i * 3 + 2] += (vel[i][2] + Math.cos(time * 0.3 + i * 0.7) * 0.05) * dt;
        const A = world.dustArea;
        if (A) {
          if (arr[i * 3 + 1] > A.maxY) arr[i * 3 + 1] = 0.2;
          if (arr[i * 3] > A.maxX) arr[i * 3] = A.minX;
          if (arr[i * 3] < A.minX) arr[i * 3] = A.maxX;
          if (arr[i * 3 + 2] > A.maxZ) arr[i * 3 + 2] = A.minZ;
          if (arr[i * 3 + 2] < A.minZ) arr[i * 3 + 2] = A.maxZ;
        }
      }
      attr.needsUpdate = true;
    }
    // 烟柱
    for (const col of world.smoke) {
      for (let i = 0; i < col.puffs.length; i++) {
        const p = col.puffs[i];
        p.phase += dt * 0.062 * col.speed;
        if (p.phase > 1) p.phase -= 1;
        const ph = p.phase;
        const sp = p.sp;
        sp.position.set(
          col.x + Math.sin(ph * 5 + i * 1.7) * p.sway + ph * 1.8 + p.off,
          col.y + ph * 11.5,
          col.z + Math.cos(ph * 4 + i) * 0.5 - ph * 0.8
        );
        const s = 1.0 + ph * 7.5;
        sp.scale.set(s, s, 1);
        sp.material.opacity = Math.sin(Math.min(1, ph * 1.05) * Math.PI) * 0.3;
        sp.material.rotation += dt * 0.1;
      }
    }
    // 警示灯
    for (const b of world.beacons) {
      const k = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(time * 2.3 + b.phase * 6)), 6);
      b.mat.color.setRGB(0.45 + k * 0.55, 0.07 + k * 0.14, 0.05 + k * 0.1);
    }
  }

  /* =========================================================
     06 · 合成音效引擎（WebAudio，无外部素材）
     ========================================================= */
  const Sound = (function () {
    let ctx = null, master = null, noiseBuf = null, muted = false, ambientOn = false;
    const BASE_VOL = 0.72;

    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : BASE_VOL;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.22;
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      startAmbient();
    }

    function now() { return ctx ? ctx.currentTime : 0; }

    function burst(o) {
      if (!ctx) return;
      const t = now() + (o.when || 0) + (o.delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.playbackRate.value = o.rate || 1;
      const f = ctx.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1000, t);
      if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + o.dur);
      f.Q.value = o.q === undefined ? 0.7 : o.q;
      const g = ctx.createGain();
      const vol = Math.max(0.0002, o.gain === undefined ? 0.3 : o.gain);
      const atk = o.attack === undefined ? 0.002 : o.attack;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t, Math.random() * 1.5);
      src.stop(t + o.dur + 0.05);
    }

    function tone(o) {
      if (!ctx) return;
      const t = now() + (o.when || 0) + (o.delay || 0);
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0 || 440, t);
      if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.freqDur || o.dur));
      const g = ctx.createGain();
      const vol = Math.max(0.0002, o.gain === undefined ? 0.2 : o.gain);
      const atk = o.attack === undefined ? 0.003 : o.attack;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      let node = osc;
      if (o.lp) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); f.Q.value = 0.8;
        node.connect(f); node = f;
      }
      node.connect(g); g.connect(master);
      osc.start(t); osc.stop(t + o.dur + 0.05);
    }

    function startAmbient() {
      if (!ctx || ambientOn) return;
      ambientOn = true;
      // 风声
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.value = 0.085;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.035;
      lfo.connect(lfoG); lfoG.connect(g.gain);
      src.connect(lp); lp.connect(g); g.connect(master);
      src.start(); lfo.start();
      // 远处的工业低鸣
      [55, 82.4, 110.3].forEach((fq, i) => {
        const o = ctx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = fq;
        const og = ctx.createGain(); og.gain.value = i === 2 ? 0.008 : 0.022;
        o.connect(og); og.connect(master); o.start();
      });
    }

    function shot(def, enemy, dist) {
      if (!ctx) return;
      const s = (def && def.sound) || {};
      const vol = s.vol === undefined ? 0.55 : s.vol;
      let k = 1;
      if (enemy) k = clamp(1 - (dist || 0) / 62, 0.14, 1) * 0.62;
      const lpMul = enemy ? clamp(1 - (dist || 0) / 95, 0.35, 1) : 1;
      // 主体噪声
      burst({ type: 'bandpass', freq: (s.freq || 1100) * lpMul, q: s.q === undefined ? 0.6 : s.q, gain: vol * 0.95 * k, dur: (s.dur || 0.16) * (enemy ? 1.25 : 1), rate: s.rate || 1 });
      // 低频枪身
      burst({ type: 'lowpass', freq: (s.low || 380) * lpMul, q: 0.5, gain: vol * 0.95 * k, dur: (s.dur || 0.16) * 1.9 });
      // 枪口爆裂
      burst({ type: 'highpass', freq: 2800 * lpMul, gain: vol * 0.36 * k, dur: 0.035 });
      // 低频冲击
      tone({ type: 'sine', f0: (s.thump || 150), f1: (s.thumpEnd || 44), dur: (s.thumpDur || 0.13), gain: vol * 0.8 * k, freqDur: (s.thumpDur || 0.13) * 0.8 });
      // 狙击枪回声
      if (s.echo) {
        for (let i = 1; i <= 2; i++) {
          burst({ type: 'lowpass', freq: 950, q: 0.4, gain: vol * 0.2 * i * 0.6 * k, dur: 0.38, attack: 0.02, delay: 0.16 * i });
        }
      }
    }

    function enemyShot(def, dist) { shot(def, true, dist); }

    function dry() { burst({ type: 'bandpass', freq: 2400, q: 1.5, gain: 0.16, dur: 0.035 }); }

    function reload(total, pump) {
      if (!ctx) return;
      const t = total || 2.0;
      if (pump) {
        burst({ type: 'bandpass', freq: 1200, q: 1.4, gain: 0.28, dur: 0.07, delay: 0.2 });
        burst({ type: 'bandpass', freq: 900, q: 1.4, gain: 0.3, dur: 0.08, delay: 0.42 });
        return;
      }
      burst({ type: 'bandpass', freq: 1900, q: 1.6, gain: 0.24, dur: 0.05, delay: 0.12 });
      burst({ type: 'lowpass', freq: 700, q: 0.8, gain: 0.3, dur: 0.14, delay: t * 0.42 });
      burst({ type: 'bandpass', freq: 1400, q: 1.4, gain: 0.3, dur: 0.06, delay: t * 0.6 });
      burst({ type: 'bandpass', freq: 2100, q: 1.2, gain: 0.28, dur: 0.06, delay: t * 0.82 });
      burst({ type: 'lowpass', freq: 900, q: 1, gain: 0.32, dur: 0.09, delay: t * 0.9 });
    }

    function switchGun() {
      burst({ type: 'bandpass', freq: 1500, q: 0.8, gain: 0.12, dur: 0.08, delay: 0.05 });
      burst({ type: 'bandpass', freq: 2300, q: 1.5, gain: 0.16, dur: 0.04, delay: 0.28 });
    }

    function hit(head) {
      if (head) {
        tone({ type: 'triangle', f0: 1850, f1: 1500, dur: 0.07, gain: 0.2 });
        tone({ type: 'sine', f0: 2600, f1: 2200, dur: 0.09, gain: 0.12, delay: 0.02 });
      } else {
        tone({ type: 'square', f0: 980, f1: 760, dur: 0.045, gain: 0.11, lp: 2600 });
      }
    }

    function kill() {
      tone({ type: 'sine', f0: 620, f1: 920, dur: 0.1, gain: 0.16 });
      tone({ type: 'sine', f0: 1240, f1: 1600, dur: 0.14, gain: 0.12, delay: 0.07 });
      burst({ type: 'lowpass', freq: 260, gain: 0.3, dur: 0.18 });
    }

    function coin() {
      tone({ type: 'triangle', f0: 1318.5, dur: 0.09, gain: 0.14, attack: 0.002 });
      tone({ type: 'triangle', f0: 1760, dur: 0.12, gain: 0.13, delay: 0.065 });
      tone({ type: 'sine', f0: 2637, dur: 0.16, gain: 0.07, delay: 0.13 });
    }

    function buy() {
      coin();
      tone({ type: 'sine', f0: 330, f1: 440, dur: 0.2, gain: 0.14, delay: 0.05 });
      tone({ type: 'sine', f0: 660, dur: 0.3, gain: 0.08, delay: 0.16 });
      burst({ type: 'bandpass', freq: 1300, q: 1.2, gain: 0.2, dur: 0.06, delay: 0.04 });
    }

    function deny() {
      tone({ type: 'square', f0: 170, f1: 120, dur: 0.16, gain: 0.11, lp: 900 });
    }

    function hurt() {
      burst({ type: 'lowpass', freq: 420, gain: 0.4, dur: 0.22 });
      tone({ type: 'sine', f0: 130, f1: 55, dur: 0.24, gain: 0.32 });
    }

    function footstep(sprint) {
      burst({ type: 'lowpass', freq: sprint ? 320 : 260, q: 0.8, gain: sprint ? 0.2 : 0.13, dur: 0.085, rate: rand(0.85, 1.15) });
      burst({ type: 'bandpass', freq: 1700, q: 0.7, gain: 0.035, dur: 0.04, rate: rand(0.8, 1.2) });
    }

    function impact(kind) {
      if (kind === 'metal') {
        tone({ type: 'triangle', f0: rand(1700, 2600), f1: rand(900, 1400), dur: 0.09, gain: 0.09 });
        burst({ type: 'highpass', freq: 3200, gain: 0.12, dur: 0.035 });
      } else if (kind === 'flesh') {
        burst({ type: 'lowpass', freq: 520, gain: 0.22, dur: 0.08 });
      } else {
        burst({ type: 'bandpass', freq: rand(900, 1700), q: 0.8, gain: 0.11, dur: 0.06 });
      }
    }

    function explosion(dist) {
      if (!ctx) return;
      const k = clamp(1 - (dist || 0) / 65, 0.12, 1);
      burst({ type: 'lowpass', freq: 1400, freqEnd: 140, q: 0.5, gain: 0.95 * k, dur: 1.15, attack: 0.004 });
      burst({ type: 'bandpass', freq: 600, q: 0.4, gain: 0.6 * k, dur: 0.55 });
      burst({ type: 'highpass', freq: 2200, gain: 0.3 * k, dur: 0.09 });
      tone({ type: 'sine', f0: 96, f1: 26, dur: 0.85, gain: 1.0 * k, freqDur: 0.7 });
      burst({ type: 'lowpass', freq: 700, gain: 0.22 * k, dur: 0.9, attack: 0.12, delay: 0.12 });
    }

    function waveStart() {
      if (!ctx) return;
      tone({ type: 'sawtooth', f0: 82, f1: 62, dur: 1.1, gain: 0.16, attack: 0.08, lp: 340 });
      tone({ type: 'sawtooth', f0: 123, f1: 93, dur: 0.9, gain: 0.09, attack: 0.08, lp: 420, delay: 0.05 });
      burst({ type: 'lowpass', freq: 280, gain: 0.2, dur: 0.9, attack: 0.25 });
    }

    function ui() { tone({ type: 'sine', f0: 760, f1: 880, dur: 0.045, gain: 0.06 }); }

    function setMuted(m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : BASE_VOL;
    }
    function toggleMute() { setMuted(!muted); return muted; }

    return { init, shot, enemyShot, dry, reload, switchGun, hit, kill, coin, buy, deny, hurt, footstep, impact, explosion, waveStart, ui, setMuted, toggleMute, isMuted: () => muted };
  })();

  /* =========================================================
     07 · 枪械材质与模型工厂（枪口朝 -Z，原点在机匣附近）
     ========================================================= */
  const GM = {
    steel: new T.MeshStandardMaterial({ color: 0x50565b, metalness: 0.92, roughness: 0.3, envMapIntensity: 1.35 }),
    steelDark: new T.MeshStandardMaterial({ color: 0x272a2d, metalness: 0.88, roughness: 0.38, envMapIntensity: 1.2 }),
    steelLight: new T.MeshStandardMaterial({ color: 0xa4abb0, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.45 }),
    titanium: new T.MeshStandardMaterial({ color: 0x6c7377, metalness: 0.9, roughness: 0.34, envMapIntensity: 1.25 }),
    polymer: new T.MeshStandardMaterial({ color: 0x26292b, metalness: 0.1, roughness: 0.68, envMapIntensity: 1.0 }),
    polymer2: new T.MeshStandardMaterial({ color: 0x394043, metalness: 0.14, roughness: 0.6, envMapIntensity: 1.0 }),
    fde: new T.MeshStandardMaterial({ color: 0x917e5e, metalness: 0.12, roughness: 0.66, envMapIntensity: 0.85 }),
    fdeDark: new T.MeshStandardMaterial({ color: 0x5f533d, metalness: 0.12, roughness: 0.7, envMapIntensity: 0.85 }),
    olive: new T.MeshStandardMaterial({ color: 0x4e5743, metalness: 0.18, roughness: 0.62, envMapIntensity: 0.9 }),
    wood: new T.MeshStandardMaterial({ map: rep(TEX.wood, 1.3, 1), roughness: 0.4, metalness: 0.02, envMapIntensity: 0.9 }),
    woodDark: new T.MeshStandardMaterial({ color: 0x44260f, roughness: 0.5, metalness: 0.02 }),
    rubber: new T.MeshStandardMaterial({ color: 0x121314, roughness: 0.9, metalness: 0.02 }),
    brass: new T.MeshStandardMaterial({ color: 0xb8893f, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.3 }),
    chrome: new T.MeshStandardMaterial({ color: 0xc9cdcf, metalness: 1.0, roughness: 0.13, envMapIntensity: 1.5 }),
    gold: new T.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.4 }),
    lensBlue: new T.MeshStandardMaterial({ color: 0x183042, metalness: 0.9, roughness: 0.04, envMapIntensity: 2.0, emissive: 0x1d4660, emissiveIntensity: 0.55 }),
    lensAmber: new T.MeshStandardMaterial({ color: 0x4a2c10, metalness: 0.85, roughness: 0.05, envMapIntensity: 2.0, emissive: 0x7a4a18, emissiveIntensity: 0.5 }),
    glassClear: new T.MeshPhysicalMaterial({ color: 0x9fd2c8, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false }),
    glassRed: new T.MeshPhysicalMaterial({ color: 0x5a1410, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.4, envMapIntensity: 1.6, depthWrite: false }),
    reticle: new T.MeshBasicMaterial({ color: 0xff3b2d, toneMapped: false }),
    reticleGreen: new T.MeshBasicMaterial({ color: 0x66ff9c, toneMapped: false }),
    shellRed: new T.MeshStandardMaterial({ color: 0x8c2a1d, roughness: 0.6, metalness: 0.1 }),
    sleeve: new T.MeshStandardMaterial({ map: rep(TEX.camoOlive, 2.2, 2.2), roughness: 0.93, metalness: 0.02 }),
    sleeveTan: new T.MeshStandardMaterial({ map: rep(TEX.camoTan, 2.2, 2.2), roughness: 0.93, metalness: 0.02 }),
    glove: new T.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.84, metalness: 0.06 }),
    glovePad: new T.MeshStandardMaterial({ color: 0x38362f, roughness: 0.78, metalness: 0.1 }),
    gloveTan: new T.MeshStandardMaterial({ color: 0x6b5c42, roughness: 0.85, metalness: 0.05 })
  };

  function gBox(parent, w, h, d, mat, x, y, z, rx, ry, rz) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  }
  function gCyl(parent, rTop, rBot, h, seg, mat, x, y, z, rx, ry, rz) {
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBot, h, seg || 12), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  }
  function gSphere(parent, r, seg, mat, x, y, z, sx, sy, sz) {
    const m = new T.Mesh(new T.SphereGeometry(r, seg || 12, Math.max(6, Math.floor((seg || 12) * 0.7))), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  }
  function gTorus(parent, R, tube, mat, x, y, z, rx, ry, rz) {
    const m = new T.Mesh(new T.TorusGeometry(R, tube, 6, 18), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  }
  function gRail(parent, x, y, z0, z1, mat, width) {
    const len = z1 - z0, zc = (z0 + z1) / 2;
    gBox(parent, width || 0.024, 0.009, len, mat, x, y, zc);
    const n = Math.floor(len / 0.026);
    for (let i = 0; i < n; i++) {
      gBox(parent, (width || 0.024) + 0.002, 0.005, 0.012, mat, x, y + 0.007, z0 + 0.014 + i * 0.026);
    }
  }
  function gLimb(parent, a, b, r1, mat, seg, r2) {
    const va = new T.Vector3(a[0], a[1], a[2]);
    const vb = new T.Vector3(b[0], b[1], b[2]);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const geo = new T.CylinderGeometry(r2 === undefined ? r1 : r2, r1, len, seg || 10);
    const m = new T.Mesh(geo, mat);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  }

  /* ---------- M4A1 ---------- */
  function gunM4(root, info) {
    info.sightY = 0.136; info.muzzleZ = -0.69; info.optic = 'holo'; info.grip = [0, -0.075, 0.1]; info.fore = [0, 0.0, -0.27];
    gBox(root, 0.054, 0.058, 0.25, GM.steel, 0, 0.046, -0.02);
    gBox(root, 0.052, 0.064, 0.21, GM.titanium, 0, -0.012, 0.02);
    gBox(root, 0.054, 0.088, 0.072, GM.titanium, 0, -0.04, -0.06, 0.18);
    gBox(root, 0.058, 0.014, 0.12, GM.steelDark, 0, 0.012, 0.075);
    // 护木
    gCyl(root, 0.034, 0.034, 0.27, 8, GM.polymer2, 0, 0.041, -0.265, Math.PI / 2, 0, Math.PI / 8);
    gCyl(root, 0.037, 0.037, 0.022, 14, GM.steel, 0, 0.041, -0.14, Math.PI / 2);
    gCyl(root, 0.037, 0.037, 0.018, 14, GM.steel, 0, 0.041, -0.39, Math.PI / 2);
    gBox(root, 0.012, 0.03, 0.18, GM.polymer, 0.04, 0.041, -0.27);
    gBox(root, 0.012, 0.03, 0.18, GM.polymer, -0.04, 0.041, -0.27);
    for (let i = 0; i < 5; i++) {
      gBox(root, 0.008, 0.012, 0.032, GM.rubber, 0.047, 0.041, -0.34 + i * 0.06);
      gBox(root, 0.008, 0.012, 0.032, GM.rubber, -0.047, 0.041, -0.34 + i * 0.06);
    }
    gRail(root, 0, 0.077, -0.39, 0.12, GM.steelDark, 0.024);
    // 枪管与枪口
    gCyl(root, 0.0105, 0.0105, 0.22, 12, GM.steelDark, 0, 0.041, -0.5, Math.PI / 2);
    gBox(root, 0.026, 0.036, 0.03, GM.steelDark, 0, 0.062, -0.425);
    gCyl(root, 0.017, 0.015, 0.08, 10, GM.steel, 0, 0.041, -0.645, Math.PI / 2);
    gBox(root, 0.036, 0.012, 0.014, GM.steelDark, 0, 0.041, -0.675);
    gBox(root, 0.036, 0.012, 0.014, GM.steelDark, 0, 0.041, -0.645);
    gCyl(root, 0.012, 0.012, 0.02, 8, GM.steelDark, 0, 0.041, -0.685, Math.PI / 2);
    // 枪托
    gCyl(root, 0.014, 0.014, 0.22, 10, GM.steel, 0, 0.042, 0.2, Math.PI / 2);
    gBox(root, 0.046, 0.08, 0.17, GM.polymer, 0, 0.032, 0.315);
    gBox(root, 0.052, 0.108, 0.028, GM.rubber, 0, 0.022, 0.405);
    gBox(root, 0.04, 0.022, 0.12, GM.polymer2, 0, 0.08, 0.31);
    gCyl(root, 0.012, 0.012, 0.03, 8, GM.steelDark, 0, 0.022, 0.175, Math.PI / 2);
    // 握把、扳机、弹匣
    gBox(root, 0.042, 0.12, 0.058, GM.polymer, 0, -0.082, 0.1, -0.3);
    gBox(root, 0.046, 0.014, 0.064, GM.polymer2, 0, -0.143, 0.12, -0.3);
    for (let i = 0; i < 4; i++) gBox(root, 0.044, 0.006, 0.05, GM.rubber, 0, -0.052 - i * 0.02, 0.094 + i * 0.006, -0.3);
    gBox(root, 0.018, 0.008, 0.09, GM.steelDark, 0, -0.072, 0.02);
    gBox(root, 0.01, 0.036, 0.01, GM.steelLight, 0, -0.05, 0.032, 0.25);
    const mag = new T.Group(); mag.position.set(0, -0.03, -0.062); root.add(mag);
    gBox(mag, 0.036, 0.13, 0.06, GM.steelDark, 0, -0.062, 0.004, 0.07);
    gBox(mag, 0.036, 0.06, 0.06, GM.steelDark, 0, -0.152, 0.02, 0.24);
    gBox(mag, 0.04, 0.014, 0.066, GM.polymer, 0, -0.187, 0.028, 0.24);
    for (let i = 0; i < 4; i++) gBox(mag, 0.038, 0.008, 0.05, GM.steel, 0, -0.03 - i * 0.04, 0.004 + i * 0.006, 0.07 + i * 0.05);
    info.mag = mag; info.magHome = mag.position.clone();
    // 抛壳窗、防尘盖、拉机柄、辅助推机柄
    gBox(root, 0.005, 0.024, 0.058, GM.steelLight, 0.028, 0.052, -0.035);
    gBox(root, 0.006, 0.03, 0.04, GM.steelDark, 0.03, 0.05, -0.085);
    gBox(root, 0.05, 0.012, 0.028, GM.steelDark, 0, 0.079, 0.132);
    gBox(root, 0.018, 0.02, 0.018, GM.steelDark, 0.012, 0.081, 0.145);
    gCyl(root, 0.01, 0.01, 0.028, 8, GM.steelDark, 0.032, 0.045, 0.1, 0, 0, Math.PI / 2);
    // 全息瞄具
    gBox(root, 0.04, 0.02, 0.075, GM.steelDark, 0, 0.097, -0.02);
    gBox(root, 0.034, 0.014, 0.03, GM.steelDark, 0, 0.088, -0.075);
    gBox(root, 0.048, 0.012, 0.08, GM.steelDark, 0, 0.111, -0.025);
    gBox(root, 0.048, 0.012, 0.08, GM.steelDark, 0, 0.168, -0.025);
    gBox(root, 0.009, 0.058, 0.08, GM.steelDark, -0.0205, 0.139, -0.025);
    gBox(root, 0.009, 0.058, 0.08, GM.steelDark, 0.0205, 0.139, -0.025);
    gBox(root, 0.04, 0.048, 0.003, GM.glassClear, 0, 0.139, -0.01);
    gTorus(root, 0.006, 0.0009, GM.reticle, 0, 0.139, -0.012);
    gSphere(root, 0.0014, 6, GM.reticle, 0, 0.139, -0.012);
    gCyl(root, 0.009, 0.009, 0.012, 10, GM.steelDark, 0.03, 0.136, -0.02, 0, 0, Math.PI / 2);
    gBox(root, 0.012, 0.018, 0.022, GM.polymer2, 0.04, 0.045, -0.34);
    gCyl(root, 0.007, 0.007, 0.006, 8, GM.lensBlue, 0.047, 0.045, -0.353, Math.PI / 2);
    // 折叠机械瞄具
    gBox(root, 0.02, 0.014, 0.04, GM.steelDark, 0, 0.09, -0.365);
    gBox(root, 0.022, 0.014, 0.035, GM.steelDark, 0, 0.09, 0.085);
  }

  /* ---------- AKM ---------- */
  function gunAKM(root, info) {
    info.sightY = 0.118; info.muzzleZ = -0.635; info.optic = 'iron'; info.grip = [0, -0.075, 0.1]; info.fore = [0, 0.005, -0.27];
    gBox(root, 0.05, 0.068, 0.3, GM.steelDark, 0, 0.035, -0.02);
    gBox(root, 0.046, 0.026, 0.24, GM.steel, 0, 0.082, -0.03);
    gCyl(root, 0.02, 0.02, 0.24, 12, GM.steel, 0, 0.088, -0.03, Math.PI / 2);
    for (let i = 0; i < 5; i++) gBox(root, 0.036, 0.008, 0.018, GM.steelDark, 0, 0.107, -0.1 + i * 0.04);
    // 木质护木
    gBox(root, 0.052, 0.058, 0.2, GM.wood, 0, 0.024, -0.27, 0.04);
    gBox(root, 0.042, 0.036, 0.17, GM.wood, 0, 0.071, -0.265);
    gBox(root, 0.056, 0.02, 0.035, GM.woodDark, 0, 0.022, -0.375);
    gBox(root, 0.042, 0.052, 0.03, GM.steelDark, 0, 0.025, -0.385);
    // 导气管与导气箍
    gCyl(root, 0.012, 0.012, 0.19, 10, GM.steelDark, 0, 0.092, -0.29, Math.PI / 2);
    gBox(root, 0.032, 0.072, 0.036, GM.steelDark, 0, 0.074, -0.405, 0.22);
    // 枪管、准星、斜切制退器
    gCyl(root, 0.011, 0.011, 0.3, 12, GM.steelDark, 0, 0.037, -0.42, Math.PI / 2);
    gCyl(root, 0.009, 0.009, 0.24, 8, GM.steel, 0, 0.017, -0.36, Math.PI / 2);
    gBox(root, 0.03, 0.036, 0.03, GM.steelDark, 0, 0.06, -0.5);
    gCyl(root, 0.004, 0.004, 0.04, 6, GM.steelDark, 0, 0.094, -0.5);
    gBox(root, 0.004, 0.03, 0.02, GM.steelDark, -0.013, 0.094, -0.5);
    gBox(root, 0.004, 0.03, 0.02, GM.steelDark, 0.013, 0.094, -0.5);
    const brake = gCyl(root, 0.016, 0.016, 0.065, 10, GM.steel, 0, 0.037, -0.6, Math.PI / 2);
    brake.rotation.z = 0.12;
    // 木托
    gBox(root, 0.046, 0.072, 0.2, GM.wood, 0, 0.018, 0.27, 0.11);
    gBox(root, 0.048, 0.04, 0.16, GM.wood, 0, 0.07, 0.26, 0.11);
    gBox(root, 0.052, 0.118, 0.02, GM.steelDark, 0, 0.002, 0.375, 0.11);
    gBox(root, 0.056, 0.06, 0.04, GM.steelDark, 0, 0.025, 0.165);
    // 握把与扳机
    gBox(root, 0.04, 0.112, 0.052, GM.wood, 0, -0.076, 0.1, -0.36);
    gBox(root, 0.018, 0.008, 0.085, GM.steelDark, 0, -0.072, 0.018);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, -0.05, 0.03, 0.25);
    // 弧形弹匣
    const mag = new T.Group(); mag.position.set(0, -0.025, -0.075); root.add(mag);
    gBox(mag, 0.036, 0.09, 0.062, GM.steelDark, 0, -0.045, 0.0, 0.12);
    gBox(mag, 0.036, 0.085, 0.06, GM.steelDark, 0, -0.118, 0.026, 0.34);
    gBox(mag, 0.036, 0.08, 0.058, GM.steelDark, 0, -0.188, 0.07, 0.58);
    gBox(mag, 0.04, 0.014, 0.062, GM.polymer, 0, -0.226, 0.098, 0.58);
    for (let i = 0; i < 3; i++) gBox(mag, 0.038, 0.01, 0.056, GM.steel, 0, -0.06 - i * 0.012, 0.01 + i * 0.012, 0.12 + i * 0.2);
    info.mag = mag; info.magHome = mag.position.clone();
    // 拉机柄、快慢机、表尺
    gCyl(root, 0.008, 0.008, 0.055, 8, GM.steel, 0.062, 0.06, 0.02, 0, 0, Math.PI / 2);
    gSphere(root, 0.012, 8, GM.steel, 0.092, 0.06, 0.02);
    gCyl(root, 0.006, 0.006, 0.07, 6, GM.steel, 0.029, 0.0, 0.055, 0, 0, 0.5);
    gBox(root, 0.03, 0.012, 0.07, GM.steelDark, 0, 0.105, 0.085);
    gBox(root, 0.02, 0.014, 0.018, GM.steel, 0, 0.113, 0.055);
    gBox(root, 0.012, 0.012, 0.014, GM.steel, -0.008, 0.12, 0.112);
    gBox(root, 0.012, 0.012, 0.014, GM.steel, 0.008, 0.12, 0.112);
    gBox(root, 0.006, 0.022, 0.03, GM.steelDark, 0.027, 0.052, 0.045);
  }

  /* ---------- SCAR-H ---------- */
  function gunSCAR(root, info) {
    info.sightY = 0.16; info.muzzleZ = -0.745; info.optic = 'tube'; info.grip = [0, -0.075, 0.085]; info.fore = [0, 0.008, -0.33];
    gBox(root, 0.058, 0.07, 0.42, GM.fde, 0, 0.05, -0.06);
    gBox(root, 0.053, 0.062, 0.24, GM.fdeDark, 0, -0.01, 0.02);
    gBox(root, 0.056, 0.085, 0.078, GM.fde, 0, -0.038, -0.062, 0.12);
    gBox(root, 0.06, 0.014, 0.16, GM.fdeDark, 0, 0.012, 0.09);
    // 护木
    gBox(root, 0.06, 0.072, 0.3, GM.fde, 0, 0.046, -0.35);
    gBox(root, 0.062, 0.016, 0.27, GM.fdeDark, 0, 0.014, -0.35);
    for (let i = 0; i < 4; i++) {
      gBox(root, 0.006, 0.02, 0.045, GM.steelDark, 0.031, 0.052, -0.44 + i * 0.058);
      gBox(root, 0.006, 0.02, 0.045, GM.steelDark, -0.031, 0.052, -0.44 + i * 0.058);
    }
    gRail(root, 0, 0.091, -0.5, 0.13, GM.steelDark, 0.026);
    gRail(root, 0, -0.012, -0.44, -0.28, GM.steelDark, 0.022);
    gBox(root, 0.034, 0.026, 0.14, GM.fdeDark, 0.038, 0.04, -0.33);
    // 枪管、导气箍、制退器
    gCyl(root, 0.013, 0.013, 0.3, 12, GM.steelDark, 0, 0.046, -0.55, Math.PI / 2);
    gBox(root, 0.038, 0.062, 0.045, GM.steelDark, 0, 0.062, -0.5);
    gCyl(root, 0.021, 0.018, 0.085, 12, GM.steel, 0, 0.046, -0.7, Math.PI / 2);
    gBox(root, 0.046, 0.016, 0.018, GM.steelDark, 0, 0.046, -0.725);
    gBox(root, 0.046, 0.016, 0.018, GM.steelDark, 0, 0.046, -0.69);
    gCyl(root, 0.013, 0.013, 0.018, 8, GM.steelDark, 0, 0.046, -0.74, Math.PI / 2);
    // 枪托
    gBox(root, 0.05, 0.085, 0.155, GM.fde, 0, 0.036, 0.31);
    gBox(root, 0.05, 0.028, 0.15, GM.fdeDark, 0, 0.09, 0.3);
    gBox(root, 0.056, 0.126, 0.03, GM.rubber, 0, 0.024, 0.4);
    gBox(root, 0.058, 0.045, 0.05, GM.fdeDark, 0, 0.028, 0.2);
    gCyl(root, 0.012, 0.012, 0.04, 8, GM.steelDark, 0.034, 0.03, 0.2, 0, 0, Math.PI / 2);
    // 握把、扳机、弹匣
    gBox(root, 0.042, 0.118, 0.058, GM.fdeDark, 0, -0.084, 0.085, -0.3);
    gBox(root, 0.046, 0.014, 0.066, GM.polymer, 0, -0.145, 0.105, -0.3);
    gBox(root, 0.018, 0.008, 0.09, GM.steelDark, 0, -0.07, 0.012);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, -0.048, 0.025, 0.25);
    const mag = new T.Group(); mag.position.set(0, -0.025, -0.06); root.add(mag);
    gBox(mag, 0.04, 0.175, 0.074, GM.steelDark, 0, -0.085, 0.006, 0.06);
    gBox(mag, 0.044, 0.016, 0.08, GM.polymer, 0, -0.178, 0.014, 0.06);
    for (let i = 0; i < 3; i++) gBox(mag, 0.042, 0.01, 0.066, GM.steel, 0, -0.05 - i * 0.045, 0.004 + i * 0.003, 0.06);
    info.mag = mag; info.magHome = mag.position.clone();
    // 拉机柄（左侧）、抛壳窗
    gBox(root, 0.026, 0.02, 0.05, GM.steelDark, -0.04, 0.062, 0.0);
    gCyl(root, 0.012, 0.012, 0.03, 8, GM.steel, -0.06, 0.062, 0.0, 0, 0, Math.PI / 2);
    gBox(root, 0.005, 0.026, 0.062, GM.steelLight, 0.03, 0.052, -0.04);
    // 管式红点瞄具
    gBox(root, 0.042, 0.018, 0.08, GM.steelDark, 0, 0.108, -0.03);
    gBox(root, 0.03, 0.014, 0.05, GM.steelDark, 0, 0.12, -0.03);
    gCyl(root, 0.023, 0.023, 0.095, 16, GM.steelDark, 0, 0.16, -0.03, Math.PI / 2);
    gCyl(root, 0.026, 0.026, 0.014, 16, GM.steelDark, 0, 0.16, -0.075, Math.PI / 2);
    gCyl(root, 0.026, 0.026, 0.014, 16, GM.steelDark, 0, 0.16, 0.012, Math.PI / 2);
    gCyl(root, 0.019, 0.019, 0.004, 16, GM.lensBlue, 0, 0.16, -0.081, Math.PI / 2);
    gCyl(root, 0.019, 0.019, 0.004, 16, GM.lensBlue, 0, 0.16, 0.018, Math.PI / 2);
    gSphere(root, 0.0015, 6, GM.reticle, 0, 0.16, -0.021);
    gCyl(root, 0.011, 0.011, 0.014, 10, GM.steelDark, 0.0, 0.19, -0.03);
    gCyl(root, 0.011, 0.011, 0.014, 10, GM.steelDark, 0.03, 0.16, -0.03, 0, 0, Math.PI / 2);
  }

  /* ---------- QBZ-95 ---------- */
  function gunQBZ(root, info) {
    info.sightY = 0.158; info.muzzleZ = -0.575; info.optic = 'iron'; info.grip = [0, -0.085, -0.015]; info.fore = [0, -0.025, -0.27];
    gBox(root, 0.064, 0.1, 0.42, GM.polymer2, 0, 0.032, 0.03);
    gBox(root, 0.056, 0.05, 0.38, GM.polymer, 0, 0.085, -0.01);
    // 提把与机械瞄具
    gBox(root, 0.03, 0.04, 0.055, GM.polymer2, 0, 0.127, -0.1);
    gBox(root, 0.03, 0.04, 0.05, GM.polymer2, 0, 0.127, 0.12);
    gBox(root, 0.034, 0.022, 0.33, GM.polymer2, 0, 0.152, 0.01);
    gBox(root, 0.02, 0.028, 0.03, GM.steelDark, 0, 0.158, 0.13);
    gBox(root, 0.012, 0.026, 0.018, GM.steelDark, 0, 0.158, -0.125);
    gCyl(root, 0.0035, 0.0035, 0.032, 6, GM.steelDark, 0, 0.176, -0.125);
    gBox(root, 0.018, 0.012, 0.03, GM.steelDark, 0, 0.182, -0.125);
    // 护木与下挂握把
    gBox(root, 0.062, 0.072, 0.21, GM.polymer, 0, 0.028, -0.26);
    for (let i = 0; i < 4; i++) {
      gBox(root, 0.008, 0.026, 0.05, GM.polymer2, 0.034, 0.032, -0.325 + i * 0.045);
      gBox(root, 0.008, 0.026, 0.05, GM.polymer2, -0.034, 0.032, -0.325 + i * 0.045);
    }
    gRail(root, 0, -0.012, -0.35, -0.17, GM.steelDark, 0.024);
    gBox(root, 0.038, 0.09, 0.055, GM.polymer, 0, -0.06, -0.3, -0.22);
    gBox(root, 0.044, 0.014, 0.07, GM.polymer2, 0, -0.108, -0.288, -0.22);
    // 枪管与消焰器
    gCyl(root, 0.012, 0.012, 0.26, 12, GM.steelDark, 0, 0.04, -0.37, Math.PI / 2);
    gBox(root, 0.032, 0.04, 0.032, GM.steelDark, 0, 0.04, -0.245);
    gCyl(root, 0.019, 0.017, 0.078, 12, GM.steel, 0, 0.04, -0.53, Math.PI / 2);
    for (let i = 0; i < 3; i++) gBox(root, 0.042, 0.008, 0.014, GM.steelDark, 0, 0.04, -0.508 - i * 0.022);
    // 枪托（无托结构后段）
    gBox(root, 0.068, 0.13, 0.24, GM.polymer2, 0, 0.022, 0.25);
    gBox(root, 0.06, 0.028, 0.16, GM.polymer, 0, 0.095, 0.27);
    gBox(root, 0.072, 0.148, 0.032, GM.rubber, 0, 0.018, 0.385);
    for (let i = 0; i < 3; i++) gBox(root, 0.07, 0.02, 0.08, GM.rubber, 0, 0.012 + i * 0.01, 0.37 + i * 0.008);
    // 弹匣（握把后方）
    const mag = new T.Group(); mag.position.set(0, -0.035, 0.12); root.add(mag);
    gBox(mag, 0.036, 0.14, 0.064, GM.steelDark, 0, -0.07, 0.0, -0.1);
    gBox(mag, 0.036, 0.075, 0.062, GM.steelDark, 0, -0.17, -0.008, -0.28);
    gBox(mag, 0.04, 0.014, 0.066, GM.polymer, 0, -0.212, 0.002, -0.28);
    for (let i = 0; i < 2; i++) gBox(mag, 0.038, 0.008, 0.058, GM.steel, 0, -0.07 - i * 0.05, 0.0 + i * 0.006, -0.15 - i * 0.1);
    info.mag = mag; info.magHome = mag.position.clone();
    // 握把、扳机护圈
    gBox(root, 0.042, 0.118, 0.056, GM.polymer, 0, -0.086, -0.02, -0.24);
    gBox(root, 0.046, 0.014, 0.064, GM.polymer2, 0, -0.146, -0.004, -0.24);
    gBox(root, 0.018, 0.008, 0.13, GM.steelDark, 0, -0.078, -0.075);
    gBox(root, 0.018, 0.04, 0.008, GM.steelDark, 0, -0.06, -0.14);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, -0.052, -0.035, 0.25);
    // 抛壳窗、拉机柄
    gBox(root, 0.005, 0.028, 0.075, GM.steelDark, 0.034, 0.062, 0.075);
    gBox(root, 0.02, 0.014, 0.055, GM.steel, -0.02, 0.118, 0.085);
    gBox(root, 0.04, 0.024, 0.018, GM.steelDark, 0.0, 0.052, 0.2);
  }

  /* ---------- MP5 ---------- */
  function gunMP5(root, info) {
    info.sightY = 0.1; info.muzzleZ = -0.515; info.optic = 'iron'; info.grip = [0, -0.07, 0.09]; info.fore = [0, 0.012, -0.25];
    gBox(root, 0.05, 0.065, 0.3, GM.steelDark, 0, 0.042, 0.0);
    gCyl(root, 0.026, 0.026, 0.285, 14, GM.steelDark, 0, 0.068, 0.0, Math.PI / 2);
    gBox(root, 0.052, 0.03, 0.18, GM.steel, 0, 0.022, 0.02);
    // 护木
    gCyl(root, 0.034, 0.034, 0.21, 14, GM.polymer, 0, 0.034, -0.26, Math.PI / 2);
    for (let i = 0; i < 3; i++) gCyl(root, 0.036, 0.036, 0.012, 14, GM.polymer2, 0, 0.034, -0.33 + i * 0.07, Math.PI / 2);
    gBox(root, 0.028, 0.028, 0.06, GM.polymer, 0, -0.006, -0.27);
    gCyl(root, 0.008, 0.008, 0.02, 8, GM.lensBlue, 0, -0.006, -0.305, Math.PI / 2);
    // 枪管与枪口
    gCyl(root, 0.011, 0.011, 0.13, 10, GM.steelDark, 0, 0.037, -0.405, Math.PI / 2);
    gCyl(root, 0.017, 0.017, 0.06, 12, GM.steel, 0, 0.037, -0.48, Math.PI / 2);
    for (let i = 0; i < 3; i++) gBox(root, 0.038, 0.008, 0.01, GM.steelDark, 0, 0.037, -0.465 - i * 0.016);
    // 前照门与后照门
    gBox(root, 0.03, 0.032, 0.032, GM.steelDark, 0, 0.068, -0.395);
    gTorus(root, 0.019, 0.004, GM.steelDark, 0, 0.096, -0.395);
    gCyl(root, 0.003, 0.003, 0.034, 6, GM.steelDark, 0, 0.092, -0.395);
    gCyl(root, 0.017, 0.017, 0.042, 12, GM.steelDark, 0, 0.094, 0.115, 0, 0, Math.PI / 2);
    gBox(root, 0.014, 0.018, 0.02, GM.steelDark, 0, 0.113, 0.115);
    gBox(root, 0.024, 0.008, 0.02, GM.steelDark, 0, 0.103, -0.13);
    // 伸缩托
    gCyl(root, 0.008, 0.008, 0.27, 8, GM.steelDark, -0.022, 0.036, 0.285, Math.PI / 2);
    gCyl(root, 0.008, 0.008, 0.27, 8, GM.steelDark, 0.022, 0.036, 0.285, Math.PI / 2);
    gBox(root, 0.064, 0.115, 0.024, GM.polymer, 0, 0.02, 0.425);
    gBox(root, 0.056, 0.03, 0.12, GM.steelDark, 0, 0.075, 0.3);
    // 握把、扳机、弹匣
    gBox(root, 0.04, 0.11, 0.055, GM.polymer, 0, -0.07, 0.09, -0.28);
    gBox(root, 0.044, 0.014, 0.062, GM.polymer2, 0, -0.128, 0.108, -0.28);
    gBox(root, 0.018, 0.008, 0.085, GM.steelDark, 0, -0.065, 0.015);
    gBox(root, 0.01, 0.034, 0.012, GM.steelLight, 0, -0.045, 0.028, 0.25);
    const mag = new T.Group(); mag.position.set(0, -0.02, -0.05); root.add(mag);
    gBox(mag, 0.028, 0.115, 0.05, GM.steelDark, 0, -0.06, 0.0, 0.06);
    gBox(mag, 0.028, 0.085, 0.05, GM.steelDark, 0, -0.15, 0.028, 0.36);
    gBox(mag, 0.028, 0.06, 0.05, GM.steelDark, 0, -0.215, 0.07, 0.7);
    gBox(mag, 0.032, 0.012, 0.052, GM.polymer, 0, -0.247, 0.094, 0.7);
    info.mag = mag; info.magHome = mag.position.clone();
    // 左侧拉机柄、快慢机
    gCyl(root, 0.008, 0.008, 0.055, 8, GM.steelDark, -0.045, 0.062, -0.13, 0, 0, Math.PI / 2);
    gCyl(root, 0.013, 0.013, 0.03, 8, GM.polymer, -0.055, 0.062, -0.13, 0, 0, Math.PI / 2);
    gBox(root, 0.006, 0.022, 0.04, GM.steelDark, 0.028, 0.03, 0.08);
    gCyl(root, 0.006, 0.006, 0.03, 6, GM.steel, 0.04, 0.03, 0.08, 0, 0, Math.PI / 2);
    gBox(root, 0.006, 0.024, 0.06, GM.steelLight, 0.028, 0.055, 0.02);
  }

  /* ---------- Vector ---------- */
  function gunVector(root, info) {
    info.sightY = 0.14; info.muzzleZ = -0.44; info.optic = 'holo'; info.grip = [0, -0.085, 0.085]; info.fore = [0, -0.055, -0.14];
    gBox(root, 0.06, 0.072, 0.37, GM.polymer, 0, 0.05, -0.02);
    gBox(root, 0.064, 0.118, 0.2, GM.polymer2, 0, -0.008, -0.145);
    gBox(root, 0.052, 0.07, 0.15, GM.polymer, 0, -0.02, 0.04);
    gBox(root, 0.056, 0.016, 0.16, GM.polymer2, 0, 0.012, 0.06);
    // 枪管护套与制退器
    gCyl(root, 0.026, 0.026, 0.11, 12, GM.steelDark, 0, 0.046, -0.3, Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      gBox(root, 0.058, 0.012, 0.018, GM.polymer2, 0, 0.06, -0.27 - i * 0.03);
    }
    gCyl(root, 0.012, 0.012, 0.1, 10, GM.steelDark, 0, 0.046, -0.38, Math.PI / 2);
    gCyl(root, 0.022, 0.019, 0.07, 12, GM.steel, 0, 0.046, -0.405, Math.PI / 2);
    gBox(root, 0.048, 0.014, 0.016, GM.steelDark, 0, 0.046, -0.43);
    gCyl(root, 0.012, 0.012, 0.028, 8, GM.steelDark, 0, 0.046, -0.44, Math.PI / 2);
    gRail(root, 0, 0.091, -0.26, 0.16, GM.steelDark, 0.026);
    gBox(root, 0.038, 0.02, 0.07, GM.steelDark, 0, 0.106, -0.01);
    gBox(root, 0.046, 0.01, 0.07, GM.steelDark, 0, 0.119, -0.02);
    gBox(root, 0.046, 0.01, 0.07, GM.steelDark, 0, 0.168, -0.02);
    gBox(root, 0.008, 0.05, 0.07, GM.steelDark, -0.019, 0.144, -0.02);
    gBox(root, 0.008, 0.05, 0.07, GM.steelDark, 0.019, 0.144, -0.02);
    gBox(root, 0.038, 0.042, 0.003, GM.glassClear, 0, 0.143, -0.005);
    gTorus(root, 0.0055, 0.0009, GM.reticleGreen, 0, 0.143, -0.007);
    gSphere(root, 0.0014, 6, GM.reticleGreen, 0, 0.143, -0.007);
    // 枪托
    gBox(root, 0.044, 0.088, 0.16, GM.polymer, 0, 0.034, 0.275);
    gBox(root, 0.05, 0.12, 0.026, GM.rubber, 0, 0.022, 0.365);
    gBox(root, 0.05, 0.04, 0.045, GM.polymer2, 0, 0.03, 0.19);
    gBox(root, 0.04, 0.03, 0.09, GM.polymer2, 0, 0.088, 0.25);
    // 握把与护圈
    gBox(root, 0.042, 0.118, 0.058, GM.polymer, 0, -0.088, 0.085, -0.28);
    gBox(root, 0.046, 0.014, 0.066, GM.polymer2, 0, -0.15, 0.102, -0.28);
    gBox(root, 0.018, 0.008, 0.095, GM.steelDark, 0, -0.08, 0.005);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, -0.058, 0.018, 0.25);
    // 加长弹匣
    const mag = new T.Group(); mag.position.set(0, -0.07, -0.07); root.add(mag);
    gBox(mag, 0.036, 0.25, 0.064, GM.steelDark, 0, -0.12, -0.004, -0.08);
    gBox(mag, 0.042, 0.016, 0.072, GM.polymer, 0, -0.252, 0.012, -0.08);
    for (let i = 0; i < 5; i++) gBox(mag, 0.04, 0.009, 0.058, GM.polymer2, 0, -0.045 - i * 0.045, 0.0 + i * 0.004, -0.08);
    info.mag = mag; info.magHome = mag.position.clone();
    gBox(root, 0.005, 0.028, 0.07, GM.steelLight, 0.031, 0.052, -0.06);
    gBox(root, 0.022, 0.022, 0.05, GM.steelDark, 0.038, 0.036, 0.01);
  }

  /* ---------- M870 霰弹枪 ---------- */
  function gunM870(root, info) {
    info.sightY = 0.092; info.muzzleZ = -0.65; info.optic = 'bead'; info.grip = [0, -0.06, 0.14]; info.fore = [0, 0.032, -0.3];
    gBox(root, 0.054, 0.078, 0.27, GM.steelDark, 0, 0.04, 0.0);
    gBox(root, 0.058, 0.016, 0.2, GM.steel, 0, 0.084, -0.01);
    gBox(root, 0.006, 0.03, 0.095, GM.steelLight, 0.029, 0.048, -0.03);
    gBox(root, 0.036, 0.014, 0.11, GM.steelDark, 0, -0.014, -0.03);
    // 枪管与弹仓管
    gCyl(root, 0.016, 0.016, 0.54, 14, GM.steel, 0, 0.068, -0.39, Math.PI / 2);
    gBox(root, 0.013, 0.009, 0.52, GM.steelDark, 0, 0.088, -0.385);
    gSphere(root, 0.0065, 8, GM.brass, 0, 0.093, -0.64);
    gCyl(root, 0.014, 0.014, 0.44, 12, GM.steelDark, 0, 0.036, -0.33, Math.PI / 2);
    gCyl(root, 0.019, 0.019, 0.03, 12, GM.steel, 0, 0.036, -0.555, Math.PI / 2);
    gBox(root, 0.032, 0.062, 0.026, GM.steelDark, 0, 0.054, -0.54);
    // 泵动护木
    const pump = new T.Group(); pump.position.set(0, 0.032, -0.3); root.add(pump);
    gBox(pump, 0.06, 0.056, 0.2, GM.wood, 0, 0.0, 0);
    gBox(pump, 0.063, 0.02, 0.03, GM.woodDark, 0, 0.0, -0.085);
    gBox(pump, 0.063, 0.02, 0.03, GM.woodDark, 0, 0.0, 0.085);
    for (let i = 0; i < 6; i++) gBox(pump, 0.064, 0.012, 0.012, GM.woodDark, 0, 0.0, -0.062 + i * 0.025);
    info.pump = pump; info.pumpHome = pump.position.clone();
    // 枪托
    gBox(root, 0.048, 0.076, 0.22, GM.wood, 0, 0.022, 0.265, 0.12);
    gBox(root, 0.048, 0.062, 0.1, GM.wood, 0, -0.02, 0.165, 0.5);
    gBox(root, 0.054, 0.118, 0.026, GM.rubber, 0, 0.008, 0.382, 0.12);
    gBox(root, 0.056, 0.03, 0.05, GM.steel, 0, 0.052, 0.155);
    // 扳机、扳机护圈
    gBox(root, 0.018, 0.008, 0.095, GM.steelDark, 0, -0.07, 0.02);
    gBox(root, 0.01, 0.034, 0.012, GM.steelLight, 0, -0.046, 0.032, 0.25);
    // 侧挂弹壳
    gBox(root, 0.012, 0.07, 0.13, GM.rubber, -0.035, 0.045, 0.02);
    for (let i = 0; i < 5; i++) {
      gCyl(root, 0.0105, 0.0105, 0.045, 8, GM.shellRed, -0.046, 0.062, -0.025 + i * 0.024, Math.PI / 2);
      gCyl(root, 0.011, 0.011, 0.016, 8, GM.brass, -0.046, 0.062, 0.006 + i * 0.024, Math.PI / 2);
    }
  }

  /* ---------- AWM 狙击步枪 ---------- */
  function gunAWM(root, info) {
    info.sightY = 0.158; info.muzzleZ = -0.855; info.optic = 'scope'; info.grip = [0, -0.075, 0.13]; info.fore = [0, -0.01, -0.24];
    gBox(root, 0.052, 0.072, 0.34, GM.olive, 0, 0.04, 0.0);
    gCyl(root, 0.03, 0.03, 0.32, 14, GM.olive, 0, 0.03, 0.0, Math.PI / 2);
    gBox(root, 0.056, 0.05, 0.1, GM.olive, 0, 0.04, 0.13);
    // 重型枪管
    gCyl(root, 0.016, 0.016, 0.62, 14, GM.steelDark, 0, 0.046, -0.46, Math.PI / 2);
    for (let i = 0; i < 4; i++) gCyl(root, 0.018, 0.018, 0.012, 14, GM.steel, 0, 0.046, -0.26 - i * 0.11, Math.PI / 2);
    gBox(root, 0.046, 0.05, 0.095, GM.steel, 0, 0.046, -0.805);
    gBox(root, 0.058, 0.015, 0.022, GM.steelDark, 0, 0.046, -0.825);
    gBox(root, 0.058, 0.015, 0.022, GM.steelDark, 0, 0.046, -0.79);
    gCyl(root, 0.013, 0.013, 0.02, 8, GM.steelDark, 0, 0.046, -0.852, Math.PI / 2);
    // 前托与两脚架（折叠）
    gBox(root, 0.052, 0.062, 0.24, GM.olive, 0, 0.008, -0.23);
    gBox(root, 0.048, 0.02, 0.2, GM.olive, 0, -0.026, -0.23);
    gRail(root, 0, -0.042, -0.34, -0.14, GM.steelDark, 0.022);
    gCyl(root, 0.008, 0.008, 0.26, 8, GM.steelDark, -0.032, -0.005, -0.3, Math.PI / 2);
    gCyl(root, 0.008, 0.008, 0.26, 8, GM.steelDark, 0.032, -0.005, -0.3, Math.PI / 2);
    gCyl(root, 0.018, 0.018, 0.03, 8, GM.rubber, -0.032, -0.005, -0.43, Math.PI / 2);
    gCyl(root, 0.018, 0.018, 0.03, 8, GM.rubber, 0.032, -0.005, -0.43, Math.PI / 2);
    // 拇指孔枪托
    gBox(root, 0.05, 0.09, 0.3, GM.olive, 0, 0.024, 0.31);
    gBox(root, 0.048, 0.04, 0.17, GM.olive, 0, 0.092, 0.335);
    gBox(root, 0.054, 0.142, 0.036, GM.rubber, 0, 0.02, 0.465);
    gBox(root, 0.014, 0.022, 0.09, GM.rubber, 0, 0.06, 0.455);
    gCyl(root, 0.018, 0.018, 0.02, 10, GM.steelDark, 0.03, 0.08, 0.36, 0, 0, Math.PI / 2);
    gBox(root, 0.06, 0.05, 0.03, GM.rubber, 0, 0.024, 0.485);
    // 握把与扳机
    gBox(root, 0.042, 0.115, 0.058, GM.olive, 0, -0.078, 0.13, -0.3);
    gBox(root, 0.046, 0.014, 0.066, GM.rubber, 0, -0.138, 0.15, -0.3);
    gBox(root, 0.018, 0.008, 0.09, GM.steelDark, 0, -0.068, 0.05);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, -0.046, 0.062, 0.25);
    // 弹匣
    const mag = new T.Group(); mag.position.set(0, -0.02, -0.04); root.add(mag);
    gBox(mag, 0.036, 0.105, 0.09, GM.steelDark, 0, -0.055, 0.0);
    gBox(mag, 0.042, 0.014, 0.096, GM.polymer, 0, -0.11, 0.0);
    gBox(mag, 0.012, 0.08, 0.05, GM.steel, 0.021, -0.05, 0.0);
    info.mag = mag; info.magHome = mag.position.clone();
    // 枪栓
    const bolt = new T.Group(); bolt.position.set(0.022, 0.062, 0.03); root.add(bolt);
    gCyl(bolt, 0.011, 0.011, 0.15, 10, GM.steelLight, 0, 0, 0, Math.PI / 2);
    gCyl(bolt, 0.009, 0.009, 0.075, 8, GM.steelLight, 0.04, -0.018, 0.035, 0, 0, Math.PI / 2 - 0.35);
    gSphere(bolt, 0.02, 10, GM.steelDark, 0.082, -0.032, 0.035);
    gCyl(bolt, 0.014, 0.014, 0.03, 8, GM.steelDark, 0.03, 0.0, 0.035, 0, 0, Math.PI / 2);
    info.bolt = bolt; info.boltHome = bolt.position.clone();
    gBox(root, 0.004, 0.026, 0.07, GM.steelDark, 0.027, 0.052, -0.02);
    // 大倍率瞄准镜
    gBox(root, 0.03, 0.03, 0.045, GM.steelDark, 0, 0.094, -0.1);
    gBox(root, 0.03, 0.03, 0.045, GM.steelDark, 0, 0.094, 0.06);
    gTorus(root, 0.024, 0.006, GM.steelDark, 0, 0.158, -0.1);
    gTorus(root, 0.024, 0.006, GM.steelDark, 0, 0.158, 0.06);
    gCyl(root, 0.023, 0.023, 0.32, 16, GM.steelDark, 0, 0.158, -0.04, Math.PI / 2);
    gCyl(root, 0.035, 0.023, 0.1, 18, GM.steelDark, 0, 0.158, -0.235, Math.PI / 2);
    gCyl(root, 0.03, 0.023, 0.085, 16, GM.steelDark, 0, 0.158, 0.15, Math.PI / 2);
    gCyl(root, 0.036, 0.036, 0.018, 18, GM.rubber, 0, 0.158, 0.197, Math.PI / 2);
    gCyl(root, 0.031, 0.031, 0.004, 18, GM.lensBlue, 0, 0.158, -0.287, Math.PI / 2);
    gCyl(root, 0.027, 0.027, 0.004, 18, GM.lensBlue, 0, 0.158, 0.187, Math.PI / 2);
    gCyl(root, 0.012, 0.012, 0.018, 10, GM.steelDark, 0, 0.19, -0.04);
    gCyl(root, 0.012, 0.012, 0.018, 10, GM.steelDark, 0.03, 0.158, -0.04, 0, 0, Math.PI / 2);
    gCyl(root, 0.012, 0.012, 0.018, 10, GM.steelDark, -0.03, 0.158, -0.04, 0, 0, Math.PI / 2);
  }

  /* ---------- M249 轻机枪 ---------- */
  function gunM249(root, info) {
    info.sightY = 0.153; info.muzzleZ = -0.905; info.optic = 'tube'; info.grip = [0, -0.085, 0.09]; info.fore = [0, 0.02, -0.28];
    gBox(root, 0.076, 0.092, 0.36, GM.steelDark, 0, 0.045, 0.0);
    gBox(root, 0.072, 0.026, 0.23, GM.steel, 0, 0.102, -0.02);
    gBox(root, 0.074, 0.06, 0.12, GM.steel, 0, 0.03, 0.17);
    for (let i = 0; i < 4; i++) gBox(root, 0.078, 0.008, 0.02, GM.steelDark, 0, 0.09, -0.09 + i * 0.04);
    // 护木与散热罩
    gBox(root, 0.07, 0.072, 0.2, GM.polymer, 0, 0.04, -0.28);
    for (let i = 0; i < 4; i++) {
      gBox(root, 0.008, 0.028, 0.035, GM.polymer2, 0.036, 0.042, -0.34 + i * 0.045);
      gBox(root, 0.008, 0.028, 0.035, GM.polymer2, -0.036, 0.042, -0.34 + i * 0.045);
    }
    gBox(root, 0.03, 0.024, 0.12, GM.steelDark, 0.04, 0.04, -0.4);
    // 枪管、隔热罩、导气管
    gCyl(root, 0.014, 0.014, 0.5, 12, GM.steelDark, 0, 0.046, -0.58, Math.PI / 2);
    gCyl(root, 0.028, 0.028, 0.26, 14, GM.steel, 0, 0.046, -0.48, Math.PI / 2);
    for (let i = 0; i < 5; i++) {
      gBox(root, 0.062, 0.016, 0.02, GM.steelDark, 0, 0.046, -0.57 + i * 0.042);
    }
    gCyl(root, 0.009, 0.009, 0.4, 8, GM.steelDark, 0, 0.006, -0.5, Math.PI / 2);
    gBox(root, 0.04, 0.06, 0.045, GM.steelDark, 0, 0.046, -0.64);
    gCyl(root, 0.021, 0.019, 0.08, 12, GM.steel, 0, 0.046, -0.86, Math.PI / 2);
    for (let i = 0; i < 3; i++) gBox(root, 0.044, 0.012, 0.014, GM.steelDark, 0, 0.046, -0.885 + i * 0.022);
    gCyl(root, 0.014, 0.014, 0.02, 8, GM.steelDark, 0, 0.046, -0.9, Math.PI / 2);
    // 提把
    gBox(root, 0.014, 0.055, 0.016, GM.steelDark, 0.045, 0.11, -0.36);
    gCyl(root, 0.011, 0.011, 0.13, 8, GM.steelDark, 0.045, 0.138, -0.34, Math.PI / 2);
    // 枪托
    gBox(root, 0.044, 0.092, 0.19, GM.polymer, 0, 0.036, 0.3);
    gBox(root, 0.054, 0.125, 0.03, GM.rubber, 0, 0.028, 0.405);
    gCyl(root, 0.014, 0.014, 0.16, 8, GM.steelDark, 0, 0.088, 0.28, Math.PI / 2);
    // 握把、扳机
    gBox(root, 0.044, 0.118, 0.058, GM.polymer, 0, -0.088, 0.09, -0.3);
    gBox(root, 0.048, 0.014, 0.066, GM.polymer2, 0, -0.15, 0.11, -0.3);
    gBox(root, 0.018, 0.008, 0.09, GM.steelDark, 0, -0.068, 0.02);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, -0.046, 0.032, 0.25);
    // 弹箱与弹链
    const mag = new T.Group(); mag.position.set(0, -0.07, -0.05); root.add(mag);
    gBox(mag, 0.118, 0.18, 0.19, GM.olive, 0.005, -0.085, 0.0);
    gBox(mag, 0.124, 0.02, 0.196, GM.olive, 0.005, 0.01, 0.0);
    gBox(mag, 0.1, 0.016, 0.12, GM.rubber, 0.005, 0.03, 0.0);
    gBox(mag, 0.02, 0.06, 0.15, GM.steelDark, -0.055, 0.03, 0.0);
    for (let i = 0; i < 7; i++) {
      gCyl(mag, 0.006, 0.006, 0.04, 6, GM.brass, 0.048, 0.025 + i * 0.004, -0.085 + i * 0.02, 0, 0, Math.PI / 2);
    }
    info.mag = mag; info.magHome = mag.position.clone();
    // 两脚架（收起）
    gCyl(root, 0.009, 0.009, 0.34, 8, GM.steelDark, -0.034, -0.008, -0.42, Math.PI / 2);
    gCyl(root, 0.009, 0.009, 0.34, 8, GM.steelDark, 0.034, -0.008, -0.42, Math.PI / 2);
    gCyl(root, 0.018, 0.018, 0.03, 8, GM.rubber, -0.034, -0.008, -0.585, Math.PI / 2);
    gCyl(root, 0.018, 0.018, 0.03, 8, GM.rubber, 0.034, -0.008, -0.585, Math.PI / 2);
    // 红点瞄具
    gRail(root, 0, 0.12, -0.18, 0.1, GM.steelDark, 0.03);
    gBox(root, 0.042, 0.018, 0.08, GM.steelDark, 0, 0.137, -0.05);
    gCyl(root, 0.022, 0.022, 0.09, 16, GM.steelDark, 0, 0.174, -0.05, Math.PI / 2);
    gCyl(root, 0.025, 0.025, 0.012, 16, GM.steelDark, 0, 0.174, -0.093, Math.PI / 2);
    gCyl(root, 0.025, 0.025, 0.012, 16, GM.steelDark, 0, 0.174, -0.007, Math.PI / 2);
    gCyl(root, 0.019, 0.019, 0.004, 16, GM.lensBlue, 0, 0.174, -0.1, Math.PI / 2);
    gSphere(root, 0.0015, 6, GM.reticle, 0, 0.174, -0.05);
    gBox(root, 0.005, 0.026, 0.06, GM.steelLight, 0.04, 0.055, -0.02);
  }

  /* ---------- 沙漠之鹰 ---------- */
  function gunDeagle(root, info) {
    info.sightY = 0.114; info.muzzleZ = -0.26; info.optic = 'iron'; info.grip = [0, -0.06, 0.07]; info.fore = null;
    // 套筒与枪管
    gBox(root, 0.048, 0.056, 0.3, GM.chrome, 0, 0.074, -0.05);
    gBox(root, 0.05, 0.014, 0.3, GM.steelLight, 0, 0.106, -0.05);
    gCyl(root, 0.013, 0.013, 0.09, 12, GM.chrome, 0, 0.078, -0.22, Math.PI / 2);
    gBox(root, 0.036, 0.03, 0.07, GM.steelDark, 0, 0.08, -0.235);
    for (let i = 0; i < 3; i++) gBox(root, 0.038, 0.008, 0.012, GM.steelDark, 0, 0.094, -0.215 - i * 0.018);
    // 下机匣与导轨
    gBox(root, 0.046, 0.036, 0.24, GM.steelDark, 0, 0.036, -0.02);
    gRail(root, 0, 0.018, -0.17, -0.07, GM.steelDark, 0.026);
    gBox(root, 0.022, 0.008, 0.085, GM.steelDark, 0, -0.012, 0.015);
    gBox(root, 0.01, 0.036, 0.012, GM.steelLight, 0, 0.005, 0.03, 0.25);
    // 握把
    gBox(root, 0.046, 0.145, 0.07, GM.steelDark, 0, -0.06, 0.07, -0.26);
    gBox(root, 0.05, 0.105, 0.052, GM.rubber, 0, -0.068, 0.088, -0.26);
    for (let i = 0; i < 4; i++) gBox(root, 0.052, 0.009, 0.05, GM.steelDark, 0, -0.03 - i * 0.022, 0.076 + i * 0.006, -0.26);
    gBox(root, 0.05, 0.012, 0.074, GM.steelDark, 0, -0.133, 0.102, -0.26);
    // 套筒纹、抛壳窗、击锤、瞄具
    for (let i = 0; i < 6; i++) {
      gBox(root, 0.004, 0.04, 0.008, GM.steelDark, 0.025, 0.082, 0.035 + i * 0.014);
      gBox(root, 0.004, 0.04, 0.008, GM.steelDark, -0.025, 0.082, 0.035 + i * 0.014);
    }
    gBox(root, 0.006, 0.024, 0.075, GM.steelDark, 0.025, 0.09, -0.02);
    gBox(root, 0.008, 0.02, 0.02, GM.steelDark, 0, 0.118, -0.18);
    gBox(root, 0.03, 0.02, 0.018, GM.steelDark, 0, 0.118, 0.075);
    gBox(root, 0.008, 0.012, 0.02, GM.steelLight, 0, 0.122, 0.09, 0.4);
    gBox(root, 0.006, 0.024, 0.07, GM.gold, 0.026, 0.062, 0.0);
  }

  const GUN_BUILDERS = { m4a1: gunM4, akm: gunAKM, scarh: gunSCAR, qbz95: gunQBZ, mp5: gunMP5, vector: gunVector, m870: gunM870, awm: gunAWM, m249: gunM249, deagle: gunDeagle };

  /* ---------- 手臂与战术手套（第一人称视图模型） ---------- */
  function buildArms(root, info) {
    const grip = info.grip;
    const fore = info.fore;
    const sleeve = GM.sleeve;
    const glove = GM.glove;
    // 右手
    const rg = new T.Group(); root.add(rg);
    gBox(rg, 0.058, 0.08, 0.07, glove, grip[0] + 0.014, grip[1] - 0.004, grip[2] + 0.014, -0.28, 0.06, 0.06);
    for (let i = 0; i < 4; i++) {
      gBox(rg, 0.054, 0.019, 0.032, glove, grip[0] + 0.006, grip[1] - 0.038 + i * 0.023, grip[2] - 0.034 + i * 0.006, -0.28, 0, 0.04);
    }
    gBox(rg, 0.02, 0.056, 0.028, glove, grip[0] - 0.03, grip[1] + 0.012, grip[2] - 0.008, -0.15, 0, -0.1);
    gBox(rg, 0.052, 0.032, 0.016, GM.glovePad, grip[0] + 0.012, grip[1] - 0.002, grip[2] - 0.048, -0.28, 0, 0.04);
    const wristR = [grip[0] + 0.026, grip[1] - 0.04, grip[2] + 0.078];
    const elbowR = [grip[0] + 0.2, grip[1] - 0.3, grip[2] + 0.46];
    gLimb(root, wristR, [lerp(wristR[0], elbowR[0], 0.14), lerp(wristR[1], elbowR[1], 0.14), lerp(wristR[2], elbowR[2], 0.14)], 0.049, glove, 12);
    gLimb(root, [lerp(wristR[0], elbowR[0], 0.1), lerp(wristR[1], elbowR[1], 0.1), lerp(wristR[2], elbowR[2], 0.1)], elbowR, 0.049, sleeve, 14, 0.064);
    gBox(root, 0.056, 0.022, 0.05, GM.glovePad, wristR[0] + 0.02, wristR[1] - 0.03, wristR[2] + 0.05, 0.7, 0.2, -0.3);
    // 左手
    if (fore) {
      const ag = new T.Group(); root.add(ag);
      gBox(ag, 0.07, 0.034, 0.082, glove, fore[0] - 0.004, fore[1] - 0.042, fore[2] - 0.004);
      for (let i = 0; i < 4; i++) {
        gBox(ag, 0.02, 0.058, 0.019, glove, fore[0] - 0.026 + i * 0.018, fore[1] - 0.022, fore[2] - 0.008);
      }
      gBox(ag, 0.02, 0.058, 0.052, glove, fore[0] - 0.004, fore[1] - 0.024, fore[2] - 0.044, 0, 0, 0.05);
      gBox(ag, 0.062, 0.02, 0.03, GM.glovePad, fore[0] + 0.03, fore[1] - 0.02, fore[2] - 0.004);
      const wristL = [fore[0] - 0.018, fore[1] - 0.052, fore[2] + 0.045];
      const elbowL = [fore[0] - 0.24, fore[1] - 0.3, fore[2] + 0.36];
      gLimb(ag, wristL, [lerp(wristL[0], elbowL[0], 0.14), lerp(wristL[1], elbowL[1], 0.14), lerp(wristL[2], elbowL[2], 0.14)], 0.048, glove, 12);
      gLimb(ag, [lerp(wristL[0], elbowL[0], 0.1), lerp(wristL[1], elbowL[1], 0.1), lerp(wristL[2], elbowL[2], 0.1)], elbowL, 0.048, sleeve, 14, 0.064);
      gBox(ag, 0.058, 0.022, 0.05, GM.glovePad, wristL[0] - 0.02, wristL[1] - 0.016, wristL[2] + 0.03, 0.9, -0.3, 0.3);
      info.armL = ag;
    }
  }

  /* ---------- 枪械数据 ---------- */
  const WEAPONS = [
    {
      id: 'm4a1', model: 'm4a1', name: 'M4A1', cn: 'M4A1 突击步枪', en: '5.56MM ASSAULT RIFLE', category: '突击步枪', cal: '5.56×45mm', mode: '全自动', key: '1',
      desc: '均衡可靠的制式突击步枪。全自动射速稳定、后坐力柔和，是清剿行动中最稳妥的选择。',
      dmg: 32, rpm: 780, mag: 30, auto: true, pellets: 1, spread: 0.85, adsSpread: 0.22, recoil: 1.0, reload: 2.1, headMult: 2.0, adsFov: 55,
      falloff: [32, 85, 0.65], moveMult: 0.98, scope: false, sightY: 0.136, hip: [0.205, -0.225, -0.34], hipRot: [0.012, 0.085, 0.015], adsZ: -0.235,
      sound: { vol: 0.52, freq: 1150, q: 0.55, low: 360, dur: 0.13, thump: 150, thumpEnd: 46 },
      stats: { dmg: 58, rate: 72, acc: 80, ctrl: 74, range: 76, mob: 78 }
    },
    {
      id: 'akm', model: 'akm', name: 'AKM', cn: 'AKM 突击步枪', en: '7.62MM ASSAULT RIFLE', category: '突击步枪', cal: '7.62×39mm', mode: '全自动', key: '2',
      desc: '经典 7.62 口径突击步枪。单发伤害更高，但后坐力明显，短点射与压枪是必修课。',
      dmg: 45, rpm: 600, mag: 30, auto: true, pellets: 1, spread: 1.15, adsSpread: 0.3, recoil: 1.65, reload: 2.45, headMult: 2.0, adsFov: 57,
      falloff: [28, 75, 0.62], moveMult: 0.95, scope: false, sightY: 0.118, hip: [0.205, -0.23, -0.34], hipRot: [0.012, 0.085, 0.02], adsZ: -0.235,
      sound: { vol: 0.62, freq: 850, q: 0.5, low: 300, dur: 0.18, thump: 120, thumpEnd: 38 },
      stats: { dmg: 78, rate: 56, acc: 66, ctrl: 48, range: 74, mob: 70 }
    },
    {
      id: 'scarh', model: 'scarh', name: 'SCAR-H', cn: 'SCAR-H 战斗步枪', en: '7.62MM BATTLE RIFLE', category: '战斗步枪', cal: '7.62×51mm', mode: '全自动', key: '3',
      desc: '模块化战斗步枪。20 发弹匣换来两枪放倒的高伤害，沙色枪身与红点瞄具兼顾颜值与操控。',
      dmg: 54, rpm: 520, mag: 20, auto: true, pellets: 1, spread: 0.95, adsSpread: 0.24, recoil: 1.5, reload: 2.35, headMult: 2.0, adsFov: 55,
      falloff: [34, 90, 0.68], moveMult: 0.93, scope: false, sightY: 0.16, hip: [0.205, -0.24, -0.35], hipRot: [0.012, 0.085, 0.02], adsZ: -0.235,
      sound: { vol: 0.66, freq: 800, q: 0.5, low: 280, dur: 0.2, thump: 112, thumpEnd: 36 },
      stats: { dmg: 88, rate: 48, acc: 74, ctrl: 54, range: 82, mob: 66 }
    },
    {
      id: 'qbz95', model: 'qbz95', name: 'QBZ-95', cn: 'QBZ-95 突击步枪', en: '5.8MM BULLPUP RIFLE', category: '突击步枪', cal: '5.8×42mm', mode: '全自动', key: '4',
      desc: '无托结构紧凑灵活，5.8 口径弹道平直。提把瞄具视野开阔，适合快速机动作战。',
      dmg: 35, rpm: 700, mag: 30, auto: true, pellets: 1, spread: 0.8, adsSpread: 0.22, recoil: 1.05, reload: 2.25, headMult: 2.0, adsFov: 56,
      falloff: [32, 85, 0.66], moveMult: 1.02, scope: false, sightY: 0.158, hip: [0.2, -0.245, -0.335], hipRot: [0.012, 0.085, 0.015], adsZ: -0.235,
      sound: { vol: 0.5, freq: 1250, q: 0.55, low: 400, dur: 0.12, thump: 155, thumpEnd: 50 },
      stats: { dmg: 62, rate: 68, acc: 82, ctrl: 70, range: 78, mob: 86 }
    },
    {
      id: 'mp5', model: 'mp5', name: 'MP5', cn: 'MP5 冲锋枪', en: '9MM SUBMACHINE GUN', category: '冲锋枪', cal: '9×19mm', mode: '全自动', key: '5',
      desc: '低后坐力、高射速的经典冲锋枪。中近距离指向灵活，远距离伤害衰减明显。',
      dmg: 25, rpm: 800, mag: 30, auto: true, pellets: 1, spread: 0.75, adsSpread: 0.2, recoil: 0.62, reload: 1.9, headMult: 2.0, adsFov: 58,
      falloff: [18, 55, 0.5], moveMult: 1.08, scope: false, sightY: 0.1, hip: [0.2, -0.215, -0.32], hipRot: [0.012, 0.085, 0.015], adsZ: -0.22,
      sound: { vol: 0.4, freq: 1500, q: 0.6, low: 500, dur: 0.09, thump: 190, thumpEnd: 70 },
      stats: { dmg: 44, rate: 74, acc: 72, ctrl: 86, range: 48, mob: 90 }
    },
    {
      id: 'vector', model: 'vector', name: 'Vector', cn: 'Vector 冲锋枪', en: '.45 ACP SUBMACHINE GUN', category: '冲锋枪', cal: '.45 ACP', mode: '全自动', key: '6',
      desc: '极高射速的近战怪兽。25 发弹匣转眼即空，在狭窄通道里几乎无人能挡。',
      dmg: 20, rpm: 1150, mag: 25, auto: true, pellets: 1, spread: 0.95, adsSpread: 0.28, recoil: 0.5, reload: 1.85, headMult: 1.8, adsFov: 60,
      falloff: [14, 48, 0.45], moveMult: 1.1, scope: false, sightY: 0.14, hip: [0.2, -0.225, -0.325], hipRot: [0.012, 0.085, 0.015], adsZ: -0.225,
      sound: { vol: 0.38, freq: 1700, q: 0.65, low: 520, dur: 0.075, thump: 210, thumpEnd: 80 },
      stats: { dmg: 38, rate: 96, acc: 66, ctrl: 88, range: 40, mob: 94 }
    },
    {
      id: 'm870', model: 'm870', name: 'M870', cn: 'M870 霰弹枪', en: '12 GAUGE PUMP SHOTGUN', category: '霰弹枪', cal: '12 Gauge', mode: '泵动单发', key: '7',
      desc: '泵动霰弹枪一次喷射 9 颗弹丸，近距离一击制敌。开火后需要拉动护木上膛。',
      dmg: 17, rpm: 78, mag: 7, auto: false, pellets: 9, spread: 4.0, adsSpread: 3.0, recoil: 2.5, reload: 2.6, headMult: 1.5, adsFov: 66,
      falloff: [10, 26, 0.25], moveMult: 0.94, scope: false, sightY: 0.092, hip: [0.21, -0.225, -0.34], hipRot: [0.012, 0.085, 0.015], adsZ: -0.235, pump: true,
      sound: { vol: 0.85, freq: 650, q: 0.45, low: 190, dur: 0.28, thump: 95, thumpEnd: 30 },
      stats: { dmg: 96, rate: 16, acc: 30, ctrl: 28, range: 22, mob: 72 }
    },
    {
      id: 'awm', model: 'awm', name: 'AWM', cn: 'AWM 狙击步枪', en: '.338 LAPUA MAGNUM', category: '狙击步枪', cal: '.338 LM', mode: '栓动单发', key: '8',
      desc: '栓动 .338 狙击步枪。开镜后视野放大、弹道近乎笔直，一枪即可放倒普通干员，但机动力较差。',
      dmg: 130, rpm: 44, mag: 5, auto: false, pellets: 1, spread: 2.8, adsSpread: 0.015, recoil: 3.2, reload: 3.0, headMult: 2.0, adsFov: 15,
      falloff: [120, 220, 0.9], moveMult: 0.86, scope: true, sightY: 0.158, hip: [0.21, -0.245, -0.36], hipRot: [0.012, 0.085, 0.015], adsZ: -0.215, bolt: true,
      sound: { vol: 0.95, freq: 560, q: 0.45, low: 150, dur: 0.34, thump: 82, thumpEnd: 26, echo: true, rate: 0.8 },
      stats: { dmg: 100, rate: 8, acc: 98, ctrl: 30, range: 100, mob: 48 }
    },
    {
      id: 'm249', model: 'm249', name: 'M249', cn: 'M249 轻机枪', en: '5.56MM LIGHT MACHINE GUN', category: '轻机枪', cal: '5.56×45mm', mode: '全自动', key: '9',
      desc: '100 发弹链带来持续火力覆盖，适合压制成群敌人。换弹缓慢、机动性差，注意寻找掩体。',
      dmg: 31, rpm: 850, mag: 100, auto: true, pellets: 1, spread: 1.7, adsSpread: 0.5, recoil: 1.3, reload: 4.2, headMult: 1.8, adsFov: 58,
      falloff: [30, 85, 0.6], moveMult: 0.84, scope: false, sightY: 0.174, hip: [0.205, -0.255, -0.365], hipRot: [0.012, 0.085, 0.015], adsZ: -0.24,
      sound: { vol: 0.56, freq: 980, q: 0.55, low: 320, dur: 0.14, thump: 130, thumpEnd: 42 },
      stats: { dmg: 56, rate: 82, acc: 52, ctrl: 50, range: 76, mob: 40 }
    },
    {
      id: 'deagle', model: 'deagle', name: '沙漠之鹰', cn: '沙漠之鹰 手枪', en: '.50 AE SEMI-AUTO PISTOL', category: '手枪', cal: '.50 AE', mode: '半自动', key: '0',
      desc: '大口径半自动手枪，两枪放倒普通干员。单手持握、后坐力凶猛，是绝境中的可靠副武器。',
      dmg: 64, rpm: 260, mag: 7, auto: false, pellets: 1, spread: 1.3, adsSpread: 0.35, recoil: 2.3, reload: 1.85, headMult: 2.2, adsFov: 60,
      falloff: [20, 55, 0.55], moveMult: 1.05, scope: false, sightY: 0.114, hip: [0.165, -0.185, -0.36], hipRot: [0.02, 0.06, 0.02], adsZ: -0.26,
      sound: { vol: 0.68, freq: 760, q: 0.5, low: 240, dur: 0.2, thump: 105, thumpEnd: 34 },
      stats: { dmg: 84, rate: 30, acc: 60, ctrl: 36, range: 52, mob: 92 }
    }
  ];
  /* ---------- 黑市扩展：程序化追加 100 把可购买枪械（复用 10 套枪模，数值/口径/定位各异） ---------- */
  const BASE_GUN_PRICE = { m4a1: 1200, akm: 900, scarh: 1800, qbz95: 1100, mp5: 800, vector: 1500, m870: 700, awm: 3200, m249: 2600, deagle: 900 };
  const EXTRA_GUN_NAMES = [
    ['突击步枪', ['AR-15 边境', 'HK416A5', 'G36C', 'FAMAS F1', 'AUG A3', 'L85A2', 'SIG MCX', 'ACR 先进', 'Bren 2', 'VHS-2', 'CQ-A 卡宾', 'TAR-21', 'Galil ACE', 'AN-94', 'AK-12', 'AK-74M', 'AEK-971', 'AS VAL', 'SR-3M', 'BZ-19', 'QBZ-191', 'QBZ-03', 'Type 89', 'K2 大宇', 'SAR-21', 'CZ 805', 'FN F2000', 'ARX-160', 'R4 卡宾', 'Vz.58']],
    ['战斗步枪', ['FAL 50', 'G3A3', 'M14 EBR', 'SR-25 射手', 'Mk17 重型', 'AR-10', 'HK417', 'L129A1', 'SIG 716', 'M110 SASS', 'Tavor 7', 'CMD-40', 'Ruger SR-762', 'Galil ACE 308', 'Saiga 308']],
    ['冲锋枪', ['UMP45', 'P90', 'MP7', 'MAC-10', 'Kriss S9', 'PP-19 野牛', 'SR-2M', 'Bizon 2', 'MPX', 'CX9 卡宾', 'Uzi 幽灵', 'K7', 'TP9', 'PM-84', 'PP-2000']],
    ['霰弹枪', ['M1014', 'AA-12', 'S12K', 'SPAS-12', 'KSG', 'R870 短管', 'Saiga 12', 'M590A1', 'TOZ-194', 'Origin-12']],
    ['狙击步枪', ['M24', 'Kar98k 现代', 'M110 精确', 'SVDM', 'SV-98', 'T-5000', 'M700 战术', 'AWM 短管', 'RSASS', 'M82 重型']],
    ['轻机枪', ['PKM', 'RPK-74', 'M60E4', 'QJY-88', 'SSG 轻机', 'MG36', 'Mk46', 'Ultimax 100', 'KAC LAMG', 'Negev NG7']],
    ['手枪', ['G17', 'G19X', 'M1911', 'P226', 'P320', 'USP 45', 'CZ 75', 'Five-seveN', 'QSW-06', 'Glock 18']]
  ];
  (function generateExtraWeapons() {
    let seq = 0;
    const rng = (seed) => { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
    EXTRA_GUN_NAMES.forEach((group) => {
      const cat = group[0];
      group[1].forEach((nm) => {
        seq++;
        const R = rng(seq * 131 + 7);
        const tier = seq % 6 === 0 ? 3 : seq % 3 === 0 ? 2 : 1; // 1 普通 / 2 精良 / 3 旗舰
        const tm = 1 + (tier - 2) * 0.07; // 高阶枪略强
        const id = 'gx' + String(seq).padStart(3, '0');
        let w;
        if (cat === '突击步枪') {
          const models = ['m4a1', 'akm', 'qbz95', 'scarh'];
          const heavy = /AK|AN-94|AK-12|AK-74|AEK|Galil|Vz|Bren|AS VAL|SR-3|FAL/.test(nm);
          w = {
            model: models[seq % models.length], category: '突击步枪', cal: heavy ? '7.62×39mm' : (seq % 3 === 0 ? '5.8×42mm' : '5.56×45mm'), mode: '全自动',
            dmg: Math.round((heavy ? 36 : 30) * (0.92 + R() * 0.22) * tm), rpm: Math.round((heavy ? 610 : 760) * (0.9 + R() * 0.22)),
            mag: seq % 5 === 0 ? 45 : 30, auto: true, pellets: 1, spread: +(0.74 + R() * 0.3).toFixed(2), adsSpread: +(0.18 + R() * 0.12).toFixed(2),
            recoil: +((heavy ? 1.3 : 0.95) * (0.85 + R() * 0.4)).toFixed(2), reload: +(1.9 + R() * 0.5).toFixed(2), headMult: 2.0, adsFov: 55,
            falloff: [30 + Math.round(R() * 6), 78 + Math.round(R() * 12), 0.64], moveMult: 0.98, scope: false, sightY: 0.136, hip: [0.205, -0.225, -0.34], hipRot: [0.012, 0.085, 0.015], adsZ: -0.235,
            sound: { vol: heavy ? 0.6 : 0.52, freq: heavy ? 880 : 1150, q: 0.55, low: heavy ? 300 : 360, dur: 0.14, thump: heavy ? 125 : 150, thumpEnd: heavy ? 40 : 46 },
            _gunboxRarity: tier
          };
        } else if (cat === '战斗步枪') {
          w = {
            model: 'scarh', category: '战斗步枪', cal: seq % 2 ? '7.62×51mm' : '.308 Win', mode: '全自动',
            dmg: Math.round(48 * (0.9 + R() * 0.24) * tm), rpm: Math.round(540 * (0.86 + R() * 0.24)), mag: seq % 4 === 0 ? 25 : 20, auto: true, pellets: 1,
            spread: +(0.9 + R() * 0.25).toFixed(2), adsSpread: +(0.22 + R() * 0.1).toFixed(2), recoil: +((1.45 + R() * 0.4)).toFixed(2), reload: +(2.2 + R() * 0.4).toFixed(2), headMult: 2.0, adsFov: 55,
            falloff: [34, 92, 0.68], moveMult: 0.93, scope: false, sightY: 0.16, hip: [0.205, -0.24, -0.35], hipRot: [0.012, 0.085, 0.02], adsZ: -0.235,
            sound: { vol: 0.66, freq: 800, q: 0.5, low: 280, dur: 0.2, thump: 112, thumpEnd: 36 }, _gunboxRarity: tier
          };
        } else if (cat === '冲锋枪') {
          w = {
            model: seq % 3 === 0 ? 'vector' : 'mp5', category: '冲锋枪', cal: seq % 2 ? '9×19mm' : '.45 ACP', mode: '全自动',
            dmg: Math.round((seq % 3 === 0 ? 21 : 25) * (0.92 + R() * 0.2) * tm), rpm: Math.round((seq % 3 === 0 ? 1080 : 800) * (0.9 + R() * 0.2)), mag: seq % 4 === 0 ? 40 : 30, auto: true, pellets: 1,
            spread: +(0.7 + R() * 0.24).toFixed(2), adsSpread: +(0.18 + R() * 0.1).toFixed(2), recoil: +((0.5 + R() * 0.2)).toFixed(2), reload: +(1.75 + R() * 0.3).toFixed(2), headMult: 1.9, adsFov: 59,
            falloff: [16 + Math.round(R() * 3), 50 + Math.round(R() * 6), 0.48], moveMult: 1.08, scope: false, sightY: 0.1, hip: [0.2, -0.215, -0.32], hipRot: [0.012, 0.085, 0.015], adsZ: -0.22,
            sound: { vol: 0.4, freq: 1500, q: 0.6, low: 500, dur: 0.09, thump: 190, thumpEnd: 70 }, _gunboxRarity: tier
          };
        } else if (cat === '霰弹枪') {
          const autoShot = /AA-12|S12K|Saiga|Origin/.test(nm);
          w = {
            model: 'm870', category: '霰弹枪', cal: '12 Gauge', mode: autoShot ? '半自动' : '泵动单发',
            dmg: Math.round((autoShot ? 14 : 17) * (0.9 + R() * 0.2) * tm), rpm: autoShot ? Math.round(160 + R() * 40) : Math.round(70 + R() * 20), mag: autoShot ? 8 : (seq % 2 ? 6 : 7), auto: false, pellets: 9,
            spread: +(3.5 + R() * 0.8).toFixed(2), adsSpread: +(2.7 + R() * 0.5).toFixed(2), recoil: +(2.2 + R() * 0.5).toFixed(2), reload: +(2.4 + R() * 0.5).toFixed(2), headMult: 1.5, adsFov: 66,
            falloff: [10, 26, 0.25], moveMult: 0.94, scope: false, sightY: 0.092, hip: [0.21, -0.225, -0.34], hipRot: [0.012, 0.085, 0.015], adsZ: -0.235, pump: !autoShot,
            sound: { vol: 0.85, freq: 650, q: 0.45, low: 190, dur: 0.28, thump: 95, thumpEnd: 30 }, _gunboxRarity: tier
          };
        } else if (cat === '狙击步枪') {
          w = {
            model: 'awm', category: '狙击步枪', cal: /M82|AWM|T-5000/.test(nm) ? '.338 LM' : '7.62×54mmR', mode: '栓动单发',
            dmg: Math.round(96 * (0.86 + R() * 0.4) * tm), rpm: Math.round(46 + R() * 26), mag: seq % 3 === 0 ? 10 : 5, auto: false, pellets: 1,
            spread: +(2.6 + R() * 0.5).toFixed(2), adsSpread: +(0.015 + R() * 0.01).toFixed(3), recoil: +(2.7 + R() * 0.6).toFixed(2), reload: +(2.7 + R() * 0.5).toFixed(2), headMult: 2.2, adsFov: 15 + Math.round(R() * 6),
            falloff: [120, 220, 0.9], moveMult: 0.86, scope: true, sightY: 0.158, hip: [0.21, -0.245, -0.36], hipRot: [0.012, 0.085, 0.015], adsZ: -0.215, bolt: true,
            sound: { vol: 0.95, freq: 560, q: 0.45, low: 150, dur: 0.34, thump: 82, thumpEnd: 26, echo: true, rate: 0.8 }, _gunboxRarity: Math.max(2, tier)
          };
        } else if (cat === '轻机枪') {
          w = {
            model: 'm249', category: '轻机枪', cal: seq % 2 ? '7.62×54mmR' : '5.56×45mm', mode: '全自动',
            dmg: Math.round(31 * (0.9 + R() * 0.2) * tm), rpm: Math.round(760 * (0.85 + R() * 0.2)), mag: seq % 2 ? 80 : 100, auto: true, pellets: 1,
            spread: +(1.5 + R() * 0.4).toFixed(2), adsSpread: +(0.42 + R() * 0.16).toFixed(2), recoil: +(1.15 + R() * 0.4).toFixed(2), reload: +(3.6 + R() * 0.7).toFixed(2), headMult: 1.8, adsFov: 58,
            falloff: [30, 86, 0.6], moveMult: 0.84, scope: false, sightY: 0.174, hip: [0.205, -0.255, -0.365], hipRot: [0.012, 0.085, 0.015], adsZ: -0.24,
            sound: { vol: 0.56, freq: 980, q: 0.55, low: 320, dur: 0.14, thump: 130, thumpEnd: 42 }, _gunboxRarity: tier
          };
        } else {
          const big = /1911|USP|Five|Glock 18|QSW/.test(nm);
          w = {
            model: 'deagle', category: '手枪', cal: /.45|Five|Glock 18/.test(nm) ? '.45 ACP' : '9×19mm', mode: '半自动',
            dmg: Math.round((big ? 46 : 34) * (0.9 + R() * 0.22) * tm), rpm: Math.round(300 * (0.8 + R() * 0.5)), mag: seq % 4 === 0 ? 17 : (big ? 8 : 15), auto: false, pellets: 1,
            spread: +(1.0 + R() * 0.35).toFixed(2), adsSpread: +(0.28 + R() * 0.1).toFixed(2), recoil: +((big ? 1.9 : 1.2) + R() * 0.4).toFixed(2), reload: +(1.6 + R() * 0.35).toFixed(2), headMult: 2.1, adsFov: 60,
            falloff: [20, 55, 0.55], moveMult: 1.05, scope: false, sightY: 0.114, hip: [0.165, -0.185, -0.36], hipRot: [0.02, 0.06, 0.02], adsZ: -0.26,
            sound: { vol: 0.62, freq: 820, q: 0.5, low: 260, dur: 0.17, thump: 118, thumpEnd: 38 }, _gunboxRarity: tier
          };
        }
        w.id = id; w.name = nm; w.cn = nm + ' ' + cat; w.en = cat.toUpperCase() + ' · ' + w.cal;
        w.desc = '黑市扩充枪械 · ' + cat + '（' + w.cal + '）。' + (tier === 3 ? '旗舰级改装潜力，属性略优于同级。' : tier === 2 ? '精良做工，性能均衡可靠。' : '性价比之选，适合快速成军。');
        w.key = '';
        w.price = Math.round((520 + w.dmg * 14 + w.rpm * 0.55 + w.mag * 4) * (tier === 3 ? 1.5 : tier === 2 ? 1.15 : 1) / 10) * 10;
        w.stats = {
          dmg: clamp(Math.round(w.dmg * (w.pellets > 1 ? 6 : 1.8)), 20, 100),
          rate: clamp(Math.round(w.rpm / 12), 8, 100),
          acc: clamp(Math.round(100 - w.spread * 26), 20, 98),
          ctrl: clamp(Math.round(100 - w.recoil * 28), 12, 96),
          range: clamp(Math.round((w.falloff[1] / 220) * 100), 20, 100),
          mob: clamp(Math.round(w.moveMult * 88), 40, 96)
        };
        WEAPONS.push(w);
      });
    });
  })();
  /* ---------- 黑市限定：20 把加特林转管机枪 ---------- */
  (function addGatlings() {
    const names = ['M134 米尼岗', 'GAU-17/A', 'GAU-2B/A', 'GAU-19 三管', 'XM214 微型加特林', 'M197 三管', 'GShG-7.62', 'YakB-12.7', 'M61 火神', 'M61A1 火神', 'M134D 战术型', 'M134 轻型', 'Dillon Aero M134', 'Garwood 加特林', 'GSh-6-23', 'M134 舰载型', 'M134 舱门型', 'T-30 加特林', 'M134 重装型', 'M134 旗舰型'];
    const cals = ['7.62×51mm', '5.56×45mm', '.30-06'];
    const rng = (seed) => { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
    names.forEach((nm, i) => {
      const R = rng((i + 1) * 211 + 13);
      const cal = cals[i % 3];
      const tier = i >= 18 ? 3 : i >= 12 ? 2 : 1;
      const w = {
        model: 'm249', category: '加特林', cal: cal, mode: '全自动 · 转管', key: '',
        dmg: Math.round((22 + (i % 5) * 1.6) * (0.94 + R() * 0.16) * (tier === 3 ? 1.12 : tier === 2 ? 1.05 : 1)),
        rpm: Math.round((1500 + (i % 6) * 110) * (0.95 + R() * 0.12)),
        mag: 150 + (i % 4) * 25, auto: true, pellets: 1,
        spread: +(1.85 + R() * 0.5).toFixed(2), adsSpread: +(0.48 + R() * 0.14).toFixed(2),
        recoil: +(0.95 + R() * 0.3).toFixed(2), reload: +(5.0 + R() * 0.8).toFixed(1), headMult: 1.6, adsFov: 60,
        falloff: [36, 98, 0.62], moveMult: +(0.78 - R() * 0.05).toFixed(2), scope: false, sightY: 0.174,
        hip: [0.205, -0.255, -0.365], hipRot: [0.012, 0.085, 0.015], adsZ: -0.24,
        sound: { vol: 0.55, freq: 1000 + (i % 4) * 90, q: 0.5, low: 330, dur: 0.07, thump: 135, thumpEnd: 44 }
      };
      w.id = 'gat' + String(i + 1).padStart(2, '0');
      w.name = nm; w.cn = nm + ' 加特林'; w.en = 'GATLING · ' + cal;
      w.desc = '转管加特林机枪（' + cal + '）：' + w.rpm + ' RPM 持续火力压制，' + w.mag + ' 发大弹箱，机动性低、换弹缓慢，适合守点与压制。';
      w.price = Math.round((4600 + i * 170 + (tier === 3 ? 1400 : tier === 2 ? 700 : 0)) / 10) * 10;
      w.stats = {
        dmg: clamp(Math.round(w.dmg * 2), 20, 100),
        rate: 100,
        acc: clamp(Math.round(100 - w.spread * 26), 20, 98),
        ctrl: clamp(Math.round(100 - w.recoil * 24), 12, 96),
        range: clamp(Math.round((w.falloff[1] / 220) * 100), 20, 100),
        mob: clamp(Math.round(w.moveMult * 88), 40, 96)
      };
      WEAPONS.push(w);
    });
  })();
  const WEAPON_MAP = {};
  WEAPONS.forEach((w, i) => { w.index = i; if (!w.price) w.price = BASE_GUN_PRICE[w.id] || 1000; WEAPON_MAP[w.id] = w; });

  function makeWeaponMesh(def) {
    const root = new T.Group();
    const info = { group: root, muzzleZ: -0.5, sightY: 0.1, optic: 'iron', grip: [0, -0.08, 0.1], fore: [0, 0.01, -0.27] };
    const builder = GUN_BUILDERS[def.model];
    if (builder) builder(root, info);
    info.def = def;
    const muzzle = new T.Object3D();
    muzzle.position.set(0, 0.042, info.muzzleZ);
    root.add(muzzle);
    info.muzzle = muzzle;
    root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
    root.userData.info = info;
    return root;
  }

  function makeViewModel(def) {
    const holder = new T.Group();
    const gun = makeWeaponMesh(def);
    const info = gun.userData.info;
    buildArms(gun, info);
    holder.add(gun);
    holder.userData.info = info;
    holder.userData.gun = gun;
    // 枪口焰
    const fmMat = new T.MeshBasicMaterial({ map: TEX.muzzle, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, side: T.DoubleSide });
    const flash = new T.Group();
    flash.position.set(0, 0.044, info.muzzleZ - 0.07);
    const f1 = new T.Mesh(new T.PlaneGeometry(0.3, 0.3), fmMat); flash.add(f1);
    const f2 = new T.Mesh(new T.PlaneGeometry(0.3, 0.3), fmMat); f2.rotation.y = Math.PI / 2; flash.add(f2);
    const f3 = new T.Mesh(new T.PlaneGeometry(0.22, 0.42), fmMat); f3.rotation.x = Math.PI / 2; f3.position.z = -0.08; flash.add(f3);
    flash.visible = false;
    flash.renderOrder = 30;
    holder.add(flash);
    holder.userData.flash = flash;
    holder.scale.setScalar(VM_SCALE);
    holder.visible = false;
    return holder;
  }

  /* =========================================================
     08 · 3D 干员角色骨架与动作系统
     动作：站立 / 奔跑 / 奔跑跳跃 / 下蹲 / 跪下 / 卧倒 / 举枪瞄准 / 射击 / 投掷手雷 / 阵亡
     ========================================================= */
  GM.uniOlive = texMat(TEX.camoOlive, 1.6, 1.6, { rough: 0.93, metal: 0.02, env: 0.7 });
  GM.uniDark = texMat(TEX.camoDark, 1.6, 1.6, { rough: 0.93, metal: 0.02, env: 0.6 });
  GM.uniTan = texMat(TEX.camoTan, 1.6, 1.6, { rough: 0.93, metal: 0.02, env: 0.7 });
  GM.skin = new T.MeshStandardMaterial({ color: 0xa57e5f, roughness: 0.78, metalness: 0.02 });
  GM.glassDark = new T.MeshStandardMaterial({ color: 0x101820, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.8, transparent: true, opacity: 0.72, emissive: 0x1b3442, emissiveIntensity: 0.4 });

  function buildGruntGun(kind) {
    const root = new T.Group();
    let muzzleZ = -0.7;
    const S = GM.steelDark, F = GM.polymer, F2 = GM.polymer2;
    if (kind === 'smg') {
      gBox(root, 0.05, 0.075, 0.27, S, 0, 0.045, 0);
      gBox(root, 0.052, 0.02, 0.27, F2, 0, 0.088, -0.01);
      gCyl(root, 0.034, 0.034, 0.18, 10, F, 0, 0.036, -0.22, Math.PI / 2);
      gCyl(root, 0.011, 0.011, 0.13, 8, GM.steel, 0, 0.04, -0.36, Math.PI / 2);
      gCyl(root, 0.018, 0.018, 0.05, 8, GM.steel, 0, 0.04, -0.42, Math.PI / 2);
      gCyl(root, 0.008, 0.008, 0.24, 6, S, -0.022, 0.036, 0.27, Math.PI / 2);
      gCyl(root, 0.008, 0.008, 0.24, 6, S, 0.022, 0.036, 0.27, Math.PI / 2);
      gBox(root, 0.06, 0.11, 0.025, F, 0, 0.015, 0.4);
      gBox(root, 0.042, 0.11, 0.055, F, 0, -0.07, 0.09, -0.28);
      gBox(root, 0.03, 0.18, 0.05, S, 0, -0.12, -0.05, 0.12);
      gBox(root, 0.028, 0.03, 0.07, S, 0, 0.105, -0.02);
      muzzleZ = -0.45;
    } else if (kind === 'lmg') {
      gBox(root, 0.075, 0.09, 0.34, S, 0, 0.045, 0);
      gBox(root, 0.07, 0.028, 0.22, GM.steel, 0, 0.1, -0.02);
      gBox(root, 0.068, 0.07, 0.2, F, 0, 0.04, -0.27);
      gCyl(root, 0.026, 0.026, 0.26, 10, GM.steel, 0, 0.046, -0.47, Math.PI / 2);
      gCyl(root, 0.015, 0.015, 0.44, 10, S, 0, 0.046, -0.58, Math.PI / 2);
      gCyl(root, 0.021, 0.021, 0.08, 10, GM.steel, 0, 0.046, -0.84, Math.PI / 2);
      gCyl(root, 0.01, 0.01, 0.34, 6, S, -0.034, -0.01, -0.42, Math.PI / 2);
      gCyl(root, 0.01, 0.01, 0.34, 6, S, 0.034, -0.01, -0.42, Math.PI / 2);
      gBox(root, 0.044, 0.09, 0.19, F, 0, 0.035, 0.3);
      gBox(root, 0.052, 0.12, 0.028, GM.rubber, 0, 0.028, 0.4);
      gBox(root, 0.044, 0.11, 0.055, F, 0, -0.085, 0.09, -0.3);
      gBox(root, 0.12, 0.17, 0.19, F2, 0.005, -0.13, -0.05);
      gBox(root, 0.04, 0.05, 0.08, S, 0, 0.11, -0.04);
      muzzleZ = -0.885;
    } else if (kind === 'sniper') {
      gBox(root, 0.052, 0.072, 0.34, S, 0, 0.04, 0);
      gCyl(root, 0.016, 0.016, 0.62, 10, S, 0, 0.046, -0.5, Math.PI / 2);
      gBox(root, 0.05, 0.05, 0.1, GM.steel, 0, 0.046, -0.82);
      gBox(root, 0.05, 0.09, 0.3, GM.olive, 0, 0.024, 0.31);
      gBox(root, 0.054, 0.14, 0.035, GM.rubber, 0, 0.02, 0.465);
      gBox(root, 0.042, 0.115, 0.058, GM.olive, 0, -0.078, 0.13, -0.3);
      gBox(root, 0.036, 0.1, 0.085, S, 0, -0.075, -0.03);
      gBox(root, 0.05, 0.06, 0.24, GM.olive, 0, 0.008, -0.24);
      gCyl(root, 0.023, 0.023, 0.32, 10, S, 0, 0.158, -0.04, Math.PI / 2);
      gCyl(root, 0.034, 0.023, 0.1, 12, S, 0, 0.158, -0.235, Math.PI / 2);
      gCyl(root, 0.03, 0.023, 0.08, 10, S, 0, 0.158, 0.145, Math.PI / 2);
      gCyl(root, 0.031, 0.031, 0.004, 12, GM.lensBlue, 0, 0.158, -0.286, Math.PI / 2);
      gBox(root, 0.03, 0.03, 0.05, S, 0, 0.095, -0.1);
      gBox(root, 0.03, 0.03, 0.05, S, 0, 0.095, 0.06);
      muzzleZ = -0.88;
    } else if (kind === 'shotgun') {
      gBox(root, 0.054, 0.078, 0.27, S, 0, 0.04, 0);
      gCyl(root, 0.016, 0.016, 0.54, 10, GM.steel, 0, 0.068, -0.39, Math.PI / 2);
      gCyl(root, 0.014, 0.014, 0.44, 8, S, 0, 0.036, -0.33, Math.PI / 2);
      gBox(root, 0.06, 0.056, 0.2, GM.wood, 0, 0.032, -0.3);
      gBox(root, 0.048, 0.076, 0.22, GM.wood, 0, 0.022, 0.265, 0.12);
      gBox(root, 0.054, 0.12, 0.028, GM.rubber, 0, 0.008, 0.385, 0.12);
      gBox(root, 0.048, 0.062, 0.1, GM.wood, 0, -0.02, 0.165, 0.5);
      muzzleZ = -0.66;
    } else if (kind === 'pistol') {
      gBox(root, 0.048, 0.056, 0.3, GM.chrome, 0, 0.074, -0.05);
      gBox(root, 0.046, 0.036, 0.24, S, 0, 0.036, -0.02);
      gBox(root, 0.046, 0.145, 0.07, S, 0, -0.06, 0.07, -0.26);
      gBox(root, 0.05, 0.105, 0.052, GM.rubber, 0, -0.068, 0.088, -0.26);
      gCyl(root, 0.013, 0.013, 0.09, 8, GM.chrome, 0, 0.078, -0.22, Math.PI / 2);
      gBox(root, 0.036, 0.03, 0.07, S, 0, 0.08, -0.235);
      gBox(root, 0.008, 0.02, 0.02, S, 0, 0.118, -0.18);
      gBox(root, 0.03, 0.02, 0.018, S, 0, 0.118, 0.075);
      muzzleZ = -0.27;
    } else {
      // 突击步枪
      gBox(root, 0.052, 0.066, 0.3, S, 0, 0.042, 0);
      gBox(root, 0.05, 0.058, 0.2, GM.titanium, 0, -0.008, 0.03);
      gCyl(root, 0.033, 0.033, 0.25, 8, F, 0, 0.041, -0.26, Math.PI / 2, 0, Math.PI / 8);
      gCyl(root, 0.011, 0.011, 0.28, 8, S, 0, 0.041, -0.47, Math.PI / 2);
      gBox(root, 0.026, 0.034, 0.03, S, 0, 0.062, -0.4);
      gCyl(root, 0.017, 0.015, 0.075, 8, GM.steel, 0, 0.041, -0.64, Math.PI / 2);
      gBox(root, 0.046, 0.08, 0.17, F, 0, 0.032, 0.315);
      gBox(root, 0.052, 0.108, 0.026, GM.rubber, 0, 0.022, 0.405);
      gCyl(root, 0.014, 0.014, 0.2, 8, GM.steel, 0, 0.042, 0.2, Math.PI / 2);
      gBox(root, 0.042, 0.118, 0.058, F, 0, -0.082, 0.1, -0.3);
      gBox(root, 0.018, 0.008, 0.09, S, 0, -0.072, 0.02);
      gBox(root, 0.036, 0.15, 0.062, S, 0, -0.11, -0.055, 0.16);
      gRail(root, 0, 0.084, -0.34, 0.1, S, 0.024);
      gBox(root, 0.038, 0.045, 0.075, S, 0, 0.12, -0.02);
      gBox(root, 0.03, 0.034, 0.003, GM.glassDark, 0, 0.126, -0.058);
      gBox(root, 0.03, 0.034, 0.003, GM.glassDark, 0, 0.126, 0.018);
      gBox(root, 0.006, 0.026, 0.05, GM.steelLight, 0.027, 0.052, -0.035);
      muzzleZ = -0.69;
    }
    const muzzle = new T.Object3D();
    muzzle.position.set(0, 0.045, muzzleZ);
    root.add(muzzle);
    return { group: root, muzzle, muzzleZ };
  }

  const POSE_KEYS = ['pelvisY', 'pelvisRX', 'pelvisRZ', 'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY', 'headZ',
    'shLx', 'shLy', 'shLz', 'elLx', 'shRx', 'shRy', 'shRz', 'elRx',
    'hipLx', 'hipLz', 'hipRx', 'hipRz', 'kneeLx', 'kneeRx',
    'poseRX', 'poseY', 'poseZ', 'wpx', 'wpy', 'wpz', 'wpX', 'wpYaw', 'wpRZ', 'gVis'];

  const POSE_BASE = {
    pelvisY: 0, pelvisRX: 0, pelvisRZ: 0, torsoX: 0.03, torsoY: 0, torsoZ: 0, headX: 0.02, headY: 0, headZ: 0,
    shLx: -0.82, shLy: 0, shLz: 0.42, elLx: -1.0, shRx: -0.6, shRy: 0, shRz: -0.22, elRx: -1.08,
    hipLx: 0, hipLz: -0.02, hipRx: 0, hipRz: 0.02, kneeLx: 0.04, kneeRx: 0.04,
    poseRX: 0, poseY: 0, poseZ: 0, wpx: 0.105, wpy: 0.355, wpz: 0.345, wpX: 0.42, wpYaw: 0, wpRZ: 0, gVis: 0
  };
  const POSE_AIM = Object.assign({}, POSE_BASE, {
    wpx: 0.06, wpy: 0.45, wpz: 0.36, wpX: 0, torsoX: 0.065, torsoY: -0.06, headX: 0.035,
    shRx: -0.92, shRz: -0.34, elRx: -0.8, shLx: -1.15, shLz: 0.55, elLx: -0.56
  });
  const CROUCH_LEGS = { pelvisY: -0.36, pelvisRX: 0.09, hipLx: -1.16, hipLz: -0.16, hipRx: -1.16, hipRz: 0.16, kneeLx: 1.34, kneeRx: 1.34 };
  const KNEEL_LEGS = { pelvisY: -0.42, pelvisRX: 0.06, hipLx: -0.25, hipLz: -0.06, kneeLx: 1.75, hipRx: -1.45, hipRz: 0.14, kneeRx: 1.5 };
  const PRONE_BODY = { poseRX: Math.PI / 2, poseY: 0.17, poseZ: -0.8, pelvisY: 0.02, torsoX: -0.14, headX: -0.58, hipLx: -0.08, hipLz: -0.16, kneeLx: 0.12, hipRx: -0.12, hipRz: 0.16, kneeRx: 0.3, wpx: 0.05, wpy: 0.42, wpz: -0.06, wpX: -Math.PI / 2, shRx: -1.22, shRz: -0.42, elRx: -0.85, shLx: -1.42, shLz: 0.55, elLx: -0.62 };

  function smoothStep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function soldierPoseFor(rig) {
    const t = rig.time;
    const br = Math.sin(t * 1.5) * 0.008;
    let p;
    if (rig.stance === 'run') {
      const ph = rig.runPhase, s = Math.sin(ph), c = Math.cos(ph);
      const base = rig.aiming ? POSE_AIM : POSE_BASE;
      p = Object.assign({}, base, {
        pelvisY: -0.045 + Math.abs(c) * 0.05, pelvisRX: 0.06 + (rig.aiming ? 0 : 0.04), pelvisRZ: s * 0.035,
        torsoX: rig.aiming ? 0.1 : 0.2, torsoY: s * 0.09 + (rig.aiming ? -0.1 : 0.02), headX: rig.aiming ? 0.02 : -0.12, headY: -s * 0.04,
        hipLx: -s * 0.82, hipLz: -0.02, kneeLx: Math.max(0.08, Math.sin(ph - 0.9)) * 1.32 + 0.1,
        hipRx: s * 0.82, hipRz: 0.02, kneeRx: Math.max(0.08, Math.sin(ph - 0.9 + Math.PI)) * 1.32 + 0.1,
        wpy: base.wpy + Math.abs(c) * 0.018, wpX: rig.aiming ? 0 : 0.34, wpRZ: rig.aiming ? 0 : -0.14, wpYaw: rig.aiming ? 0 : 0.16
      });
    } else if (rig.stance === 'jump') {
      const base = rig.aiming ? POSE_AIM : POSE_BASE;
      p = Object.assign({}, base, {
        pelvisY: 0.05, torsoX: rig.aiming ? 0.08 : 0.14, headX: rig.aiming ? 0.02 : -0.05,
        hipLx: -0.78, hipLz: -0.06, kneeLx: 1.18, hipRx: -0.18, hipRz: 0.06, kneeRx: 0.85,
        wpy: base.wpy + (rig.aiming ? 0.02 : 0.035), wpX: rig.aiming ? 0 : 0.3
      });
    } else if (rig.stance === 'prone') {
      p = Object.assign({}, rig.aiming ? POSE_AIM : POSE_BASE, PRONE_BODY);
      if (!rig.aiming) { p.wpX = -1.35; p.wpy = 0.38; p.wpz = -0.02; }
    } else if (rig.stance === 'crouch') {
      p = Object.assign({}, rig.aiming ? POSE_AIM : POSE_BASE, CROUCH_LEGS, {
        torsoX: rig.aiming ? 0.14 : 0.24, torsoY: rig.aiming ? -0.09 : -0.06, headX: rig.aiming ? -0.04 : -0.14
      });
    } else if (rig.stance === 'kneel') {
      p = Object.assign({}, rig.aiming ? POSE_AIM : POSE_BASE, KNEEL_LEGS, {
        torsoX: rig.aiming ? 0.12 : 0.18, torsoY: rig.aiming ? -0.1 : -0.06, headX: rig.aiming ? -0.04 : -0.1
      });
    } else {
      p = Object.assign({}, rig.aiming ? POSE_AIM : POSE_BASE, { torsoX: (rig.aiming ? 0.065 : 0.03) + br, headX: rig.aiming ? 0.035 : 0.02 + br });
    }
    if (p.headX === undefined) p.headX = 0.02;
    return p;
  }

  function throwPoseFor(rig, t) {
    const p = Object.assign({}, POSE_BASE, { wpx: -0.06, wpy: 0.29, wpz: 0.315, wpX: 0.7, wpRZ: -0.42, torsoX: 0.05, headX: 0.08 });
    if (t < 0.22) {
      const k = smoothStep(t / 0.22);
      p.shRx = lerp(-0.6, -0.35, k); p.shRz = lerp(-0.22, -0.62, k); p.elRx = lerp(-1.08, -1.8, k);
      p.torsoY = lerp(0, 0.16, k); p.headX = 0.14;
    } else if (t < 0.46) {
      const k = smoothStep((t - 0.22) / 0.24);
      p.shRx = lerp(-0.35, 0.38, k); p.shRz = lerp(-0.62, 1.92, k); p.elRx = lerp(-1.8, -1.9, k);
      p.torsoY = lerp(0.16, 0.5, k); p.torsoX = lerp(0.05, -0.09, k); p.headX = 0.02; p.headY = -0.22 * k; p.pelvisY = -0.025 * k;
    } else if (t < 0.66) {
      const k = smoothStep((t - 0.46) / 0.2);
      p.shRx = lerp(0.38, -2.5, k); p.shRz = lerp(1.92, 0.28, k); p.elRx = lerp(-1.9, -0.2, k);
      p.torsoY = lerp(0.5, -0.4, k); p.torsoX = lerp(-0.09, 0.32, k); p.headX = 0.06; p.headY = 0.15 * k;
      p.hipLx = -0.3 * k; p.kneeLx = 0.42 * k; p.hipRx = 0.26 * k; p.kneeRx = 0.22 * k; p.pelvisY = -0.06 * k;
      p.shLx = lerp(-0.82, -0.5, k);
    } else {
      const k = smoothStep((t - 0.66) / 0.34);
      p.shRx = lerp(-2.5, -0.6, k); p.shRz = lerp(0.28, -0.22, k); p.elRx = lerp(-0.2, -1.08, k);
      p.torsoY = lerp(-0.4, 0, k); p.torsoX = lerp(0.32, 0.05, k); p.headY = 0.15 * (1 - k);
      p.hipLx = -0.3 * (1 - k); p.kneeLx = 0.42 * (1 - k); p.hipRx = 0.26 * (1 - k); p.kneeRx = 0.22 * (1 - k); p.pelvisY = -0.06 * (1 - k);
      p.shLx = lerp(-0.5, -0.82, k); p.wpX = lerp(0.7, 0.42, k);
    }
    p.gVis = (t > 0.05 && t < 0.61) ? 1 : 0;
    return p;
  }

  function deathPoseFor(rig, dir, timeSec) {
    const k = smoothStep(clamp(timeSec / 0.8, 0, 1));
    const p = Object.assign({}, POSE_BASE, {
      poseRX: dir * 1.5 * k, poseY: 0.17 * k, poseZ: -dir * 0.82 * k, pelvisY: -0.05 * k,
      torsoX: lerp(0.03, -0.06, k), headX: lerp(0.02, dir > 0 ? -0.3 : 0.25, k), headY: 0.3 * k,
      hipLx: -0.36 * k, hipLz: -0.26 * k, kneeLx: 0.62 * k, hipRx: 0.12 * k, hipRz: 0.24 * k, kneeRx: 0.28 * k,
      shLx: lerp(-0.82, -0.42, k), shLz: lerp(0.42, 1.38, k), elLx: lerp(-1.0, -0.32, k),
      shRx: lerp(-0.6, -0.18, k), shRz: lerp(-0.22, -1.25, k), elRx: lerp(-1.08, -0.5, k),
      wpx: lerp(0.105, 0.36, k), wpy: lerp(0.355, 0.2, k), wpz: lerp(0.345, 0.38, k), wpX: lerp(0.42, 0.5, k), wpRZ: -0.7 * k, gVis: 0
    });
    return p;
  }

  function createSoldier(opts) {
    const O = Object.assign({
      uniform: 'olive', carrier: GM.olive, carrier2: GM.polymer2, helmet: GM.polymer2, accent: 0xcf3d2f,
      goggles: GM.lensAmber, gloves: GM.glove, glovePad: GM.glovePad, boots: GM.rubber, bulk: 0, backpack: true,
      visor: false, weapon: 'rifle', scale: 1, player: false, armband: true,
      headgear: 'helmet', nvg: false, scarf: null, mask: null, beard: false, hair: null, medic: false,
      radio: false, pads: true, facePaint: false, skin: null, hoodMat: null, capMat: null
    }, opts || {});
    const uni = O.uniform === 'dark' ? GM.uniDark : O.uniform === 'tan' ? GM.uniTan : GM.uniOlive;
    const skinMat = O.skin ? new T.MeshStandardMaterial({ color: O.skin, roughness: 0.74, metalness: 0.02 }) : GM.skin;
    const clothMat = O.scarf ? new T.MeshStandardMaterial({ color: O.scarf, roughness: 0.94, metalness: 0.02 }) : null;
    const accentMat = new T.MeshStandardMaterial({ color: O.accent, roughness: 0.62, metalness: 0.05, emissive: O.accent, emissiveIntensity: 0.12 });
    const root = new T.Group();
    const poseRoot = new T.Group(); root.add(poseRoot);
    const pelvis = new T.Group(); pelvis.position.y = 0.98; poseRoot.add(pelvis);

    const sBox = (parent, w, h, d, mat, x, y, z, rx, ry, rz, cast) => {
      const m = gBox(parent, w, h, d, mat, x, y, z, rx, ry, rz);
      m.castShadow = !!cast; m.receiveShadow = !!cast;
      return m;
    };
    const sCyl = (parent, r1, r2, h, seg, mat, x, y, z, rx, ry, rz, cast) => {
      const m = gCyl(parent, r1, r2, h, seg, mat, x, y, z, rx, ry, rz);
      m.castShadow = !!cast; m.receiveShadow = !!cast;
      return m;
    };
    const sSph = (parent, r, seg, mat, x, y, z, sx, sy, sz, cast) => {
      const m = gSphere(parent, r, seg, mat, x, y, z, sx, sy, sz);
      m.castShadow = !!cast; m.receiveShadow = !!cast;
      return m;
    };

    // 骨盆、战术腰带
    sBox(pelvis, 0.33, 0.21, 0.23, uni, 0, 0, 0, 0, 0, 0, true);
    sBox(pelvis, 0.35, 0.075, 0.255, O.carrier2, 0, 0.09, 0, 0, 0, 0, false);
    sBox(pelvis, 0.075, 0.1, 0.05, O.carrier, -0.11, 0.05, 0.14, 0, 0, 0, false);
    sBox(pelvis, 0.075, 0.1, 0.05, O.carrier, 0.11, 0.05, 0.14, 0, 0, 0, false);
    sCyl(pelvis, 0.036, 0.036, 0.07, 8, GM.steelDark, 0.185, 0.07, 0.05, 0, 0, Math.PI / 2, false);

    function makeLeg(side) {
      const hip = new T.Group(); hip.position.set(side * 0.1, -0.04, 0); pelvis.add(hip);
      sCyl(hip, 0.08, 0.092, 0.45, 10, uni, 0, -0.225, 0, 0, 0, 0, true);
      sBox(hip, 0.1, 0.1, 0.17, uni, 0, -0.33, 0.0, 0, 0, 0, false);
      if (side > 0) sBox(hip, 0.055, 0.17, 0.11, O.carrier2, 0.085, -0.2, 0.02, 0.04, 0, 0, false);
      sSph(hip, 0.075, 10, GM.rubber, 0, -0.445, 0.04, 1, 0.8, 0.9, false);
      const knee = new T.Group(); knee.position.set(0, -0.45, 0); hip.add(knee);
      sCyl(knee, 0.06, 0.078, 0.4, 10, uni, 0, -0.2, 0, 0, 0, 0, true);
      if (O.pads) {
        // 护膝与裤腿口袋
        sBox(knee, 0.108, 0.14, 0.06, GM.rubber, 0, -0.01, 0.078, 0.06, 0, 0, false);
        sBox(knee, 0.09, 0.05, 0.022, O.glovePad, 0, -0.01, 0.112, 0.06, 0, 0, false);
        sBox(knee, 0.1, 0.13, 0.03, uni, 0.055, -0.17, 0.045, 0, 0.35, 0, false);
      }
      sBox(knee, 0.128, 0.1, 0.14, O.boots, 0, -0.33, 0.0, 0, 0, 0, false);
      sBox(knee, 0.132, 0.035, 0.145, O.boots, 0, -0.275, 0.0, 0, 0, 0, false);
      // 小腿侧袋
      sBox(knee, 0.045, 0.11, 0.085, uni, side * 0.072, -0.16, 0.0, 0, 0, 0, false);
      const foot = new T.Group(); foot.position.set(0, -0.405, 0); knee.add(foot);
      sBox(foot, 0.12, 0.1, 0.28, O.boots, 0, 0.0, 0.055, 0, 0, 0, true);
      sBox(foot, 0.128, 0.032, 0.3, GM.polymer2, 0, -0.062, 0.055, 0, 0, 0, false);
      sBox(foot, 0.125, 0.06, 0.06, GM.polymer2, 0, 0.035, 0.17, 0.25, 0, 0, false);
      return { hip, knee, foot };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);

    // 躯干、战术背心
    const torso = new T.Group(); torso.position.set(0, 0.055, 0); pelvis.add(torso);
    sBox(torso, 0.32, 0.24, 0.21, uni, 0, 0.12, 0, 0, 0, 0, true);
    sBox(torso, 0.39, 0.33, 0.24, uni, 0, 0.36, 0, 0, 0, 0, true);
    const cw = 0.41 + O.bulk * 0.035, cd = 0.31 + O.bulk * 0.03;
    sBox(torso, cw, 0.35, cd, O.carrier, 0, 0.36, 0.015, 0, 0, 0, true);
    sBox(torso, cw * 0.72, 0.25, 0.045, O.carrier2, 0, 0.36, 0.175 + O.bulk * 0.015, 0, 0, 0, false);
    for (let i = -1; i <= 1; i++) sBox(torso, 0.075, 0.115, 0.045, i === 1 ? O.carrier2 : O.carrier, i * 0.105, 0.275, 0.2 + O.bulk * 0.015, 0, 0, 0, false);
    sBox(torso, 0.085, 0.03, 0.046, O.carrier2, -0.105, 0.34, 0.203 + O.bulk * 0.015, 0, 0, 0, false);
    sBox(torso, 0.085, 0.03, 0.046, O.carrier2, 0.105, 0.34, 0.203 + O.bulk * 0.015, 0, 0, 0, false);
    sCyl(torso, 0.011, 0.011, 0.11, 6, GM.steelDark, -0.145, 0.56, 0.075, 0, 0, 0, false);
    sBox(torso, 0.055, 0.105, 0.045, GM.polymer, -0.14, 0.5, 0.1, 0, 0, 0, false);
    if (O.backpack) {
      sBox(torso, 0.3, 0.35, 0.15, O.carrier, 0, 0.36, -0.215, 0, 0, 0, true);
      sBox(torso, 0.22, 0.11, 0.055, O.carrier2, 0, 0.3, -0.305, 0, 0, 0, false);
      sCyl(torso, 0.045, 0.045, 0.3, 10, O.carrier2, 0, 0.55, -0.215, 0, 0, Math.PI / 2, false);
    }
    sBox(torso, 0.045, 0.3, 0.024, O.carrier2, -0.11, 0.43, 0.17 + O.bulk * 0.015, 0.06, 0, -0.1, false);
    sBox(torso, 0.045, 0.3, 0.024, O.carrier2, 0.11, 0.43, 0.17 + O.bulk * 0.015, 0.06, 0, 0.1, false);
    sCyl(torso, 0.085, 0.1, 0.08, 10, uni, 0, 0.555, 0, 0, 0, 0, false);
    if (O.bulk) {
      sBox(torso, 0.16, 0.085, 0.2, O.carrier, -0.265, 0.565, 0, 0, 0, -0.28, true);
      sBox(torso, 0.16, 0.085, 0.2, O.carrier, 0.265, 0.565, 0, 0, 0, 0.28, true);
      sBox(torso, 0.2, 0.15, 0.045, O.carrier, 0, 0.47, -0.17, 0, 0, 0, false);
    }
    // 弹匣包 / 医疗包 / 电台
    sBox(torso, 0.075, 0.12, 0.05, O.carrier2, -0.1, 0.16, 0.135, 0, 0, 0, false);
    sBox(torso, 0.075, 0.12, 0.05, O.carrier2, 0.1, 0.16, 0.135, 0, 0, 0, false);
    if (O.medic) {
      const wm = new T.MeshStandardMaterial({ color: 0xe8e6de, roughness: 0.8, metalness: 0.02 });
      const rm = new T.MeshStandardMaterial({ color: 0xc23a2d, roughness: 0.7, metalness: 0.02, emissive: 0x5a110c, emissiveIntensity: 0.3 });
      sBox(torso, 0.15, 0.15, 0.055, wm, 0.14, 0.52, 0.175, 0, 0, 0, false);
      sBox(torso, 0.09, 0.03, 0.012, rm, 0.14, 0.52, 0.205, 0, 0, 0, false);
      sBox(torso, 0.03, 0.09, 0.012, rm, 0.14, 0.52, 0.205, 0, 0, 0, false);
      sBox(torso, 0.08, 0.15, 0.08, wm, -0.19, 0.2, 0.12, 0, 0, 0, false);
    }
    if (O.radio) {
      sBox(torso, 0.07, 0.14, 0.05, GM.polymer2, 0.13, 0.5, -0.19, 0, 0, 0, false);
      sCyl(torso, 0.009, 0.009, 0.36, 5, GM.steelDark, 0.16, 0.72, -0.19, 0, 0, 0, false);
    }

    // 头部：写实面部（眉骨/眼窝/鼻/嘴/耳/胡须）+ 多种头饰
    const head = new T.Group(); head.position.set(0, 0.64, 0.012); torso.add(head);
    const beardMat = new T.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.95, metalness: 0 });
    const browMat = new T.MeshStandardMaterial({ color: 0x4a3527, roughness: 0.86, metalness: 0 });
    const lipMat = new T.MeshStandardMaterial({ color: 0x6b4034, roughness: 0.8, metalness: 0 });
    const eyeMat = new T.MeshStandardMaterial({ color: 0x14100d, roughness: 0.35, metalness: 0.05 });
    // 颈
    sCyl(head, 0.05, 0.062, 0.1, 10, skinMat, 0, 0.03, 0, 0, 0, 0, false);
    // 头颅 + 下颌
    sSph(head, 0.102, 16, skinMat, 0, 0.155, 0.004, 0.9, 1.08, 0.98, true);
    sSph(head, 0.078, 12, skinMat, 0, 0.082, 0.03, 0.98, 0.82, 1.02, false);
    // 耳
    sSph(head, 0.026, 8, skinMat, -0.092, 0.142, 0.004, 0.55, 1.15, 0.85, false);
    sSph(head, 0.026, 8, skinMat, 0.092, 0.142, 0.004, 0.55, 1.15, 0.85, false);
    // 眉骨与眼窝
    sBox(head, 0.132, 0.02, 0.03, skinMat, 0, 0.186, 0.082, 0.12, 0, 0, false);
    sBox(head, 0.05, 0.014, 0.016, browMat, -0.04, 0.18, 0.097, 0, 0, 0.12, false);
    sBox(head, 0.05, 0.014, 0.016, browMat, 0.04, 0.18, 0.097, 0, 0, -0.12, false);
    sSph(head, 0.015, 6, eyeMat, -0.04, 0.168, 0.09, 1, 0.7, 0.6, false);
    sSph(head, 0.015, 6, eyeMat, 0.04, 0.168, 0.09, 1, 0.7, 0.6, false);
    // 鼻梁与鼻翼
    sBox(head, 0.024, 0.055, 0.032, skinMat, 0, 0.146, 0.094, 0.24, 0, 0, false);
    sSph(head, 0.02, 8, skinMat, 0, 0.118, 0.106, 1.15, 0.85, 0.9, false);
    // 嘴与下巴
    sBox(head, 0.05, 0.01, 0.016, lipMat, 0, 0.078, 0.094, 0, 0, 0, false);
    sSph(head, 0.03, 8, skinMat, 0, 0.054, 0.082, 1.1, 0.75, 0.8, false);
    if (O.beard) {
      sBox(head, 0.136, 0.058, 0.075, beardMat, 0, 0.072, 0.052, 0, 0, 0, false);
      sBox(head, 0.11, 0.026, 0.03, beardMat, 0, 0.092, 0.088, 0.1, 0, 0, false);
      sBox(head, 0.012, 0.018, 0.022, beardMat, 0, 0.078, 0.1, 0, 0, 0, false);
    }
    if (O.mask) {
      const maskMat = new T.MeshStandardMaterial({ color: O.mask, roughness: 0.93, metalness: 0.02 });
      sBox(head, 0.15, 0.085, 0.045, maskMat, 0, 0.1, 0.086, 0.06, 0, 0, false);
      sBox(head, 0.178, 0.06, 0.19, maskMat, 0, 0.13, 0.0, 0, 0, 0, false);
    }
    if (O.facePaint) {
      sBox(head, 0.04, 0.055, 0.008, new T.MeshStandardMaterial({ color: 0x27301f, roughness: 0.9 }), -0.045, 0.155, 0.088, 0, 0, 0.2, false);
      sBox(head, 0.04, 0.055, 0.008, new T.MeshStandardMaterial({ color: 0x27301f, roughness: 0.9 }), 0.045, 0.155, 0.088, 0, 0, -0.2, false);
    }
    if (O.hair) {
      const hairMat = new T.MeshStandardMaterial({ color: O.hair, roughness: 0.95, metalness: 0 });
      sSph(head, 0.104, 12, hairMat, 0, 0.185, -0.012, 0.96, 0.86, 1.02, false);
      sBox(head, 0.15, 0.05, 0.07, hairMat, 0, 0.215, 0.036, 0.24, 0, 0, false);
    }
    // 通讯耳机与麦克风
    sCyl(head, 0.042, 0.042, 0.05, 10, GM.polymer2, -0.113, 0.152, 0, 0, 0, Math.PI / 2, false);
    sCyl(head, 0.042, 0.042, 0.05, 10, GM.polymer2, 0.113, 0.152, 0, 0, 0, Math.PI / 2, false);
    sBox(head, 0.018, 0.018, 0.09, GM.polymer2, -0.09, 0.115, 0.07, 0.22, 0, 0, false);
    sSph(head, 0.018, 8, GM.polymer2, -0.058, 0.1, 0.108, 1, 1, 1, false);
    // 头饰
    const hg = O.headgear;
    if (hg === 'helmet') {
      sSph(head, 0.127, 16, O.helmet, 0, 0.228, -0.014, 1, 0.82, 1.08, true);
      sBox(head, 0.06, 0.05, 0.04, GM.polymer2, 0, 0.278, 0.098, 0, 0, 0, false);
      // 导轨
      sBox(head, 0.026, 0.028, 0.11, GM.polymer2, -0.118, 0.222, 0, 0, 0, 0, false);
      sBox(head, 0.026, 0.028, 0.11, GM.polymer2, 0.118, 0.222, 0, 0, 0, 0, false);
      sBox(head, 0.17, 0.022, 0.024, GM.polymer2, 0, 0.236, 0.112, 0, 0, 0, false);
      // 盔后配重 / 魔术贴
      sBox(head, 0.085, 0.055, 0.03, O.carrier2, 0, 0.228, -0.142, -0.15, 0, 0, false);
      sBox(head, 0.075, 0.03, 0.012, accentMat, 0, 0.25, 0.133, -0.32, 0, 0, false);
      if (O.nvg) {
        sBox(head, 0.03, 0.05, 0.04, GM.polymer2, 0, 0.292, 0.132, -0.2, 0, 0, false);
        sCyl(head, 0.02, 0.02, 0.075, 8, GM.polymer2, -0.04, 0.305, 0.155, Math.PI / 2, 0, 0, false);
        sCyl(head, 0.02, 0.02, 0.075, 8, GM.polymer2, 0.04, 0.305, 0.155, Math.PI / 2, 0, 0, false);
        sCyl(head, 0.024, 0.024, 0.012, 8, GM.lensBlue, -0.04, 0.305, 0.196, Math.PI / 2, 0, 0, false);
        sCyl(head, 0.024, 0.024, 0.012, 8, GM.lensBlue, 0.04, 0.305, 0.196, Math.PI / 2, 0, 0, false);
      }
    } else if (hg === 'boonie') {
      const cm = O.capMat || uni;
      sCyl(head, 0.15, 0.17, 0.022, 18, cm, 0, 0.212, 0.004, 0, 0, 0, false);
      sSph(head, 0.112, 14, cm, 0, 0.228, -0.004, 1, 0.72, 1.04, true);
      sBox(head, 0.14, 0.016, 0.012, accentMat, 0, 0.238, 0.108, 0, 0, 0, false);
    } else if (hg === 'cap') {
      const cm = O.capMat || GM.polymer2;
      sSph(head, 0.109, 14, cm, 0, 0.21, -0.006, 0.98, 0.74, 1.02, true);
      sBox(head, 0.15, 0.02, 0.115, cm, 0, 0.212, 0.108, 0.14, 0, 0, false);
      sBox(head, 0.05, 0.022, 0.012, accentMat, 0, 0.238, 0.106, -0.2, 0, 0, false);
    } else if (hg === 'hood') {
      const hm = O.hoodMat || O.carrier;
      sSph(head, 0.135, 14, hm, 0, 0.185, -0.028, 1.02, 1.04, 1.08, true);
      sBox(head, 0.06, 0.22, 0.1, hm, -0.105, 0.1, 0.04, 0, 0, 0.16, false);
      sBox(head, 0.06, 0.22, 0.1, hm, 0.105, 0.1, 0.04, 0, 0, -0.16, false);
      sBox(head, 0.235, 0.07, 0.15, hm, 0, 0.06, 0.02, 0, 0, 0, false);
    } else if (hg === 'beanie') {
      const cm = O.capMat || GM.polymer2;
      sSph(head, 0.108, 14, cm, 0, 0.205, -0.006, 0.96, 0.8, 1.0, true);
      sCyl(head, 0.106, 0.11, 0.045, 14, cm, 0, 0.19, -0.004, 0, 0, 0, false);
    }
    // 护目镜 / 面罩
    sBox(head, 0.152, 0.05, 0.036, GM.polymer2, 0, 0.188, 0.092, 0, 0, 0, false);
    sBox(head, 0.052, 0.032, 0.018, O.goggles, -0.04, 0.188, 0.112, 0, 0, 0, false);
    sBox(head, 0.052, 0.032, 0.018, O.goggles, 0.04, 0.188, 0.112, 0, 0, 0, false);
    if (O.visor) {
      sBox(head, 0.166, 0.078, 0.02, GM.glassDark, 0, 0.168, 0.121, 0.08, 0, 0, false);
      sBox(head, 0.176, 0.02, 0.03, GM.polymer2, 0, 0.212, 0.12, 0, 0, 0, false);
    }
    if (O.player) {
      sBox(head, 0.04, 0.028, 0.014, accentMat, 0.0, 0.275, 0.126, 0, 0, 0, false);
    }
    // 围巾 / 战术披肩
    if (clothMat) {
      sCyl(head, 0.088, 0.1, 0.075, 12, clothMat, 0, 0.0, 0.004, 0, 0, 0, false);
      sBox(head, 0.13, 0.11, 0.045, clothMat, 0.02, -0.05, 0.075, 0.12, 0, 0.1, false);
    }

    function makeArm(side) {
      const upper = new T.Group(); upper.position.set(side * 0.255, 0.52, 0); torso.add(upper);
      sSph(upper, 0.07, 10, uni, 0, 0, 0, 1, 0.95, 1, true);
      sCyl(upper, 0.055, 0.065, 0.3, 10, uni, 0, -0.145, 0, 0, 0, 0, true);
      if (side < 0 && O.armband) sCyl(upper, 0.069, 0.069, 0.07, 10, accentMat, 0, -0.12, 0, 0, 0, 0, false);
      if (side > 0 && O.player) sBox(upper, 0.02, 0.06, 0.06, accentMat, 0.062, -0.05, 0, 0, 0, 0, false);
      const elbow = new T.Group(); elbow.position.set(0, -0.3, 0); upper.add(elbow);
      sSph(elbow, 0.056, 8, uni, 0, 0, 0, 1, 1, 1, false);
      sSph(elbow, 0.062, 8, GM.rubber, 0, 0, -0.012, 1, 1, 0.8, false);
      if (O.pads) sBox(elbow, 0.092, 0.085, 0.045, O.glovePad, 0, 0.0, -0.048, 0, 0, 0, false);
      sCyl(elbow, 0.047, 0.056, 0.27, 10, uni, 0, -0.135, 0, 0, 0, 0, true);
      sCyl(elbow, 0.05, 0.052, 0.055, 10, O.gloves, 0, -0.248, 0, 0, 0, 0, false);
      const hand = new T.Group(); hand.position.set(0, -0.29, 0); elbow.add(hand);
      sSph(hand, 0.05, 10, O.gloves, 0, -0.01, 0.012, 0.95, 1.15, 1.05, false);
      sBox(hand, 0.07, 0.026, 0.052, O.glovePad, 0, -0.004, 0.048, 0.1, 0, 0, false);
      sBox(hand, 0.06, 0.036, 0.055, O.gloves, 0, -0.056, 0.032, 0.25, 0, 0, false);
      return { upper, elbow, hand };
    }
    const armL = makeArm(-1), armR = makeArm(1);

    // 手雷道具（右手）
    const grenade = new T.Group();
    grenade.position.set(0, -0.075, 0.04);
    armR.hand.add(grenade);
    const grBody = sSph(grenade, 0.042, 10, GM.olive, 0, 0, 0, 0.95, 1.2, 0.95, false);
    sCyl(grenade, 0.018, 0.018, 0.03, 8, GM.steelDark, 0, 0.055, 0, 0, 0, 0, false);
    sBox(grenade, 0.012, 0.04, 0.03, GM.steelLight, 0.026, 0.04, 0, 0, 0, -0.4, false);
    gTorus(grenade, 0.02, 0.004, GM.steelLight, -0.035, 0.06, 0, 0.4, 0, 0);
    grenade.visible = false;

    // 武器挂点
    const weaponRig = new T.Group(); weaponRig.position.set(0.105, 0.355, 0.345); torso.add(weaponRig);
    const gunHolder = new T.Group(); gunHolder.rotation.y = Math.PI; weaponRig.add(gunHolder);
    let gun = null, flash = null, flashT = 0;

    function setWeapon(kind) {
      while (gunHolder.children.length) gunHolder.remove(gunHolder.children[0]);
      gun = buildGruntGun(kind || 'rifle');
      gunHolder.add(gun.group);
      const fm = new T.SpriteMaterial({ map: TEX.muzzle, color: 0xffe0ad, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
      flash = new T.Sprite(fm);
      flash.position.copy(gun.muzzle.position);
      flash.position.z -= 0.08;
      flash.scale.set(0.55, 0.55, 1);
      flash.visible = false;
      gun.group.add(flash);
    }
    setWeapon(O.weapon);

    // 命中判定盒（随姿态移动）
    const hitMat = new T.MeshBasicMaterial({ visible: false });
    const hitHead = new T.Mesh(new T.SphereGeometry(0.165, 10, 8), hitMat);
    hitHead.position.set(0, 0.18, 0.012); head.add(hitHead);
    const hitBody = new T.Mesh(new T.BoxGeometry(0.56, 0.74, 0.36), hitMat);
    hitBody.position.set(0, 0.33, 0.03); torso.add(hitBody);
    const hitLegs = new T.Mesh(new T.BoxGeometry(0.48, 0.82, 0.34), hitMat);
    hitLegs.position.set(0, -0.36, 0.03); pelvis.add(hitLegs);
    hitHead.userData.part = 'head'; hitBody.userData.part = 'body'; hitLegs.userData.part = 'body';
    const hitMeshes = [hitHead, hitBody, hitLegs];

    root.scale.setScalar(O.scale);

    const rig = {
      root, poseRoot, pelvis, torso, head, armL, armR, legL, legR, weaponRig, gunHolder, grenade,
      muzzle: null, flash, hitMeshes, hitHead, hitBody, hitLegs, opts: O, accentMat,
      stance: 'idle', aiming: false, runPhase: rand(0, 6), time: rand(0, 10), dead: false, deathDir: 1, deathT: 0,
      throwT: -1, throwReleased: false, justReleased: false, recoil: 0, pose: null, flashT: 0
    };
    Object.defineProperty(rig, 'muzzle', { get() { return gun ? gun.muzzle : null; } });

    rig.pose = Object.assign({}, POSE_BASE);
    rig.setStance = function (s) { if (!rig.dead) rig.stance = s; };
    rig.setAiming = function (a) { rig.aiming = !!a; };
    rig.fire = function () {
      rig.recoil = Math.min(2.2, rig.recoil + 1);
      rig.flashT = 0.055;
      if (flash) { flash.visible = true; flash.material.rotation = rand(Math.PI * 2); flash.scale.setScalar(rand(0.45, 0.7)); }
    };
    rig.throwGrenade = function () { if (rig.dead) return; rig.throwT = 0; rig.throwReleased = false; rig.justReleased = false; rig.stance = 'idle'; rig.aiming = false; };
    rig.die = function (dir) { rig.dead = true; rig.deathDir = dir || 1; rig.deathT = 0; rig.stance = 'idle'; rig.aiming = false; rig.throwT = -1; rig.justReleased = false; };
    rig.revive = function () {
      rig.dead = false; rig.deathT = 0; rig.stance = 'idle'; rig.aiming = false; rig.throwT = -1; rig.throwReleased = false; rig.justReleased = false; rig.recoil = 0;
      rig.pose = Object.assign({}, POSE_BASE);
    };
    rig.resetPose = function (s) {
      rig.stance = s || 'idle'; rig.aiming = false; rig.throwT = -1; rig.throwReleased = false; rig.justReleased = false; rig.recoil = 0; rig.dead = false; rig.deathT = 0;
    };
    rig.setWeapon = setWeapon;

    rig.update = function (dt) {
      rig.time += dt;
      if (rig.dead) rig.deathT += dt;
      if (rig.throwT >= 0) {
        rig.throwT += dt / 0.95;
        if (!rig.throwReleased && rig.throwT >= 0.6) { rig.throwReleased = true; rig.justReleased = true; }
        if (rig.throwT >= 1) rig.throwT = -1;
      }
      if (rig.stance === 'run' && !rig.dead) rig.runPhase += dt * 11.0;
      rig.recoil = damp(rig.recoil, 0, 15, dt);
      if (rig.flashT > 0) { rig.flashT -= dt; if (rig.flashT <= 0 && flash) flash.visible = false; }

      let target;
      if (rig.dead) target = deathPoseFor(rig, rig.deathDir, rig.deathT);
      else if (rig.throwT >= 0) target = throwPoseFor(rig, rig.throwT);
      else target = soldierPoseFor(rig);

      // 开火后坐力叠加
      if (!rig.dead && rig.throwT < 0 && rig.recoil > 0.01) {
        target.wpX -= rig.recoil * 0.085;
        target.wpz -= rig.recoil * 0.035;
        target.wpy += rig.recoil * 0.012;
        target.torsoX -= rig.recoil * 0.02;
        target.headX -= rig.recoil * 0.012;
      }

      const P = rig.pose;
      const lambda = rig.dead ? 7.5 : 16;
      for (let i = 0; i < POSE_KEYS.length; i++) {
        const k = POSE_KEYS[i];
        P[k] = damp(P[k], target[k] === undefined ? 0 : target[k], lambda, dt);
      }

      // 应用到骨架
      pelvis.position.y = 0.98 + P.pelvisY;
      pelvis.rotation.set(P.pelvisRX, 0, P.pelvisRZ);
      torso.rotation.set(P.torsoX, P.torsoY, P.torsoZ);
      head.rotation.set(P.headX, P.headY, P.headZ);
      armL.upper.rotation.set(P.shLx, P.shLy, P.shLz); armL.elbow.rotation.x = P.elLx;
      armR.upper.rotation.set(P.shRx, P.shRy, P.shRz); armR.elbow.rotation.x = P.elRx;
      legL.hip.rotation.set(P.hipLx, 0, P.hipLz); legL.knee.rotation.x = P.kneeLx;
      legR.hip.rotation.set(P.hipRx, 0, P.hipRz); legR.knee.rotation.x = P.kneeRx;
      const flat = !rig.dead && rig.stance !== 'prone' && rig.stance !== 'jump' && rig.throwT < 0;
      const compL = flat ? -(P.hipLx + P.kneeLx) * 0.92 : 0;
      const compR = flat ? -(P.hipRx + P.kneeRx) * 0.92 : 0;
      legL.foot.rotation.x = damp(legL.foot.rotation.x, compL, 16, dt);
      legR.foot.rotation.x = damp(legR.foot.rotation.x, compR, 16, dt);
      poseRoot.rotation.x = P.poseRX;
      poseRoot.position.set(0, P.poseY, P.poseZ);
      weaponRig.position.set(P.wpx, P.wpy, P.wpz);
      weaponRig.rotation.set(P.wpX, P.wpYaw, P.wpRZ);
      grenade.visible = P.gVis > 0.55;
    };

    rig.revive();
    return rig;
  }

  /* =========================================================
     09 · 干员动作演示场（站立 / 奔跑 / 跳跃 / 下蹲 / 跪下 / 卧倒 / 瞄准 / 射击 / 手雷 / 阵亡）
     ========================================================= */
  const DRILL_ACTIONS = {
    idle: { label: '站立', en: 'STAND', desc: '基础站姿：双脚分开、低姿持枪待命，呼吸带动躯干轻微起伏。' },
    run: { label: '奔跑', en: 'SPRINT', desc: '奔跑：双腿交替摆动、重心上下起伏，枪口压低随身体节奏晃动。' },
    jump: { label: '奔跑跳跃', en: 'RUN & JUMP', desc: '奔跑跳跃：起跳瞬间双膝收起、躯干前倾，落地恢复奔跑步态。' },
    crouch: { label: '下蹲', en: 'CROUCH', desc: '下蹲：重心下沉、双膝弯曲，举枪高度随躯干同步下降，适合掩体后据枪。' },
    kneel: { label: '跪下', en: 'KNEEL', desc: '单膝跪姿：左膝着地、右腿支撑，躯干挺直举枪瞄准，是最稳定的射击姿态。' },
    prone: { label: '卧倒', en: 'PRONE', desc: '卧倒：全身趴伏地面，双肘撑地据枪，受弹面积最小、后坐最稳。' },
    aim: { label: '举枪瞄准', en: 'AIM', desc: '举枪瞄准：枪托抵肩、双肘内收，枪口、照门与视线连成一线。' },
    shoot: { label: '射击', en: 'FIRE', desc: '射击：连续开火，枪身后坐、躯干随之后仰，枪口焰与后坐力同步反馈。' },
    throw: { label: '扔手雷', en: 'GRENADE', desc: '投掷手雷：左手压枪，右手取雷、后引、转体挥臂掷出，随后恢复持枪。' },
    death: { label: '阵亡', en: 'KIA', desc: '阵亡：中弹后身体失衡向前扑倒，四肢失去支撑，动作完全瘫软。' }
  };

  const Drill = {
    inited: false, open: false, renderer: null, scene: null, camera: null, rig: null,
    action: 'idle', actionT: 0, auto: true, time: 0, focusY: 1.0, camY: 1.45, shotTimer: 0, jumpDone: false, deathShown: false
  };

  function drillInit() {
    if (Drill.inited) return;
    const cv = $('drill-canvas');
    const rd = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    rd.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rd.outputColorSpace = T.SRGBColorSpace;
    rd.toneMapping = T.ACESFilmicToneMapping;
    rd.toneMappingExposure = 1.08;
    rd.shadowMap.enabled = true;
    rd.shadowMap.type = T.PCFSoftShadowMap;
    const sc = new T.Scene();
    const cam = new T.PerspectiveCamera(34, 1.6, 0.1, 60);
    cam.position.set(0.9, 1.5, 4.9);
    cam.lookAt(0, 1.0, 0.05);
    // 灯光
    sc.add(new T.HemisphereLight(0xbcd4ea, 0x30291f, 1.0));
    const key = new T.DirectionalLight(0xffe2c0, 2.8);
    key.position.set(-2.6, 4.6, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -3.5; key.shadow.camera.right = 3.5; key.shadow.camera.top = 4; key.shadow.camera.bottom = -1.5;
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 16;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    sc.add(key);
    const rim = new T.DirectionalLight(0x86c8ff, 2.4);
    rim.position.set(3.2, 2.8, -3.2);
    sc.add(rim);
    const fill = new T.DirectionalLight(0xffd2a0, 0.5);
    fill.position.set(1.5, 1.2, 4);
    sc.add(fill);
    // 环境反射
    const pmrem = new T.PMREMGenerator(rd);
    const es = new T.Scene();
    es.add(new T.Mesh(new T.SphereGeometry(40, 24, 12), skyMaterial));
    const eg = new T.Mesh(new T.PlaneGeometry(100, 100), new T.MeshBasicMaterial({ color: 0x2f2c26 }));
    eg.rotation.x = -Math.PI / 2; eg.position.y = -1.5; es.add(eg);
    const card = new T.Mesh(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ color: 0xfff0da }));
    card.position.set(12, 14, 14); card.lookAt(0, 0, 0); es.add(card);
    const card2 = new T.Mesh(new T.PlaneGeometry(12, 12), new T.MeshBasicMaterial({ color: 0x9cc8f2 }));
    card2.position.set(-16, 10, -8); card2.lookAt(0, 0, 0); es.add(card2);
    const envRT = pmrem.fromScene(es, 0.035, 0.1, 80);
    sc.environment = envRT.texture;
    pmrem.dispose();
    // 地面展台
    const ground = new T.Mesh(new T.CircleGeometry(9, 48), new T.MeshStandardMaterial({ color: 0x12191a, roughness: 0.5, metalness: 0.35, envMapIntensity: 0.7 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0; ground.receiveShadow = true; sc.add(ground);
    const grid = new T.GridHelper(18, 36, 0x2e5148, 0x172624);
    grid.position.y = 0.005; grid.material.transparent = true; grid.material.opacity = 0.5; sc.add(grid);
    const base = new T.Mesh(new T.CylinderGeometry(1.25, 1.32, 0.07, 48), new T.MeshStandardMaterial({ color: 0x0d1314, roughness: 0.34, metalness: 0.7, envMapIntensity: 0.9 }));
    base.position.y = 0.035; base.receiveShadow = true; base.castShadow = true; sc.add(base);
    const ring = new T.Mesh(new T.TorusGeometry(1.3, 0.018, 8, 64), new T.MeshBasicMaterial({ color: 0x74e3bb, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.075; sc.add(ring);
    // 角色（使用当前所选干员的外观与配枪）
    const rig = drillBuildRig();
    rig.root.position.y = 0.07;
    sc.add(rig.root);
    Drill.renderer = rd; Drill.scene = sc; Drill.camera = cam; Drill.rig = rig;
    Drill.opId = activeOp().id;
    Drill.inited = true;
    drillResize();
  }

  function drillBuildRig() {
    const op = activeOp();
    const rig = createSoldier(Object.assign({ player: true, armband: false, accent: 0x58d6ad, weapon: 'rifle', backpack: true }, op.look));
    const wdef = WEAPON_MAP[op.weapon];
    if (wdef) rig.setWeapon(weaponKindOf(wdef));
    return rig;
  }

  function drillSwapRig() {
    if (!Drill.inited) return;
    const old = Drill.rig;
    if (old) {
      Drill.scene.remove(old.root);
      old.root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
      if (old.flash && old.flash.material) old.flash.material.dispose();
      if (old.accentMat) old.accentMat.dispose();
    }
    const rig = drillBuildRig();
    rig.root.position.y = 0.07;
    Drill.scene.add(rig.root);
    Drill.rig = rig;
    Drill.opId = activeOp().id;
    drillSetAction(Drill.action || 'idle');
  }

  function drillResize() {
    if (!Drill.inited || !Drill.open) return;
    const wrap = $('drill-stage');
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (w < 10 || h < 10) return;
    Drill.renderer.setSize(w, h, false);
    Drill.camera.aspect = w / h;
    // 根据画幅调整镜头距离，竖屏也能看到全身
    Drill.camera.fov = w / h < 1.0 ? 42 : 34;
    Drill.camera.updateProjectionMatrix();
  }

  function drillSetAction(name) {
    if (!DRILL_ACTIONS[name]) return;
    Drill.action = name;
    Drill.actionT = 0;
    Drill.shotTimer = 0;
    Drill.jumpDone = false;
    Drill.deathShown = false;
    const rig = Drill.rig;
    if (!rig) return;
    rig.revive();
    rig.root.position.set(0, 0.07, 0);
    rig.root.rotation.y = 0;
    rig.resetPose('idle');
    rig.aiming = false;
    rig.runPhase = 0;
    if (name === 'run') rig.setStance('run');
    else if (name === 'jump') { rig.setStance('run'); rig.setAiming(false); }
    else if (name === 'crouch' || name === 'kneel' || name === 'prone') { rig.setAiming(true); rig.setStance(name); }
    else if (name === 'aim' || name === 'shoot') { rig.setAiming(true); rig.setStance('idle'); }
    else if (name === 'throw') { rig.setStance('idle'); rig.setAiming(false); rig.throwGrenade(); }
    else if (name === 'death') { }
    if (name !== 'idle' && name !== 'run' && name !== 'jump' && name !== 'throw' && name !== 'death' && name !== 'crouch' && name !== 'kneel' && name !== 'prone') rig.root.position.y = 0.07;
    document.querySelectorAll('[data-drill]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-drill') === name));
    const info = DRILL_ACTIONS[name];
    const lbl = $('drill-state-label'); if (lbl) lbl.textContent = info.label + ' · ' + info.en;
    const ttl = $('drill-title'); if (ttl) ttl.textContent = info.label + ' · ' + info.en;
    const desc = $('drill-desc'); if (desc) desc.textContent = info.desc;
  }

  function drillOpen() {
    drillInit();
    if (Drill.opId && Drill.opId !== activeOp().id) drillSwapRig();
    Drill.open = true;
    Drill.auto = true;
    const el = $('drill-screen');
    el.classList.remove('hidden');
    const autoBtn = $('btn-drill-auto'); if (autoBtn) autoBtn.classList.add('active');
    drillResize();
    drillSetAction('idle');
    Sound.ui();
  }
  function drillClose() {
    Drill.open = false;
    $('drill-screen').classList.add('hidden');
  }

  const DRILL_SEQ = ['idle', 'run', 'jump', 'crouch', 'kneel', 'prone', 'aim', 'shoot', 'throw', 'death'];
  const DRILL_DUR = { idle: 2.8, run: 3.0, jump: 2.4, crouch: 2.6, kneel: 2.6, prone: 2.8, aim: 2.6, shoot: 2.8, throw: 2.8, death: 3.0 };

  function drillUpdate(dt) {
    if (!Drill.open || !Drill.inited) return;
    Drill.time += dt;
    Drill.actionT += dt;
    const rig = Drill.rig, t = Drill.actionT, a = Drill.action;
    // 自动轮播
    if (Drill.auto && t > (DRILL_DUR[a] || 2.6)) {
      const idx = (DRILL_SEQ.indexOf(a) + 1) % DRILL_SEQ.length;
      drillSetAction(DRILL_SEQ[idx]);
      return;
    }
    if (a === 'jump') {
      const cyc = t % 1.35;
      if (cyc < 0.92) {
        const k = cyc / 0.92;
        const air = Math.sin(k * Math.PI);
        rig.setStance('jump');
        rig.root.position.y = 0.07 + air * 0.62;
        rig.aiming = false;
      } else {
        rig.setStance('run');
        rig.root.position.y = 0.07;
      }
    } else if (a === 'shoot') {
      rig.setStance('idle'); rig.setAiming(true);
      Drill.shotTimer -= dt;
      if (Drill.shotTimer <= 0) {
        Drill.shotTimer = 0.11;
        rig.fire();
        Sound.shot(WEAPON_MAP.m4a1, false, 0);
      }
    } else if (a === 'throw') {
      if (t > 2.2) { rig.setStance('idle'); rig.throwT = -1; }
    } else if (a === 'death') {
      if (!rig.dead && t > 0.1) rig.die(1);
    } else if (a === 'idle' || a === 'aim' || a === 'run') {
      rig.root.position.y = 0.07;
    }
    // 缓慢左右转动展示
    rig.root.rotation.y = Math.sin(Drill.time * 0.45) * 0.32 + (a === 'run' || a === 'jump' ? 0.15 : 0);
    rig.update(dt);

    // 镜头跟随高度
    const low = (a === 'prone' || (a === 'death' && rig.deathT > 0.45));
    const mid = (a === 'crouch' || a === 'kneel');
    const ty = low ? 0.32 : mid ? 0.82 : 1.02;
    Drill.focusY = damp(Drill.focusY, ty, 5, dt);
    const cam = Drill.camera;
    const aspect = cam.aspect || 1.6;
    const dist = aspect < 1.0 ? 5.4 : aspect < 1.35 ? 4.5 : 3.95;
    cam.position.set(0.42, Drill.focusY + 0.4, dist);
    cam.lookAt(0, Drill.focusY - 0.02, 0.08);
    Drill.renderer.render(Drill.scene, cam);
  }

  /* =========================================================
     10 · 射线检测、粒子特效、弹道与手雷
     ========================================================= */
  const _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _v4 = new T.Vector3();
  const _fwd = new T.Vector3(), _right = new T.Vector3(), _up = new T.Vector3();
  const AXIS_Z = new T.Vector3(0, 0, 1);
  const AXIS_Y = new T.Vector3(0, 1, 0);

  function groundHit(ox, oy, oz, dx, dy, dz, maxT) {
    if (dy >= -1e-6) return null;
    const t = -oy / dy;
    if (t < 0 || t > maxT) return null;
    return { t, nx: 0, ny: 1, nz: 0 };
  }

  function rayAABB(ox, oy, oz, dx, dy, dz, maxT, c) {
    let tmin = 0, tmax = maxT, nx = 0, ny = 0, nz = 0, hitAxis = false;
    // X
    if (Math.abs(dx) < 1e-8) { if (ox < c.minX || ox > c.maxX) return null; }
    else {
      let t1 = (c.minX - ox) / dx, t2 = (c.maxX - ox) / dx, n = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = n; ny = 0; nz = 0; hitAxis = true; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    // Y
    if (Math.abs(dy) < 1e-8) { if (oy < c.y0 || oy > c.y1) return null; }
    else {
      let t1 = (c.y0 - oy) / dy, t2 = (c.y1 - oy) / dy, n = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = 0; ny = n; nz = 0; hitAxis = true; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    // Z
    if (Math.abs(dz) < 1e-8) { if (oz < c.minZ || oz > c.maxZ) return null; }
    else {
      let t1 = (c.minZ - oz) / dz, t2 = (c.maxZ - oz) / dz, n = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = n; hitAxis = true; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    if (!hitAxis || tmin <= 0.0001 || tmin > maxT) return null;
    return { t: tmin, nx, ny, nz };
  }

  function worldRaycast(ox, oy, oz, dx, dy, dz, maxT) {
    let best = null;
    const g = groundHit(ox, oy, oz, dx, dy, dz, maxT);
    if (g) best = g;
    let limit = best ? best.t : maxT;
    const cols = world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const h = rayAABB(ox, oy, oz, dx, dy, dz, limit, cols[i]);
      if (h) { h.kind = 'hard'; best = h; limit = h.t; }
    }
    if (best) best.kind = best.ny === 1 && best.nx === 0 && best.nz === 0 ? 'ground' : (best.kind || 'hard');
    return best;
  }

  function circleBlocked(px, pz, radius) {
    const cols = world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const cx = clamp(px, c.minX, c.maxX), cz = clamp(pz, c.minZ, c.maxZ);
      const dx = px - cx, dz = pz - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  function collideCircle(pos, radius, feetY) {
    const cols = world.colliders;
    const fy = feetY === undefined ? 0 : feetY;
    const lo = fy + 0.32, hi = fy + 1.74;
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.y1 <= lo || c.y0 >= hi) continue;
        const cx = clamp(pos.x, c.minX, c.maxX), cz = clamp(pos.z, c.minZ, c.maxZ);
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            pos.x = cx + (dx / d) * radius; pos.z = cz + (dz / d) * radius;
          } else {
            const dl = pos.x - c.minX, dr = c.maxX - pos.x, dn = pos.z - c.minZ, df = c.maxZ - pos.z;
            const m = Math.min(dl, dr, dn, df);
            if (m === dl) pos.x = c.minX - radius; else if (m === dr) pos.x = c.maxX + radius;
            else if (m === dn) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
          }
        }
      }
    }
    pos.x = clamp(pos.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    pos.z = clamp(pos.z, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
  }

  function hasLOS(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
    const nx = dx / len, ny = dy / len, nz = dz / len;
    const cols = world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const h = rayAABB(from.x, from.y, from.z, nx, ny, nz, len - 0.35, cols[i]);
      if (h) return false;
    }
    return true;
  }

  /* ---------- 特效池 ---------- */
  const FX = {
    tracers: [], particles: [], decals: [], shells: [], blasts: [], transientSmoke: [],
    pIdx: 0, dIdx: 0, sIdx: 0, tIdx: 0, muzzleLight: null
  };
  const tracerGeo = new T.BoxGeometry(1, 1, 1);
  const tracerMatPlayer = new T.MeshBasicMaterial({ color: 0xffe3a6, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  const tracerMatEnemy = new T.MeshBasicMaterial({ color: 0xff8a48, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (let i = 0; i < 30; i++) {
    const mesh = new T.Mesh(tracerGeo, tracerMatPlayer);
    mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
    FX.tracers.push({ mesh, dir: new T.Vector3(), start: new T.Vector3(), dist: 0, age: 0, dur: 0.08, active: false, width: 0.014 });
  }
  const particleGeo = new T.BoxGeometry(1, 1, 1);
  const particleMats = {
    spark: new T.MeshBasicMaterial({ color: 0xffcf80, toneMapped: false, blending: T.AdditiveBlending, depthWrite: false }),
    dust: new T.MeshBasicMaterial({ color: 0xb9ad99 }),
    dark: new T.MeshBasicMaterial({ color: 0x4c4942 }),
    blood: new T.MeshBasicMaterial({ color: 0x5e1511 }),
    debris: new T.MeshBasicMaterial({ color: 0x5a564c }),
    ember: new T.MeshBasicMaterial({ color: 0xff8a3a, toneMapped: false })
  };
  for (let i = 0; i < 130; i++) {
    const mesh = new T.Mesh(particleGeo, particleMats.dust);
    mesh.visible = false; scene.add(mesh);
    FX.particles.push({ mesh, vel: new T.Vector3(), life: 0, maxLife: 1, grav: 9, size: 0.04, active: false, spinX: 0, spinY: 0 });
  }
  const decalMat = new T.MeshBasicMaterial({ map: TEX.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0.92 });
  const decalGeo = new T.PlaneGeometry(1, 1);
  for (let i = 0; i < 70; i++) {
    const mesh = new T.Mesh(decalGeo, decalMat);
    mesh.visible = false; mesh.renderOrder = 3; scene.add(mesh);
    FX.decals.push({ mesh, age: 0, active: false });
  }
  const shellGeo = new T.CylinderGeometry(0.0062, 0.0062, 0.028, 6);
  for (let i = 0; i < 22; i++) {
    const mesh = new T.Mesh(shellGeo, GM.brass);
    mesh.visible = false; scene.add(mesh);
    FX.shells.push({ mesh, vel: new T.Vector3(), ang: new T.Vector3(), life: 0, active: false, bounced: 0 });
  }
  const blastSpriteMat = new T.SpriteMaterial({ map: TEX.glow, color: 0xffbe78, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  const blastRingGeo = new T.RingGeometry(0.62, 0.86, 40);

  function spawnTracer(start, end, enemy, dur) {
    const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 0.2) return;
    let t = null;
    for (let i = 0; i < FX.tracers.length; i++) {
      const c = FX.tracers[(FX.tIdx + i) % FX.tracers.length];
      if (!c.active) { t = c; FX.tIdx = (FX.tIdx + i + 1) % FX.tracers.length; break; }
    }
    if (!t) { t = FX.tracers[FX.tIdx]; FX.tIdx = (FX.tIdx + 1) % FX.tracers.length; }
    t.start.copy(start); t.dir.set(dx / dist, dy / dist, dz / dist);
    t.dist = dist; t.age = 0; t.dur = dur || (enemy ? 0.15 : 0.065);
    t.width = enemy ? 0.024 : 0.013;
    t.mesh.material = enemy ? tracerMatEnemy : tracerMatPlayer;
    t.mesh.visible = true; t.active = true;
  }

  function emitParticles(pos, count, kind, opts) {
    opts = opts || {};
    const mat = particleMats[kind] || particleMats.dust;
    const spMin = opts.spMin === undefined ? 1.2 : opts.spMin;
    const spMax = opts.spMax === undefined ? 4.0 : opts.spMax;
    const life = opts.life === undefined ? 0.42 : opts.life;
    const size = opts.size === undefined ? 0.038 : opts.size;
    const grav = opts.grav === undefined ? 9.5 : opts.grav;
    const upBias = opts.upBias === undefined ? 0.5 : opts.upBias;
    for (let n = 0; n < count; n++) {
      const p = FX.particles[FX.pIdx];
      FX.pIdx = (FX.pIdx + 1) % FX.particles.length;
      p.mesh.material = mat;
      p.mesh.position.set(pos.x + rand(-0.04, 0.04), pos.y + rand(-0.04, 0.04), pos.z + rand(-0.04, 0.04));
      const a = rand(Math.PI * 2), sp = rand(spMin, spMax);
      p.vel.set(Math.cos(a) * sp * (1 - upBias * 0.3) + (opts.vx || 0), rand(0.2, 1.0) * sp * upBias * 1.6 + (opts.vy || 0), Math.sin(a) * sp * (1 - upBias * 0.3) + (opts.vz || 0));
      p.life = p.maxLife = life * rand(0.65, 1.25);
      p.grav = grav; p.size = size * rand(0.6, 1.5);
      p.spinX = rand(-9, 9); p.spinY = rand(-9, 9);
      p.mesh.rotation.set(rand(3), rand(3), rand(3));
      p.mesh.scale.setScalar(p.size);
      p.mesh.visible = true; p.active = true;
    }
  }

  function spawnImpact(point, nx, ny, nz, kind) {
    const metal = kind === 'metal' || (kind !== 'flesh' && Math.random() < 0.28 && point.y > 1.0);
    if (kind === 'flesh') {
      emitParticles(point, 6, 'blood', { spMin: 0.8, spMax: 2.8, life: 0.36, size: 0.036, grav: 11, upBias: 0.55 });
      spawnDecal(point, nx, ny, nz, rand(0.1, 0.16));
      Sound.impact('flesh');
    } else if (metal) {
      emitParticles(point, 7, 'spark', { spMin: 2.5, spMax: 6.5, life: 0.26, size: 0.022, grav: 8, upBias: 0.6, vx: nx * 1.5, vy: ny * 1.5, vz: nz * 1.5 });
      emitParticles(point, 3, 'dark', { spMin: 0.6, spMax: 1.8, life: 0.3, size: 0.03, grav: 5 });
      spawnDecal(point, nx, ny, nz, rand(0.09, 0.14));
      Sound.impact('metal');
    } else {
      emitParticles(point, 6, 'dust', { spMin: 0.8, spMax: 2.6, life: 0.5, size: 0.05, grav: 5, upBias: 0.5, vx: nx * 0.8, vy: ny * 0.8, vz: nz * 0.8 });
      emitParticles(point, 3, 'debris', { spMin: 1.5, spMax: 3.5, life: 0.42, size: 0.028, grav: 12, upBias: 0.5 });
      spawnDecal(point, nx, ny, nz, rand(0.09, 0.15));
      Sound.impact('concrete');
    }
  }

  function spawnDecal(point, nx, ny, nz, size) {
    const d = FX.decals[FX.dIdx];
    FX.dIdx = (FX.dIdx + 1) % FX.decals.length;
    d.mesh.position.set(point.x + nx * 0.022, point.y + ny * 0.022, point.z + nz * 0.022);
    _v1.set(point.x + nx, point.y + ny, point.z + nz);
    d.mesh.lookAt(_v1);
    d.mesh.rotateZ(rand(Math.PI * 2));
    d.mesh.scale.set(size, size, 1);
    d.mesh.visible = true; d.age = 0; d.active = true;
  }

  function spawnShell(pos, vel, right, forward) {
    const s = FX.shells[FX.sIdx];
    FX.sIdx = (FX.sIdx + 1) % FX.shells.length;
    s.mesh.position.copy(pos);
    s.vel.copy(vel).addScaledVector(right, rand(1.3, 2.3)).addScaledVector(AXIS_Y, rand(0.9, 1.7)).addScaledVector(forward, rand(-0.25, 0.35));
    s.ang.set(rand(-16, 16), rand(-8, 8), rand(-16, 16));
    s.life = 1.5; s.active = true; s.bounced = 0;
    s.mesh.visible = true;
    s.mesh.rotation.set(rand(3), rand(3), rand(3));
  }

  function spawnSmokeSprite(pos, scale, opacity, color, life) {
    const mat = new T.SpriteMaterial({ map: TEX.smoke, color: color || 0x8b857c, transparent: true, opacity: opacity || 0.4, depthWrite: false });
    const sp = new T.Sprite(mat);
    sp.position.copy(pos); sp.scale.set(scale, scale, 1); sp.material.rotation = rand(6);
    scene.add(sp);
    FX.transientSmoke.push({ sp, life: life || 1.2, maxLife: life || 1.2, grow: 2.2, rise: rand(0.5, 1.2) });
  }

  function spawnExplosion(pos) {
    const p = new T.Vector3(pos.x, Math.max(0.15, pos.y), pos.z);
    const sp = new T.Sprite(blastSpriteMat.clone());
    sp.position.copy(p).addScaledVector(AXIS_Y, 0.55);
    sp.scale.setScalar(1.5);
    scene.add(sp);
    const light = new T.PointLight(0xffa050, 900, 36, 2);
    light.position.copy(p).addScaledVector(AXIS_Y, 1.2);
    scene.add(light);
    const ringMat = new T.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    const ring = new T.Mesh(blastRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, 0.07, p.z);
    ring.scale.setScalar(1);
    scene.add(ring);
    FX.blasts.push({ sprite: sp, light, ring, ringMat, age: 0, dur: 0.5 });
    // 火花、碎片与烟尘
    emitParticles({ x: p.x, y: p.y + 0.2, z: p.z }, 26, 'spark', { spMin: 4, spMax: 12, life: 0.55, size: 0.035, grav: 10, upBias: 0.9 });
    emitParticles({ x: p.x, y: p.y + 0.15, z: p.z }, 16, 'ember', { spMin: 2, spMax: 7, life: 0.8, size: 0.028, grav: 3, upBias: 1.0 });
    emitParticles({ x: p.x, y: p.y + 0.2, z: p.z }, 14, 'debris', { spMin: 3, spMax: 8, life: 0.8, size: 0.045, grav: 13, upBias: 0.9 });
    for (let i = 0; i < 9; i++) {
      const a = rand(Math.PI * 2), r = rand(0.1, 1.6);
      spawnSmokeSprite({ x: p.x + Math.cos(a) * r, y: p.y + rand(0.3, 1.6), z: p.z + Math.sin(a) * r }, rand(1.2, 2.4), 0.5, 0x4f4a43, rand(1.1, 2.0));
    }
    // 地面焦痕
    const d = FX.decals[FX.dIdx]; FX.dIdx = (FX.dIdx + 1) % FX.decals.length;
    d.mesh.position.set(p.x, 0.03, p.z);
    d.mesh.rotation.set(-Math.PI / 2, 0, rand(6));
    d.mesh.scale.set(3.4, 3.4, 1);
    d.mesh.visible = true; d.age = 0; d.active = true;
    const dist = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    Sound.explosion(dist);
    if (!player.dead) player.shake = Math.max(player.shake, clamp(1 - dist / 34, 0.08, 1) * 1.3);
  }

  function updateFX(dt) {
    // 曳光弹
    for (let i = 0; i < FX.tracers.length; i++) {
      const t = FX.tracers[i];
      if (!t.active) continue;
      t.age += dt;
      const k = t.age / t.dur;
      if (k >= 1) { t.active = false; t.mesh.visible = false; continue; }
      const head = Math.min(t.dist, k * t.dist);
      const streak = Math.min(4.2, Math.max(0.8, t.dist * 0.45));
      const tail = Math.max(0, head - streak);
      const mid = (head + tail) / 2;
      t.mesh.position.copy(t.start).addScaledVector(t.dir, mid);
      t.mesh.quaternion.setFromUnitVectors(AXIS_Z, t.dir);
      t.mesh.scale.set(t.width, t.width, Math.max(0.02, head - tail));
    }
    // 枪口照明
    if (FX.muzzleLight) {
      FX.muzzleLight.intensity = damp(FX.muzzleLight.intensity, 0, 26, dt);
    }
    // 粒子
    for (let i = 0; i < FX.particles.length; i++) {
      const p = FX.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.mesh.visible = false; continue; }
      p.vel.y -= p.grav * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) { p.mesh.position.y = 0.03; p.vel.y *= -0.35; p.vel.x *= 0.6; p.vel.z *= 0.6; }
      p.mesh.rotation.x += p.spinX * dt; p.mesh.rotation.y += p.spinY * dt;
      const k = p.life / p.maxLife;
      p.mesh.scale.setScalar(p.size * (0.35 + k * 0.75));
    }
    // 弹壳
    for (let i = 0; i < FX.shells.length; i++) {
      const s = FX.shells[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; s.mesh.visible = false; continue; }
      s.vel.y -= 11 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.ang.x * dt; s.mesh.rotation.y += s.ang.y * dt; s.mesh.rotation.z += s.ang.z * dt;
      if (s.mesh.position.y < 0.025) {
        s.mesh.position.y = 0.025; s.vel.y *= -0.38; s.vel.x *= 0.55; s.vel.z *= 0.55;
        s.ang.multiplyScalar(0.5); s.bounced++;
        if (s.bounced === 1) Sound.impact('metal');
      }
    }
    // 弹孔
    for (let i = 0; i < FX.decals.length; i++) {
      const d = FX.decals[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age > 30) { d.active = false; d.mesh.visible = false; }
    }
    // 爆炸
    for (let i = FX.blasts.length - 1; i >= 0; i--) {
      const b = FX.blasts[i];
      b.age += dt;
      const k = b.age / b.dur;
      if (k >= 1) {
        scene.remove(b.sprite); scene.remove(b.light); scene.remove(b.ring);
        b.sprite.material.dispose(); b.ringMat.dispose();
        FX.blasts.splice(i, 1);
        continue;
      }
      b.sprite.scale.setScalar(1.6 + k * 10.5);
      b.sprite.material.opacity = Math.pow(1 - k, 1.6);
      b.light.intensity = 900 * Math.pow(1 - k, 2);
      b.ring.scale.setScalar(1 + k * 10);
      b.ringMat.opacity = (1 - k) * 0.75;
    }
    // 临时烟尘
    for (let i = FX.transientSmoke.length - 1; i >= 0; i--) {
      const s = FX.transientSmoke[i];
      s.life -= dt;
      if (s.life <= 0) { scene.remove(s.sp); s.sp.material.dispose(); FX.transientSmoke.splice(i, 1); continue; }
      const k = 1 - s.life / s.maxLife;
      s.sp.position.y += s.rise * dt;
      const sc = 1.4 + k * s.grow * 2.2;
      s.sp.scale.set(sc, sc, 1);
      s.sp.material.opacity = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.42;
      s.sp.material.rotation += dt * 0.25;
    }
  }

  /* ---------- 手雷 ---------- */
  const grenades = [];
  const grenadeGeo = new T.SphereGeometry(0.058, 12, 10);
  const grenadeMat = new T.MeshStandardMaterial({ color: 0x3b4734, metalness: 0.45, roughness: 0.55 });
  const grenadeBandMat = new T.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.7, roughness: 0.4 });
  const grenadeLedMat = new T.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false });
  const smokeGrenadeMat = new T.MeshStandardMaterial({ color: 0x8d959c, metalness: 0.42, roughness: 0.52 });
  const smokeLedMat = new T.MeshBasicMaterial({ color: 0x55c8ff, toneMapped: false });

  function spawnGrenade(pos, vel, opts) {
    const g = new T.Group();
    const body = new T.Mesh(grenadeGeo, opts && opts.smoke ? smokeGrenadeMat : grenadeMat); body.scale.set(0.95, 1.2, 0.95); body.castShadow = true; g.add(body);
    const band = new T.Mesh(new T.TorusGeometry(0.056, 0.008, 6, 16), grenadeBandMat); band.rotation.x = Math.PI / 2; band.scale.set(1, 1, 1.15); g.add(band);
    const cap = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.035, 8), GM.steelDark); cap.position.y = 0.078; g.add(cap);
    const led = new T.Mesh(new T.SphereGeometry(0.012, 6, 5), opts && opts.smoke ? smokeLedMat : grenadeLedMat); led.position.set(0, 0.058, 0.065); g.add(led);
    g.position.copy(pos);
    scene.add(g);
    const gr = {
      group: g, vel: vel.clone(), fuse: opts.fuse || 2.4, radius: opts.radius || 7, damage: opts.damage || 220,
      owner: opts.owner || 'player', warned: false, spin: rand(-6, 6), age: 0, smoke: !!(opts && opts.smoke)
    };
    grenades.push(gr);
    return gr;
  }

  // 烟雾弹：释放持续 12 秒的烟雾区（遮挡敌人视线、降低其命中率）
  function releaseSmokeCloud(p) {
    if (typeof raid !== 'undefined') raid.smokeZones.push({ x: p.x, z: p.z, r: 4.8, t: 12 });
    for (let i = 0; i < 26; i++) {
      spawnSmokeSprite(new T.Vector3(p.x + rand(-2.2, 2.2), 0.4 + rand(0, 2.6), p.z + rand(-2.2, 2.2)), rand(1.6, 3.2), 0.5, 0xdfe3e6, rand(2.4, 4.2));
    }
    Sound.explosion(6);
  }
  function inSmoke(x, z) {
    if (typeof raid === 'undefined' || !raid.smokeZones) return false;
    for (const s of raid.smokeZones) if (s.t > 0 && Math.hypot(x - s.x, z - s.z) < s.r) return true;
    return false;
  }

  function explodeGrenade(gr) {
    const p = gr.group.position.clone();
    p.y = Math.max(0.25, p.y);
    scene.remove(gr.group);
    if (gr.smoke) { releaseSmokeCloud(p); return; }
    spawnExplosion(p);
    if (gr.owner === 'player') {
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.dead) continue;
        _v1.set(e.pos.x, 1.0, e.pos.z);
        const d = _v1.distanceTo(p);
        if (d < gr.radius) {
          const dmg = gr.damage * (1 - (d / gr.radius) * 0.72);
          _v2.subVectors(_v1, p);
          _v2.y = 0; _v2.normalize();
          hurtEnemy(e, dmg, 'body', _v1, _v2.x, _v2.z, '破片手雷');
        }
      }
      const pd = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      if (pd < gr.radius * 0.62) damagePlayer(38 * (1 - pd / (gr.radius * 0.62)), p, true);
    } else {
      const pd = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      if (pd < gr.radius) {
        const dmg = gr.damage * (1 - (pd / gr.radius) * 0.78);
        damagePlayer(dmg, p, true);
      }
    }
  }

  function updateGrenades(dt) {
    for (let i = grenades.length - 1; i >= 0; i--) {
      const gr = grenades[i];
      gr.age += dt;
      gr.fuse -= dt;
      gr.vel.y -= 12.5 * dt;
      // 分步移动避免穿墙
      const steps = 2;
      for (let s = 0; s < steps; s++) {
        gr.group.position.addScaledVector(gr.vel, dt / steps);
        const gsup = supportAt(gr.group.position.x, gr.group.position.z, gr.group.position.y - 0.02);
        const gfloor = (isFinite(gsup) ? Math.max(0, gsup) : 0) + 0.07;
        if (gr.group.position.y < gfloor) {
          gr.group.position.y = gfloor;
          if (gr.vel.y < -0.8) { gr.vel.y *= -0.38; gr.vel.x *= 0.62; gr.vel.z *= 0.62; if (Math.abs(gr.vel.y) > 1.2) Sound.impact('metal'); }
          else { gr.vel.y = 0; gr.vel.x *= 0.86; gr.vel.z *= 0.86; }
        }
        const beforeX = gr.group.position.x, beforeZ = gr.group.position.z;
        if (circleBlocked(gr.group.position.x, gr.group.position.z, 0.14)) {
          gr.group.position.x = beforeX; gr.group.position.z = beforeZ;
          gr.vel.x *= -0.36; gr.vel.z *= -0.36;
        }
        gr.group.position.x = clamp(gr.group.position.x, WORLD_BOUNDS.minX - 0.6, WORLD_BOUNDS.maxX + 0.6);
        gr.group.position.z = clamp(gr.group.position.z, WORLD_BOUNDS.minZ - 0.6, WORLD_BOUNDS.maxZ + 0.6);
      }
      gr.group.rotation.x += gr.spin * dt; gr.group.rotation.z += gr.spin * 0.6 * dt;
      // 警告闪烁
      const blink = gr.fuse < 1.0 ? (Math.sin(gr.age * 30) > 0 ? 1 : 0.15) : 1;
      gr.group.children[3].scale.setScalar(0.7 + blink * 0.6);
      if (gr.owner === 'player' && gr.fuse < 1.5 && !gr.warned) {
        gr.warned = true;
        for (const e of enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.pos.x - gr.group.position.x, e.pos.z - gr.group.position.z);
          if (d < 6.2) { e.dodgeT = 0.55; e.dodgeX = gr.group.position.x; e.dodgeZ = gr.group.position.z; }
        }
      }
      if (gr.fuse <= 0) {
        explodeGrenade(gr);
        grenades.splice(i, 1);
      }
    }
  }

  /* =========================================================
     11 · 敌人：干员 AI、波次与战斗
     ========================================================= */
  const enemies = [];
  const hitList = [];
  const enemyTagsRoot = $('enemy-tags');

  const ENEMY_TYPES = {
    rifleman: {
      name: '敌方步枪手', short: '步枪手', hp: 120, speed: 3.7, range: [7, 26], dmg: 9, burst: [4, 5], burstGap: 0.12, cooldown: [0.95, 1.6],
      accuracy: 0.6, magBursts: 4, reloadTime: 1.9, sight: 0.64, grenade: 0.5,
      sound: { vol: 0.52, freq: 1050, low: 340, dur: 0.14, thump: 140, thumpEnd: 44 },
      look: { uniform: 'dark', carrier: GM.fdeDark, carrier2: GM.polymer2, helmet: GM.polymer2, accent: 0xd0392c, goggles: GM.lensAmber, gloves: GM.glove, weapon: 'rifle', bulk: 0, backpack: true, armband: true }
    },
    heavy: {
      name: '敌方重装干员', short: '重装干员', hp: 215, speed: 2.8, range: [6, 22], dmg: 12, burst: [6, 7], burstGap: 0.105, cooldown: [1.25, 1.9],
      accuracy: 0.5, magBursts: 5, reloadTime: 2.7, sight: 0.76, grenade: 0.45,
      sound: { vol: 0.58, freq: 900, low: 300, dur: 0.15, thump: 126, thumpEnd: 40 },
      look: { uniform: 'dark', carrier: GM.fdeDark, carrier2: GM.polymer, helmet: GM.polymer, accent: 0xd0392c, goggles: GM.lensAmber, gloves: GM.glove, weapon: 'lmg', bulk: 1, visor: true, backpack: false, armband: true, scale: 1.1 }
    },
    marksman: {
      name: '敌方精确射手', short: '精确射手', hp: 105, speed: 3.3, range: [17, 40], dmg: 21, burst: [1, 1], burstGap: 0, cooldown: [1.5, 2.3],
      accuracy: 0.66, magBursts: 4, reloadTime: 2.3, sight: 0.98, grenade: 0,
      sound: { vol: 0.8, freq: 720, low: 220, dur: 0.24, thump: 100, thumpEnd: 32, echo: true },
      look: { uniform: 'tan', carrier: GM.olive, carrier2: GM.polymer2, helmet: GM.fdeDark, accent: 0xd0392c, goggles: GM.lensAmber, gloves: GM.gloveTan, glovePad: GM.glovePad, weapon: 'sniper', bulk: 0, backpack: false, armband: true }
    },
    // 其他玩家（AI 干员）：高威胁、会游走；击败后掉落战利品箱
    pmc: {
      name: '敌方干员', short: '敌方干员', hp: 165, speed: 3.9, range: [6, 32], dmg: 12, burst: [4, 6], burstGap: 0.11, cooldown: [0.85, 1.45],
      accuracy: 0.68, magBursts: 5, reloadTime: 2.1, sight: 0.9, grenade: 0.6,
      sound: { vol: 0.62, freq: 980, low: 320, dur: 0.16, thump: 132, thumpEnd: 42 },
      look: { uniform: 'tan', carrier: GM.truck, carrier2: GM.polymer2, helmet: GM.polymer, accent: 0x6c8cff, goggles: GM.lensBlue, gloves: GM.glove, weapon: 'rifle', bulk: 0, backpack: true, armband: false, headgear: 'cap', capMat: GM.polymer2, beard: true, scarf: 0x3c4a5a }
    },
    pmcHeavy: {
      name: '敌方重装干员', short: '敌方干员', hp: 210, speed: 2.9, range: [6, 26], dmg: 13, burst: [5, 6], burstGap: 0.105, cooldown: [1.1, 1.7],
      accuracy: 0.6, magBursts: 5, reloadTime: 2.6, sight: 0.82, grenade: 0.55,
      sound: { vol: 0.66, freq: 860, low: 290, dur: 0.17, thump: 120, thumpEnd: 38 },
      look: { uniform: 'dark', carrier: GM.fdeDark, carrier2: GM.polymer, helmet: GM.polymer, accent: 0x6c8cff, goggles: GM.lensAmber, gloves: GM.glove, weapon: 'lmg', bulk: 1, visor: true, backpack: false, armband: false, headgear: 'helmet', nvg: true, scarf: 0x4a4038 }
    }
  };

  function spawnEnemy(typeKey, x, z, opts) {
    const cfg = ENEMY_TYPES[typeKey] || ENEMY_TYPES.rifleman;
    const O = opts || {};
    const rig = createSoldier(Object.assign({}, cfg.look));
    rig.root.position.set(x, 0, z);
    const dx0 = player.pos.x - x, dz0 = player.pos.z - z;
    let yaw = Math.atan2(dx0, dz0);
    rig.root.rotation.y = yaw;
    scene.add(rig.root);
    const e = {
      rig, type: typeKey, cfg, name: cfg.name, hp: cfg.hp, maxHp: cfg.hp, speed: cfg.speed, radius: 0.42, yaw,
      pos: rig.root.position, vel: new T.Vector3(), airY: 0, vy: 0,
      dead: false, deadT: 0, lastHitT: -99, hitFlash: 0,
      shootCd: rand(0.9, 1.9), burstLeft: 0, burstTimer: 0, burstsFired: 0, reloadT: 0, aimWindup: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1, strafeTimer: rand(0.8, 2.2), stanceT: rand(2.2, 4.2), combatStance: 'idle',
      grenadeCd: cfg.grenade > 0 ? rand(4.5, 9) : 9999, throwing: false,
      dodgeT: 0, dodgeX: 0, dodgeZ: 0, jumpCd: rand(2.5, 6),
      tagEl: null, tagBar: null, spawnT: 0, stuckT: 0, lastX: x, lastZ: z,
      // 潜行 / 巡逻状态
      alerted: !!O.alerted, aware: 0, stunT: 0, homeX: x, homeZ: z, patrolX: x, patrolZ: z, patrolT: rand(1.2, 4.0), patrolWait: rand(0.8, 2.6), burnT: 0
    };
    // 头顶标签
    const tag = document.createElement('div');
    tag.className = 'enemy-tag ' + typeKey;
    tag.innerHTML = '<span class="et-name">' + cfg.name + '</span><div class="et-bar"><i></i></div>';
    enemyTagsRoot.appendChild(tag);
    e.tagEl = tag; e.tagBar = tag.querySelector('.et-bar i');
    rig.hitMeshes.forEach((m) => { m.userData.enemy = e; });
    hitList.push(rig.hitMeshes[0], rig.hitMeshes[1], rig.hitMeshes[2]);
    enemies.push(e);
    emitParticles({ x, y: 0.6, z }, 8, 'dust', { spMin: 0.6, spMax: 2.0, life: 0.6, size: 0.07, grav: 2.5 });
    return e;
  }

  // 声音惊动附近敌人
  function makingNoise(x, z, radius) {
    for (const e of enemies) {
      if (e.dead || e.alerted) continue;
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (d < radius) {
        e.alerted = true;
        e.aware = 1;
        // 惊动附近同伴
        for (const o of enemies) {
          if (o.dead || o.alerted || o === e) continue;
          if (Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 14) { o.alerted = true; o.aware = 1; }
        }
      }
    }
  }

  function removeEnemy(e) {
    const idx = enemies.indexOf(e);
    if (idx >= 0) enemies.splice(idx, 1);
    for (let i = hitList.length - 1; i >= 0; i--) {
      if (hitList[i].userData.enemy === e) hitList.splice(i, 1);
    }
    if (e.tagEl && e.tagEl.parentNode) e.tagEl.parentNode.removeChild(e.tagEl);
    scene.remove(e.rig.root);
    // 释放该敌人独占的几何体，避免多波次战斗后显存持续增长
    e.rig.root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    if (e.rig.flash && e.rig.flash.material) e.rig.flash.material.dispose();
    if (e.rig.accentMat) e.rig.accentMat.dispose();
  }

  function clearEnemies() {
    for (let i = enemies.length - 1; i >= 0; i--) removeEnemy(enemies[i]);
    for (let i = grenades.length - 1; i >= 0; i--) { scene.remove(grenades[i].group); grenades.splice(i, 1); }
  }

  function enemyFire(e, dist) {
    const cfg = e.cfg, rig = e.rig;
    rig.root.updateMatrixWorld(true);
    rig.muzzle.getWorldPosition(_v1);
    const eyeY = player.eyeY;
    // 命中判定
    let chance = cfg.accuracy * clamp(1.26 - dist / 60, 0.35, 1);
    if (player.sprinting) chance *= 0.5;
    else if (player.moveSpeed > 1.5) chance *= 0.78;
    if (player.crouching || player.prone) chance *= 0.82;
    if (player.airborne) chance *= 0.6;
    if (inSmoke(player.pos.x, player.pos.z)) chance *= 0.35;
    if (e.type === 'marksman') chance *= player.moveSpeed < 0.8 ? 1.15 : 0.65;
    chance = clamp(chance, 0.05, 0.82);
    let hit = Math.random() < chance;
    e.lastShotT = clockTime;
    const target = _v2.set(player.pos.x, eyeY - 0.12, player.pos.z);
    // 视觉落点
    let endX = target.x, endY = target.y, endZ = target.z;
    if (hit) {
      _v3.set(-_fwd.x, -_fwd.y, -_fwd.z);
      endX += _v3.x * rand(0.5, 1.2) + rand(-0.25, 0.25);
      endY += rand(-0.35, 0.15);
      endZ += _v3.z * rand(0.5, 1.2) + rand(-0.25, 0.25);
    } else {
      endX += rand(-1.6, 1.6); endY += rand(-1.0, 1.2); endZ += rand(-1.6, 1.6);
    }
    const end = _v4.set(endX, endY, endZ);
    // 若视觉落点被掩体挡住，则停在掩体处
    const sdx = end.x - _v1.x, sdy = end.y - _v1.y, sdz = end.z - _v1.z;
    const slen = Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz) || 1;
    const wh = worldRaycast(_v1.x, _v1.y, _v1.z, sdx / slen, sdy / slen, sdz / slen, slen);
    if (wh) {
      end.set(_v1.x + sdx / slen * wh.t, _v1.y + sdy / slen * wh.t, _v1.z + sdz / slen * wh.t);
      spawnImpact(end, wh.nx, wh.ny, wh.nz);
      if (hit) { const d = Math.hypot(end.x - player.pos.x, end.z - player.pos.z); if (d < 1.2) hit = false; }
    }
    spawnTracer(_v1, end, true, e.type === 'marksman' ? 0.22 : 0.15);
    rig.fire();
    Sound.enemyShot(cfg.sound, dist);
    // 枪声会惊动附近的其他守卫
    makingNoise(e.pos.x, e.pos.z, 24);
    if (hit) {
      const part = Math.random() < 0.18 ? 'head' : 'body';
      damagePlayer(cfg.dmg * rand(0.88, 1.18), e.pos, false, part);
    }
  }

  function updateEnemy(e, dt, time) {
    const rig = e.rig, cfg = e.cfg;
    if (e.dead) {
      e.deadT += dt;
      rig.update(dt);
      if (e.deadT > 6.0) removeEnemy(e);
      return;
    }
    // 燃烧区持续伤害
    if (e.burnT > 0) {
      e.burnT -= dt;
      e.hp -= 24 * dt;
      if (Math.random() < dt * 10) spawnSmokeSprite(new T.Vector3(e.pos.x + rand(-0.3, 0.3), 0.5 + rand(0, 0.9), e.pos.z + rand(-0.3, 0.3)), rand(0.4, 0.8), 0.5, 0xff7a2a, 0.4);
      if (e.hp <= 0) { e.hp = 1; hurtEnemy(e, 2, 'body', null, 0, 0, '复合燃烧弹', null); return; }
    }
    // 被声波震慑
    if (e.stunT > 0) {
      e.stunT -= dt;
      rig.setStance('crouch');
      rig.setAiming(false);
      rig.update(dt);
      return;
    }
    // 未警觉：巡逻 + 目视侦测（潜行核心）
    if (!e.alerted) {
      const pdx = player.pos.x - e.pos.x, pdz = player.pos.z - e.pos.z;
      const pd = Math.hypot(pdx, pdz) || 0.001;
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
      const facing = (pdx * fx + pdz * fz) / pd;
      let sightR = e.type === 'marksman' ? 34 : (e.type === 'pmc' || e.type === 'pmcHeavy') ? 30 : 24;
      if (player.crouching) sightR *= 0.62;
      if (player.prone) sightR *= 0.45;
      if (player.sprinting) sightR *= 1.15;
      if (!player.dead && pd < sightR && (facing > 0.15 || pd < 3.2)) {
        const eyeY2 = 1.48 * (cfg.look.scale || 1) + e.pos.y;
        if (!inSmoke(player.pos.x, player.pos.z) && hasLOS(_v1.set(e.pos.x, eyeY2, e.pos.z), _v2.set(player.pos.x, player.eyeY - 0.12, player.pos.z))) {
          const rate = pd < 6 ? 3.0 : pd < 14 ? 1.7 : 1.0;
          e.aware += dt * rate * (player.crouching ? 0.7 : player.prone ? 0.55 : 1) * (player.sprinting ? 1.4 : 1);
          if (e.aware >= 1) {
            e.alerted = true; e.aware = 1;
            addSystemFeed(cfg.name + ' 发现了你的行踪！');
            for (const o of enemies) {
              if (o.dead || o.alerted || o === e) continue;
              if (Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 17) { o.alerted = true; o.aware = 1; }
            }
          }
        } else e.aware = Math.max(0, e.aware - dt * 0.5);
      } else {
        e.aware = Math.max(0, e.aware - dt * 0.6);
      }
      // 巡逻走动
      const hs = (e.type === 'pmc' || e.type === 'pmcHeavy') ? 12 : 6.5;
      const r = cfg.speed * 0.42;
      e.patrolT -= dt;
      if (e.patrolT <= 0) {
        e.patrolWait -= dt;
        if (e.patrolWait <= 0) {
          const ang = rand(Math.PI * 2), rr = rand(1.5, hs);
          e.patrolX = clamp(e.homeX + Math.cos(ang) * rr, WORLD_BOUNDS.minX + 1.5, WORLD_BOUNDS.maxX - 1.5);
          e.patrolZ = clamp(e.homeZ + Math.sin(ang) * rr, WORLD_BOUNDS.minZ + 1.5, WORLD_BOUNDS.maxZ - 1.5);
          e.patrolWait = rand(1.4, 3.8);
        }
      }
      const tx = e.patrolX - e.pos.x, tz = e.patrolZ - e.pos.z;
      const td = Math.hypot(tx, tz);
      if (td > 0.5) {
        e.vel.x = damp(e.vel.x, tx / td * r, 6, dt);
        e.vel.z = damp(e.vel.z, tz / td * r, 6, dt);
        _v3.set(e.pos.x + e.vel.x * dt, 0, e.pos.z + e.vel.z * dt);
        collideCircle(_v3, e.radius);
        e.pos.x = _v3.x; e.pos.z = _v3.z;
        const spd = Math.hypot(e.vel.x, e.vel.z);
        if (spd > 0.3) e.yaw = angleLerp(e.yaw, Math.atan2(e.vel.x, e.vel.z), 1 - Math.exp(-5 * dt));
        rig.root.rotation.y = e.yaw;
        rig.setStance(spd > 0.5 ? 'run' : 'idle');
        rig.setAiming(false);
      } else {
        e.vel.x = damp(e.vel.x, 0, 8, dt); e.vel.z = damp(e.vel.z, 0, 8, dt);
        rig.setStance('idle');
        rig.setAiming(false);
        if (Math.random() < dt * 0.5) e.yaw += rand(-0.45, 0.45);
        rig.root.rotation.y = e.yaw;
      }
      rig.update(dt);
      return;
    }
    const px = player.pos.x, pz = player.pos.z;
    const dx = px - e.pos.x, dz = pz - e.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const dirX = dx / dist, dirZ = dz / dist;
    const eyeX = e.pos.x, eyeY = 1.48 * (cfg.look.scale || 1) + e.pos.y, eyeZ = e.pos.z;
    const los = !player.dead && hasLOS(_v1.set(eyeX, eyeY, eyeZ), _v2.set(px, player.eyeY - 0.15, pz));
    e.shootCd -= dt; e.grenadeCd -= dt; e.strafeTimer -= dt; e.stanceT -= dt; e.reloadT -= dt; e.aimWindup -= dt; e.jumpCd -= dt;
    if (e.dodgeT > 0) e.dodgeT -= dt;

    let moveX = 0, moveZ = 0, speed = 0, moving = false;
    const [minR, maxR] = cfg.range;
    let wantAim = los && dist < 46;
    let stanceOverride = null;

    // 1) 躲避手雷：奔跑跳跃
    if (e.dodgeT > 0) {
      const awayX = e.pos.x - e.dodgeX, awayZ = e.pos.z - e.dodgeZ;
      const al = Math.hypot(awayX, awayZ) || 1;
      moveX = awayX / al; moveZ = awayZ / al; speed = 4.9; moving = true;
      if (e.pos.y <= 0.01 && e.jumpCd <= 0) { e.vy = 4.9; e.jumpCd = 1.6; }
    } else if (rig.throwT >= 0) {
      // 正在投掷手雷：原地站定
      speed = 0;
      if (rig.justReleased) {
        rig.justReleased = false;
        // 预判玩家位置并抛出
        const start = _v1.set(e.pos.x, 1.7, e.pos.z);
        const lead = 0.9;
        const tx = player.pos.x + player.vel.x * lead, tz = player.pos.z + player.vel.z * lead;
        let tdx = tx - start.x, tdz = tz - start.z;
        const td = Math.hypot(tdx, tdz) || 1;
        const clampD = Math.min(td, 26);
        tdx = tdx / td * clampD; tdz = tdz / td * clampD;
        const tof = 1.45;
        const gx = start.x + dirX * 0.5 + tdx * 0.92, gz = start.z + dirZ * 0.5 + tdz * 0.92;
        const vel = new T.Vector3((gx - start.x) / tof, (0.25 - start.y + 0.5 * 12.5 * tof * tof) / tof, (gz - start.z) / tof);
        spawnGrenade(new T.Vector3(start.x + dirX * 0.4, start.y, start.z + dirZ * 0.4), vel, { fuse: 1.95, radius: 6.2, damage: 36, owner: 'enemy' });
        soundGrenadeWarn();
      }
    } else if (!los) {
      // 没有视线：向玩家推进
      moveX = dirX; moveZ = dirZ; speed = cfg.speed; moving = true;
    } else if (dist > maxR) {
      // 距离过远：推进
      const st = Math.sin(time * 0.7 + e.spawnT) * 0.35;
      moveX = dirX - dirZ * st; moveZ = dirZ + dirX * st; speed = cfg.speed * 0.9; moving = true;
    } else if (dist < minR * 0.72) {
      // 距离过近：后撤
      moveX = -dirX; moveZ = -dirZ; speed = cfg.speed * 0.55; moving = true;
    } else {
      // 交战距离：横向移动寻找射击窗口
      const strafeSpeed = e.type === 'marksman' ? 0 : e.type === 'heavy' ? 0.9 : 1.55;
      if (e.strafeTimer <= 0) { e.strafeDir *= -1; e.strafeTimer = rand(1.1, 2.6); }
      moveX = -dirZ * e.strafeDir + dirX * 0.15; moveZ = dirX * e.strafeDir + dirZ * 0.15;
      const ml = Math.hypot(moveX, moveZ) || 1; moveX /= ml; moveZ /= ml;
      speed = strafeSpeed; moving = strafeSpeed > 0.1;
      // 偶尔跳跃换位（奔跑跳跃）
      if (e.type === 'rifleman' && e.jumpCd <= 0 && e.reloadT <= 0 && e.pos.y <= 0.01 && dist < 20) {
        e.vy = 4.6; e.jumpCd = rand(5, 10);
        e.dodgeT = 0; // not dodge, just a hop while running
        e.hopT = 0.7; e.hopDirX = moveX; e.hopDirZ = moveZ;
      }
    }
    if (e.hopT > 0) {
      e.hopT -= dt; moving = true; speed = Math.max(speed, 3.6);
      moveX = e.hopDirX; moveZ = e.hopDirZ;
    }

    // 所选姿态
    if (e.type === 'marksman') {
      if (e.stanceT <= 0) {
        e.combatStance = e.combatStance === 'prone' ? 'kneel' : 'prone';
        e.stanceT = rand(3.4, 5.2);
        if (dist < 14) e.combatStance = 'kneel';
      }
      stanceOverride = e.combatStance;
    } else if (e.reloadT > 0) {
      stanceOverride = 'crouch';
    } else {
      if (e.stanceT <= 0) {
        e.combatStance = e.combatStance === 'idle' ? (e.type === 'heavy' ? 'kneel' : 'crouch') : 'idle';
        e.stanceT = rand(2.4, 4.4);
      }
      // 只有站定时才做姿态变化，移动时自动奔跑
      if (!moving) stanceOverride = e.combatStance;
    }

    // 移动积分
    if (moving) {
      e.vel.x = damp(e.vel.x, moveX * speed, 7, dt);
      e.vel.z = damp(e.vel.z, moveZ * speed, 7, dt);
    } else {
      e.vel.x = damp(e.vel.x, 0, 9, dt);
      e.vel.z = damp(e.vel.z, 0, 9, dt);
    }
    const nx = e.pos.x + e.vel.x * dt, nz = e.pos.z + e.vel.z * dt;
    _v3.set(nx, e.pos.y, nz);
    const oldX = _v3.x, oldZ = _v3.z;
    collideCircle(_v3, e.radius);
    // 如果被墙挡住，尝试沿切线绕行
    if (Math.abs(_v3.x - oldX) + Math.abs(_v3.z - oldZ) > 0.02 && moving) {
      e.stuckT += dt; e.strafeTimer = Math.min(e.strafeTimer, 0.25);
    } else e.stuckT = Math.max(0, e.stuckT - dt);
    e.pos.x = _v3.x; e.pos.z = _v3.z;

    // 与其它敌人保持距离
    for (let i = 0; i < enemies.length; i++) {
      const o = enemies[i];
      if (o === e || o.dead) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z;
      const od = Math.hypot(ox, oz);
      if (od > 0.001 && od < 0.95) {
        const push = (0.95 - od) * 0.5;
        e.pos.x += ox / od * push; e.pos.z += oz / od * push;
        o.pos.x -= ox / od * push; o.pos.z -= oz / od * push;
      }
    }
    collideCircle(e.pos, e.radius);

    // 跳跃 / 重力
    if (e.vy !== 0 || e.pos.y > 0) {
      e.vy -= 14 * dt;
      e.pos.y += e.vy * dt;
      if (e.pos.y <= 0) { e.pos.y = 0; e.vy = 0; if (e.hopT > 0) e.hopT = 0; }
    }

    // 朝向
    let targetYaw;
    if (moving && !los) targetYaw = Math.atan2(e.vel.x, e.vel.z);
    else if (moving && rig.throwT >= 0) targetYaw = Math.atan2(dirX, dirZ);
    else targetYaw = Math.atan2(dirX, dirZ);
    e.yaw = angleLerp(e.yaw, targetYaw, 1 - Math.exp(-9 * dt));
    rig.root.rotation.y = e.yaw;

    // 姿态与瞄准
    const airborne = e.pos.y > 0.06;
    if (rig.throwT >= 0) {
      // 投掷中由 rig 自己处理姿态
      rig.aiming = false;
    } else if (airborne) {
      rig.setStance('jump'); rig.setAiming(false);
    } else if (moving && Math.hypot(e.vel.x, e.vel.z) > 0.7) {
      rig.setStance('run'); rig.setAiming(wantAim && dist < maxR && e.shootCd <= 0.6);
    } else {
      rig.setStance(stanceOverride || 'idle');
      rig.setAiming(wantAim);
    }
    e.aimT = rig.aiming ? 1 : 0;

    // 开火逻辑
    if (rig.throwT < 0 && los && e.reloadT <= 0 && wantAim && !player.dead) {
      if (e.burstLeft > 0) {
        e.burstTimer -= dt;
        if (e.burstTimer <= 0) {
          enemyFire(e, dist);
          e.burstLeft--;
          e.burstTimer = cfg.burstGap * rand(0.85, 1.25);
          if (e.burstLeft <= 0) {
            e.burstsFired++;
            e.shootCd = rand(cfg.cooldown[0], cfg.cooldown[1]);
            if (e.burstsFired >= cfg.magBursts) {
              e.burstsFired = 0; e.reloadT = cfg.reloadTime; e.shootCd = Math.max(e.shootCd, cfg.reloadTime + 0.35);
              Sound.reload(cfg.reloadTime);
            }
          }
        }
      } else if (e.shootCd <= 0) {
        // 起手瞄准
        if (e.aimWindup <= 0) e.aimWindup = cfg.burst[0] > 1 ? 0.38 : 0.6;
        if (e.aimWindup <= 0.001) {
          e.burstLeft = randi(cfg.burst[0], cfg.burst[1]);
          e.burstTimer = 0.02;
        }
      }
      // 手雷
      if (e.grenadeCd <= 0 && dist > 7 && dist < 30 && e.burstLeft === 0) {
        e.grenadeCd = rand(10, 17);
        e.burstLeft = 0;
        rig.throwGrenade();
        Sound.dry();
      }
    }

    rig.update(dt);
  }

  function hurtEnemy(e, dmg, part, hitPoint, dirX, dirZ, weaponName, killer) {
    if (e.dead) return false;
    e.hp -= dmg;
    e.lastHitT = clockTime;
    e.hitFlash = 1;
    // 受击立即警觉并呼喊附近同伴
    if (!e.alerted) {
      e.alerted = true; e.aware = 1;
      for (const o of enemies) {
        if (o.dead || o.alerted || o === e) continue;
        if (Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 11) { o.alerted = true; o.aware = 1; }
      }
    }
    const head = part === 'head';
    if (hitPoint) spawnImpact(hitPoint, -_fwd.x, 0.2, -_fwd.z, 'flesh');
    if (e.hp <= 0) {
      e.dead = true; e.deadT = 0; e.hp = 0;
      const dot = dirX * Math.sin(e.yaw) + dirZ * Math.cos(e.yaw);
      e.rig.die(dot > 0 ? 1 : -1);
      if (e.tagEl) e.tagEl.style.opacity = '0';
      // 从命中列表移除
      for (let i = hitList.length - 1; i >= 0; i--) if (hitList[i].userData.enemy === e) hitList.splice(i, 1);
      // 敌方干员掉落战利品箱
      if ((e.type === 'pmc' || e.type === 'pmcHeavy') && typeof spawnLootContainer === 'function') {
        spawnLootContainer('pmcDrop', e.pos.x + rand(-0.6, 0.6), e.pos.z + rand(-0.6, 0.6));
      }
      onEnemyKilled(e, weaponName, head, killer || null);
      return true;
    }
    return false;
  }

  /* ---------- 波次与敌人生成 ---------- */
  function chooseSpawnPoint() {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const cands = [];
    for (let i = 0; i < SPAWN_POINTS.length; i++) {
      const sp = SPAWN_POINTS[i];
      const dx = sp[0] - player.pos.x, dz = sp[1] - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 17) continue;
      if (circleBlocked(sp[0], sp[1], 0.6)) continue;
      let occupied = false;
      for (const e of enemies) { if (Math.hypot(e.pos.x - sp[0], e.pos.z - sp[1]) < 2.0) { occupied = true; break; } }
      if (occupied) continue;
      const dot = (dx * fx + dz * fz) / (d || 1);
      let weight = 1;
      if (dot > 0.55) weight = 0.12;       // 不在玩家正前方刷出
      else if (dot < -0.2) weight = 1.6;   // 优先从侧后方进入
      if (d > 34) weight *= 0.6;
      cands.push({ sp, weight });
    }
    if (!cands.length) {
      let best = SPAWN_POINTS[0], bd = -1;
      for (const sp of SPAWN_POINTS) {
        const d = Math.hypot(sp[0] - player.pos.x, sp[1] - player.pos.z);
        if (d > bd && !circleBlocked(sp[0], sp[1], 0.6)) { bd = d; best = sp; }
      }
      return best;
    }
    let total = 0; for (const c of cands) total += c.weight;
    let r = Math.random() * total;
    for (const c of cands) { r -= c.weight; if (r <= 0) return c.sp; }
    return cands[0].sp;
  }

  function enemyTypeForWave(wave, index) {
    if (wave >= 4 && index % 5 === 3) return 'heavy';
    if (wave >= 3 && index % 4 === 1) return 'heavy';
    if (wave >= 2 && index % 3 === 2) return 'marksman';
    return 'rifleman';
  }

  /* =========================================================
     11.5 · 队友小队（AI 跟随 + 自动索敌射击）
     ========================================================= */
  const allies = [];
  const squadRoot = $('squad-list');

  function clearAllies() {
    for (let i = allies.length - 1; i >= 0; i--) {
      const a = allies[i];
      scene.remove(a.rig.root);
      a.rig.root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
      if (a.rig.flash && a.rig.flash.material) a.rig.flash.material.dispose();
      if (a.rig.accentMat) a.rig.accentMat.dispose();
    }
    allies.length = 0;
  }

  function allyOpIds() {
    const size = game.phase === 'playing' ? (game.squadSize || 15) : ((typeof DEPLOY !== 'undefined' && DEPLOY.squad) || 15);
    const n = Math.max(0, size - 1);
    const others = OP_ORDER.filter((id) => id !== game.operator);
    const out = [];
    for (let i = 0; i < n; i++) out.push(others[i % others.length]);
    return out;
  }

  function spawnAllies() {
    clearAllies();
    const ids = allyOpIds();
    const nameCount = {};
    ids.forEach((opId, i) => {
      const op = OPERATORS[opId];
      const rig = createSoldier(Object.assign({ player: false, armband: true, accent: 0x3d9bff, scale: 1 }, op.look));
      rig.root.visible = true;
      // 大规模 15v15 时关闭友军投影以保帧率
      if (ids.length > 4) rig.root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      scene.add(rig.root);
      nameCount[opId] = (nameCount[opId] || 0) + 1;
      const dispName = nameCount[opId] > 1 ? op.name + '·' + nameCount[opId] + '号' : op.name;
      // 多排队形（最多 5 列）
      const row = Math.floor(i / 5), col = i % 5;
      const offX = (col - Math.min(2, Math.floor((ids.length - 1) / 5) === 0 ? Math.floor(ids.length / 2) : 2)) * 1.75 + (row % 2 ? 0.4 : 0);
      const x = clamp(GATE_POS.x + offX, WORLD_BOUNDS.minX + 1, WORLD_BOUNDS.maxX - 1);
      const z = clamp(GATE_POS.z + 1.5 + row * 1.45, WORLD_BOUNDS.minZ + 1, WORLD_BOUNDS.maxZ - 1);
      const wdef = WEAPON_MAP[op.weapon] || WEAPON_MAP.m4a1;
      rig.setWeapon(weaponKindOf(wdef));
      const a = {
        id: op.id, name: dispName, role: op.role, op, rig,
        wdef: wdef, kind: weaponKindOf(wdef),
        pos: rig.root.position, yaw: 0, feetY: 0, vel: new T.Vector3(),
        slot: i, shootCd: rand(0.7, 1.6), burstLeft: 0, burstT: 0, bursts: 0, reloadT: 0,
        target: null, moving: false, state: 'roam', hp: 100,
        roamX: x, roamZ: z, roamT: rand(0.5, 2.5), homeX: x, homeZ: z, roamSide: i,
        row: null, stateEl: null
      };
      a.pos.set(x, 0, z);
      _v3.set(x, 0, z); collideCircle(_v3, 0.4, 0); a.pos.x = _v3.x; a.pos.z = _v3.z;
      a.yaw = player.yaw;
      rig.root.rotation.y = a.yaw;
      allies.push(a);
    });
    buildSquadHUD();
  }

  function buildSquadHUD() {
    if (!squadRoot) return;
    squadRoot.innerHTML = '';
    const me = activeOp();
    const mkRow = (name, role, weapon, self) => {
      const row = document.createElement('div');
      row.className = 'squad-row ' + (self ? 'self' : 'ally');
      row.innerHTML = '<span class="squad-dot"></span><div class="squad-main"><b>' + name + '</b><span>' + role + ' · ' + weapon + '</span><div class="squad-hp"><i></i></div></div><span class="squad-state">' + (self ? '你' : '跟随') + '</span>';
      squadRoot.appendChild(row);
      return row;
    };
    mkRow(me.name, me.role, (WEAPON_MAP[me.weapon] || {}).name || '', true).querySelector('.squad-hp i').style.width = '100%';
    allies.forEach((a) => {
      const row = mkRow(a.name, a.role, a.wdef.name || '', false);
      a.row = row;
      a.stateEl = row.querySelector('.squad-state');
      row.querySelector('.squad-hp i').style.width = '100%';
    });
    const sc = $('squad-count');
    if (sc) sc.textContent = (allies.length + 1) + ' / ' + (allies.length + 1);
  }

  function allyFire(a, e, dist) {
    const rig = a.rig, def = a.wdef;
    rig.root.updateMatrixWorld(true);
    rig.muzzle.getWorldPosition(_v1);
    rig.fire();
    const hitChance = clamp(0.62 - dist / 95, 0.16, 0.58) * (def.auto ? 0.9 : 1.2);
    const hit = Math.random() < hitChance;
    let ex = e.pos.x, ey = e.pos.y + 1.15, ez = e.pos.z;
    if (!hit) { ex += rand(-1.4, 1.4); ey += rand(-0.8, 0.9); ez += rand(-1.4, 1.4); }
    const dx = ex - _v1.x, dy = ey - _v1.y, dz = ez - _v1.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const wh = worldRaycast(_v1.x, _v1.y, _v1.z, dx / len, dy / len, dz / len, len);
    const endT = wh ? wh.t : len;
    _v4.set(_v1.x + dx / len * endT, _v1.y + dy / len * endT, _v1.z + dz / len * endT);
    if (wh) spawnImpact(_v4, wh.nx, wh.ny, wh.nz);
    spawnTracer(_v1, _v4, true, 0.12);
    Sound.enemyShot(def.sound, dist);
    makingNoise(a.pos.x, a.pos.z, 30);
    if (hit && !wh) {
      const head = Math.random() < 0.08;
      const dmg = def.dmg * (def.pellets > 1 ? 0.4 : 0.5) * (head ? 1.6 : 1) * rand(0.85, 1.15);
      hurtEnemy(e, dmg, head ? 'head' : 'body', new T.Vector3(ex, ey - 0.3, ez), dx / len, dz / len, def.name, a.name);
    }
  }

  function updateAlly(a, dt, time) {
    const rig = a.rig, def = a.wdef;
    a.shootCd -= dt; a.burstT -= dt; a.reloadT -= dt;
    // 索敌：最近的、有视线的敌人
    const eyeX = a.pos.x, eyeY = a.feetY + 1.5, eyeZ = a.pos.z;
    let best = null, bestD = 1e9;
    if (!player.dead) {
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.abs(e.pos.y - a.feetY) > 4.5) continue;
        const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z);
        if (d < bestD && d < 38) {
          if (hasLOS(_v1.set(eyeX, eyeY, eyeZ), _v2.set(e.pos.x, e.pos.y + 1.35, e.pos.z))) { best = e; bestD = d; }
        }
      }
    }
    a.target = best;
    // 独立行动：不跟随玩家，在战区自行游走搜敌（队友有自己的路线）
    a.roamT -= dt;
    const tDist = best ? Math.hypot(best.pos.x - a.pos.x, best.pos.z - a.pos.z) : 999;
    const rangeNeeded = a.wdef.scope ? 26 : (a.wdef.pellets > 1 ? 8 : a.wdef.category === '冲锋枪' ? 12 : 19);
    // 有敌人：靠到合适射程就停下射击
    if (best && tDist > rangeNeeded) {
      a.roamX = best.pos.x; a.roamZ = best.pos.z; a.roamT = 2.0;
    } else if (a.roamT <= 0 || Math.hypot(a.roamX - a.pos.x, a.roamZ - a.pos.z) < 1.0) {
      // 选择新的游走点：在地图边界内随机，避开碰撞与敌人视线死角
      for (let tries = 0; tries < 8; tries++) {
        const ang = rand(Math.PI * 2), rr = rand(6, 20);
        const nx = clamp(a.pos.x + Math.cos(ang) * rr, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2);
        const nz = clamp(a.pos.z + Math.sin(ang) * rr, WORLD_BOUNDS.minZ + 2, WORLD_BOUNDS.maxZ - 2);
        if (!circleBlocked(nx, nz, 0.6)) { a.roamX = nx; a.roamZ = nz; break; }
      }
      a.roamT = rand(3.5, 7.5);
    }
    let ddx = a.roamX - a.pos.x, ddz = a.roamZ - a.pos.z;
    const distT = Math.hypot(ddx, ddz);
    let moving = false, sp = 0, mx = 0, mz = 0;
    if (best && tDist <= rangeNeeded + 1.5 && distT < 3) {
      moving = false;
    } else if (distT > 0.8) {
      mx = ddx / (distT || 1); mz = ddz / (distT || 1);
      sp = (best ? 4.6 : 3.4); moving = true;
      // 交战时横向绕行，不直线冲向枪口
      if (best) { const sideK = a.roamSide % 2 ? 1 : -1; mx += -mz * 0.35 * sideK; mz += mx * 0.35 * sideK; }
    }
    if (moving) {
      const ml = Math.hypot(mx, mz) || 1;
      a.vel.x = damp(a.vel.x, mx / ml * sp, 8, dt); a.vel.z = damp(a.vel.z, mz / ml * sp, 8, dt);
      _v3.set(a.pos.x + a.vel.x * dt, 0, a.pos.z + a.vel.z * dt);
      collideCircle(_v3, 0.4, a.feetY);
      a.pos.x = _v3.x; a.pos.z = _v3.z;
    } else {
      a.vel.x = damp(a.vel.x, 0, 10, dt); a.vel.z = damp(a.vel.z, 0, 10, dt);
    }
    // 与玩家保持间距，避免重叠
    const pdx = a.pos.x - player.pos.x, pdz = a.pos.z - player.pos.z;
    const pd = Math.hypot(pdx, pdz);
    if (pd > 0.001 && pd < 0.85) { a.pos.x += pdx / pd * (0.85 - pd); a.pos.z += pdz / pd * (0.85 - pd); }
    // 地面吸附（可跟随玩家上下楼梯）
    const sup = supportAt(a.pos.x, a.pos.z, a.feetY + 0.55);
    if (sup > a.feetY - 0.05) a.feetY = sup;
    else a.feetY = Math.max(sup, a.feetY - 12 * dt);
    // 朝向
    let tyaw;
    if (best) tyaw = Math.atan2(best.pos.x - a.pos.x, best.pos.z - a.pos.z);
    else if (moving && Math.hypot(a.vel.x, a.vel.z) > 0.9) tyaw = Math.atan2(a.vel.x, a.vel.z);
    else tyaw = Math.atan2(player.pos.x - a.pos.x, player.pos.z - a.pos.z);
    a.yaw = angleLerp(a.yaw, tyaw, 1 - Math.exp(-9 * dt));
    rig.root.position.set(a.pos.x, a.feetY, a.pos.z);
    rig.root.rotation.y = a.yaw;
    // 姿态
    const speedNow = Math.hypot(a.vel.x, a.vel.z);
    if (moving && speedNow > 0.8) {
      rig.setStance('run');
      rig.setAiming(!!best && tDist < 24);
    } else if (best) {
      rig.setStance('idle');
      rig.setAiming(true);
    } else {
      rig.setStance('idle');
      rig.setAiming(false);
    }
    // 开火
    const canFire = best && !player.dead && a.reloadT <= 0;
    if (canFire) {
      if (a.burstLeft > 0) {
        if (a.burstT <= 0) {
          allyFire(a, best, tDist);
          a.burstLeft--; a.bursts++;
          a.burstT = (def.auto ? 0.11 : 0.45) * rand(0.9, 1.15);
          if (a.burstLeft <= 0) {
            a.shootCd = rand(0.7, 1.4);
            if (a.bursts >= (def.mag > 40 ? 7 : 4)) {
              a.bursts = 0; a.reloadT = Math.min(3.2, def.reload); a.shootCd = a.reloadT + 0.25;
              Sound.reload(a.reloadT);
            }
          }
        }
      } else if (a.shootCd <= 0 && tDist < 36) {
        a.burstLeft = def.auto ? randi(3, 5) : 1;
        a.burstT = 0.12;
      }
    } else {
      a.burstLeft = 0;
    }
    const st = best ? 'engaging' : (moving ? 'roam' : 'hold');
    if (st !== a.state) {
      a.state = st;
      if (a.stateEl) {
        a.stateEl.textContent = st === 'engaging' ? '交战' : st === 'roam' ? '游走' : '警戒';
        a.stateEl.classList.toggle('engaging', st === 'engaging');
      }
    }
    rig.update(dt);
  }
  function updateAllies(dt, time) {
    if (!allies.length) return;
    for (let i = 0; i < allies.length; i++) updateAlly(allies[i], dt, time);
    // 队友之间避免重叠
    for (let i = 0; i < allies.length; i++) {
      for (let j = i + 1; j < allies.length; j++) {
        const a = allies[i], b = allies[j];
        const ox = a.pos.x - b.pos.x, oz = a.pos.z - b.pos.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.001 && od < 0.85) {
          const push = (0.85 - od) * 0.5;
          a.pos.x += ox / od * push; a.pos.z += oz / od * push;
          b.pos.x -= ox / od * push; b.pos.z -= oz / od * push;
        }
      }
    }
  }

  /* =========================================================
     12 · 游戏状态、撤离模式数据、玩家控制、武器与第一人称视图
     ========================================================= */
  /* ---------- 12.1 撤离模式：物资 / 商店 / 配件 / 任务 / 干员道具 ---------- */
  const RARITY = {
    common: { name: '普通', color: '#c8d2cc', rank: 1 },
    rare: { name: '稀有', color: '#7fb5e6', rank: 2 },
    high: { name: '高价值', color: '#e8b34f', rank: 3 }
  };
  // 可搜刮物资（可出售）
  const ITEMS = {
    canned: { name: '军用罐头', rarity: 'common', value: 90 },
    copper: { name: '铜线卷', rarity: 'common', value: 110 },
    oil: { name: '工业润滑油', rarity: 'common', value: 140 },
    ration: { name: '野战口粮', rarity: 'common', value: 130 },
    battery: { name: '电池组', rarity: 'common', value: 160 },
    circuit: { name: '电路板', rarity: 'common', value: 220 },
    scrap: { name: '合金废料', rarity: 'common', value: 180 },
    medicine: { name: '医疗试剂', rarity: 'rare', value: 680 },
    bearing: { name: '精密轴承', rarity: 'rare', value: 740 },
    watch: { name: '战术手表', rarity: 'rare', value: 820 },
    cpu: { name: '军用处理器', rarity: 'rare', value: 900 },
    ssd: { name: '加密硬盘', rarity: 'rare', value: 1100 },
    lens: { name: '光学镜头组', rarity: 'rare', value: 960 },
    pocketwatch: { name: '古董怀表', rarity: 'high', value: 1900 },
    chip: { name: '高级芯片', rarity: 'high', value: 2200 },
    alloy: { name: '稀有合金锭', rarity: 'high', value: 2400 },
    blackbox: { name: '军用黑匣子', rarity: 'high', value: 2800 },
    gold: { name: '金条', rarity: 'high', value: 3500 }
  };
  const LOOT_COMMON = ['canned', 'copper', 'oil', 'ration', 'battery', 'circuit', 'scrap'];
  const LOOT_RARE = ['medicine', 'bearing', 'watch', 'cpu', 'ssd', 'lens'];
  const LOOT_HIGH = ['pocketwatch', 'chip', 'alloy', 'blackbox', 'gold'];
  const CONTAINERS = {
    crate: { name: '物资箱', hold: 1.6, color: '#c9a05c' },
    safe: { name: '保险箱', hold: 2.8, color: '#e8b34f' },
    medbox: { name: '医疗箱', hold: 1.2, color: '#d7e2e6' },
    ammo: { name: '弹药箱', hold: 1.0, color: '#8a9a6a' },
    gunbox: { name: '武器箱', hold: 2.2, color: '#ffcf6a' },
    pmcDrop: { name: '战利品箱', hold: 1.5, color: '#7fb5e6' }
  };

  // 护甲 / 头盔（防护等级与耐久）
  const ARMOR_DEFS = {
    armor1: { name: '轻型防弹衣', level: 1, max: 40, price: 350 },
    armor2: { name: '制式防弹衣', level: 2, max: 55, price: 750 },
    armor3: { name: '复合防弹衣', level: 3, max: 70, price: 1500 },
    armor4: { name: '重型防弹衣', level: 4, max: 90, price: 2800 }
  };
  const HELMET_DEFS = {
    helmet1: { name: '防弹头盔', level: 1, max: 25, price: 250 },
    helmet2: { name: '战术头盔', level: 2, max: 35, price: 600 },
    helmet3: { name: '重型头盔', level: 3, max: 45, price: 1200 }
  };
  const MED_DEFS = {
    bandage: { name: '绷带', price: 80, desc: '止血并恢复 10 点生命' },
    medkit: { name: '急救包', price: 220, desc: '恢复 55 点生命并止血' },
    painkiller: { name: '止痛药', price: 160, desc: '恢复 25 点生命，短暂止痛提速' }
  };
  const AMMO_DEFS = {
    light: { name: '5.56 / 5.8mm 弹药', amount: 60, price: 180 },
    medium: { name: '7.62mm 弹药', amount: 60, price: 220 },
    heavy: { name: '.338 狙击弹', amount: 20, price: 300 },
    shotgun: { name: '12G 霰弹', amount: 24, price: 200 },
    pistol: { name: '9mm / .45 弹药', amount: 48, price: 140 }
  };
  const AMMO_GROUP = { m4a1: 'light', qbz95: 'light', m249: 'light', akm: 'medium', scarh: 'medium', awm: 'heavy', m870: 'shotgun', mp5: 'pistol', vector: 'pistol', deagle: 'pistol' };
  WEAPONS.forEach((w) => {
    if (AMMO_GROUP[w.id]) return;
    const c = w.category;
    AMMO_GROUP[w.id] = c === '霰弹枪' ? 'shotgun' : c === '狙击步枪' ? 'heavy' : (c === '冲锋枪' || c === '手枪') ? 'pistol' : c === '战斗步枪' ? 'medium' : /7\.62/.test(w.cal) ? 'medium' : 'light';
  });
  const WEAPON_PRICES = {};
  WEAPONS.forEach((w) => { WEAPON_PRICES[w.id] = w.price || BASE_GUN_PRICE[w.id] || 1000; });
  // 配件（改装）
  const ATTACH_SLOTS = { muzzle: '枪口', optic: '瞄具', mag: '弹匣', grip: '握把' };
  const ATTACH_DEFS = {
    compensator: { slot: 'muzzle', name: '枪口制退器', price: 600, desc: '后坐力 -20% · 扩散 -10%', fx: { recoil: 0.8, spread: 0.9 } },
    suppressor: { slot: 'muzzle', name: '消音器', price: 950, desc: '枪声传播 -70% · 后坐力 -10%（适合潜行）', fx: { recoil: 0.9, noise: 0.3, spread: 1.03 } },
    reddot: { slot: 'optic', name: '红点瞄具', price: 400, desc: '开镜扩散 -10%', fx: { adsSpread: 0.9 } },
    holo: { slot: 'optic', name: '全息瞄具', price: 600, desc: '开镜扩散 -15% · 视野更开阔', fx: { adsSpread: 0.85, adsFov: 1.06 } },
    scope4x: { slot: 'optic', name: '4 倍瞄准镜', price: 1200, desc: '开镜 4 倍放大 · 扩散 -50%', fx: { adsSpread: 0.5, adsFov: 0.66, scope: true } },
    extmag: { slot: 'mag', name: '扩容弹匣', price: 450, desc: '弹匣容量 +35%', fx: { mag: 1.35 } },
    vertgrip: { slot: 'grip', name: '垂直握把', price: 350, desc: '后坐力 -14%', fx: { recoil: 0.86 } },
    angled: { slot: 'grip', name: '斜角握把', price: 350, desc: '扩散 -12% · 后坐力 -6%', fx: { spread: 0.88, recoil: 0.94 } }
  };
  // 任务（撤离类 / 搜刮类 / 击杀类）
  const QUEST_DEFS = {
    q_loot3: { name: '物资回收', desc: '搜刮 3 个物资箱', target: 3, metric: 'crates', reward: 600 },
    q_safe1: { name: '保险箱猎人', desc: '开启 1 个保险箱', target: 1, metric: 'safes', reward: 900 },
    q_kill4: { name: '战场清理', desc: '击杀 4 名敌方武装人员', target: 4, metric: 'kills', reward: 900 },
    q_pmc1: { name: '猎杀干员', desc: '击败 1 名敌方干员（其他玩家）', target: 1, metric: 'pmcs', reward: 1500 },
    q_high1: { name: '高价值目标', desc: '带出 1 件高价值物资', target: 1, metric: 'high', reward: 1300 },
    q_extract1: { name: '全身而退', desc: '成功撤离 1 次', target: 1, metric: 'extracts', reward: 700 }
  };
  // 干员专属道具（Q 键）
  const GADGETS = {
    weilong: { name: '动力冲刺', cd: 22, desc: '外骨骼爆发冲刺：移速 +45%，持续 6 秒' },
    honglang: { name: '三联手炮', cd: 26, desc: '向准星方向连射 3 发榴弹' },
    fengyi: { name: '激素治疗枪', cd: 28, desc: '立即恢复 45 点生命并止血' },
    luna: { name: '侦察箭', cd: 30, desc: '标记 45 米内所有敌人 9 秒' },
    muyang: { name: '声波震慑', cd: 30, desc: '震慑 13 米内的敌人 3 秒' },
    wululu: { name: '复合燃烧弹', cd: 26, desc: '在落点制造 3 秒燃烧区' }
  };

  // 地图难度 / 撤离 / 敌情配置
  const MAP_RAID = {
    asala: { diff: '普通', stars: 1, mult: 1.0, timeLimit: 660, guards: 12, pmcs: 3, loot: 16, gunboxes: 4 },
    zero_dam: { diff: '普通', stars: 1, mult: 1.0, timeLimit: 720, guards: 13, pmcs: 2, loot: 13, gunboxes: 2 },
    space_city: { diff: '困难', stars: 2, mult: 1.25, timeLimit: 660, guards: 11, pmcs: 4, loot: 15, gunboxes: 3 },
    bakkesh: { diff: '噩梦', stars: 3, mult: 1.5, timeLimit: 600, guards: 10, pmcs: 5, loot: 16, gunboxes: 3 }
  };
  const EXTRACTS = {
    asala: [{ x: -40, z: 31, name: '西侧哨卡', openAt: 20, window: 50, cycle: 105 }, { x: 39, z: -37, name: '雷达站后门', openAt: 60, window: 45, cycle: 110 }],
    zero_dam: [{ x: -33, z: 29.5, name: '西侧闸口', openAt: 25, window: 55, cycle: 120 }, { x: 33, z: -33, name: '东北应急口', openAt: 70, window: 50, cycle: 130 }],
    space_city: [{ x: -31, z: 30.5, name: '西侧闸门', openAt: 30, window: 50, cycle: 115 }, { x: 36, z: -33, name: '东侧应急口', openAt: 75, window: 50, cycle: 125 }],
    bakkesh: [{ x: -32, z: 29.5, name: '古城西门', openAt: 25, window: 50, cycle: 110 }, { x: 30, z: -33, name: '北巷出口', openAt: 70, window: 50, cycle: 120 }]
  };

  const SAVE_KEY = 'delta_extract_save_v3';
  function makeDefaultMeta() {
    return {
      money: 1000000000,
      stash: {},
      armors: [{ id: 'armor1', dur: 40 }],
      helmets: [{ id: 'helmet1', dur: 25 }],
      meds: { bandage: 2, medkit: 1000000000000, painkiller: 0 },
      ammo: { light: 120, medium: 1000000000, heavy: 0, shotgun: 0, pistol: 0 },
      weapons: ['m4a1', 'mp5'],
      attachments: {},
      mods: {},
      quests: { active: [], done: [], prog: {} },
      stats: { raids: 0, extracts: 0, deaths: 0, kills: 0, bestValue: 0 },
      sens: 1.1, muted: false, map: 'asala', operator: 'weilong', skin: 'default'
    };
  }
  const meta = makeDefaultMeta();
  let metaLoaded = false;

  const game = {
    phase: 'loading', locked: false, armoryReturn: 'title', drillReturn: 'title',
    coins: 0, owned: ['m4a1'], current: 'm4a1', kills: 0, roundKills: 0, bestWave: 0,
    wave: 0, waveActive: false, waveRemaining: 0, spawnQueue: 0, spawnTimer: 0, intermission: 0, waveSeq: 0,
    grenades: 2, invuln: 0, sens: 1.1, muted: false, aimedEnemy: null, weaponDirty: false, waveBannerTimer: 0,
    map: 'asala', operator: 'weilong', skin: 'default', revealT: 0, gadgetCd: 0, gadgetT: 0, gadgetName: '', phaseT: 0, squadSize: 15
  };
  let clockTime = 0;

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        const d = makeDefaultMeta();
        if (typeof s.money === 'number' && isFinite(s.money)) meta.money = Math.max(0, Math.floor(s.money));
        meta.money = 1000000000; // 按需求将哈夫币设为 10 亿
        if (s.stash && typeof s.stash === 'object') {
          for (const k in s.stash) if (ITEMS[k] && s.stash[k] > 0) meta.stash[k] = Math.floor(s.stash[k]);
        }
        if (Array.isArray(s.armors)) meta.armors = s.armors.filter((a) => a && ARMOR_DEFS[a.id] && a.dur > 0).map((a) => ({ id: a.id, dur: clamp(Math.round(a.dur), 1, ARMOR_DEFS[a.id].max) }));
        if (Array.isArray(s.helmets)) meta.helmets = s.helmets.filter((a) => a && HELMET_DEFS[a.id] && a.dur > 0).map((a) => ({ id: a.id, dur: clamp(Math.round(a.dur), 1, HELMET_DEFS[a.id].max) }));
        if (s.meds) for (const k in d.meds) if (typeof s.meds[k] === 'number') meta.meds[k] = Math.max(0, Math.floor(s.meds[k]));
        if (s.ammo) for (const k in d.ammo) if (typeof s.ammo[k] === 'number') meta.ammo[k] = Math.max(0, Math.floor(s.ammo[k]));
        if (Array.isArray(s.weapons)) {
          const valid = s.weapons.filter((id) => WEAPON_MAP[id]);
          meta.weapons = Array.from(new Set(valid));
        }
        if (s.attachments) for (const k in ATTACH_DEFS) if (s.attachments[k]) meta.attachments[k] = true;
        if (s.mods && typeof s.mods === 'object') {
          for (const wid in s.mods) {
            if (!WEAPON_MAP[wid] || !s.mods[wid]) continue;
            const m = s.mods[wid], out = {};
            for (const slot of ['muzzle', 'optic', 'mag', 'grip']) {
              const aid = m[slot];
              if (aid && ATTACH_DEFS[aid] && ATTACH_DEFS[aid].slot === slot) out[slot] = aid;
            }
            meta.mods[wid] = out;
          }
        }
        if (s.quests) {
          if (Array.isArray(s.quests.active)) meta.quests.active = s.quests.active.filter((q) => QUEST_DEFS[q]);
          if (Array.isArray(s.quests.done)) meta.quests.done = s.quests.done.filter((q) => QUEST_DEFS[q]);
          if (s.quests.prog && typeof s.quests.prog === 'object') for (const k in s.quests.prog) if (QUEST_DEFS[k]) meta.quests.prog[k] = Math.max(0, Math.floor(s.quests.prog[k]));
        }
        if (s.stats) for (const k in d.stats) if (typeof s.stats[k] === 'number') meta.stats[k] = Math.max(0, Math.floor(s.stats[k]));
        if (typeof s.sens === 'number') meta.sens = clamp(s.sens, 0.4, 2.6);
        meta.muted = !!s.muted;
        if (s.map && MAPS[s.map]) meta.map = s.map;
        if (s.operator && OPERATORS[s.operator]) meta.operator = s.operator;
        if (s.skin && SKINS[s.skin]) meta.skin = s.skin;
      }
    } catch (e) { /* 忽略损坏的存档 */ }
    // 按需求发放：黑市除枪械外所有商品各 10 亿（护甲/头盔为无限库存，始终满耐久可选）
    meta.meds.bandage = 1000000000;
    meta.meds.medkit = 1000000000000;
    meta.meds.painkiller = 1000000000;
    meta.ammo.light = 1000000000;
    meta.ammo.medium = 1000000000;
    meta.ammo.heavy = 1000000000;
    meta.ammo.shotgun = 1000000000;
    meta.ammo.pistol = 1000000000;
    for (const k in ATTACH_DEFS) meta.attachments[k] = true;
    meta.gearUnlimited = true;
    meta.armors = Object.keys(ARMOR_DEFS).map((id) => ({ id, dur: ARMOR_DEFS[id].max }));
    meta.helmets = Object.keys(HELMET_DEFS).map((id) => ({ id, dur: HELMET_DEFS[id].max }));
    // 同步到运行时
    game.coins = meta.money; game.sens = meta.sens; game.muted = meta.muted;
    game.map = meta.map; game.operator = meta.operator;
    game.skin = (typeof SKINS !== 'undefined' && SKINS[meta.skin]) ? meta.skin : 'default';
    game.owned = Array.from(new Set(meta.weapons.concat([OPERATORS[meta.operator] ? OPERATORS[meta.operator].weapon : 'm4a1'])));
    if (OPERATORS[meta.operator] && WEAPON_MAP[OPERATORS[meta.operator].weapon]) game.current = OPERATORS[meta.operator].weapon;
    else if (game.owned.length) game.current = game.owned[0];
    metaLoaded = true;
    Sound.setMuted(game.muted);
  }
  function saveGame() {
    meta.money = game.coins;
    meta.sens = game.sens; meta.muted = game.muted;
    meta.map = game.map; meta.operator = game.operator; meta.skin = game.skin || 'default';
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        money: meta.money, stash: meta.stash, armors: meta.armors, helmets: meta.helmets,
        meds: meta.meds, ammo: meta.ammo, weapons: meta.weapons, attachments: meta.attachments, mods: meta.mods,
        quests: meta.quests, stats: meta.stats, sens: meta.sens, muted: meta.muted, map: meta.map, operator: meta.operator, skin: meta.skin
      }));
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  /* ---------- 12.1.1 武器改装：按配件生成有效武器数据 ---------- */
  function attachFxOf(weaponId) {
    const mods = meta.mods[weaponId] || {};
    const fx = { recoil: 1, spread: 1, adsSpread: 1, adsFov: 1, mag: 1, noise: 1, scope: false, suppressed: false };
    for (const slot of ['muzzle', 'optic', 'mag', 'grip']) {
      const aid = mods[slot];
      const ad = aid && ATTACH_DEFS[aid];
      if (!ad) continue;
      const f = ad.fx || {};
      if (f.recoil) fx.recoil *= f.recoil;
      if (f.spread) fx.spread *= f.spread;
      if (f.adsSpread) fx.adsSpread *= f.adsSpread;
      if (f.adsFov) fx.adsFov *= f.adsFov;
      if (f.mag) fx.mag *= f.mag;
      if (f.noise) fx.noise *= f.noise;
      if (f.scope) fx.scope = true;
      if (aid === 'suppressor') fx.suppressed = true;
    }
    return fx;
  }
  function effDef(base) {
    if (!base) return null;
    const fx = attachFxOf(base.id);
    const d = Object.assign({}, base);
    d.stats = Object.assign({}, base.stats);
    d.mag = Math.round(base.mag * fx.mag);
    d.recoil = base.recoil * fx.recoil;
    d.spread = base.spread * fx.spread;
    d.adsSpread = base.adsSpread * fx.adsSpread;
    d.adsFov = clamp(Math.round(base.adsFov * fx.adsFov), 12, 74);
    d.scope = base.scope || fx.scope;
    d.noiseMult = base.noiseMult === undefined ? 1 : base.noiseMult;
    d.noiseMult *= fx.noise;
    d.suppressed = fx.suppressed;
    return d;
  }

  /* =========================================================
     12.2 · 撤离模式运行时：容器 / 搜刮 / 撤离点 / 干员道具 / 近战
     ========================================================= */
  const raid = {
    active: false, time: 0, limit: 720, items: [], guns: [], maxSlots: 30,
    kills: 0, pmcKills: 0, crates: 0, safes: 0, stealthKills: 0, gadgetUses: 0,
    containers: [], extracts: [], extractProgress: 0, extracting: null, insideEx: null,
    fireZones: [], smokeZones: [], interact: null, holdT: 0, holdTarget: null, failed: ''
  };
  const raidRoot = new T.Group();
  scene.add(raidRoot);

  function raidItemTotal(list) {
    let total = 0;
    for (const id of list) if (ITEMS[id]) total += ITEMS[id].value;
    return total;
  }
  function playerAmmoGroup() {
    return (player.raidWeapon && player.raidWeapon.group) || AMMO_GROUP[game.current] || 'light';
  }

  function rollLoot(type) {
    const out = [];
    const add = (id) => out.push(id);
    if (type === 'crate') { const n = randi(3, 5); for (let i = 0; i < n; i++) add(Math.random() < 0.68 ? pick(LOOT_COMMON) : pick(LOOT_RARE)); }
    else if (type === 'safe') { const n = randi(3, 4); for (let i = 0; i < n; i++) add(Math.random() < 0.5 ? pick(LOOT_RARE) : pick(LOOT_HIGH)); }
    else if (type === 'medbox') { const n = randi(2, 3); for (let i = 0; i < n; i++) add(Math.random() < 0.6 ? pick(LOOT_COMMON) : pick(LOOT_RARE)); }
    else if (type === 'ammo') { add(pick(LOOT_COMMON)); add(pick(LOOT_COMMON)); if (Math.random() < 0.5) add(pick(LOOT_RARE)); }
    else if (type === 'pmcDrop') { const n = randi(3, 5); for (let i = 0; i < n; i++) add(Math.random() < 0.48 ? pick(LOOT_RARE) : pick(LOOT_HIGH)); }
    else if (type === 'gunbox') { const n = randi(1, 2); for (let i = 0; i < n; i++) add(Math.random() < 0.7 ? pick(LOOT_COMMON) : pick(LOOT_RARE)); }
    return out;
  }

  function buildContainerMesh(type) {
    const g = new T.Group();
    if (type === 'safe') {
      addBox(g, 0.9, 0.95, 0.8, MATS.steelDark, 0, 0.475, 0, { cast: true });
      addBox(g, 0.96, 0.1, 0.86, MATS.steelGray, 0, 0.96, 0, { cast: false });
      addBox(g, 0.07, 0.34, 0.05, MATS.hazard, 0.32, 0.52, 0.42, { cast: false });
      addBox(g, 0.1, 0.1, 0.05, MATS.lamp, 0, 0.78, 0.42, { cast: false });
    } else if (type === 'medbox') {
      const wm = new T.MeshStandardMaterial({ color: 0xe6e8e2, roughness: 0.6, metalness: 0.1 });
      const rm = new T.MeshStandardMaterial({ color: 0xc23a2d, roughness: 0.6 });
      addBox(g, 0.85, 0.55, 0.6, wm, 0, 0.28, 0, { cast: true });
      addBox(g, 0.4, 0.12, 0.02, rm, 0, 0.3, 0.305, { cast: false });
      addBox(g, 0.12, 0.34, 0.02, rm, 0, 0.3, 0.305, { cast: false });
    } else if (type === 'ammo') {
      const am = new T.MeshStandardMaterial({ color: 0x55603f, roughness: 0.62, metalness: 0.3 });
      addBox(g, 0.95, 0.5, 0.6, am, 0, 0.25, 0, { cast: true });
      addBox(g, 0.8, 0.05, 0.5, MATS.steelDark, 0, 0.52, 0, { cast: false });
      addBox(g, 0.5, 0.04, 0.3, MATS.hazard, 0, 0.2, 0.305, { cast: false });
    } else if (type === 'gunbox') {
      const gm = new T.MeshStandardMaterial({ color: 0x2f3a30, roughness: 0.5, metalness: 0.55 });
      const ym = new T.MeshStandardMaterial({ color: 0xe8b34f, roughness: 0.42, metalness: 0.5, emissive: 0x5a3c0c, emissiveIntensity: 0.45 });
      addBox(g, 1.15, 0.42, 0.62, gm, 0, 0.26, 0, { cast: true });
      addBox(g, 1.18, 0.06, 0.65, ym, 0, 0.5, 0, { cast: false });
      addBox(g, 0.62, 0.07, 0.05, ym, -0.05, 0.56, 0, { cast: false });
      addBox(g, 0.1, 0.16, 0.06, ym, -0.3, 0.5, 0, { cast: false });
      addBox(g, 0.08, 0.12, 0.06, ym, 0.12, 0.49, 0, { cast: false });
    } else if (type === 'pmcDrop') {
      const pm = new T.MeshStandardMaterial({ color: 0x3c4a5c, roughness: 0.8, metalness: 0.08 });
      addBox(g, 0.8, 0.5, 0.6, pm, 0, 0.26, 0, { cast: true, ry: 0.3 });
      addBox(g, 0.86, 0.12, 0.2, MATS.steelDark, 0, 0.56, 0, { cast: false, ry: 0.3 });
    } else {
      addBox(g, 0.95, 0.7, 0.75, MATS.crate, 0, 0.35, 0, { cast: true });
      addBox(g, 0.99, 0.06, 0.79, MATS.steelDark, 0, 0.71, 0, { cast: false });
    }
    const sp = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: new T.Color(CONTAINERS[type].color), transparent: true, opacity: 0.42, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sp.position.set(0, 1.25, 0);
    sp.scale.set(0.85, 0.85, 1);
    g.add(sp);
    addBlob(g, 0, 0, 1.8, 1.6, 0.4, 0.02);
    return g;
  }

  function spawnLootContainer(type, x, z) {
    if (!CONTAINERS[type]) type = 'crate';
    const mesh = buildContainerMesh(type);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rand(-0.5, 0.5);
    raidRoot.add(mesh);
    const c = { type, x, z, mesh, opened: false, hold: CONTAINERS[type].hold };
    raid.containers.push(c);
    return c;
  }

  function scatterContainers(count, gunboxCount) {
    const B = WORLD_BOUNDS;
    const spots = [];
    const fit = (x, z, minD) => {
      if (circleBlocked(x, z, 1.0)) return false;
      if (Math.abs(supportAt(x, z, 0.4)) > 0.01) return false;
      for (const s of spots) if (Math.hypot(s.x - x, s.z - z) < minD) return false;
      for (const c of raid.containers) if (Math.hypot(c.x - x, c.z - z) < minD) return false;
      for (const ex of raid.extracts) if (Math.hypot(ex.x - x, ex.z - z) < 5.5) return false;
      for (const e of enemies) if (Math.hypot(e.pos.x - x, e.pos.z - z) < 1.6) return false;
      for (const a of allies) if (Math.hypot(a.pos.x - x, a.pos.z - z) < 1.6) return false;
      return true;
    };
    let guard = 0;
    while (spots.length < count && guard++ < count * 60) {
      const x = rand(B.minX + 3, B.maxX - 3), z = rand(B.minZ + 3, B.maxZ - 3);
      if (Math.hypot(x - GATE_POS.x, z - GATE_POS.z) < 7) continue;
      if (!fit(x, z, 3.2)) continue;
      spots.push({ x, z });
    }
    const safeTarget = Math.max(2, Math.round(count * 0.2));
    let safes = 0;
    spots.forEach((s, i) => {
      const r = Math.random();
      let type = 'crate';
      if (safes < safeTarget && i % 4 === 2) { type = 'safe'; safes++; }
      else if (r < 0.12) type = 'medbox';
      else if (r < 0.28) type = 'ammo';
      spawnLootContainer(type, s.x, s.z);
    });
    // 武器箱：专门可以抽出枪械的物资盒
    let placed = 0, g2 = 0;
    while (placed < (gunboxCount || 0) && g2++ < 200) {
      const x = rand(B.minX + 3.5, B.maxX - 3.5), z = rand(B.minZ + 3.5, B.maxZ - 3.5);
      if (Math.hypot(x - GATE_POS.x, z - GATE_POS.z) < 9) continue;
      if (!fit(x, z, 2.6)) continue;
      spawnLootContainer('gunbox', x, z);
      placed++;
    }
  }

  // 武器箱抽枪：高价值枪械概率更高
  function rollGunFromBox() {
    const pool = WEAPONS;
    // 约 35% 从高阶枪中抽取（价格前 25%），其余全池随机
    if (Math.random() < 0.35) {
      const sorted = pool.slice().sort((a, b) => (b.price || 0) - (a.price || 0));
      return pick(sorted.slice(0, Math.max(8, Math.floor(sorted.length * 0.25))));
    }
    return pick(pool);
  }

  function buildExtractVisuals() {
    const defs = EXTRACTS[currentMapId] || EXTRACTS.zero_dam;
    raid.extracts = defs.map((d) => ({ x: d.x, z: d.z, name: d.name, r: 3.4, openAt: d.openAt, window: d.window, cycle: d.cycle, open: false, dist: 999, nextIn: 0, left: 0 }));
    raid.extracts.forEach((ex) => {
      const g = new T.Group(); g.position.set(ex.x, 0, ex.z);
      const ringMat = new T.MeshBasicMaterial({ color: 0x74e3bb, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false, toneMapped: false });
      const ring = new T.Mesh(new T.RingGeometry(ex.r - 0.22, ex.r, 44), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
      const beamMat = new T.MeshBasicMaterial({ color: 0x74e3bb, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide, toneMapped: false });
      const beam = new T.Mesh(new T.CylinderGeometry(ex.r * 0.72, ex.r * 0.9, 9, 24, 1, true), beamMat);
      beam.position.y = 4.5; g.add(beam);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: 0x74e3bb, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      glow.position.y = 1.6; glow.scale.set(3.2, 3.2, 1); g.add(glow);
      raidRoot.add(g);
      const puffs = [];
      for (let i = 0; i < 6; i++) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: TEX.smoke, color: 0x7fe0b8, transparent: true, opacity: 0, depthWrite: false }));
        sp.position.set(ex.x, 1 + i * 0.7, ex.z);
        raidRoot.add(sp);
        puffs.push({ sp, phase: i / 6 });
      }
      ex.visual = { g, ringMat, beamMat, glow, puffs };
    });
  }

  function extractState(ex, t) {
    if (t < ex.openAt) return { open: false, nextIn: ex.openAt - t, left: 0 };
    const local = (t - ex.openAt) % ex.cycle;
    if (local < ex.window) return { open: true, nextIn: 0, left: ex.window - local };
    return { open: false, nextIn: ex.cycle - local, left: 0 };
  }

  function clearRaid() {
    raidRoot.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    while (raidRoot.children.length) raidRoot.remove(raidRoot.children[0]);
    raid.active = false; raid.items = []; raid.guns = []; raid.containers = []; raid.extracts = []; raid.fireZones = []; raid.smokeZones = [];
    raid.extractProgress = 0; raid.extracting = null; raid.insideEx = null; raid.interact = null; raid.holdT = 0; raid.holdTarget = null;
    raid.kills = 0; raid.pmcKills = 0; raid.crates = 0; raid.safes = 0; raid.stealthKills = 0; raid.gadgetUses = 0; raid.failed = '';
    const ip = $('interact-prompt'); if (ip) ip.classList.add('hidden');
    const ep = $('extract-progress'); if (ep) ep.classList.add('hidden');
    const ri = $('raid-inv'); if (ri) ri.classList.add('hidden');
    const lt = $('loot-toasts'); if (lt) lt.innerHTML = '';
  }

  function spawnRaidEnemies() {
    const cfg = MAP_RAID[currentMapId] || MAP_RAID.zero_dam;
    for (let i = 0; i < cfg.guards; i++) {
      const sp = chooseSpawnPoint();
      const type = i % 4 === 3 ? 'heavy' : (i % 5 === 4 ? 'marksman' : 'rifleman');
      spawnEnemy(type, clamp(sp[0] + rand(-1, 1), WORLD_BOUNDS.minX + 1, WORLD_BOUNDS.maxX - 1), clamp(sp[1] + rand(-1, 1), WORLD_BOUNDS.minZ + 1, WORLD_BOUNDS.maxZ - 1), { alerted: false });
    }
    for (let i = 0; i < cfg.pmcs; i++) {
      const sp = chooseSpawnPoint();
      const type = i % 3 === 2 ? 'pmcHeavy' : 'pmc';
      spawnEnemy(type, clamp(sp[0] + rand(-1, 1), WORLD_BOUNDS.minX + 1, WORLD_BOUNDS.maxX - 1), clamp(sp[1] + rand(-1, 1), WORLD_BOUNDS.minZ + 1, WORLD_BOUNDS.maxZ - 1), { alerted: false });
    }
  }

  function beginRaid() {
    clearRaid();
    raidRoot.visible = true;
    raid.inventoryDirty = true;
    const cfg = MAP_RAID[currentMapId] || MAP_RAID.zero_dam;
    raid.active = true; raid.time = 0; raid.limit = cfg.timeLimit;
    spawnAllies();
    spawnRaidEnemies();
    buildExtractVisuals();
    scatterContainers(cfg.loot, cfg.gunboxes);
    game.gadgetCd = 6;
    game.revealT = 0;
    updateRaidHudStatic();
  }

  function addRaidItem(id) {
    if (!ITEMS[id]) return false;
    if (raid.items.length + raid.guns.length >= raid.maxSlots) { addSystemFeed('背包已满 · 无法拾取 ' + ITEMS[id].name); Sound.deny(); return false; }
    raid.items.push(id);
    raid.inventoryDirty = true;
    return true;
  }

  function showLootToasts(ids, extras, containerType, gun) {
    const root = $('loot-toasts'); if (!root) return;
    const block = document.createElement('div');
    block.className = 'loot-toast';
    let html = '<div class="lt-head">' + CONTAINERS[containerType].name + '</div>';
    if (gun) {
      html += '<div class="lt-row gun"><span>抽出枪械 · ' + gun.name + '</span><em>' + gun.category + '</em><b>' + (gun.price >= 2000 ? '旗舰' : gun.price >= 1200 ? '稀有' : '普通') + '</b></div>';
    }
    ids.forEach((id) => {
      const it = ITEMS[id], r = RARITY[it.rarity];
      html += '<div class="lt-row" style="color:' + r.color + '"><span>' + it.name + '</span><em>' + r.name + '</em><b>+' + fmt(it.value) + '</b></div>';
    });
    extras.forEach((x) => { html += '<div class="lt-row extra"><span>' + x + '</span></div>'; });
    block.innerHTML = html;
    root.appendChild(block);
    while (root.children.length > 4) root.removeChild(root.firstChild);
    setTimeout(() => { block.classList.add('out'); }, 2800);
    setTimeout(() => { if (block.parentNode) block.parentNode.removeChild(block); }, 3400);
  }

  function openContainer(c) {
    if (c.opened) return;
    c.opened = true;
    if (c.mesh) raidRoot.remove(c.mesh);
    const type = c.type;
    const ids = rollLoot(type);
    const got = [];
    for (const id of ids) { if (addRaidItem(id)) got.push(id); }
    let gun = null;
    if (type === 'gunbox') {
      gun = rollGunFromBox();
      if (raid.items.length + raid.guns.length >= raid.maxSlots) {
        addSystemFeed('背包已满 · 无法带走 ' + gun.name);
        gun = null;
      } else {
        raid.guns.push(gun.id);
        raid.inventoryDirty = true;
      }
    }
    const extras = [];
    if (type === 'medbox') {
      if (Math.random() < 0.7) { const k = Math.random() < 0.55 ? 'bandage' : 'medkit'; player.meds[k] = (player.meds[k] || 0) + 1; extras.push('获得 ' + MED_DEFS[k].name + ' ×1'); }
    }
    if (type === 'ammo') {
      const grp = playerAmmoGroup();
      const amount = randi(18, 36);
      player.reserve += amount;
      extras.push('+' + amount + ' 发 ' + AMMO_DEFS[grp].name);
      updateHudAmmo();
    }
    if (type === 'crate') raid.crates++;
    if (type === 'safe') raid.safes++;
    Sound.buy();
    showLootToasts(got, extras, type, gun);
    if (gun) addSystemFeed('武器箱开出 ' + gun.name + ' · 撤离后自动入仓');
    if (!got.length && !extras.length && !gun) addSystemFeed('容器已空');
    updateRaidHudStatic();
  }

  // —— 干员专属道具（Q） ——
  function useGadget() {
    if (game.phase !== 'playing' || player.dead) return;
    const op = activeOp();
    const gd = GADGETS[op.id];
    if (!gd) return;
    if (game.gadgetCd > 0) { Sound.deny(); return; }
    game.gadgetCd = gd.cd;
    raid.gadgetUses++;
    const dir = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const start = camera.position.clone().addScaledVector(dir, 0.5);
    if (op.id === 'weilong') {
      player.gadgetBoostT = 6;
      Sound.footstep(true);
    } else if (op.id === 'honglang') {
      for (let i = 0; i < 3; i++) {
        const d = dir.clone(); d.x += rand(-0.04, 0.04); d.y += 0.06 + i * 0.02; d.z += rand(-0.04, 0.04);
        spawnGrenade(start.clone(), d.normalize().multiplyScalar(26 + i * 2), { fuse: 0.42 + i * 0.1, radius: 4.2, damage: 140, owner: 'player' });
      }
      Sound.switchGun();
    } else if (op.id === 'fengyi') {
      player.hp = Math.min(player.maxHp, player.hp + 45);
      player.bleed = 0;
      Sound.buy();
      updateVitalsHUD();
    } else if (op.id === 'luna') {
      game.revealT = 9;
      Sound.ui();
    } else if (op.id === 'muyang') {
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 13) { e.stunT = 3; e.alerted = true; e.aware = 1; }
      }
      spawnExplosion(new T.Vector3(player.pos.x, player.feetY + 1.2, player.pos.z));
      Sound.explosion(10);
    } else if (op.id === 'wululu') {
      const wh = worldRaycast(start.x, start.y, start.z, dir.x, dir.y, dir.z, 22);
      const tx = wh ? start.x + dir.x * wh.t : start.x + dir.x * 14;
      const tz = wh ? start.z + dir.z * wh.t : start.z + dir.z * 14;
      raid.fireZones.push({ x: tx, z: tz, r: 4.6, t: 3.2 });
      spawnSmokeSprite(new T.Vector3(tx, 0.6, tz), 3.2, 0.7, 0xff6a2a, 3.0);
      Sound.explosion(8);
    }
    addSystemFeed(op.name + ' · ' + gd.name);
    updateGadgetHUD();
  }

  // —— 近战 / 静默制服（F） ——
  function meleeAttack() {
    if (game.phase !== 'playing' || player.dead || player.healT > 0) return;
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    let best = null, bestD = 1e9;
    for (const e of enemies) {
      if (e.dead) continue;
      const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.2 || Math.abs(e.pos.y - player.feetY) > 1.3) continue;
      const front = (dx * fx + dz * fz) / (d || 1);
      if (front < 0.3) continue;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (!best) { Sound.dry(); return; }
    const ex = best.pos.x - player.pos.x, ez = best.pos.z - player.pos.z;
    const ed = Math.hypot(ex, ez) || 1;
    const eforward = (Math.sin(best.yaw) * ex + Math.cos(best.yaw) * ez) / ed; // >0 敌人正面对玩家
    const behind = eforward < -0.1;
    if (!best.alerted || (behind && (player.crouching || player.prone))) {
      best.hp = 1;
      hurtEnemy(best, 5, 'body', null, fx, fz, '近战制服', null);
      raid.stealthKills++;
      Sound.kill();
      addSystemFeed('静默制服 · ' + best.cfg.short);
      showKillPopup(false);
    } else {
      hurtEnemy(best, 62, 'body', null, fx, fz, '近战', null);
      Sound.hit(false);
      makingNoise(player.pos.x, player.pos.z, 8);
    }
  }

  // —— 药品（H 急救包 / T 绷带） ——
  function useMed(kind) {
    if (game.phase !== 'playing' || player.dead) return;
    if (player.healT > 0) return;
    if ((player.meds[kind] || 0) <= 0) { Sound.deny(); addSystemFeed(MED_DEFS[kind].name + ' 已用尽'); return; }
    player.meds[kind]--;
    if (kind === 'bandage') { player.bleed = 0; player.hp = Math.min(player.maxHp, player.hp + 10); }
    else if (kind === 'medkit') { player.bleed = 0; player.hp = Math.min(player.maxHp, player.hp + 55); }
    else if (kind === 'painkiller') { player.hp = Math.min(player.maxHp, player.hp + 25); player.painT = 12; }
    player.healT = 1.1;
    Sound.reload(1.1);
    updateVitalsHUD();
  }

  // —— 撤离点 / 容器交互 / 任务结算 ——
  function updateRaidHudStatic() {
    updateMedsHUD();
    updateGadgetHUD();
    updateRaidInvHUD();
  }
  function fmtBig(n) {
    n = Math.max(0, Math.round(n || 0));
    if (n >= 1000000000000) return (Math.round(n / 10000000000) / 100) + '万亿';
    if (n >= 100000000) return (Math.round(n / 1000000) / 100) + '亿';
    if (n >= 100000) return (Math.round(n / 100) / 10) + '万';
    return fmt(n);
  }
  function updateMedsHUD() {
    setText($('med-medkit'), fmtBig(player.meds.medkit || 0));
    setText($('med-bandage'), fmtBig(player.meds.bandage || 0));
    setText($('med-pain'), fmtBig(player.meds.painkiller || 0));
  }
  function updateGadgetHUD() {
    const op = activeOp(), gd = GADGETS[op.id];
    setText($('gadget-name'), gd ? gd.name : '道具');
    const cd = $('gadget-cd');
    if (cd) {
      cd.textContent = game.gadgetCd > 0.05 ? Math.ceil(game.gadgetCd) + 's' : '就绪';
      cd.classList.toggle('ready', game.gadgetCd <= 0.05);
    }
  }
  function updateRaidInvHUD() {
    const list = $('raid-inv-list'); if (!list) return;
    let gunVal = 0;
    raid.guns.forEach((gid) => { const w = WEAPON_MAP[gid]; if (w) gunVal += Math.round((w.price || 1000) * 0.6); });
    setText($('raid-inv-count'), (raid.items.length + raid.guns.length) + ' / ' + raid.maxSlots);
    setText($('raid-inv-value'), '估值 ' + fmt(raidItemTotal(raid.items) + gunVal));
    if (!raid.inventoryDirty) return;
    raid.inventoryDirty = false;
    list.innerHTML = '';
    if (!raid.items.length && !raid.guns.length) { list.innerHTML = '<div class="ri-empty">背包为空 · 搜刮保险箱、物资箱与武器箱</div>'; return; }
    raid.guns.forEach((gid) => {
      const w = WEAPON_MAP[gid]; if (!w) return;
      const row = document.createElement('div');
      row.className = 'ri-row gun';
      row.innerHTML = '<span style="color:#ffcf6a">' + w.name + '</span><em>枪械</em><b>' + fmt(Math.round((w.price || 1000) * 0.6)) + '</b>';
      list.appendChild(row);
    });
    raid.items.forEach((id) => {
      const it = ITEMS[id], r = RARITY[it.rarity];
      const row = document.createElement('div');
      row.className = 'ri-row';
      row.innerHTML = '<span style="color:' + r.color + '">' + it.name + '</span><em>' + r.name + '</em><b>' + fmt(it.value) + '</b>';
      list.appendChild(row);
    });
  }

  function updateRaid(dt, time) {
    if (game.phase !== 'playing' || player.dead) return;
    if (!raid.active) return;
    raid.time += dt;
    if (game.revealT > 0) game.revealT = Math.max(0, game.revealT - dt);
    if (game.gadgetCd > 0) game.gadgetCd = Math.max(0, game.gadgetCd - dt);
    if (player.gadgetBoostT > 0) player.gadgetBoostT = Math.max(0, player.gadgetBoostT - dt);
    if (player.painT > 0) player.painT = Math.max(0, player.painT - dt);
    if (player.healT > 0) player.healT = Math.max(0, player.healT - dt);
    // 流血
    if (player.bleed > 0 && player.hp > 0) {
      player.hp -= player.bleed * dt;
      if (Math.random() < dt * 2) hudDmgFlash = Math.min(1, hudDmgFlash + 0.08);
      if (player.hp <= 0) { player.hp = 0; playerDie(); return; }
    }
    // 超时失败
    if (raid.time >= raid.limit) { failRaid('行动超时 · 未能在规定时间内撤离'); return; }
    // 燃烧区
    for (let i = raid.fireZones.length - 1; i >= 0; i--) {
      const f = raid.fireZones[i];
      f.t -= dt;
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < f.r) { e.burnT = 0.7; e.alerted = true; e.aware = 1; }
      }
      if (Math.random() < dt * 10) spawnSmokeSprite(new T.Vector3(f.x + rand(-f.r, f.r) * 0.6, 0.4 + rand(0, 0.8), f.z + rand(-f.r, f.r) * 0.6), rand(0.6, 1.2), 0.5, 0xff7a2a, 0.6);
      if (f.t <= 0) raid.fireZones.splice(i, 1);
    }
    // 烟雾区持续喷涌
    for (let i = raid.smokeZones.length - 1; i >= 0; i--) {
      const s = raid.smokeZones[i];
      s.t -= dt;
      if (Math.random() < dt * 16) {
        const ang = rand(Math.PI * 2), rr = Math.sqrt(Math.random()) * s.r * 0.88;
        spawnSmokeSprite(new T.Vector3(s.x + Math.cos(ang) * rr, rand(0.4, 2.8), s.z + Math.sin(ang) * rr), rand(1.8, 3.4), 0.42, 0xe2e6e9, rand(1.8, 3.0));
      }
      if (s.t <= 0) raid.smokeZones.splice(i, 1);
    }
    // 撤离点状态与视觉
    raid.insideEx = null;
    for (const ex of raid.extracts) {
      const st = extractState(ex, raid.time);
      ex.open = st.open; ex.nextIn = st.nextIn; ex.left = st.left;
      ex.dist = Math.hypot(player.pos.x - ex.x, player.pos.z - ex.z);
      if (ex.visual) {
        const pul = 0.55 + Math.sin(time * 4) * 0.2;
        ex.visual.ringMat.color.setHex(st.open ? 0x74e3bb : 0x8a95a0);
        ex.visual.ringMat.opacity = st.open ? pul + 0.22 : 0.2;
        ex.visual.beamMat.color.setHex(st.open ? 0x74e3bb : 0x8a95a0);
        ex.visual.beamMat.opacity = st.open ? 0.12 + Math.sin(time * 3) * 0.04 : 0.025;
        ex.visual.glow.material.opacity = st.open ? 0.5 + Math.sin(time * 4) * 0.18 : 0.1;
        for (const p of ex.visual.puffs) {
          p.phase += dt * 0.16; if (p.phase > 1) p.phase -= 1;
          const ph = p.phase;
          p.sp.position.set(ex.x + Math.sin(ph * 5 + ex.x) * 0.4, 1 + ph * 5.5, ex.z + Math.cos(ph * 4) * 0.4);
          const s = 1.2 + ph * 2.6; p.sp.scale.set(s, s, 1);
          p.sp.material.opacity = st.open ? Math.sin(Math.min(1, ph * 1.1) * Math.PI) * 0.4 : 0;
        }
      }
      if (ex.dist < ex.r) raid.insideEx = ex;
    }
    // 撤离进度
    const ep = $('extract-progress');
    if (raid.insideEx && raid.insideEx.open && player.grounded) {
      raid.extracting = raid.insideEx;
      raid.extractProgress = Math.min(1, raid.extractProgress + dt / 8);
      if (ep) {
        ep.classList.remove('hidden');
        $('extract-fill').style.width = (raid.extractProgress * 100).toFixed(1) + '%';
        setText($('extract-count'), Math.max(0, 8 * (1 - raid.extractProgress)).toFixed(1));
        setText($('extract-name'), raid.insideEx.name);
      }
      if (raid.extractProgress >= 1) { completeExtraction(); return; }
    } else {
      raid.extracting = raid.insideEx && raid.insideEx.open ? raid.insideEx : null;
      raid.extractProgress = Math.max(0, raid.extractProgress - dt * 0.7);
      if (ep) {
        if (raid.insideEx && !raid.insideEx.open) {
          ep.classList.remove('hidden');
          $('extract-fill').style.width = '0%';
          setText($('extract-name'), raid.insideEx.name + '（未开启）');
          setText($('extract-count'), '--');
        } else ep.classList.add('hidden');
      }
    }
    // 容器交互
    let target = null, bestD = 2.5;
    if (!player.prone) {
      for (const c of raid.containers) {
        if (c.opened) continue;
        if (Math.abs(player.feetY) > 0.6) continue;
        const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z);
        if (d < bestD) { bestD = d; target = c; }
      }
    }
    const prevInteract = raid.interact;
    raid.interact = target;
    const ip = $('interact-prompt');
    if (ip) {
      if (target) {
        ip.classList.remove('hidden');
        const nm = CONTAINERS[target.type].name;
        if (keys.KeyF) {
          if (raid.holdTarget !== target) { raid.holdTarget = target; raid.holdT = 0; }
          raid.holdT += dt / target.hold;
          if (raid.holdT >= 1) { raid.holdT = 0; raid.holdTarget = null; openContainer(target); }
        } else { raid.holdT = 0; raid.holdTarget = null; }
        if (raid.holdTarget === target) {
          setText($('interact-text'), '正在开启 ' + nm + ' …');
          $('interact-fill').style.width = clamp(raid.holdT * 100, 0, 100).toFixed(1) + '%';
        } else {
          $('interact-text').innerHTML = '按住 <kbd>F</kbd> 搜刮 ' + nm;
          $('interact-fill').style.width = '0%';
        }
      } else {
        ip.classList.add('hidden');
        raid.holdT = 0; raid.holdTarget = null;
      }
    } else if (prevInteract) {
      raid.holdT = 0; raid.holdTarget = null;
    }
    // 撤离面板文本
    updateExtractPanel();
  }

  function updateExtractPanel() {
    const el = $('extract-panel'); if (!el || !raid.extracts.length) return;
    let html = '<div class="xp-head"><span>撤离点 EXTRACT</span><b>' + fmtTime(Math.max(0, raid.limit - raid.time)) + '</b></div>';
    raid.extracts.forEach((ex) => {
      const st = ex.open ? '<b class="xp-open">开启 ' + Math.ceil(ex.left) + 's</b>' : '<b class="xp-closed">' + Math.ceil(ex.nextIn) + 's 后开启</b>';
      html += '<div class="xp-row' + (ex.open ? ' open' : '') + '"><span class="xp-name">' + ex.name + '</span><span class="xp-dist">' + Math.round(ex.dist) + 'm</span>' + st + '</div>';
    });
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // —— 结算：成功撤离 / 失败 ——
  function evalQuests(metrics, mult) {
    const finished = [];
    meta.quests.active.forEach((qid) => {
      const q = QUEST_DEFS[qid]; if (!q) return;
      const add = metrics[q.metric] || 0;
      meta.quests.prog[qid] = (meta.quests.prog[qid] || 0) + add;
      if (meta.quests.prog[qid] >= q.target) finished.push(qid);
    });
    let rewardTotal = 0;
    finished.forEach((qid) => {
      const q = QUEST_DEFS[qid];
      const rw = Math.round(q.reward * (mult || 1));
      rewardTotal += rw;
      game.coins += rw;
      meta.quests.active = meta.quests.active.filter((x) => x !== qid);
      if (!meta.quests.done.includes(qid)) meta.quests.done.push(qid);
    });
    return { finished, rewardTotal };
  }

  function completeExtraction() {
    if (!raid.active) return;
    raid.active = false;
    // 物品入仓
    const brought = raid.items.slice();
    brought.forEach((id) => { meta.stash[id] = (meta.stash[id] || 0) + 1; });
    const totalValue = raidItemTotal(brought);
    // 武器箱抽出的枪械入仓（已拥有则按 60% 折现）
    const gunIds = raid.guns.slice();
    const gunSold = [];
    gunIds.forEach((gid) => {
      const w = WEAPON_MAP[gid]; if (!w) return;
      if (meta.weapons.includes(gid)) {
        const gain = Math.round((w.price || 1000) * 0.6);
        game.coins += gain;
        gunSold.push(w.name + ' 已拥有 → 折现 +' + fmt(gain));
      } else {
        meta.weapons.push(gid);
      }
    });
    // 保留剩余装备状态（无限库存时始终满耐久保留）
    if (player.armorItem) {
      const idx = meta.armors.indexOf(player.armorItem.src);
      if (meta.gearUnlimited) { if (idx >= 0) meta.armors[idx].dur = player.armorItem.max; }
      else if (idx >= 0) { if (player.armorItem.dur > 1) meta.armors[idx].dur = Math.round(player.armorItem.dur); else meta.armors.splice(idx, 1); }
    }
    if (player.helmet) {
      const idx = meta.helmets.indexOf(player.helmet.src);
      if (meta.gearUnlimited) { if (idx >= 0) meta.helmets[idx].dur = player.helmet.max; }
      else if (idx >= 0) { if (player.helmet.dur > 1) meta.helmets[idx].dur = Math.round(player.helmet.dur); else meta.helmets.splice(idx, 1); }
    }
    meta.meds = { bandage: player.meds.bandage || 0, medkit: player.meds.medkit || 0, painkiller: player.meds.painkiller || 0 };
    const grp = playerAmmoGroup();
    meta.ammo[grp] = Math.max(0, Math.round(player.reserve));
    // 任务结算
    const highCount = brought.reduce((acc, id) => acc + (ITEMS[id] && ITEMS[id].rarity === 'high' ? 1 : 0), 0);
    const cfg = MAP_RAID[currentMapId] || { mult: 1, diff: '普通' };
    const res = evalQuests({ crates: raid.crates, safes: raid.safes, kills: raid.kills, pmcs: raid.pmcKills, high: highCount, extracts: 1 }, cfg.mult);
    meta.stats.extracts++;
    if (totalValue > meta.stats.bestValue) meta.stats.bestValue = totalValue;
    saveGame();
    // 展示结算
    game.phase = 'extract';
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    $('lock-hint').classList.add('hidden');
    $('scope-overlay').classList.add('hidden');
    $('hud').classList.remove('scoped');
    $('view-mode-tag').classList.add('hidden');
    setText($('ex-value'), fmt(totalValue + gunIds.reduce((a, gid) => a + Math.round(((WEAPON_MAP[gid] || {}).price || 1000) * 0.6), 0)));
    setText($('ex-count'), String(brought.length + gunIds.length));
    setText($('ex-kills'), String(raid.kills) + (raid.stealthKills ? '（静默 ' + raid.stealthKills + '）' : ''));
    setText($('ex-time'), fmtTime(raid.time));
    setText($('ex-quest'), res.rewardTotal > 0 ? '+' + fmt(res.rewardTotal) : '—');
    setText($('ex-map'), MAPS[currentMapId].name + ' · ' + cfg.diff);
    const list = $('ex-items');
    if (list) {
      let html = '';
      gunIds.forEach((gid) => {
        const w = WEAPON_MAP[gid]; if (!w) return;
        html += '<span class="ex-item" style="border-color:#ffcf6a88;color:#ffcf6a">枪械 · ' + w.name + ' <b>' + fmt(Math.round((w.price || 1000) * 0.6)) + '</b></span>';
      });
      gunSold.forEach((t) => { html += '<span class="ex-item" style="border-color:#e8b34f44;color:#e2c184">' + t + '</span>'; });
      if (brought.length) {
        const counts = {};
        brought.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
        html += Object.keys(counts).map((id) => {
          const it = ITEMS[id], r = RARITY[it.rarity];
          return '<span class="ex-item" style="border-color:' + r.color + '55;color:' + r.color + '">' + it.name + (counts[id] > 1 ? ' ×' + counts[id] : '') + ' <b>' + fmt(it.value * counts[id]) + '</b></span>';
        }).join('');
      }
      list.innerHTML = html || '<span class="ex-none">本次未带出物资</span>';
    }
    const ql = $('ex-quests');
    if (ql) ql.innerHTML = res.finished.length ? res.finished.map((qid) => '<span class="ex-qdone">✓ ' + QUEST_DEFS[qid].name + ' · +' + Math.round(QUEST_DEFS[qid].reward * cfg.mult) + '</span>').join('') : '<span class="ex-none">无已完成任务</span>';
    const sm = $('extract-screen'); if (sm) sm.classList.remove('hidden');
    Sound.buy();
    clearRaid();
    raidRoot.visible = false;
  }

  // 失败：丢失本次携带物资与装备（阵亡 / 超时）
  function loseRaidGear() {
    let lostGear = 0;
    // 弹药与药品随行携带：普通模式全部丢失；无限补给模式下不扣减
    if (!meta.gearUnlimited) {
      meta.meds = { bandage: 0, medkit: 0, painkiller: 0 };
      const grp = playerAmmoGroup();
      meta.ammo[grp] = 0;
    }
    // 带出的仓库武器丢失
    if (player.raidWeapon && player.raidWeapon.fromStash) {
      const idx = meta.weapons.indexOf(player.raidWeapon.id);
      if (idx >= 0) meta.weapons.splice(idx, 1);
      lostGear += WEAPON_PRICES[player.raidWeapon.id] || 1000;
    }
    if (player.armorItem) {
      const idx = meta.armors.indexOf(player.armorItem.src);
      if (meta.gearUnlimited) { if (idx >= 0) meta.armors[idx].dur = player.armorItem.max; }
      else {
        if (idx >= 0) meta.armors.splice(idx, 1);
        lostGear += (player.armorItem.def.price || 0) * 0.6;
      }
    }
    if (player.helmet) {
      const idx = meta.helmets.indexOf(player.helmet.src);
      if (meta.gearUnlimited) { if (idx >= 0) meta.helmets[idx].dur = player.helmet.max; }
      else {
        if (idx >= 0) meta.helmets.splice(idx, 1);
        lostGear += (player.helmet.def.price || 0) * 0.6;
      }
    }
    meta.stats.deaths++;
    let gunVal = 0;
    raid.guns.forEach((gid) => { const w = WEAPON_MAP[gid]; if (w) gunVal += Math.round((w.price || 1000) * 0.6); });
    return Math.round(raidItemTotal(raid.items) + lostGear + gunVal);
  }

  function failRaid(reason) {
    if (!raid.active && game.phase === 'dead') return;
    raid.failed = reason || '行动失败';
    player.dead = true; player.hp = 0;
    mouse.fire = false; mouse.ads = false; W.adsTarget = 0;
    for (const k in keys) keys[k] = false;
    const lostValue = loseRaidGear();
    saveGame();
    game.phase = 'dead';
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    $('lock-hint').classList.add('hidden');
    $('scope-overlay').classList.add('hidden');
    $('hud').classList.remove('scoped');
    $('view-mode-tag').classList.add('hidden');
    renderer.toneMappingExposure = mapExposure();
    setText($('death-title'), reason || '干员阵亡');
    setText($('death-kills'), String(raid.kills));
    setText($('death-wave'), fmtTime(raid.time));
    setText($('death-coins'), fmt(game.coins));
    setText($('death-best'), fmt(lostValue));
    setText($('death-sub'), (reason || ('你倒在了' + MAPS[currentMapId].name)) + '。本次带出的物资与装备已全部丢失，仓库物资保留。');
    const lost = $('death-lost');
    if (lost) {
      let html = raid.guns.map((gid) => {
        const w = WEAPON_MAP[gid];
        return w ? '<span class="ex-item lost" style="border-color:#ffcf6a44;color:#ffcf6a">枪械 ' + w.name + '</span>' : '';
      }).join('');
      html += raid.items.map((id) => {
        const it = ITEMS[id], r = RARITY[it.rarity];
        return '<span class="ex-item lost" style="border-color:' + r.color + '44;color:' + r.color + '">' + it.name + '</span>';
      }).join('');
      const gearChips = [];
      if (player.raidWeapon && player.raidWeapon.fromStash) gearChips.push('主武器 ' + (WEAPON_MAP[player.raidWeapon.id] ? WEAPON_MAP[player.raidWeapon.id].name : ''));
      if (player.armorItem) gearChips.push(player.armorItem.def.name);
      if (player.helmet) gearChips.push(player.helmet.def.name);
      gearChips.push('随身药品与弹药');
      html += gearChips.map((t) => '<span class="ex-item lost" style="border-color:#9a5a4a55;color:#d8a090">' + t + '</span>').join('');
      lost.innerHTML = html || '<span class="ex-none">本次未带出可回收物资</span>';
    }
    const ds = $('death-screen'); if (ds) ds.classList.remove('hidden');
    Sound.deny();
    clearRaid();
    raidRoot.visible = false;
  }
  function updateMuteUI() {
    const mh = $('mute-hint');
    if (mh) mh.innerHTML = '<kbd>M</kbd> 音效' + (game.muted ? '关' : '开');
    const mb = $('btn-pause-mute');
    if (mb) mb.textContent = game.muted ? '已静音' : '开启';
  }

  const player = {
    pos: new T.Vector3(GATE_POS.x, 0, GATE_POS.z), vel: new T.Vector3(), yaw: 0, pitch: 0,
    eyeH: 1.68, eyeY: 1.68, feetY: 0, vy: 0, grounded: true, crouching: false, prone: false, sprinting: false,
    moveSpeed: 0, stepPhase: 0, stepT: 0, bobX: 0, bobY: 0, bobRoll: 0, landDip: 0, landVel: 0,
    hp: 100, maxHp: 100, armor: 0, maxArmor: 0, dead: false, lastDamageT: -99, shake: 0,
    recoilPitch: 0, recoilYaw: 0, thirdPerson: false, rig: null, throwT: -1, throwReleased: false, throwKind: 'frag', raycaster: null,
    // 撤离模式扩展
    armorItem: null, helmet: null, bleed: 0, bleedT: 0, reserve: 0, meds: { bandage: 0, medkit: 0, painkiller: 0 },
    healT: 0, healKind: '', gadgetBoostT: 0, painT: 0, hitCount: 0,
    // 基础操作：探头与滑铲
    lean: 0, leanT: 0, slideT: 0, slideX: 0, slideZ: 0
  };
  const keys = {};
  const mouse = { fire: false, ads: false };
  const W = {
    def: null, cooldown: 0, reloading: false, reloadT: 0, reloadDur: 0, bloom: 0, switching: 0, switchTo: null,
    ads: 0, adsTarget: 0, autoReloadT: -1, dryCd: 0
  };
  const ammoState = {};

  const viewRoot = new T.Group();
  camera.add(viewRoot);
  const viewFlashLight = new T.PointLight(0xffc47e, 0, 18, 2);
  viewFlashLight.position.set(0.12, -0.08, -0.55);
  camera.add(viewFlashLight);
  // 视图模型补光（只照亮近处的枪械与手臂，让金属细节更清晰）
  const gunFillLight = new T.PointLight(0xffe9d2, 2.8, 3.4, 2);
  gunFillLight.position.set(0.42, 0.22, 0.28);
  camera.add(gunFillLight);
  const VM_SCALE = 0.82;
  const vm = {
    holder: null, info: null, time: 0, mouseDX: 0, mouseDY: 0, kickZ: 0, kickZV: 0, kickR: 0, kickRV: 0,
    lower: 0, lowerTarget: 0, sprintT: 0, actionT: -1, actionDur: 0, actionKind: '', flashT: 0, cache: {}
  };
  // 第三人称干员
  player.rig = createSoldier({
    uniform: 'olive', carrier: GM.olive, carrier2: GM.polymer2, helmet: GM.polymer2, accent: 0x58d6ad,
    goggles: GM.lensBlue, gloves: GM.gloveTan, glovePad: GM.glovePad, weapon: 'rifle', backpack: true, player: true, armband: false,
    headgear: 'helmet', nvg: true, scarf: 0x56684a, radio: true
  });
  player.rig.root.visible = false;
  scene.add(player.rig.root);

  /* ---------- 可选干员（真实三角洲干员，各自配枪与被动） ---------- */
  const OP_ORDER = ['weilong', 'honglang', 'fengyi', 'luna', 'muyang', 'wululu'];
  const OPERATORS = {
    weilong: {
      id: 'weilong', name: '威龙', en: 'WEI LONG', role: '突击兵', weapon: 'm4a1', badge: '威', accent: 0x58d6ad,
      passive: '机动突进 · 移动速度 +10%', bonus: { move: 1.1, recoil: 1, reload: 1, regen: 1, armor: 0, grenades: 0 },
      look: { uniform: 'olive', carrier: GM.olive, carrier2: GM.polymer2, helmet: GM.polymer2, accent: 0x58d6ad, goggles: GM.lensBlue, gloves: GM.gloveTan, glovePad: GM.glovePad, headgear: 'helmet', nvg: true, scarf: 0x56684a, radio: true, backpack: true }
    },
    honglang: {
      id: 'honglang', name: '红狼', en: 'RED WOLF', role: '突击兵', weapon: 'scarh', badge: '狼', accent: 0xd0483a,
      passive: '火力压制 · 后坐力 -18%', bonus: { move: 1.02, recoil: 0.82, reload: 1, regen: 1, armor: 0, grenades: 0 },
      look: { uniform: 'tan', carrier: GM.fdeDark, carrier2: GM.polymer2, helmet: GM.polymer, accent: 0xd0483a, goggles: GM.lensAmber, gloves: GM.glove, glovePad: GM.glovePad, headgear: 'helmet', visor: true, beard: true, scarf: 0x8f2f25, bulk: 0, backpack: true }
    },
    fengyi: {
      id: 'fengyi', name: '蜂医', en: 'BEE MEDIC', role: '支援兵', weapon: 'mp5', badge: '医', accent: 0xe8b34f,
      passive: '战地医疗 · 恢复 +70% · 护甲 +10', bonus: { move: 1.04, recoil: 0.92, reload: 0.9, regen: 1.7, armor: 10, grenades: 0 },
      look: { uniform: 'olive', carrier: GM.olive, carrier2: GM.polymer2, helmet: GM.polymer2, accent: 0xe8b34f, goggles: GM.lensBlue, gloves: GM.glove, glovePad: GM.glovePad, headgear: 'cap', capMat: GM.polymer2, mask: 0x4b5449, medic: true, scarf: 0x3f6b5c, backpack: true }
    },
    luna: {
      id: 'luna', name: '露娜', en: 'LUNA', role: '侦察兵', weapon: 'awm', badge: '露', accent: 0x7fb5e6,
      passive: '精准射击 · 开镜更稳 · 换弹 -15%', bonus: { move: 1.03, recoil: 0.9, reload: 0.85, regen: 1, armor: 0, grenades: 0, spread: 0.8 },
      look: { uniform: 'dark', carrier: GM.polymer2, carrier2: GM.polymer2, helmet: GM.polymer, accent: 0x7fb5e6, goggles: GM.lensAmber, gloves: GM.glove, glovePad: GM.glovePad, headgear: 'hood', hoodMat: GM.fdeDark, scarf: 0x34404e, backpack: false, armband: false }
    },
    muyang: {
      id: 'muyang', name: '牧羊人', en: 'SHEPHERD', role: '工程兵', weapon: 'm249', badge: '牧', accent: 0xd08a3c,
      passive: '重装火力 · 护甲 +30 · 后坐力 -10%', bonus: { move: 0.94, recoil: 0.9, reload: 1, regen: 1, armor: 30, grenades: 0 },
      look: { uniform: 'tan', carrier: GM.olive, carrier2: GM.polymer2, helmet: GM.polymer, accent: 0xd08a3c, goggles: GM.lensAmber, gloves: GM.glove, glovePad: GM.glovePad, headgear: 'helmet', visor: true, beard: true, bulk: 1, radio: true, backpack: true }
    },
    wululu: {
      id: 'wululu', name: '乌鲁鲁', en: 'ULURU', role: '爆破兵', weapon: 'm870', badge: '乌', accent: 0xcf5a2a,
      passive: '爆破专家 · 手雷 +1 · 移速 +5%', bonus: { move: 1.05, recoil: 0.94, reload: 1, regen: 1, armor: 0, grenades: 1 },
      look: { uniform: 'dark', carrier: GM.fdeDark, carrier2: GM.polymer2, helmet: GM.polymer2, accent: 0xcf5a2a, goggles: GM.lensAmber, gloves: GM.gloveTan, glovePad: GM.glovePad, headgear: 'boonie', capMat: GM.uniTan, mask: 0x2f352f, beard: true, scarf: 0x7a4a2a, radio: true, backpack: true }
    }
  };
  // 干员皮肤（结合三角洲干员风格的涂装）：覆盖外观颜色/头饰，并同步第一人称手臂迷彩
  const SKINS = {
    default: { name: '经典原皮', en: 'CLASSIC', desc: '干员默认作战涂装', tint: 0xffffff, camo: 'camoOlive', look: {} },
    jinyan: { name: '赤焰·威龙', en: 'BLAZE', desc: '黑红金配色 · 突击风格', tint: 0xffb08a, camo: 'camoDark', look: { uniform: 'dark', accent: 0xffb63a, goggles: GM.lensAmber, scarf: 0xd0483a, carrier: GM.fdeDark, nvg: true } },
    anying: { name: '暗影·红狼', en: 'SHADOW', desc: '玄黑战甲 · 红色目镜', tint: 0xff9d90, camo: 'camoDark', look: { uniform: 'dark', accent: 0xff3b30, goggles: GM.lensAmber, scarf: 0x1c1c22, visor: true, bulk: 1 } },
    mint: { name: '薄荷·蜂医', en: 'MINT', desc: '清爽青绿 · 战地医疗', tint: 0x9df0d8, camo: 'camoTan', look: { uniform: 'tan', accent: 0x3ee6b0, medic: true, scarf: 0x2f8f6f, goggles: GM.lensBlue, headgear: 'cap' } },
    xinghui: { name: '星辉·露娜', en: 'STARLIGHT', desc: '深蓝紫调 · 侦察兜帽', tint: 0xb9a8ff, camo: 'camoDark', look: { uniform: 'dark', accent: 0x9a7bff, scarf: 0x2a2f66, headgear: 'hood', hoodMat: GM.fdeDark, goggles: GM.lensBlue } },
    huangmo: { name: '荒漠·牧羊人', en: 'DESERT', desc: '沙棕重装 · 工程风格', tint: 0xffe2b0, camo: 'camoTan', look: { uniform: 'tan', accent: 0xe0a040, bulk: 1, beard: true, headgear: 'helmet', visor: true, scarf: 0x8a6a45 } },
    rongyan: { name: '熔岩·乌鲁鲁', en: 'MAGMA', desc: '炭黑熔橙 · 爆破专家', tint: 0xffb38a, camo: 'camoDark', look: { uniform: 'dark', accent: 0xff6a1a, scarf: 0x8f2f25, headgear: 'boonie', capMat: GM.uniTan, mask: 0x2f352f } },
    xueyuan: { name: '雪原特勤', en: 'ARCTIC', desc: '雪地浅色 · 冰蓝目镜', tint: 0xcfe9ff, camo: 'camoTan', look: { uniform: 'tan', accent: 0x6fd8ff, goggles: GM.lensBlue, scarf: 0xd7e6f0, carrier: GM.olive } },
    cyber: { name: '赛博霓虹', en: 'CYBER', desc: '紫电青蓝 · 未来科技', tint: 0x8fd9ff, camo: 'camoDark', look: { uniform: 'dark', accent: 0x00e5ff, goggles: GM.lensBlue, visor: true, scarf: 0x6a2cff, nvg: true } },
    gold: { name: '黄金典藏', en: 'GOLD', desc: '黑金配色 · 典藏外观', tint: 0xffe08a, camo: 'camoDark', look: { uniform: 'dark', accent: 0xffd24a, goggles: GM.lensAmber, scarf: 0x8a6a1f, bulk: 1 } }
  };
  const SKIN_ORDER = ['default', 'jinyan', 'anying', 'mint', 'xinghui', 'huangmo', 'rongyan', 'xueyuan', 'cyber', 'gold'];
  function activeSkin() { return SKINS[game.skin] || SKINS.default; }
  function applySkinTint() {
    const sk = activeSkin();
    if (GM.sleeve) {
      GM.sleeve.map = TEX[sk.camo] || TEX.camoOlive;
      GM.sleeve.color.setHex(sk.tint === undefined ? 0xffffff : sk.tint);
      GM.sleeve.needsUpdate = true;
    }
  }
  function skinLook(baseLook) {
    return Object.assign({}, baseLook, activeSkin().look || {});
  }
  function activeOp() { return OPERATORS[game.operator] || OPERATORS.weilong; }

  function applyOperator(id) {
    const op = OPERATORS[id] || OPERATORS.weilong;
    game.operator = op.id;
    applySkinTint();
    if (player.rig) {
      scene.remove(player.rig.root);
      player.rig.root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
      if (player.rig.flash && player.rig.flash.material) player.rig.flash.material.dispose();
      if (player.rig.accentMat) player.rig.accentMat.dispose();
    }
    player.rig = createSoldier(Object.assign({ player: true, armband: false, accent: 0x58d6ad }, skinLook(op.look)));
    player.rig.root.visible = false;
    scene.add(player.rig.root);
    const wdef = WEAPON_MAP[op.weapon];
    if (wdef) {
      if (!game.owned.includes(op.weapon)) game.owned.push(op.weapon);
      game.current = op.weapon;
      game.weaponDirty = true;
      player.rig.setWeapon(weaponKindOf(wdef));
    }
    const vn = $('vital-op-name');
    if (vn) vn.textContent = 'G.T.I. ' + op.name;
    refreshWeaponBar();
    updateWeaponPanel();
  }

  function weaponKindOf(def) {
    if (!def) return 'rifle';
    if (def.model === 'awm') return 'sniper';
    if (def.model === 'm249') return 'lmg';
    if (def.model === 'mp5' || def.model === 'vector') return 'smg';
    if (def.model === 'm870') return 'shotgun';
    if (def.model === 'deagle') return 'pistol';
    return 'rifle';
  }

  function getViewGun(def) {
    if (!vm.cache[def.id]) {
      const holder = makeViewModel(def);
      viewRoot.add(holder);
      vm.cache[def.id] = holder;
    }
    return vm.cache[def.id];
  }
  // 消音器外观（按配件开关显示）
  function applySuppressorVisual(holder, def) {
    if (!holder) return;
    const gun = holder.userData.gun;
    const info = holder.userData.info;
    if (!gun || !info) return;
    if (!holder.userData.suppressor) {
      const supm = new T.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.72, roughness: 0.42 });
      const g = new T.CylinderGeometry(0.026, 0.028, 0.2, 12);
      const m = new T.Mesh(g, supm);
      m.rotation.x = Math.PI / 2;
      m.position.set(0, 0.044, (info.muzzleZ || -0.5) - 0.09);
      m.visible = false;
      gun.add(m);
      holder.userData.suppressor = m;
    }
    holder.userData.suppressor.visible = !!def.suppressed;
  }

  function equipWeapon(id) {
    const base = WEAPON_MAP[id];
    if (!base) return;
    const def = effDef(base);
    if (vm.holder) vm.holder.visible = false;
    W.def = def;
    game.current = id;
    if (ammoState[id] === undefined) ammoState[id] = def.mag;
    W.reloading = false; W.reloadT = 0; W.reloadDur = 0; W.cooldown = 0; W.bloom = 0; W.switching = 0; W.switchTo = null; W.autoReloadT = -1; W.dryCd = 0;
    W.ads = 0; W.adsTarget = 0; mouse.ads = false;
    const holder = getViewGun(base);
    const info = holder.userData.info;
    vm.holder = holder; vm.info = info;
    holder.visible = true;
    applySuppressorVisual(holder, def);
    vm.actionT = -1; vm.kickZ = 0; vm.kickZV = 0; vm.kickR = 0; vm.kickRV = 0; vm.mouseDX = 0; vm.mouseDY = 0;
    if (info.mag) { info.mag.position.copy(info.magHome); info.mag.rotation.x = 0; }
    if (info.pump) info.pump.position.copy(info.pumpHome);
    if (info.bolt) { info.bolt.position.copy(info.boltHome); info.bolt.rotation.set(0, 0, 0); }
    if (info.armL) info.armL.position.set(0, 0, 0);
    if (player.rig) player.rig.setWeapon(weaponKindOf(def));
    const rb = $('reload-box'); if (rb) rb.classList.add('hidden');
    game.weaponDirty = false;
    refreshWeaponBar();
    updateWeaponPanel();
    updateHudAmmo();
  }

  function requestSwitch(id) {
    if (!game.owned.includes(id) || id === game.current || W.switching > 0 || player.dead || game.phase !== 'playing') return;
    W.switching = 0.36; W.switchTo = id; W.adsTarget = 0; mouse.ads = false; W.reloading = false; mouse.fire = false; W.autoReloadT = -1;
    vm.lowerTarget = 1;
    $('reload-box').classList.add('hidden');
    Sound.switchGun();
  }

  function cycleWeapon(dir) {
    const owned = WEAPONS.filter((w) => game.owned.includes(w.id));
    if (owned.length < 2) return;
    let idx = owned.findIndex((w) => w.id === game.current);
    idx = (idx + dir + owned.length) % owned.length;
    requestSwitch(owned[idx].id);
  }

  function startReload() {
    const def = W.def;
    if (!def || W.reloading || W.switching > 0 || player.dead || player.throwT >= 0) return;
    if ((ammoState[def.id] || 0) >= def.mag) return;
    if (player.reserve <= 0) { if (W.dryCd <= 0) { Sound.dry(); W.dryCd = 0.6; addSystemFeed('备弹耗尽 · 仅可近战或撤离'); } return; }
    W.reloading = true; W.reloadT = 0; W.reloadDur = def.reload * (activeOp().bonus.reload || 1);
    W.adsTarget = 0; mouse.ads = false; mouse.fire = false; W.autoReloadT = -1;
    Sound.reload(def.reload, def.pump);
    $('reload-box').classList.remove('hidden');
    $('reload-fill').style.width = '0%';
  }

  function currentSpread(def) {
    const adsK = W.ads;
    let s = lerp(def.spread, def.adsSpread, adsK);
    const mv = clamp(player.moveSpeed / 4.6, 0, 1.6);
    s += mv * (1.55 - adsK * 0.95);
    if (!player.grounded) s += 2.0 * (1 - adsK * 0.5);
    if (player.crouching || player.prone) s *= 0.72;
    s += W.bloom * (0.5 + 0.35 * (1 - adsK));
    s *= (activeOp().bonus.spread || 1);
    return s;
  }

  function tryFire() {
    const def = W.def;
    if (!def || game.phase !== 'playing' || !game.locked || player.dead || W.reloading || W.switching > 0 || player.throwT >= 0 || player.sprinting || player.slideT > 0) return;
    if (W.cooldown > 0) return;
    if ((ammoState[def.id] || 0) <= 0) {
      if (W.dryCd <= 0) { Sound.dry(); W.dryCd = 0.3; }
      if (!W.reloading) startReload();
      return;
    }
    ammoState[def.id]--;
    const cd = 60 / def.rpm;
    W.cooldown = def.bolt ? Math.max(cd, 1.02) : def.pump ? Math.max(cd, 0.72) : cd;
    fireShot(def);
    W.autoReloadT = (ammoState[def.id] || 0) <= 0 ? 0.28 : -1;
    updateHudAmmo();
  }

  function fireShot(def) {
    camera.updateMatrixWorld(true);
    const origin = camera.position.clone();
    const q = camera.quaternion;
    const baseDir = new T.Vector3(0, 0, -1).applyQuaternion(q);
    const right = new T.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(q);
    _fwd.copy(baseDir);
    const spreadRad = currentSpread(def) * deg;
    let muzzlePos = new T.Vector3();
    if (player.thirdPerson && player.rig && player.rig.muzzle) {
      player.rig.root.updateMatrixWorld(true);
      player.rig.muzzle.getWorldPosition(muzzlePos);
    } else if (vm.info && vm.info.muzzle) {
      vm.info.muzzle.getWorldPosition(muzzlePos);
    } else {
      muzzlePos.copy(origin).addScaledVector(baseDir, 0.6).addScaledVector(right, 0.16).addScaledVector(up, -0.12);
    }
    const ray = player.raycaster || (player.raycaster = new T.Raycaster());
    let anyHit = false, anyHead = false, anyKill = false;
    const pellets = def.pellets || 1;
    for (let p = 0; p < pellets; p++) {
      const dir = baseDir.clone();
      if (spreadRad > 0.00005) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * spreadRad * (pellets > 1 ? 1 : 0.92);
        dir.addScaledVector(right, Math.cos(ang) * rad).addScaledVector(up, Math.sin(ang) * rad).normalize();
      }
      const wh = worldRaycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 160);
      const worldT = wh ? wh.t : 160;
      ray.set(origin, dir);
      ray.far = worldT;
      const hits = hitList.length ? ray.intersectObjects(hitList, false) : [];
      let enemy = null, part = 'body', hitPoint = null, hitDist = worldT;
      if (hits.length) {
        const en = hits[0].object.userData.enemy;
        if (en && !en.dead) {
          enemy = en; part = hits[0].object.userData.part || 'body';
          hitPoint = hits[0].point.clone(); hitDist = hits[0].distance;
        }
      }
      if (enemy) {
        const f = def.falloff;
        let mult = 1;
        if (hitDist > f[0]) mult = lerp(1, f[2], clamp((hitDist - f[0]) / Math.max(1, f[1] - f[0]), 0, 1));
        let dmg = def.dmg * mult * (part === 'head' ? def.headMult : 1);
        spawnTracer(muzzlePos, hitPoint, false, 0.06);
        const killed = hurtEnemy(enemy, dmg, part, hitPoint, dir.x, dir.z, def.name);
        anyHit = true;
        if (part === 'head') anyHead = true;
        if (killed) anyKill = true;
      } else if (wh) {
        const end = new T.Vector3(origin.x + dir.x * wh.t, origin.y + dir.y * wh.t, origin.z + dir.z * wh.t);
        spawnImpact(end, wh.nx, wh.ny, wh.nz, wh.kind === 'ground' ? 'concrete' : 'hard');
        spawnTracer(muzzlePos, end, false, 0.065);
      } else {
        const end = origin.clone().addScaledVector(dir, 90);
        spawnTracer(muzzlePos, end, false, 0.065);
      }
    }
    if (anyHit) {
      Sound.hit(anyHead);
      showHitmarker(anyHead, anyKill);
    }
    // 后坐力、枪口焰与反馈
    const rc = activeOp().bonus.recoil || 1;
    W.bloom = Math.min(def.auto ? 1.9 : 2.8, W.bloom + (def.auto ? 0.26 : 0.85) * rc);
    player.recoilPitch += (0.42 + def.recoil * 0.4) * rc * deg * rand(0.8, 1.2);
    player.recoilYaw += rand(-1, 1) * def.recoil * rc * 0.25 * deg;
    vm.kickRV += 5.2 * def.recoil;
    vm.kickZV += 0.85 * def.recoil;
    vm.flashT = 0.05;
    if (vm.holder && vm.holder.userData.flash) {
      const fl = vm.holder.userData.flash;
      fl.rotation.z = rand(6.28);
      fl.scale.setScalar(rand(0.85, 1.25));
    }
    viewFlashLight.intensity = 16;
    Sound.shot(def, false, 0);
    makingNoise(origin.x, origin.z, def.suppressed ? 14 : 54);
    const shPos = origin.clone().addScaledVector(right, 0.16).addScaledVector(up, -0.13).addScaledVector(baseDir, 0.42);
    spawnShell(shPos, player.vel, right, baseDir);
    if (def.pump) { vm.actionT = 0; vm.actionDur = 0.6; vm.actionKind = 'pump'; Sound.reload(0, true); }
    if (def.bolt) { vm.actionT = 0; vm.actionDur = 0.82; vm.actionKind = 'bolt'; }
    if (player.thirdPerson && player.rig) player.rig.fire();
  }

  function updateWeapon(dt) {
    if (W.switching > 0) {
      W.switching -= dt;
      if (W.switching <= 0 && W.switchTo) {
        const to = W.switchTo; W.switchTo = null;
        equipWeapon(to);
        vm.lowerTarget = 0;
      }
    }
    const def = W.def;
    if (!def) return;
    W.cooldown = Math.max(0, W.cooldown - dt);
    W.bloom = damp(W.bloom, 0, 5.5, dt);
    if (W.dryCd > 0) W.dryCd -= dt;
    // 瞄准镜状态
    const canAds = mouse.ads && !player.sprinting && !W.reloading && W.switching <= 0 && !player.dead && player.throwT < 0 && game.locked;
    W.adsTarget = canAds ? 1 : 0;
    W.ads = damp(W.ads, W.adsTarget, 12, dt);
    // 换弹进度
    if (W.reloading) {
      W.reloadT += dt;
      const p = clamp(W.reloadT / W.reloadDur, 0, 1);
      $('reload-fill').style.width = (p * 100).toFixed(1) + '%';
      if (p >= 1) {
        W.reloading = false;
        const need = def.mag - (ammoState[def.id] || 0);
        const take = Math.min(need, player.reserve);
        ammoState[def.id] = (ammoState[def.id] || 0) + take;
        player.reserve -= take;
        $('reload-box').classList.add('hidden');
        updateHudAmmo();
      }
    }
    if (W.autoReloadT >= 0) {
      W.autoReloadT -= dt;
      if (W.autoReloadT < 0 && (ammoState[def.id] || 0) <= 0) startReload();
    }
    // 全自动开火
    if (mouse.fire && def.auto && game.locked) tryFire();
    // 投掷手雷动作
    if (player.throwT >= 0) {
      player.throwT += dt / 0.95;
      if (!player.throwReleased && player.throwT >= 0.6) {
        player.throwReleased = true;
        camera.updateMatrixWorld(true);
        const f = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const r = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const start = camera.position.clone().addScaledVector(f, 0.45).addScaledVector(r, 0.22);
        start.y += 0.05;
        const vel = f.clone().multiplyScalar(15.5).addScaledVector(AXIS_Y, 3.6).addScaledVector(player.vel, 0.55);
        if (player.throwKind === 'smoke') spawnGrenade(start, vel, { fuse: 1.7, radius: 0, damage: 0, owner: 'player', smoke: true });
        else spawnGrenade(start, vel, { fuse: 2.4, radius: 7.2, damage: 240, owner: 'player' });
      }
      if (player.throwT >= 1) player.throwT = -1;
    }
  }

  function updateViewmodel(dt) {
    vm.time += dt;
    const def = W.def, info = vm.info, holder = vm.holder;
    const third = player.thirdPerson;
    const scoped = !!(def && def.scope && W.ads > 0.8 && !third);
    const show = !!(holder && def) && game.phase === 'playing' && !player.dead && !third && !scoped;
    if (holder) holder.visible = show;
    viewRoot.visible = show;
    if (vm.flashT > 0) vm.flashT -= dt;
    if (holder && holder.userData.flash) holder.userData.flash.visible = vm.flashT > 0 && show;
    viewFlashLight.intensity = damp(viewFlashLight.intensity, 0, 30, dt);
    if (!show) return;
    const sdt = Math.min(dt, 0.034);
    vm.lower = damp(vm.lower, vm.lowerTarget + (W.switching > 0 ? 1 : 0), 13, sdt);
    vm.sprintT = damp(vm.sprintT, player.sprinting ? 1 : 0, 9, sdt);
    // 后坐力弹簧
    vm.kickZV += (-vm.kickZ * 280 - vm.kickZV * 26) * sdt; vm.kickZ += vm.kickZV * sdt;
    vm.kickRV += (-vm.kickR * 215 - vm.kickRV * 23) * sdt; vm.kickR += vm.kickRV * sdt;
    vm.mouseDX = damp(vm.mouseDX, 0, 10, sdt); vm.mouseDY = damp(vm.mouseDY, 0, 10, sdt);

    const adsE = W.ads * W.ads * (3 - 2 * W.ads);
    const hp = def.hip;
    const hipX = hp[0] + 0.01, hipY = hp[1] - 0.01, hipZ = hp[2] - (def.category === '手枪' ? 0.05 : 0.2);
    const adsZc = def.scope ? -0.3 : -0.285;
    let px = lerp(hipX, 0, adsE);
    let py = lerp(hipY, -def.sightY * VM_SCALE, adsE);
    let pz = lerp(hipZ, adsZc, adsE);
    let rx = lerp(def.hipRot[0], 0, adsE);
    let ry = lerp(def.hipRot[1], 0, adsE);
    let rz = lerp(def.hipRot[2], 0, adsE);

    // 行走摆动与呼吸
    const mv = clamp(player.moveSpeed / 5, 0, 1.4) * (player.grounded ? 1 : 0.15) * (1 - adsE * 0.86) * (def.scope ? 0.6 : 1);
    const bt = player.stepPhase;
    px += Math.cos(bt) * 0.010 * mv;
    py += -Math.abs(Math.sin(bt)) * 0.009 * mv + Math.sin(vm.time * 1.4) * 0.0022 * (1 - adsE * 0.7);
    rx += Math.sin(bt * 2) * 0.007 * mv;
    rz += Math.cos(bt) * 0.011 * mv;
    py -= player.landDip * 0.45 * (1 - adsE * 0.4);

    // 冲刺持枪姿态
    px -= 0.035 * vm.sprintT; py -= 0.045 * vm.sprintT; rx -= 0.12 * vm.sprintT; ry += 0.42 * vm.sprintT; rz += 0.26 * vm.sprintT;

    // 收枪（切枪）
    const low = Math.min(1.2, vm.lower);
    py -= 0.34 * low; rx -= 0.5 * low; rz += 0.16 * low;
    // 投掷手雷
    if (player.throwT >= 0) {
      const tk = Math.sin(clamp(player.throwT, 0, 1) * Math.PI);
      px -= 0.045 * tk; py -= 0.17 * tk; rx -= 0.32 * tk; rz -= 0.22 * tk;
    }

    // 换弹动作
    let leftY = 0, leftZ = 0, magDrop = 0, tiltK = 0;
    if (W.reloading) {
      const p = clamp(W.reloadT / W.reloadDur, 0, 1);
      tiltK = Math.sin(Math.min(1, p * 1.08) * Math.PI);
      rx -= 0.2 * tiltK; rz -= 0.38 * tiltK; py -= 0.04 * tiltK; px -= 0.025 * tiltK; ry += 0.12 * tiltK;
      if (p < 0.18) magDrop = smoothStep((p - 0.04) / 0.14);
      else if (p < 0.5) magDrop = 1;
      else if (p < 0.66) magDrop = 1 - smoothStep((p - 0.5) / 0.16);
      else magDrop = 0;
      const reach = Math.sin(clamp((p - 0.08) / 0.24, 0, 1) * Math.PI * 0.5) * (p < 0.8 ? 1 : 1 - smoothStep((p - 0.8) / 0.2));
      leftY = -0.16 * reach - 0.06 * magDrop;
      leftZ = 0.035 * reach + 0.045 * magDrop;
    }
    if (info.mag) {
      info.mag.position.y = info.magHome.y - magDrop * 0.26;
      info.mag.position.z = info.magHome.z + magDrop * 0.035;
      info.mag.rotation.x = magDrop * 0.35;
    }
    if (info.armL) info.armL.position.set(0, leftY, leftZ);

    // 泵动 / 栓动
    if (vm.actionT >= 0) {
      vm.actionT += sdt;
      const p = clamp(vm.actionT / vm.actionDur, 0, 1);
      const k = Math.sin(Math.min(1, p * 1.08) * Math.PI);
      if (vm.actionKind === 'pump' && info.pump) {
        info.pump.position.z = info.pumpHome.z + 0.08 * k;
        if (info.armL) { info.armL.position.z += 0.06 * k; info.armL.position.y -= 0.02 * k; }
        rz += 0.045 * Math.sin(p * Math.PI * 2);
      } else if (vm.actionKind === 'bolt' && info.bolt) {
        info.bolt.position.z = info.boltHome.z + 0.08 * k;
        info.bolt.rotation.z = -k * 0.95;
        rx += 0.06 * k; rz -= 0.24 * k; py -= 0.018 * k;
      }
      if (p >= 1) {
        vm.actionT = -1;
        if (info.pump) info.pump.position.copy(info.pumpHome);
        if (info.bolt) { info.bolt.position.copy(info.boltHome); info.bolt.rotation.set(0, 0, 0); }
      }
    } else {
      if (info.pump) info.pump.position.copy(info.pumpHome);
      if (info.bolt) { info.bolt.position.copy(info.boltHome); info.bolt.rotation.set(0, 0, 0); }
    }

    // 鼠标惯性摆动
    px += -vm.mouseDX * 0.00032 * (1 - adsE * 0.72);
    py += vm.mouseDY * 0.00026 * (1 - adsE * 0.72);
    ry += -vm.mouseDX * 0.0009 * (1 - adsE * 0.7);
    rx += -vm.mouseDY * 0.0008 * (1 - adsE * 0.7);

    // 后坐力
    pz += vm.kickZ;
    px += vm.kickR * 0.02;
    rx += vm.kickR;
    py += vm.kickR * 0.08;

    holder.position.set(px, py, pz);
    holder.rotation.set(rx, ry, rz);
  }

  /* ---------- 玩家动作与镜头 ---------- */
  function toggleCrouch() {
    if (player.dead) return;
    if (player.slideT > 0) { player.slideT = 0; player.crouching = false; Sound.ui(); return; }
    // 冲刺中按 C：滑铲
    if (player.sprinting && !player.prone && player.grounded && !player.crouching) {
      player.slideT = 0.78;
      player.crouching = true;
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      player.slideX = fx; player.slideZ = fz;
      Sound.footstep(true);
      return;
    }
    if (player.prone) { player.prone = false; player.crouching = true; }
    else player.crouching = !player.crouching;
    Sound.ui();
  }
  function toggleProne() {
    if (player.dead) return;
    player.prone = !player.prone;
    if (player.prone) player.crouching = false;
    Sound.ui();
  }
  function playerJump() {
    if (player.dead) return;
    if (player.prone) { player.prone = false; return; }
    if (!player.grounded) return;
    player.crouching = false;
    player.vy = 4.9; player.grounded = false;
    Sound.footstep(true);
  }
  function playerThrowGrenade(kind) {
    if (game.phase !== 'playing' || player.dead || player.throwT >= 0 || W.switching > 0) return;
    // 无限手雷 / 烟雾弹
    player.throwKind = kind === 'smoke' ? 'smoke' : 'frag';
    player.throwT = 0; player.throwReleased = false;
    W.adsTarget = 0; mouse.ads = false; mouse.fire = false;
    if (W.reloading) { W.reloading = false; $('reload-box').classList.add('hidden'); }
    if (player.rig) player.rig.throwGrenade();
    Sound.switchGun();
    updateHudGrenades();
  }
  function toggleThirdPerson() {
    player.thirdPerson = !player.thirdPerson;
    $('view-mode-tag').classList.toggle('hidden', !player.thirdPerson);
    Sound.ui();
  }

  function updatePlayer(dt) {
    if (game.invuln > 0) game.invuln = Math.max(0, game.invuln - dt);
    if (player.dead) {
      player.shake = damp(player.shake, 0, 5, dt);
      return;
    }
    const def = W.def;
    const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    let wishX = fwdX * f + rightX * s, wishZ = fwdZ * f + rightZ * s;
    const wl = Math.hypot(wishX, wishZ);
    if (wl > 1) { wishX /= wl; wishZ /= wl; }
    player.sprinting = !!(keys.ShiftLeft || keys.ShiftRight) && f > 0 && !player.prone && !player.crouching && W.adsTarget < 0.5 && !W.reloading && player.throwT < 0 && wl > 0.1;
    const bon = activeOp().bonus;
    let maxSpeed = 4.5 * (def ? def.moveMult : 1) * (bon.move || 1);
    if (player.prone) maxSpeed = 1.05;
    else if (player.crouching) maxSpeed = 2.6;
    else if (player.sprinting) maxSpeed = 6.7 * (def ? Math.max(0.9, def.moveMult) : 1) * (bon.move || 1);
    else if (W.ads > 0.5) maxSpeed = 3.2;
    if (player.throwT >= 0) maxSpeed = Math.min(maxSpeed, 2.2);
    if (player.gadgetBoostT > 0) maxSpeed *= 1.45;
    if (player.painT > 0) maxSpeed *= 1.08;
    if (player.bleed > 0) maxSpeed *= 0.92;
    // 探头（Q 左 / E 右）：仅站立或下蹲时可用
    const leanTarget = (player.prone || player.slideT > 0) ? 0 : ((keys.KeyQ ? -1 : 0) + (keys.KeyE ? 1 : 0));
    player.leanT = clamp(leanTarget, -1, 1);
    player.lean = damp(player.lean, player.leanT, 10, dt);
    // 滑铲：位移衰减，保持低姿态
    if (player.slideT > 0) {
      player.slideT -= dt;
      player.crouching = true;
      const sk = clamp(player.slideT / 0.75, 0, 1);
      const spd = lerp(2.4, 7.8, sk);
      player.vel.x = player.slideX * spd;
      player.vel.z = player.slideZ * spd;
      if (player.slideT <= 0) player.slideT = 0;
    } else {
      const accel = player.grounded ? 13 : 3.6;
      player.vel.x = damp(player.vel.x, wishX * maxSpeed, accel, dt);
      player.vel.z = damp(player.vel.z, wishZ * maxSpeed, accel, dt);
    }
    player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt;
    collideCircle(player.pos, 0.42, player.feetY);
    player.moveSpeed = Math.hypot(player.vel.x, player.vel.z);

    // 楼层 / 楼梯 / 跳跃：垂直运动
    const STEP_UP = 0.58;
    if (player.grounded) {
      const sup = supportAt(player.pos.x, player.pos.z, player.feetY + STEP_UP);
      if (sup >= player.feetY - 0.46) {
        player.feetY = sup;                       // 上台阶 / 沿楼梯坡面平滑升降 / 下楼梯
      } else {
        player.grounded = false; player.vy = 0;   // 走出边缘：开始下落
      }
    } else {
      player.vy -= 14.5 * dt;
      player.feetY += player.vy * dt;
      const sup = supportAt(player.pos.x, player.pos.z, player.feetY + 0.26);
      if (player.vy <= 0 && player.feetY <= sup) {
        const impactV = -player.vy;
        player.feetY = sup; player.vy = 0; player.grounded = true;
        player.landVel = clamp(impactV * 0.015, 0.02, 0.11);
        Sound.footstep(true);
        if (impactV > 6) emitParticles({ x: player.pos.x, y: player.feetY + 0.08, z: player.pos.z }, 5, 'dust', { spMin: 0.5, spMax: 1.6, life: 0.4, size: 0.05, grav: 3 });
      }
    }
    player.landDip = damp(player.landDip, 0, 10, dt) + player.landVel;
    player.landVel = 0;

    // 视点高度
    const eyeTarget = player.prone ? 0.44 : player.crouching ? 1.08 : 1.68;
    player.eyeH = damp(player.eyeH, eyeTarget, 11, dt);
    // 脚步
    if (player.grounded && player.moveSpeed > 0.6) {
      player.stepPhase += dt * (5.2 + player.moveSpeed * 1.45);
      player.stepT -= dt * player.moveSpeed;
      if (player.stepT <= 0) {
        player.stepT = player.sprinting ? 2.05 : 1.75;
        Sound.footstep(player.sprinting);
        if (player.sprinting) {
          emitParticles({ x: player.pos.x, y: 0.06, z: player.pos.z }, 2, 'dust', { spMin: 0.2, spMax: 0.8, life: 0.35, size: 0.04, grav: 1.5 });
          makingNoise(player.pos.x, player.pos.z, 10);
        }
      }
    }
    const moveK = clamp(player.moveSpeed / 4.6, 0, 1.45) * (1 - W.ads * 0.85) * (player.prone ? 0.3 : 1);
    if (player.grounded) {
      player.bobY = Math.sin(player.stepPhase * 2) * 0.02 * moveK;
      player.bobX = Math.cos(player.stepPhase) * 0.012 * moveK;
      player.bobRoll = Math.sin(player.stepPhase) * 0.0045 * moveK;
    } else {
      player.bobY = damp(player.bobY, 0, 8, dt);
      player.bobRoll = damp(player.bobRoll, 0, 8, dt);
    }
    player.recoilPitch = damp(player.recoilPitch, 0, 7.5, dt);
    player.recoilYaw = damp(player.recoilYaw, 0, 8, dt);
    player.shake = damp(player.shake, 0, 6, dt);
    // 脱战缓慢自愈（流血时不会自愈，护甲需回仓库修理/更换）
    const rg = bon.regen || 1;
    if (player.bleed <= 0 && clockTime - player.lastDamageT > 6 && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + 2.5 * rg * dt);
    player.eyeY = player.feetY + player.eyeH;
  }

  function updatePlayerRig(dt) {
    const rig = player.rig;
    if (!rig) return;
    const visible = player.thirdPerson && (game.phase === 'playing' || game.phase === 'paused' || game.phase === 'dead');
    rig.root.visible = visible;
    if (!visible) return;
    rig.root.position.set(player.pos.x, player.feetY, player.pos.z);
    rig.root.rotation.y = player.yaw + Math.PI;
    if (player.dead) {
      if (!rig.dead) rig.die(-1);
    } else {
      let stance = 'idle';
      if (player.prone) stance = 'prone';
      else if (player.crouching) stance = 'crouch';
      else if (!player.grounded) stance = 'jump';
      else if (player.moveSpeed > 0.9) stance = 'run';
      rig.setStance(stance);
      rig.setAiming(W.adsTarget > 0.5 && !player.sprinting && player.throwT < 0);
    }
    rig.update(dt);
    rig.poseRoot.rotation.z = -(player.lean || 0) * 0.22;
  }

  function updateCamera(dt) {
    if (game.phase === 'title' || game.phase === 'armory' || game.phase === 'drill' || game.phase === 'loading' || game.phase === 'deploy' || game.phase === 'stash' || game.phase === 'extract') {
      if (Math.abs(camera.fov - 52) > 0.05) { camera.fov = 52; camera.updateProjectionMatrix(); }
      const orb = (MAPS[currentMapId] && MAPS[currentMapId].orbit) || { cx: -2, cy: 9.4, cz: 23.5, rx: 17, rz: 7, ampY: 0.9, look: [-2, 4.6, -16] };
      const a = clockTime * 0.04;
      camera.position.set(orb.cx + Math.cos(a) * orb.rx, orb.cy + Math.sin(a * 1.3) * orb.ampY, orb.cz + Math.sin(a) * orb.rz);
      camera.lookAt(orb.look[0], orb.look[1], orb.look[2]);
      return;
    }
    if (player.dead) {
      // 阵亡：镜头倒地
      camera.position.y = damp(camera.position.y, player.feetY + 0.45, 3, dt);
      camera.rotation.z = damp(camera.rotation.z, 0.55, 3, dt);
      camera.rotation.x = damp(camera.rotation.x, player.pitch - 0.2, 3, dt);
      camera.updateMatrixWorld(true);
      return;
    }
    const def = W.def;
    const adsE = W.ads * W.ads * (3 - 2 * W.ads);
    if (player.thirdPerson) {
      const distWanted = lerp(3.15, 1.85, adsE);
      const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
      const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
      const pivotY = player.feetY + player.eyeH * 0.86 + 0.28 + (player.bobY || 0) * 0.4 - player.landDip * 0.5;
      const side = lerp(0.46, 0.3, adsE);
      let d = distWanted;
      for (let i = 0; i < 8; i++) {
        const cx = player.pos.x - fwdX * d + rightX * side, cz = player.pos.z - fwdZ * d + rightZ * side;
        if (!circleBlocked(cx, cz, 0.28)) break;
        d -= distWanted / 8;
      }
      d = Math.max(0.65, d);
      const lean3 = player.lean || 0;
      camera.position.set(player.pos.x - fwdX * d + rightX * (side + lean3 * 0.42), pivotY, player.pos.z - fwdZ * d + rightZ * (side + lean3 * 0.42));
      const sh = player.shake;
      camera.rotation.set(player.pitch + player.recoilPitch + (Math.random() - 0.5) * 0.02 * sh, player.yaw + player.recoilYaw + (Math.random() - 0.5) * 0.02 * sh, (player.bobRoll || 0) * 0.5 - lean3 * 0.15 + (Math.random() - 0.5) * 0.012 * sh);
    } else {
      const sh = player.shake;
      const lean = player.lean || 0;
      const lrx = Math.cos(player.yaw), lrz = -Math.sin(player.yaw);
      const loff = lean * 0.36;
      camera.position.set(player.pos.x + lrx * loff + (player.bobX || 0), player.feetY + player.eyeH + (player.bobY || 0) - player.landDip - Math.abs(lean) * 0.04, player.pos.z + lrz * loff);
      camera.rotation.set(
        player.pitch + player.recoilPitch + (Math.random() - 0.5) * 0.028 * sh,
        player.yaw + player.recoilYaw + (Math.random() - 0.5) * 0.028 * sh,
        (player.bobRoll || 0) - lean * 0.2 + (Math.random() - 0.5) * 0.02 * sh
      );
    }
    // 视野缩放
    let targetFov = 78;
    if (player.thirdPerson) {
      const aimF = def ? (def.scope ? 30 : Math.max(36, def.adsFov + 6)) : 60;
      targetFov = lerp(72, aimF, adsE);
    } else if (def) {
      if (def.scope) targetFov = W.ads > 0.62 ? def.adsFov : lerp(78, 54, W.ads / 0.62);
      else targetFov = lerp(78, def.adsFov, adsE);
    }
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov = damp(camera.fov, targetFov, 15, dt);
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(true);
  }

  function soundGrenadeWarn() {
    Sound.deny();
    addSystemFeed('警告 · 敌方投掷手雷，迅速离开爆炸范围');
  }

  /* =========================================================
     13 · 受击、击杀、HUD 与界面
     ========================================================= */
  let hudDmgFlash = 0;
  const _setCache = new WeakMap();
  function setText(el, txt) {
    if (!el) return;
    if (_setCache.get(el) !== txt) { _setCache.set(el, txt); el.textContent = txt; }
  }
  function setWidth(el, pct) {
    if (!el) return;
    const v = pct.toFixed(1) + '%';
    if (_setCache.get(el) !== v) { _setCache.set(el, v); el.style.width = v; }
  }

  function damagePlayer(amount, sourcePos, isExplosion, part) {
    if (player.dead || game.phase !== 'playing' || game.invuln > 0) return;
    let d = amount;
    const head = part === 'head';
    if (head && player.helmet && player.helmet.dur > 0) {
      const lv = player.helmet.def.level;
      const absorbed = d * lv * 0.18;
      d -= absorbed;
      player.helmet.dur = Math.max(0, player.helmet.dur - absorbed * 0.6 - 1.4);
      if (player.helmet.dur <= 0) addSystemFeed('头盔已损坏！');
      Sound.impact('metal');
    } else if (player.armorItem && player.armorItem.dur > 0) {
      const lv = player.armorItem.def.level;
      const absorbed = d * lv * 0.15;
      d -= absorbed;
      player.armorItem.dur = Math.max(0, player.armorItem.dur - absorbed * 0.55 - 1.1);
      if (player.armorItem.dur <= 0) addSystemFeed('防弹衣已损坏！');
    }
    player.armor = player.armorItem ? player.armorItem.dur : 0;
    player.hp -= d;
    player.lastDamageT = clockTime;
    // 流血：受到较大伤害时有概率出血
    if (d > 8 && !isExplosion && player.bleed <= 0 && Math.random() < 0.36) {
      player.bleed = 1.15;
      addSystemFeed('你正在流血 · 按 T 使用绷带');
    }
    player.shake = Math.max(player.shake, clamp(amount / 30, 0.25, 1.1));
    hudDmgFlash = Math.min(1, hudDmgFlash + clamp(amount / 32, 0.35, 1));
    Sound.hurt();
    if (sourcePos) addDamageArc(sourcePos);
    updateVitalsHUD();
    if (player.hp <= 0) { player.hp = 0; playerDie(); }
  }

  function addDamageArc(sourcePos) {
    const dx = sourcePos.x - player.pos.x, dz = sourcePos.z - player.pos.z;
    const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
    const ang = Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ);
    const el = document.createElement('div');
    el.className = 'dmg-arc';
    el.style.transform = 'rotate(' + ang.toFixed(3) + 'rad)';
    $('damage-arcs').appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 980);
  }

  function playerDie() {
    if (player.dead) return;
    player.dead = true;
    mouse.fire = false; mouse.ads = false; W.adsTarget = 0;
    for (const k in keys) keys[k] = false;
    // 撤离模式失败结算：丢失携带物资与装备
    failRaid('');
  }

  function onEnemyKilled(e, weaponName, headshot, killer) {
    game.kills++;
    game.roundKills++;
    raid.kills++;
    if (e.type === 'pmc' || e.type === 'pmcHeavy') raid.pmcKills++;
    meta.stats.kills++;
    saveGame();
    if (killer) {
      addKillFeed(weaponName, e.cfg.short, headshot, killer);
      addSystemFeed(killer + ' 击杀 ' + e.cfg.short);
    } else {
      Sound.kill();
      showKillPopup(headshot);
      addKillFeed(weaponName, e.cfg.short, headshot);
    }
  }

  function pulseCoin() {
    ['coin-box', 'armory-coins'].forEach((id) => {
      const el = $(id); if (!el) return;
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    });
  }

  function showHitmarker(head, kill) {
    const el = $('hitmarker'); if (!el) return;
    el.className = '';
    void el.offsetWidth;
    el.className = 'show' + (head ? ' head' : '') + (kill ? ' kill' : '');
    clearTimeout(showHitmarker._t);
    showHitmarker._t = setTimeout(() => { el.className = ''; }, 240);
  }

  function showKillPopup(head) {
    const el = document.createElement('div');
    el.className = 'coin-pop' + (head ? ' head' : '');
    el.innerHTML = '<svg><use href="#i-target"></use></svg>' + (head ? '爆头' : '击杀') + '<small>' + (head ? 'HEADSHOT' : 'ELIMINATED') + '</small>';
    el.style.left = randi(-30, 110) + 'px';
    el.style.top = randi(-46, 12) + 'px';
    $('kill-popups').appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
  }

  function addKillFeed(weaponName, victimShort, head, killerName) {
    const feed = $('killfeed');
    const el = document.createElement('div');
    el.className = 'feed-item';
    el.innerHTML = '<span class="' + (killerName ? 'feed-ally' : '') + '">' + (killerName || '你') + '</span><span class="feed-weapon">[' + weaponName + ']</span>' + (head ? '<span class="feed-head">爆头</span>' : '') +
      '<span class="feed-victim">' + victimShort + '</span>';
    feed.insertBefore(el, feed.firstChild);
    while (feed.children.length > 5) feed.removeChild(feed.lastChild);
    setTimeout(() => { el.classList.add('out'); }, 3800);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4400);
  }
  function addSystemFeed(text) {
    const feed = $('killfeed'); if (!feed) return;
    const el = document.createElement('div');
    el.className = 'feed-item';
    el.style.borderRightColor = 'var(--gold)';
    el.innerHTML = '<span class="feed-victim">' + text + '</span>';
    feed.insertBefore(el, feed.firstChild);
    while (feed.children.length > 5) feed.removeChild(feed.lastChild);
    setTimeout(() => { el.classList.add('out'); }, 3800);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4400);
  }

  function showWaveBanner(title, sub) {
    const el = $('wave-banner');
    setText($('wave-title'), title);
    setText($('wave-sub'), sub);
    el.classList.add('hidden'); void el.offsetWidth; el.classList.remove('hidden');
    game.waveBannerTimer = 2.75;
  }

  function updateCoinDisplays() {
    setText($('coin-count'), fmt(game.coins));
    const cn = $('coin-count');
    if (cn) cn.classList.toggle('long', game.coins >= 100000000);
    setText($('armory-coins'), fmt(game.coins));
    setText($('deploy-coins'), fmt(game.coins));
    setText($('stash-coins'), fmt(game.coins));
    let stashVal = 0;
    for (const k in meta.stash) if (ITEMS[k]) stashVal += ITEMS[k].value * meta.stash[k];
    setText($('stash-value'), fmt(stashVal));
    setText($('title-save-brief'), '哈夫币 ' + fmt(game.coins) + ' · 仓库估值 ' + fmt(stashVal));
  }

  function updateHudGrenades() {
    setText($('grenade-count'), '∞');
    setText($('smoke-count'), '∞');
    const chip = $('grenade-chip'); if (chip) chip.classList.remove('empty');
    const schip = $('smoke-chip'); if (schip) schip.classList.remove('empty');
  }

  function updateHudAmmo() {
    const def = (W.def && W.def.id === game.current) ? W.def : WEAPON_MAP[game.current];
    if (!def) return;
    const ammo = ammoState[def.id] === undefined ? def.mag : ammoState[def.id];
    setText($('ammo-mag'), String(ammo));
    const rsv = Math.max(0, Math.round(player.reserve));
    setText($('ammo-reserve'), fmt(rsv));
    const re = $('ammo-reserve'); if (re) re.classList.toggle('long', rsv >= 100000);
    setWidth($('ammo-fill'), clamp(ammo / def.mag * 100, 0, 100));
    const wp = $('weapon-panel');
    if (wp) wp.classList.toggle('low', ammo <= Math.max(1, Math.floor(def.mag * 0.25)));
  }

  function updateWeaponPanel() {
    const def = WEAPON_MAP[game.current];
    if (!def) return;
    setText($('weapon-name'), def.name);
    setText($('weapon-category'), def.category);
    setText($('weapon-mode'), def.mode);
    setText($('weapon-cal'), def.cal);
    updateHudAmmo();
  }

  function refreshWeaponBar() {
    const bar = $('weapon-bar'); if (!bar) return;
    bar.innerHTML = '';
    WEAPONS.forEach((w) => {
      if (!game.owned.includes(w.id)) return;
      const d = document.createElement('div');
      d.className = 'wslot' + (w.id === game.current ? ' active' : '');
      d.innerHTML = '<span class="wslot-key">' + w.key + '</span><span class="wslot-name">' + w.name + '</span>';
      bar.appendChild(d);
    });
  }

  function updateVitalsHUD() {
    const maxA = player.armorItem ? player.armorItem.max : 0;
    const curA = player.armorItem ? player.armorItem.dur : 0;
    player.armor = curA; player.maxArmor = maxA;
    setWidth($('hp-fill'), clamp(player.hp / player.maxHp * 100, 0, 100));
    setWidth($('armor-fill'), maxA > 0 ? clamp(curA / maxA * 100, 0, 100) : 0);
    setText($('hp-num'), String(Math.ceil(player.hp)));
    setText($('armor-num'), maxA > 0 ? Math.ceil(curA) : '--');
    const arLabel = $('armor-label');
    if (arLabel) arLabel.textContent = player.armorItem ? ('Lv.' + player.armorItem.def.level + ' 防弹衣') : '未装备护甲';
    const hpBar = $('hp-fill') ? $('hp-fill').parentElement : null;
    if (hpBar) hpBar.classList.toggle('low', player.hp < 35);
    const st = $('vital-state');
    if (st) {
      let txt = '状态良好', cls = '';
      if (player.dead) { txt = '已阵亡'; cls = 'danger'; }
      else if (player.bleed > 0) { txt = '流血中 · 按 T 包扎'; cls = 'danger'; }
      else if (player.hp < 32) { txt = '重伤 · 寻找掩体'; cls = 'danger'; }
      else if (player.hp < 65) { txt = '受伤'; cls = 'warn'; }
      else if (maxA > 0 && curA / maxA < 0.25) { txt = '护甲即将损坏'; cls = 'warn'; }
      else if (maxA <= 0) { txt = '无护甲'; cls = 'warn'; }
      setText(st, txt);
      st.className = 'vital-state' + (cls ? ' ' + cls : '');
    }
  }

  /* ---------- 敌人头顶标签 ---------- */
  const _proj = new T.Vector3();
  function updateAimInfo() {
    game.aimedEnemy = null;
    if (!game.locked || game.phase !== 'playing') return;
    const origin = camera.position;
    const dir = _v3.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const wh = worldRaycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 80);
    const far = wh ? wh.t : 80;
    if (!hitList.length) return;
    const ray = player.raycaster || (player.raycaster = new T.Raycaster());
    ray.set(origin, dir); ray.far = far;
    const hits = ray.intersectObjects(hitList, false);
    if (hits.length) {
      const en = hits[0].object.userData.enemy;
      if (en && !en.dead && hits[0].distance < far) game.aimedEnemy = en;
    }
  }

  function updateEnemyTags() {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i], el = e.tagEl;
      if (!el) continue;
      if (e.dead) { el.style.opacity = '0'; continue; }
      e.rig.head.getWorldPosition(_proj);
      _proj.y += 0.36 * (e.cfg.look.scale || 1);
      const dist = _proj.distanceTo(camera.position);
      _proj.project(camera);
      const revealed = game.revealT > 0;
      const onScreen = _proj.z > -1 && _proj.z < 1 && Math.abs(_proj.x) < 1.08 && Math.abs(_proj.y) < 1.08 && dist < 58;
      const recent = (clockTime - e.lastHitT < 4.5) || (clockTime - (e.lastShotT || -99) < 2.0);
      const show = onScreen && (e === game.aimedEnemy || recent || revealed);
      if (show) {
        const px = (_proj.x * 0.5 + 0.5) * window.innerWidth;
        const py = (-_proj.y * 0.5 + 0.5) * window.innerHeight;
        el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) translate(-50%,-100%)';
        el.style.opacity = '1';
        setWidth(e.tagBar, clamp(e.hp / e.maxHp * 100, 0, 100));
      } else {
        el.style.opacity = '0';
      }
    }
  }

  /* ---------- 小地图与罗盘 ---------- */
  const MAPC = { scale: 3.8, cx: 180, cy: 180, xMid: 0, zMid: -3.2 };
  let minimapBase = null;
  function mapXY(x, z) { return [MAPC.cx + (x - MAPC.xMid) * MAPC.scale, MAPC.cy + (z - MAPC.zMid) * MAPC.scale]; }
  function buildMinimapBase() {
    const c = makeCanvas(360, 360), x = c.getContext('2d');
    x.fillStyle = '#081011'; x.fillRect(0, 0, 360, 360);
    const g = x.createRadialGradient(180, 180, 20, 180, 180, 230);
    g.addColorStop(0, 'rgba(46,74,66,.35)'); g.addColorStop(1, 'rgba(6,10,11,0)');
    x.fillStyle = g; x.fillRect(0, 0, 360, 360);
    const B = WORLD_BOUNDS;
    const a0 = mapXY(B.minX, B.minZ), a1 = mapXY(B.maxX, B.maxZ);
    // 网格（10 米）
    x.strokeStyle = 'rgba(150,195,180,.07)'; x.lineWidth = 1;
    for (let m = Math.ceil(B.minX / 10) * 10; m <= B.maxX; m += 10) { const gx = mapXY(m, 0)[0]; x.beginPath(); x.moveTo(gx, 22); x.lineTo(gx, 338); x.stroke(); }
    for (let m = Math.ceil(B.minZ / 10) * 10; m <= B.maxZ; m += 10) { const gy = mapXY(0, m)[1]; x.beginPath(); x.moveTo(22, gy); x.lineTo(338, gy); x.stroke(); }
    // 场地底色与边界
    x.fillStyle = 'rgba(255,255,255,.035)';
    x.fillRect(a0[0], a0[1], a1[0] - a0[0], a1[1] - a0[1]);
    x.strokeStyle = 'rgba(140,200,180,.3)'; x.lineWidth = 1.2;
    x.strokeRect(a0[0], a0[1], a1[0] - a0[0], a1[1] - a0[1]);
    // 掩体与建筑
    world.mapRects.forEach((r) => {
      const p0 = mapXY(r.minX, r.minZ), p1 = mapXY(r.maxX, r.maxZ);
      const rw = p1[0] - p0[0], rh = p1[1] - p0[1];
      if (r.type === 'building') { x.fillStyle = '#263b39'; x.strokeStyle = 'rgba(140,200,180,.55)'; }
      else if (r.type === 'container') { x.fillStyle = '#5a573d'; x.strokeStyle = 'rgba(220,200,130,.4)'; }
      else if (r.type === 'cover') { x.fillStyle = '#3a4a45'; x.strokeStyle = 'rgba(150,190,180,.3)'; }
      else { x.fillStyle = '#2c3936'; x.strokeStyle = 'rgba(150,190,180,.22)'; }
      x.lineWidth = 1;
      x.fillRect(p0[0], p0[1], rw, rh); x.strokeRect(p0[0], p0[1], rw, rh);
    });
    x.fillStyle = 'rgba(190,220,210,.5)'; x.font = '700 10px "DIN Alternate",sans-serif'; x.textAlign = 'center';
    const cfg = MAPS[currentMapId];
    x.fillText(cfg.en + ' / ' + cfg.name, 180, 16);
    minimapBase = c;
  }

  const minimapCv = $('minimap'), minimapCtx = minimapCv ? minimapCv.getContext('2d') : null;
  const compassCv = $('compass'), compassCtx = compassCv ? compassCv.getContext('2d') : null;

  function drawMinimap() {
    if (!minimapCtx || !minimapBase) return;
    const x = minimapCtx;
    x.clearRect(0, 0, 360, 360);
    x.drawImage(minimapBase, 0, 0);
    const pxy = mapXY(player.pos.x, player.pos.z);
    const px = pxy[0], py = pxy[1];
    // 视野扇形
    const centerAng = Math.atan2(-Math.cos(player.yaw), -Math.sin(player.yaw));
    x.fillStyle = 'rgba(116,227,187,.13)';
    x.beginPath(); x.moveTo(px, py); x.arc(px, py, 46, centerAng - 0.62, centerAng + 0.62); x.closePath(); x.fill();
    // 手雷
    for (const gr of grenades) {
      const gxy = mapXY(gr.group.position.x, gr.group.position.z);
      const gx = gxy[0], gy = gxy[1];
      const pulse = 4 + Math.sin(clockTime * 14) * 1.5;
      x.fillStyle = gr.owner === 'enemy' ? '#ff8a3c' : '#ffd070';
      x.beginPath(); x.arc(gx, gy, pulse, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(255,150,60,.6)'; x.lineWidth = 1.5;
      x.beginPath(); x.arc(gx, gy, pulse + 4, 0, Math.PI * 2); x.stroke();
    }
    // 队友
    for (const a of allies) {
      const axy = mapXY(a.pos.x, a.pos.z);
      x.fillStyle = '#6cc4ff'; x.strokeStyle = 'rgba(0,0,0,.65)'; x.lineWidth = 1;
      x.beginPath(); x.arc(axy[0], axy[1], 3.4, 0, Math.PI * 2); x.fill(); x.stroke();
      if (a.target) {
        x.strokeStyle = 'rgba(108,196,255,.45)'; x.lineWidth = 1;
        x.beginPath(); x.arc(axy[0], axy[1], 6.5 + Math.sin(clockTime * 6) * 1, 0, Math.PI * 2); x.stroke();
      }
    }
    // 撤离点
    for (const ex of raid.extracts) {
      const xy = mapXY(ex.x, ex.z);
      const rad = ex.r * MAPC.scale;
      x.strokeStyle = ex.open ? 'rgba(116,227,187,.95)' : 'rgba(150,165,175,.6)';
      x.fillStyle = ex.open ? 'rgba(116,227,187,.16)' : 'rgba(150,165,175,.08)';
      x.lineWidth = ex.open ? 2 : 1.2;
      x.beginPath(); x.arc(xy[0], xy[1], rad, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = ex.open ? '#a8ffe0' : 'rgba(190,205,215,.75)';
      x.font = '800 10px "PingFang SC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('撤', xy[0], xy[1]);
    }
    // 战利品容器（未开启）
    for (const c of raid.containers) {
      if (c.opened) continue;
      const cxy = mapXY(c.x, c.z);
      x.fillStyle = c.type === 'gunbox' ? '#ffcf6a' : c.type === 'safe' ? 'rgba(232,179,79,.85)' : c.type === 'medbox' ? 'rgba(230,236,240,.7)' : c.type === 'pmcDrop' ? 'rgba(127,181,230,.85)' : 'rgba(190,170,120,.55)';
      if (c.type === 'gunbox') {
        x.fillRect(cxy[0] - 2.6, cxy[1] - 2.6, 5.2, 5.2);
        x.strokeStyle = '#fff3d0'; x.lineWidth = 1; x.strokeRect(cxy[0] - 2.6, cxy[1] - 2.6, 5.2, 5.2);
      } else x.fillRect(cxy[0] - 1.6, cxy[1] - 1.6, 3.2, 3.2);
    }
    // 敌人：未警觉且不在视野内的敌人不会显示（潜行）
    for (const e of enemies) {
      if (e.dead) continue;
      const near = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 9;
      if (!e.alerted && !near && game.revealT <= 0) continue;
      const exy = mapXY(e.pos.x, e.pos.z);
      const ex = exy[0], ey = exy[1];
      const pulse = 4.5 + Math.sin(clockTime * 5 + e.spawnT) * 0.8;
      const isPmc = e.type === 'pmc' || e.type === 'pmcHeavy';
      x.fillStyle = isPmc ? 'rgba(255,160,60,.25)' : 'rgba(255,80,64,.22)'; x.beginPath(); x.arc(ex, ey, pulse + 4, 0, Math.PI * 2); x.fill();
      x.fillStyle = isPmc ? '#ffb03c' : '#ff5a48'; x.beginPath(); x.arc(ex, ey, pulse, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1; x.stroke();
    }
    // 玩家箭头
    x.save();
    x.translate(px, py);
    x.rotate(-player.yaw);
    x.fillStyle = '#eafff7'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 6.5); x.lineTo(0, 3.4); x.lineTo(-6, 6.5); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }

  function drawCompass() {
    if (!compassCtx) return;
    const x = compassCtx, cw = 880, ch = 74, ppd = 8;
    x.clearRect(0, 0, cw, ch);
    const heading = (((-player.yaw * 180 / Math.PI) % 360) + 360) % 360;
    const start = Math.floor((heading - 60) / 5) * 5;
    const names = { 0: '北', 45: '东北', 90: '东', 135: '东南', 180: '南', 225: '西南', 270: '西', 315: '西北' };
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let a = start; a <= heading + 60; a += 5) {
      const diff = a - heading;
      const px = cw / 2 + diff * ppd;
      const norm = ((a % 360) + 360) % 360;
      const fade = clamp(1 - Math.abs(diff) / 62, 0, 1);
      const cardinal = norm % 45 === 0;
      const major = norm % 15 === 0;
      x.strokeStyle = cardinal ? 'rgba(255,214,140,' + (0.45 + fade * 0.55).toFixed(2) + ')' : 'rgba(214,230,223,' + (0.2 + fade * (major ? 0.6 : 0.4)).toFixed(2) + ')';
      x.lineWidth = cardinal ? 2.6 : 1.6;
      const th = cardinal ? 20 : major ? 13 : 8;
      x.beginPath(); x.moveTo(px, 10); x.lineTo(px, 10 + th); x.stroke();
      if (cardinal) {
        const isMain = norm % 90 === 0;
        x.fillStyle = isMain ? 'rgba(255,214,140,' + (0.45 + fade * 0.55).toFixed(2) + ')' : 'rgba(205,224,216,' + (0.3 + fade * 0.6).toFixed(2) + ')';
        x.font = (isMain ? '800 25px ' : '600 14px ') + '"PingFang SC","DIN Alternate",sans-serif';
        x.fillText(names[norm] || '', px, 50);
      } else if (norm % 30 === 0) {
        x.fillStyle = 'rgba(190,210,202,' + (0.2 + fade * 0.55).toFixed(2) + ')';
        x.font = '700 15px "DIN Alternate",sans-serif';
        x.fillText(String(norm), px, 48);
      }
    }
  }

  /* ---------- HUD 每帧刷新 ---------- */
  let scopeRangeT = 0, scopeRangeVal = 0;
  function updateHUD(dt) {
    hudDmgFlash = damp(hudDmgFlash, 0, 3.2, dt);
    let vig = hudDmgFlash * 0.85;
    if (!player.dead && player.hp < 35) vig = Math.max(vig, 0.2 + Math.sin(clockTime * 5) * 0.07);
    const dv = $('damage-vignette');
    if (dv) dv.style.opacity = clamp(vig, 0, 0.92).toFixed(3);

    if (game.waveBannerTimer > 0) {
      game.waveBannerTimer -= dt;
      if (game.waveBannerTimer <= 0) $('wave-banner').classList.add('hidden');
    }
    // 撤离模式：撤离倒计时与背包
    if (raid.active) {
      setText($('wave-num'), fmtTime(Math.max(0, raid.limit - raid.time)));
      const nextEx = raid.extracts.slice().sort((a, b) => (a.open ? -1 : a.nextIn) - (b.open ? -1 : b.nextIn))[0];
      if (raid.insideEx) setText($('obj-remaining'), raid.insideEx.open ? '撤离中 ' + Math.round(raid.extractProgress * 100) + '%' : '撤离点未开启');
      else if (nextEx && nextEx.open) setText($('obj-remaining'), '撤离点开启 · ' + nextEx.name);
      else if (nextEx) setText($('obj-remaining'), '撤离点 ' + Math.ceil(nextEx.nextIn) + 's 后开启');
      else setText($('obj-remaining'), '搜集物资');
      setText($('raid-bag-count'), (raid.items.length + raid.guns.length) + '/' + raid.maxSlots);
    } else {
      setText($('obj-remaining'), '准备中');
    }
    setText($('kill-count'), String(raid.kills));
    if ($('med-medkit')) { updateMedsHUD(); updateGadgetHUD(); updateRaidInvHUD(); }
    const def = W.def;
    // 准星
    const ch = $('crosshair');
    if (ch) {
      const hide = !def || W.ads > 0.35 || W.reloading || W.switching > 0 || player.throwT >= 0 || player.sprinting;
      ch.classList.toggle('ads', hide);
      ch.classList.toggle('on-enemy', !!game.aimedEnemy);
      if (def) {
        let sp = currentSpread(def);
        let gap = 4 + sp * 4.6;
        if (player.thirdPerson) gap += 3;
        ch.style.setProperty('--gap', gap.toFixed(1) + 'px');
      }
    }
    // 狙击镜
    const scoped = !!(def && def.scope && W.ads > 0.8 && !player.thirdPerson && !W.reloading && !player.dead && game.phase === 'playing');
    const scopeEl = $('scope-overlay');
    if (scopeEl) scopeEl.classList.toggle('hidden', !scoped);
    const scopeHud = $('hud');
    if (scopeHud) scopeHud.classList.toggle('scoped', scoped);
    const baseExp = mapExposure();
    renderer.toneMappingExposure = damp(renderer.toneMappingExposure, scoped ? baseExp * 0.9 : baseExp, 5, dt);
    if (scoped) {
      scopeRangeT -= dt;
      if (scopeRangeT <= 0) {
        scopeRangeT = 0.12;
        const dir = _v4.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const wh = worldRaycast(camera.position.x, camera.position.y, camera.position.z, dir.x, dir.y, dir.z, 260);
        scopeRangeVal = wh ? wh.t : 260;
      }
      setText($('scope-range'), Math.round(scopeRangeVal) + ' M');
      camera.fov = damp(camera.fov, def.adsFov, 18, dt);
    }
    // 指针锁定提示
    const lh = $('lock-hint');
    if (lh) lh.classList.toggle('hidden', game.phase !== 'playing' || game.locked || player.dead);
    // 手雷警报
    let danger = false;
    for (const gr of grenades) {
      if (gr.owner === 'enemy' && gr.fuse < 1.9) {
        const d = Math.hypot(gr.group.position.x - player.pos.x, gr.group.position.z - player.pos.z);
        if (d < 11) { danger = true; break; }
      }
    }
    const ga = $('grenade-alert'); if (ga) ga.classList.toggle('hidden', !danger);
    updateAimInfo();
    updateEnemyTags();
    drawMinimap();
    drawCompass();
    updateVitalsHUD();
  }

  /* =========================================================
     14 · 军械库（3D 枪械展示 + 统一 10 金币购买）
     ========================================================= */
  const Armory = {
    inited: false, renderer: null, scene: null, camera: null, turn: null, gun: null, gunWrap: null,
    currentId: 'm4a1', time: 0, dragging: false, lastX: 0, userYaw: 0, listBuilt: false, returnTo: 'title'
  };

  function armoryInit() {
    if (Armory.inited) return;
    const cv = $('armory-canvas');
    const rd = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    rd.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rd.outputColorSpace = T.SRGBColorSpace;
    rd.toneMapping = T.ACESFilmicToneMapping;
    rd.toneMappingExposure = 1.36;
    rd.shadowMap.enabled = true;
    rd.shadowMap.type = T.PCFSoftShadowMap;
    const sc = new T.Scene();
    const cam = new T.PerspectiveCamera(30, 1.6, 0.01, 30);
    cam.position.set(0, 0.24, 2.1); cam.lookAt(0, -0.05, 0);
    sc.add(new T.HemisphereLight(0xcfe2f2, 0x2d2820, 1.3));
    const key = new T.DirectionalLight(0xffe6c8, 4.2);
    key.position.set(-2.0, 3.0, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1.8; key.shadow.camera.right = 1.8; key.shadow.camera.top = 1.8; key.shadow.camera.bottom = -1.8;
    key.shadow.camera.near = 0.2; key.shadow.camera.far = 12;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
    sc.add(key);
    const rim = new T.DirectionalLight(0x82c6ff, 3.1);
    rim.position.set(2.4, 1.4, -2.4);
    sc.add(rim);
    const fill = new T.DirectionalLight(0xffc690, 1.4);
    fill.position.set(1.8, -0.4, 1.6);
    sc.add(fill);
    // 环境反射
    const pmrem = new T.PMREMGenerator(rd);
    const es = new T.Scene();
    es.add(new T.Mesh(new T.SphereGeometry(40, 24, 12), skyMaterial));
    const eg = new T.Mesh(new T.PlaneGeometry(100, 100), new T.MeshBasicMaterial({ color: 0x2c2922 }));
    eg.rotation.x = -Math.PI / 2; eg.position.y = -1.2; es.add(eg);
    const card = new T.Mesh(new T.PlaneGeometry(14, 7), new T.MeshBasicMaterial({ color: 0xfff0dc }));
    card.position.set(10, 12, 12); card.lookAt(0, 0, 0); es.add(card);
    const card2 = new T.Mesh(new T.PlaneGeometry(10, 10), new T.MeshBasicMaterial({ color: 0x9cc9f4 }));
    card2.position.set(-14, 8, -8); card2.lookAt(0, 0, 0); es.add(card2);
    const envRT = pmrem.fromScene(es, 0.04, 0.1, 80);
    sc.environment = envRT.texture;
    pmrem.dispose();
    // 展台
    const ped = new T.Mesh(new T.CylinderGeometry(0.6, 0.66, 0.07, 48), new T.MeshStandardMaterial({ color: 0x0d1315, roughness: 0.32, metalness: 0.72, envMapIntensity: 0.9 }));
    ped.position.y = -0.44; ped.receiveShadow = true; ped.castShadow = true; sc.add(ped);
    const ring = new T.Mesh(new T.TorusGeometry(0.6, 0.008, 6, 64), new T.MeshBasicMaterial({ color: 0x74e3bb, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.4; sc.add(ring);
    const floor = new T.Mesh(new T.CircleGeometry(6, 40), new T.MeshStandardMaterial({ color: 0x070b0c, roughness: 0.42, metalness: 0.6, envMapIntensity: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.48; floor.receiveShadow = true; sc.add(floor);
    Armory.renderer = rd; Armory.scene = sc; Armory.camera = cam;
    Armory.turn = new T.Group(); sc.add(Armory.turn);
    Armory.inited = true;
    // 拖拽旋转
    cv.addEventListener('pointerdown', (e) => {
      Armory.dragging = true; Armory.lastX = e.clientX;
      if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!Armory.dragging) return;
      Armory.userYaw += (e.clientX - Armory.lastX) * 0.0085;
      Armory.lastX = e.clientX;
    });
    const endDrag = () => { Armory.dragging = false; };
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);
    cv.addEventListener('pointerleave', endDrag);
  }

  function armoryResize() {
    if (!Armory.inited) return;
    const host = $('armory-canvas').parentElement;
    const w = host.clientWidth, h = host.clientHeight;
    if (w < 10 || h < 10) return;
    Armory.renderer.setSize(w, h, false);
    Armory.camera.aspect = w / h;
    Armory.camera.position.set(0, 0.24, w / h < 1.12 ? 2.65 : 2.1);
    Armory.camera.lookAt(0, -0.06, 0);
    Armory.camera.updateProjectionMatrix();
  }

  function armoryBuildPreview(def) {
    if (Armory.gunWrap) {
      Armory.turn.remove(Armory.gunWrap);
      Armory.gunWrap.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
    const gun = makeWeaponMesh(def);
    gun.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    const box = new T.Box3().setFromObject(gun);
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    gun.position.set(-center.x, -center.y, -center.z);
    const wrap = new T.Group();
    wrap.add(gun);
    const s = Math.min(1.36, 1.4 / Math.max(0.3, size.z));
    wrap.scale.setScalar(s);
    wrap.rotation.y = -Math.PI / 2;
    wrap.position.y = -0.15;
    Armory.gunWrap = wrap; Armory.gun = gun;
    Armory.turn.add(wrap);
  }

  function armoryUpdate(dt) {
    if (!Armory.inited || game.phase !== 'armory') return;
    Armory.time += dt;
    if (Armory.turn) {
      Armory.turn.rotation.y = Armory.userYaw + Math.sin(Armory.time * 0.62) * 0.3;
      Armory.turn.position.y = Math.sin(Armory.time * 1.2) * 0.007;
    }
    Armory.renderer.render(Armory.scene, Armory.camera);
  }

  function armoryMsg(text, warn) {
    const el = $('buy-msg'); if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  }

  function armoryBuildList() {
    if (Armory.listBuilt) return;
    const list = $('gun-list');
    list.innerHTML = '';
    WEAPONS.forEach((w, i) => {
      const b = document.createElement('button');
      b.className = 'gun-item';
      b.setAttribute('data-id', w.id);
      b.innerHTML = '<span class="gi-idx">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="gi-text"><b>' + w.name + '</b><span>' + w.category + ' · ' + w.cal + '</span></span>' +
        '<span class="gi-state"></span>';
      b.addEventListener('click', () => { Sound.ui(); armorySelect(w.id); });
      list.appendChild(b);
    });
    Armory.listBuilt = true;
  }

  function refreshGunList() {
    if (!Armory.listBuilt) return;
    document.querySelectorAll('#gun-list .gun-item').forEach((btn) => {
      const id = btn.getAttribute('data-id');
      const owned = game.owned.includes(id), cur = game.current === id;
      btn.classList.toggle('selected', Armory.currentId === id);
      btn.classList.toggle('current', cur);
      const st = btn.querySelector('.gi-state');
      if (!st) return;
      if (owned) {
        if (cur) { st.className = 'gi-state using'; st.textContent = '使用中'; }
        else { st.className = 'gi-state owned'; st.innerHTML = '<svg><use href="#i-check"></use></svg>已拥有'; }
      } else {
        st.className = 'gi-state price';
        st.innerHTML = '<svg><use href="#i-coin"></use></svg>10';
      }
    });
  }

  function refreshArmoryPanel() {
    const def = WEAPON_MAP[Armory.currentId];
    if (!def) return;
    const owned = game.owned.includes(def.id);
    setText($('info-category'), def.category);
    setText($('stage-index'), String(def.index + 1).padStart(2, '0') + ' / ' + WEAPONS.length);
    setText($('stage-cn'), def.name);
    setText($('stage-en'), def.en);
    setText($('info-name'), def.cn);
    setText($('info-desc'), def.desc);
    const ob = $('info-owned');
    if (ob) {
      ob.textContent = owned ? (game.current === def.id ? '已拥有 · 使用中' : '已拥有') : '未拥有';
      ob.classList.toggle('locked', !owned);
    }
    // 属性条
    const stats = [
      ['伤害', def.stats.dmg, 'dmg'], ['射速', def.stats.rate, ''], ['精准', def.stats.acc, 'acc'],
      ['控制', def.stats.ctrl, ''], ['射程', def.stats.range, ''], ['机动', def.stats.mob, '']
    ];
    const sl = $('stat-list');
    sl.innerHTML = stats.map((s) => '<div class="stat-row ' + s[2] + '"><span>' + s[0] + '</span><div class="stat-bar"><i data-v="' + s[1] + '"></i></div><b>' + s[1] + '</b></div>').join('');
    const dmgTxt = def.pellets > 1 ? def.dmg + '×' + def.pellets : String(def.dmg);
    const specs = [
      ['口径', def.cal], ['射速', def.rpm + ' RPM'], ['弹匣容量', def.mag + ' 发'],
      ['射击模式', def.mode], ['单发伤害', dmgTxt], ['爆头倍率', '×' + def.headMult.toFixed(1)],
      ['换弹时间', def.reload.toFixed(1) + ' 秒'], ['开镜视野', def.scope ? '狙击镜 ' + def.adsFov + '°' : def.adsFov + '°']
    ];
    $('spec-grid').innerHTML = specs.map((s) => '<div class="spec-item"><span>' + s[0] + '</span><b>' + s[1] + '</b></div>').join('');
    requestAnimationFrame(() => {
      sl.querySelectorAll('.stat-bar i').forEach((i) => { i.style.width = i.getAttribute('data-v') + '%'; });
    });
    // 购买按钮
    const btn = $('btn-buy');
    const main = btn.querySelector('.btn-main'), sub = btn.querySelector('.btn-sub');
    btn.classList.remove('equipped', 'disabled');
    btn.disabled = false;
    if (owned && game.current === def.id) {
      btn.classList.add('equipped'); btn.disabled = true; main.textContent = '已装备'; sub.textContent = 'EQUIPPED';
    } else if (owned) {
      main.textContent = '装备'; sub.textContent = 'EQUIP';
    } else if (game.coins >= 10) {
      main.textContent = '购买并装备'; sub.textContent = '10 COINS';
    } else {
      btn.classList.add('disabled'); btn.disabled = true;
      main.textContent = '金币不足'; sub.textContent = '还差 ' + (10 - game.coins) + ' 金币';
    }
  }

  function armorySelect(id) {
    const def = WEAPON_MAP[id];
    if (!def) return;
    Armory.currentId = id;
    Armory.userYaw = 0;
    armoryBuildPreview(def);
    refreshGunList();
    refreshArmoryPanel();
  }

  function armoryOpenUI() {
    armoryInit();
    armoryBuildList();
    $('armory-screen').classList.remove('hidden');
    armoryResize();
    armorySelect(game.current);
    updateCoinDisplays();
    armoryMsg('', false);
  }

  function openArmory() {
    const from = game.phase;
    if (!(from === 'title' || from === 'paused' || from === 'playing' || from === 'dead')) return;
    Armory.returnTo = from;
    Sound.init(); Sound.ui();
    mouse.fire = false; mouse.ads = false;
    for (const k in keys) keys[k] = false;
    game.phase = 'armory';
    $('title-screen').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('death-screen').classList.add('hidden');
    $('lock-hint').classList.add('hidden');
    $('scope-overlay').classList.add('hidden');
    $('hud').classList.remove('scoped');
    renderer.toneMappingExposure = 1.38;
    $('view-mode-tag').classList.add('hidden');
    if (game.waveBannerTimer > 0) { $('wave-banner').classList.add('hidden'); game.waveBannerTimer = 0; }
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    armoryOpenUI();
  }

  function closeArmory() {
    $('armory-screen').classList.add('hidden');
    Sound.ui();
    const rt = Armory.returnTo;
    if (rt === 'paused') {
      game.phase = 'paused';
      fillPauseStats();
      $('pause-screen').classList.remove('hidden');
    } else if (rt === 'dead') {
      game.phase = 'dead';
      $('death-screen').classList.remove('hidden');
    } else if (rt === 'playing') {
      game.phase = 'playing';
      if (game.weaponDirty || !W.def || W.def.id !== game.current) equipWeapon(game.current);
      updateCoinDisplays(); updateWeaponPanel(); refreshWeaponBar(); updateHudGrenades(); updateVitalsHUD();
      $('view-mode-tag').classList.toggle('hidden', !player.thirdPerson);
      requestLock();
      $('lock-hint').classList.remove('hidden');
      camera.fov = 78; camera.updateProjectionMatrix();
    } else {
      game.phase = 'title';
      $('title-screen').classList.remove('hidden');
      updateCoinDisplays();
    }
  }

  function armoryBuy() {
    const def = WEAPON_MAP[Armory.currentId];
    if (!def) return;
    const owned = game.owned.includes(def.id);
    if (owned) {
      if (game.current === def.id) return;
      game.current = def.id; game.weaponDirty = true;
      if (ammoState[def.id] === undefined) ammoState[def.id] = def.mag;
      saveGame(); Sound.buy();
      armoryMsg('已装备 ' + def.name + ' · 关闭军械库即可使用', false);
    } else {
      if (game.coins < 10) {
        Sound.deny();
        armoryMsg('金币不足，还差 ' + (10 - game.coins) + ' 金币 — 击杀 1 名敌人即可获得 10 金币', true);
        return;
      }
      game.coins -= 10;
      game.owned.push(def.id);
      game.current = def.id; game.weaponDirty = true;
      ammoState[def.id] = def.mag;
      saveGame(); Sound.buy(); pulseCoin(); updateCoinDisplays();
      armoryMsg('购买成功 · ' + def.name + ' 已装备（花费 10 金币）', false);
    }
    refreshWeaponBar(); updateWeaponPanel(); updateCoinDisplays();
    refreshGunList(); refreshArmoryPanel();
  }

  /* =========================================================
     15 · 撤离模式对局流程、部署与事件绑定
     ========================================================= */
  // 开局按战备选择生成带入装备（护甲/头盔/药品/弹药/主武器）
  function startRaidLoadout() {
    const op = activeOp();
    game.squadSize = DEPLOY.squad === 1 ? 1 : (DEPLOY.squad === 3 ? 3 : 15);
    let wid = DEPLOY.weapon;
    const canUse = (id) => id && WEAPON_MAP[id] && (meta.weapons.includes(id) || op.weapon === id);
    if (!canUse(wid)) wid = op.weapon;
    if (!WEAPON_MAP[wid]) wid = 'm4a1';
    game.owned = [wid];
    game.current = wid;
    game.weaponDirty = true;
    const grp = AMMO_GROUP[wid] || 'light';
    player.raidWeapon = { id: wid, fromStash: meta.weapons.includes(wid), group: grp };
    player.reserve = meta.ammo[grp] || 0;
    // 护甲
    player.armorItem = null;
    const aIdx = DEPLOY.armorIdx;
    if (aIdx >= 0 && meta.armors[aIdx]) {
      const it = meta.armors[aIdx], def = ARMOR_DEFS[it.id];
      if (def) {
        if (meta.gearUnlimited) it.dur = def.max;
        player.armorItem = { id: it.id, def, dur: Math.max(1, it.dur), max: def.max, src: it };
      }
    }
    // 头盔
    player.helmet = null;
    const hIdx = DEPLOY.helmetIdx;
    if (hIdx >= 0 && meta.helmets[hIdx]) {
      const it = meta.helmets[hIdx], def = HELMET_DEFS[it.id];
      if (def) {
        if (meta.gearUnlimited) it.dur = def.max;
        player.helmet = { id: it.id, def, dur: Math.max(1, it.dur), max: def.max, src: it };
      }
    }
    player.armor = player.armorItem ? player.armorItem.dur : 0;
    player.maxArmor = player.armorItem ? player.armorItem.max : 0;
    player.meds = { bandage: meta.meds.bandage || 0, medkit: meta.meds.medkit || 0, painkiller: meta.meds.painkiller || 0 };
    player.bleed = 0; player.healT = 0; player.painT = 0; player.gadgetBoostT = 0; player.hitCount = 0;
    meta.stats.raids++;
  }

  function resetRound() {
    const bon = activeOp().bonus;
    clearEnemies();
    game.roundKills = 0; game.grenades = 2 + (bon.grenades || 0); game.invuln = 2.4; game.aimedEnemy = null; game.waveBannerTimer = 0;
    player.pos.set(GATE_POS.x, 0, GATE_POS.z); player.vel.set(0, 0, 0);
    player.yaw = 0; player.pitch = 0; player.feetY = 0; player.vy = 0; player.grounded = true;
    player.crouching = false; player.prone = false; player.sprinting = false; player.thirdPerson = player.thirdPerson && false;
    player.eyeH = 1.68; player.eyeY = 1.68; player.hp = 100; player.dead = false;
    player.lastDamageT = -99; player.shake = 0; player.recoilPitch = 0; player.recoilYaw = 0;
    player.throwT = -1; player.throwReleased = false; player.stepPhase = 0; player.stepT = 0;
    player.landDip = 0; player.landVel = 0; player.bobY = 0; player.bobRoll = 0; player.moveSpeed = 0;
    player.slideT = 0; player.lean = 0; player.leanT = 0;
    if (player.rig) { player.rig.revive(); player.rig.root.position.set(player.pos.x, 0, player.pos.z); }
    for (const k in ammoState) delete ammoState[k];
    if (W.def) ammoState[W.def.id] = W.def.mag;
    W.switching = 0; W.switchTo = null; W.reloading = false; W.bloom = 0; W.cooldown = 0; W.adsTarget = 0; W.ads = 0; W.autoReloadT = -1;
    mouse.fire = false; mouse.ads = false;
    for (const k in keys) keys[k] = false;
    vm.lowerTarget = 0; vm.lower = 0; vm.kickZ = 0; vm.kickZV = 0; vm.kickR = 0; vm.kickRV = 0;
    $('reload-box').classList.add('hidden');
    $('scope-overlay').classList.add('hidden');
    $('hud').classList.remove('scoped');
    renderer.toneMappingExposure = mapExposure();
    $('wave-banner').classList.add('hidden');
    $('killfeed').innerHTML = '';
    $('kill-popups').innerHTML = '';
    $('damage-arcs').innerHTML = '';
    $('enemy-tags').innerHTML = '';
    $('damage-vignette').style.opacity = '0';
    hudDmgFlash = 0;
    $('view-mode-tag').classList.add('hidden');
    beginRaid();
    raid.inventoryDirty = true;
    updateHudGrenades(); updateHudAmmo(); updateVitalsHUD(); refreshWeaponBar();
    updateRaidInvHUD(); updateMedsHUD(); updateGadgetHUD();
    updateExtractPanel();
  }

  // 兼容旧调试接口：直接触发一波已警觉的守卫
  function startWave(n) {
    const cnt = Math.min(8, 2 + (n || 1));
    for (let i = 0; i < cnt; i++) {
      const sp = chooseSpawnPoint();
      spawnEnemy(i % 4 === 3 ? 'heavy' : 'rifleman', sp[0], sp[1], { alerted: true });
    }
  }
  function updateWaves(dt) { /* 撤离模式已取代波次清剿 */ }

  function requestLock() {
    if (!canvas.requestPointerLock) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* 指针锁定失败时由提示层接管 */ }
  }

  function fillPauseStats() {
    setText($('pause-coins'), fmt(game.coins));
    setText($('pause-kills'), String(raid.kills));
    setText($('pause-wave'), fmtTime(raid.time));
    setText($('pause-owned'), raid.items.length + ' / ' + raid.maxSlots);
    const sr = $('sens-range'), sv = $('sens-val');
    if (sr) sr.value = String(game.sens);
    if (sv) sv.textContent = Number(game.sens).toFixed(2);
    const mb = $('btn-pause-mute');
    if (mb) mb.textContent = game.muted ? '已静音' : '开启';
  }

  function toggleMute() {
    Sound.init();
    game.muted = Sound.toggleMute();
    updateMuteUI();
    saveGame();
  }

  function pauseGame() {
    if (game.phase !== 'playing') return;
    game.phase = 'paused';
    mouse.fire = false; mouse.ads = false;
    for (const k in keys) keys[k] = false;
    $('scope-overlay').classList.add('hidden');
    $('hud').classList.remove('scoped');
    renderer.toneMappingExposure = mapExposure();
    $('lock-hint').classList.add('hidden');
    $('wave-banner').classList.add('hidden'); game.waveBannerTimer = 0;
    fillPauseStats();
    $('pause-screen').classList.remove('hidden');
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }

  function resumeGame() {
    if (game.phase !== 'paused') return;
    Sound.init(); Sound.ui();
    $('pause-screen').classList.add('hidden');
    if (game.weaponDirty || !W.def || W.def.id !== game.current) equipWeapon(game.current);
    game.phase = 'playing';
    requestLock();
    $('lock-hint').classList.remove('hidden');
  }

  function startGame() {
    Sound.init(); Sound.ui();
    ['title-screen', 'deploy-screen', 'pause-screen', 'death-screen', 'extract-screen', 'armory-screen', 'drill-screen', 'stash-screen'].forEach((id) => {
      const el = $(id); if (el) el.classList.add('hidden');
    });
    $('hud').classList.remove('hidden');
    startRaidLoadout();
    if (!W.def || W.def.id !== game.current || game.weaponDirty || W.def.mag !== effDef(WEAPON_MAP[game.current]).mag) equipWeapon(game.current);
    resetRound();
    game.phase = 'playing';
    camera.fov = 78; camera.updateProjectionMatrix();
    updateCoinDisplays(); updateHudGrenades();
    const cfg = MAP_RAID[currentMapId] || MAP_RAID.zero_dam;
    showWaveBanner('行动开始 · ' + MAPS[currentMapId].name, '搜集物资 · 限时撤离 · 难度 ' + cfg.diff);
    addSystemFeed('空降' + MAPS[currentMapId].name + ' · ' + activeOp().name + ' 小队已入场');
    requestLock();
    $('lock-hint').classList.remove('hidden');
  }

  function restartRound() {
    Sound.init(); Sound.ui();
    // 从暂停中重新部署 = 放弃当前行动，携带物资丢失
    if (raid.active) { loseRaidGear(); saveGame(); }
    clearRaid();
    raidRoot.visible = false;
    $('pause-screen').classList.add('hidden');
    $('death-screen').classList.add('hidden');
    $('extract-screen').classList.add('hidden');
    startGame();
  }

  function returnToTitle() {
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    // 中途退出视为放弃行动：丢失携带物资
    if (raid.active) { loseRaidGear(); saveGame(); }
    clearRaid();
    raidRoot.visible = false;
    game.phase = 'title';
    clearEnemies();
    clearAllies();
    for (let i = grenades.length - 1; i >= 0; i--) { scene.remove(grenades[i].group); grenades.splice(i, 1); }
    mouse.fire = false; mouse.ads = false;
    for (const k in keys) keys[k] = false;
    ['hud', 'pause-screen', 'death-screen', 'armory-screen', 'drill-screen', 'lock-hint', 'scope-overlay', 'view-mode-tag', 'wave-banner', 'deploy-screen', 'stash-screen', 'extract-screen'].forEach((id) => {
      const el = $(id); if (el) el.classList.add('hidden');
    });
    $('hud').classList.remove('scoped');
    renderer.toneMappingExposure = mapExposure();
    $('title-screen').classList.remove('hidden');
    if (player.rig) player.rig.root.visible = false;
    viewRoot.visible = false;
    $('enemy-tags').innerHTML = '';
    saveGame(); updateCoinDisplays();
    Sound.ui();
  }

  /* ---------- 作战准备：选择地图 / 干员 / 出战装备 ---------- */
  const DEPLOY = { map: 'asala', op: 'weilong', weapon: 'm4a1', armorIdx: 0, helmetIdx: 0, squad: 15, skin: 'default' };
  function syncDeployDefaults() {
    DEPLOY.map = game.map; DEPLOY.op = game.operator;
    DEPLOY.skin = SKINS[game.skin] ? game.skin : 'default';
    if (DEPLOY.squad !== 1 && DEPLOY.squad !== 3 && DEPLOY.squad !== 15) DEPLOY.squad = 15;
    const op = OPERATORS[DEPLOY.op] || OPERATORS.weilong;
    if (!DEPLOY.weapon || !WEAPON_MAP[DEPLOY.weapon] || !(meta.weapons.includes(DEPLOY.weapon) || DEPLOY.weapon === op.weapon)) {
      DEPLOY.weapon = meta.weapons.includes(op.weapon) ? op.weapon : (meta.weapons[0] || op.weapon);
    }
    if (DEPLOY.armorIdx === undefined || DEPLOY.armorIdx >= meta.armors.length) DEPLOY.armorIdx = meta.armors.length ? 0 : -1;
    if (DEPLOY.helmetIdx === undefined || DEPLOY.helmetIdx >= meta.helmets.length) DEPLOY.helmetIdx = meta.helmets.length ? 0 : -1;
  }
  function openDeploy() {
    if (game.phase !== 'title') return;
    Sound.init(); Sound.ui();
    syncDeployDefaults();
    game.phase = 'deploy';
    $('title-screen').classList.add('hidden');
    $('stash-screen').classList.add('hidden');
    $('deploy-screen').classList.remove('hidden');
    renderDeploy();
  }
  function closeDeploy() {
    if (game.phase !== 'deploy') return;
    game.phase = 'title';
    $('deploy-screen').classList.add('hidden');
    $('title-screen').classList.remove('hidden');
    updateCoinDisplays();
    Sound.ui();
  }
  function deployGame() {
    Sound.init(); Sound.ui();
    if (currentMapId !== DEPLOY.map) applyMap(DEPLOY.map);
    if (game.operator !== DEPLOY.op) applyOperator(DEPLOY.op);
    game.phase = 'title';
    $('deploy-screen').classList.add('hidden');
    startGame();
  }
  function selectDeployMap(id) {
    if (!MAPS[id]) return;
    DEPLOY.map = id;
    Sound.ui();
    applyMap(id);
    renderDeploy();
  }
  function selectDeployOp(id) {
    if (!OPERATORS[id]) return;
    DEPLOY.op = id;
    Sound.ui();
    applyOperator(id);
    syncDeployDefaults();
    renderDeploy();
  }
  function selectDeploySkin(id) {
    if (!SKINS[id]) return;
    DEPLOY.skin = id;
    game.skin = id; meta.skin = id;
    Sound.ui();
    applyOperator(DEPLOY.op);
    saveGame();
    renderDeploy();
  }
  function renderDeploy() {
    const mEl = $('deploy-maps'), oEl = $('deploy-ops'), bEl = $('deploy-brief'), sEl = $('deploy-squad-preview'), lEl = $('deploy-loadout');
    if (!mEl || !oEl) return;
    mEl.innerHTML = '';
    MAP_ORDER.forEach((id) => {
      const m = MAPS[id], rc = MAP_RAID[id];
      const stars = '★'.repeat(rc.stars) + '☆'.repeat(3 - rc.stars);
      const card = document.createElement('button');
      card.className = 'map-card' + (DEPLOY.map === id ? ' selected' : '');
      card.innerHTML = '<div class="mc-tag">' + m.tag + '</div><div class="mc-name">' + m.name + '</div><div class="mc-en">' + m.en + '</div>' +
        '<p>' + m.desc + '</p><div class="mc-meta"><span class="mc-diff">难度 ' + rc.diff + ' ' + stars + '</span><span>守卫 ' + rc.guards + ' · 干员 ' + rc.pmcs + ' · 容器 ' + rc.loot + ' · 武器箱 ' + rc.gunboxes + '</span></div>';
      card.addEventListener('click', () => selectDeployMap(id));
      mEl.appendChild(card);
    });
    oEl.innerHTML = '';
    OP_ORDER.forEach((id) => {
      const op = OPERATORS[id];
      const w = WEAPON_MAP[op.weapon];
      const card = document.createElement('button');
      card.className = 'op-card' + (DEPLOY.op === id ? ' selected' : '');
      card.innerHTML = '<span class="op-badge">' + op.badge + '</span><div class="op-info"><b>' + op.name + ' <small>' + op.en + '</small></b>' +
        '<span>' + op.role + ' · ' + (w ? w.name : '') + '</span><em>' + op.passive + ' · X ' + GADGETS[id].name + '</em></div>';
      card.addEventListener('click', () => selectDeployOp(id));
      oEl.appendChild(card);
    });
    const op = OPERATORS[DEPLOY.op];
    // 出战装备（武器 / 护甲 / 头盔 / 药品 / 弹药）
    if (lEl) {
      const ownedWeapons = Array.from(new Set(meta.weapons.concat([op.weapon])));
      let html = '<div class="ld-group"><span class="ld-label">小队规模</span><div class="ld-chips">' +
        '<button class="ld-chip' + (DEPLOY.squad === 1 ? ' on' : '') + '" data-ld="squad" data-id="1">单兵行动<small>独自潜入 · 无 AI 队友</small></button>' +
        '<button class="ld-chip' + (DEPLOY.squad === 3 ? ' on' : '') + '" data-ld="squad" data-id="3">3 人小队<small>2 名 AI 友军独立行动</small></button>' +
        '<button class="ld-chip' + (DEPLOY.squad === 15 ? ' on' : '') + '" data-ld="squad" data-id="15">15 人小队<small>15v15 大战场 · 14 名 AI 友军</small></button>' +
        '</div></div>';
      html += '<div class="ld-group"><span class="ld-label">主武器</span><div class="ld-chips">';
      ownedWeapons.forEach((wid) => {
        const w = WEAPON_MAP[wid]; if (!w) return;
        const isOp = wid === op.weapon;
        html += '<button class="ld-chip' + (DEPLOY.weapon === wid ? ' on' : '') + '" data-ld="weapon" data-id="' + wid + '">' + w.name + '<small>' + (isOp ? '干员配枪' : ((meta.mods[wid] && Object.keys(meta.mods[wid]).length) ? '已改装' : '仓库')) + '</small></button>';
      });
      html += '</div></div>';
      html += '<div class="ld-group"><span class="ld-label">防弹衣</span><div class="ld-chips">';
      html += '<button class="ld-chip' + (DEPLOY.armorIdx === -1 ? ' on' : '') + '" data-ld="armor" data-id="-1">不携带</button>';
      meta.armors.forEach((a, i) => {
        const d = ARMOR_DEFS[a.id];
        html += '<button class="ld-chip' + (DEPLOY.armorIdx === i ? ' on' : '') + '" data-ld="armor" data-id="' + i + '">' + d.name + ' Lv.' + d.level + '<small>耐久 ' + Math.round(a.dur) + '/' + d.max + '</small></button>';
      });
      if (!meta.armors.length) html += '<span class="ld-empty">仓库无护甲，可在仓库·黑市购买</span>';
      html += '</div></div>';
      html += '<div class="ld-group"><span class="ld-label">头盔</span><div class="ld-chips">';
      html += '<button class="ld-chip' + (DEPLOY.helmetIdx === -1 ? ' on' : '') + '" data-ld="helmet" data-id="-1">不携带</button>';
      meta.helmets.forEach((a, i) => {
        const d = HELMET_DEFS[a.id];
        html += '<button class="ld-chip' + (DEPLOY.helmetIdx === i ? ' on' : '') + '" data-ld="helmet" data-id="' + i + '">' + d.name + ' Lv.' + d.level + '<small>耐久 ' + Math.round(a.dur) + '/' + d.max + '</small></button>';
      });
      if (!meta.helmets.length) html += '<span class="ld-empty">仓库无头盔</span>';
      html += '</div></div>';
      const grp = AMMO_GROUP[DEPLOY.weapon] || 'light';
      html += '<div class="ld-summary"><span>随身药品：绷带 ×' + fmt(meta.meds.bandage || 0) + ' · 急救包 ×' + fmt(meta.meds.medkit || 0) + ' · 止痛药 ×' + fmt(meta.meds.painkiller || 0) + '</span>' +
        '<span>备弹：' + fmt(meta.ammo[grp] || 0) + ' 发（' + AMMO_DEFS[grp].name + '）</span></div>';
      html += '<div class="ld-warn">风险提示：进入战区后阵亡或超时，携带的物资、护甲、头盔、药品、弹药与仓库武器将全部丢失。</div>';
      lEl.innerHTML = html;
      lEl.querySelectorAll('[data-ld]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.getAttribute('data-ld'), val = btn.getAttribute('data-id');
          Sound.ui();
          if (kind === 'weapon') DEPLOY.weapon = val;
          else if (kind === 'armor') DEPLOY.armorIdx = parseInt(val, 10);
          else if (kind === 'helmet') DEPLOY.helmetIdx = parseInt(val, 10);
          else if (kind === 'squad') { const n = parseInt(val, 10); DEPLOY.squad = n === 1 ? 1 : (n === 3 ? 3 : 15); }
          renderDeploy();
        });
      });
    }
    const m = MAPS[DEPLOY.map], rc = MAP_RAID[DEPLOY.map] || MAP_RAID.zero_dam, w = WEAPON_MAP[op.weapon];
    const curW = WEAPON_MAP[DEPLOY.weapon] || w;
    if (bEl) {
      bEl.innerHTML = '<div class="eyebrow">' + m.en + '</div><h3>' + m.name + ' <small>难度 ' + rc.diff + '</small></h3><p>' + m.desc + '</p>' +
        '<div class="ds-skinline">当前皮肤：<b>' + activeSkin().name + '</b><small>' + activeSkin().en + '</small></div>' +
        '<div class="ds-owner"><span class="op-badge">' + op.badge + '</span><div><b>' + op.name + ' · ' + op.role + '</b><span>' + op.passive + '</span></div></div>' +
        '<div class="ds-weapon"><span>干员道具（X）· ' + GADGETS[op.id].name + '</span><b>' + GADGETS[op.id].desc + '</b><small>当前主武器：' + (curW ? curW.name : '') + ' · 时限 ' + fmtTime(rc.timeLimit) + '</small></div>' +
        '<div class="ds-rule">撤离点将<b>限时开启</b>，开启后停留在绿色撤离区内 8 秒即可撤离；阵亡将丢失本次带入的全部物资与装备。</div>';
    }
    if (sEl) {
      const ids = allyOpIds();
      let html = '<div class="ds-title">小队编成 <span>队友独立行动</span></div>';
      html += '<div class="ds-squad-row self"><span class="squad-dot"></span><div><b>' + op.name + '（你）</b><span>' + op.role + ' · ' + (curW ? curW.name : '') + '</span></div></div>';
      ids.forEach((aid) => {
        const ao = OPERATORS[aid];
        const aw = WEAPON_MAP[ao.weapon];
        html += '<div class="ds-squad-row"><span class="squad-dot"></span><div><b>' + ao.name + '</b><span>' + ao.role + ' · ' + (aw ? aw.name : '') + '</span></div><em>AI 友军</em></div>';
      });
      if (!ids.length) html += '<div class="ds-squad-row solo"><span class="squad-dot"></span><div><b>单兵渗透</b><span>无 AI 队友 · 战利品全部归你，风险自担</span></div><em>SOLO</em></div>';
      sEl.innerHTML = html;
    }
    // 干员皮肤
    const kEl = $('deploy-skins');
    if (kEl) {
      let kh = '<div class="ld-chips skin-chips">';
      SKIN_ORDER.forEach((sid) => {
        const sk = SKINS[sid];
        const acc = '#' + (sk.look && sk.look.accent !== undefined ? sk.look.accent : 0x74e3bb).toString(16).padStart(6, '0');
        kh += '<button class="ld-chip skin-chip' + (DEPLOY.skin === sid ? ' on' : '') + '" data-skin="' + sid + '" style="border-left-color:' + acc + '">' +
          '<span class="skin-dot" style="background:' + acc + '"></span>' + sk.name + '<small>' + sk.desc + '</small></button>';
      });
      kh += '</div>';
      kEl.innerHTML = kh;
      kEl.querySelectorAll('[data-skin]').forEach((btn) => {
        btn.addEventListener('click', () => selectDeploySkin(btn.getAttribute('data-skin')));
      });
    }
    updateCoinDisplays();
  }

  /* ---------- 仓库 / 黑市 / 改装 / 任务 ---------- */
  const STASH = { tab: 'stash', modWeapon: 'm4a1', msg: '' };
  function openStash(tab) {
    if (!(game.phase === 'title' || game.phase === 'paused' || game.phase === 'extract' || game.phase === 'dead')) return;
    Sound.init(); Sound.ui();
    STASH.tab = tab || STASH.tab || 'stash';
    STASH.returnPhase = game.phase === 'dead' ? 'title' : game.phase;
    game.phase = 'stash';
    $('title-screen').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('death-screen').classList.add('hidden');
    $('extract-screen').classList.add('hidden');
    $('stash-screen').classList.remove('hidden');
    if (!meta.weapons.includes(STASH.modWeapon) && STASH.modWeapon !== 'm4a1') STASH.modWeapon = meta.weapons[0] || 'm4a1';
    renderStash();
  }
  function closeStash() {
    if (game.phase !== 'stash') return;
    Sound.ui();
    $('stash-screen').classList.add('hidden');
    const back = STASH.returnPhase || 'title';
    if (back === 'paused') { game.phase = 'paused'; fillPauseStats(); $('pause-screen').classList.remove('hidden'); }
    else if (back === 'extract') { game.phase = 'extract'; $('extract-screen').classList.remove('hidden'); }
    else { game.phase = 'title'; $('title-screen').classList.remove('hidden'); }
    updateCoinDisplays();
  }
  function stashMsg(t) { STASH.msg = t || ''; setTimeout(() => { if (STASH.msg === t) { STASH.msg = ''; renderStash(); } }, 2200); }

  function renderStash() {
    const body = $('stash-body'); if (!body) return;
    const tabs = document.querySelectorAll('.stash-tab');
    tabs.forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === STASH.tab));
    let html = '';
    if (STASH.msg) html += '<div class="stash-msg">' + STASH.msg + '</div>';
    if (STASH.tab === 'stash') {
      let total = 0;
      const keys = Object.keys(meta.stash).filter((k) => ITEMS[k] && meta.stash[k] > 0);
      keys.sort((a, b) => RARITY[ITEMS[b].rarity].rank - RARITY[ITEMS[a].rarity].rank || ITEMS[b].value - ITEMS[a].value);
      keys.forEach((k) => { total += ITEMS[k].value * meta.stash[k]; });
      html += '<div class="stash-bar"><span>个人仓库 · 共 ' + keys.length + ' 种物资 · 总估值 <b>' + fmt(total) + '</b></span><button class="btn-mini" data-act="sellall">全部出售</button></div>';
      html += '<div class="stash-grid">';
      if (!keys.length) html += '<div class="stash-empty">仓库空空如也。进入战区搜刮物资箱与保险箱，成功撤离后即可带回仓库出售。</div>';
      keys.forEach((k) => {
        const it = ITEMS[k], r = RARITY[it.rarity], n = meta.stash[k];
        html += '<div class="stash-item r-' + it.rarity + '"><div class="si-top"><span class="si-rar" style="color:' + r.color + '">' + r.name + '</span><b>' + it.name + '</b><em>×' + n + '</em></div>' +
          '<div class="si-bot"><span>单价 ' + fmt(it.value) + '</span><button class="btn-mini" data-act="sell" data-id="' + k + '">出售 1 件 (+' + fmt(it.value) + ')</button></div></div>';
      });
      html += '</div>';
      html += '<div class="stash-note">出售物资可获得哈夫币，用于在黑市购买护甲、头盔、枪械、弹药、药品与配件。</div>';
    } else if (STASH.tab === 'shop') {
      html += '<div class="shop-sec"><div class="shop-title">枪械 WEAPONS（共 ' + WEAPONS.length + ' 把）</div><div class="shop-grid">';
      WEAPONS.forEach((w) => {
        const owned = meta.weapons.includes(w.id), price = WEAPON_PRICES[w.id] || 1000;
        html += '<div class="shop-item"><div><b>' + w.name + '</b><span>' + w.category + ' · ' + w.cal + '</span></div>' +
          (owned ? '<em class="owned-tag">已拥有</em>' : '<button class="btn-mini" data-act="buyweapon" data-id="' + w.id + '">' + fmt(price) + ' 哈夫币</button>') + '</div>';
      });
      html += '</div></div>';
      html += '<div class="shop-sec"><div class="shop-title">护甲 ARMOR（分防护等级与耐久）</div><div class="shop-grid">';
      Object.keys(ARMOR_DEFS).forEach((id) => {
        const d = ARMOR_DEFS[id];
        html += '<div class="shop-item"><div><b>' + d.name + ' <small>Lv.' + d.level + '</small></b><span>耐久 ' + d.max + ' · 减伤 ' + Math.round(d.level * 15) + '%</span></div>' +
          (meta.gearUnlimited ? '<em class="owned-tag">库存 ' + fmt(1000000000) + '</em>' : '<button class="btn-mini" data-act="buyarmor" data-id="' + id + '">' + fmt(d.price) + ' 哈夫币</button>') + '</div>';
      });
      html += '</div></div>';
      html += '<div class="shop-sec"><div class="shop-title">头盔 HELMETS</div><div class="shop-grid">';
      Object.keys(HELMET_DEFS).forEach((id) => {
        const d = HELMET_DEFS[id];
        html += '<div class="shop-item"><div><b>' + d.name + ' <small>Lv.' + d.level + '</small></b><span>耐久 ' + d.max + ' · 头部减伤 ' + Math.round(d.level * 18) + '%</span></div>' +
          (meta.gearUnlimited ? '<em class="owned-tag">库存 ' + fmt(1000000000) + '</em>' : '<button class="btn-mini" data-act="buyhelmet" data-id="' + id + '">' + fmt(d.price) + ' 哈夫币</button>') + '</div>';
      });
      html += '</div></div>';
      html += '<div class="shop-sec"><div class="shop-title">药品 MEDS</div><div class="shop-grid">';
      Object.keys(MED_DEFS).forEach((id) => {
        const d = MED_DEFS[id];
        html += '<div class="shop-item"><div><b>' + d.name + ' <small>持有 ' + fmt(meta.meds[id] || 0) + '</small></b><span>' + d.desc + '</span></div>' +
          '<button class="btn-mini" data-act="buymed" data-id="' + id + '">' + fmt(d.price) + ' 哈夫币</button></div>';
      });
      html += '</div></div>';
      html += '<div class="shop-sec"><div class="shop-title">弹药 AMMO</div><div class="shop-grid">';
      Object.keys(AMMO_DEFS).forEach((id) => {
        const d = AMMO_DEFS[id];
        html += '<div class="shop-item"><div><b>' + d.name + ' <small>持有 ' + fmt(meta.ammo[id] || 0) + ' 发</small></b><span>每份 ' + d.amount + ' 发</span></div>' +
          '<button class="btn-mini" data-act="buyammo" data-id="' + id + '">' + fmt(d.price) + ' 哈夫币</button></div>';
      });
      html += '</div></div>';
      html += '<div class="shop-sec"><div class="shop-title">配件 ATTACHMENTS</div><div class="shop-grid">';
      Object.keys(ATTACH_DEFS).forEach((id) => {
        const d = ATTACH_DEFS[id], owned = !!meta.attachments[id];
        html += '<div class="shop-item"><div><b>' + d.name + ' <small>' + ATTACH_SLOTS[d.slot] + '</small></b><span>' + d.desc + '</span></div>' +
          (owned ? '<em class="owned-tag">已拥有</em>' : '<button class="btn-mini" data-act="buyattach" data-id="' + id + '">' + fmt(d.price) + ' 哈夫币</button>') + '</div>';
      });
      html += '</div></div>';
    } else if (STASH.tab === 'mod') {
      const op = activeOp();
      const ownedList = Array.from(new Set(meta.weapons.concat([op.weapon])));
      if (!ownedList.includes(STASH.modWeapon)) STASH.modWeapon = ownedList[0] || 'm4a1';
      const base = WEAPON_MAP[STASH.modWeapon];
      const cur = effDef(base);
      html += '<div class="mod-weapons">';
      ownedList.forEach((wid) => {
        const w = WEAPON_MAP[wid]; if (!w) return;
        html += '<button class="ld-chip' + (STASH.modWeapon === wid ? ' on' : '') + '" data-act="modweapon" data-id="' + wid + '">' + w.name + '</button>';
      });
      html += '</div>';
      html += '<div class="mod-layout"><div class="mod-slots">';
      const mods = meta.mods[base.id] || {};
      Object.keys(ATTACH_SLOTS).forEach((slot) => {
        const curId = mods[slot];
        html += '<div class="mod-slot"><div class="ms-title">' + ATTACH_SLOTS[slot] + '<span>' + (curId ? ATTACH_DEFS[curId].name : '未安装') + '</span></div><div class="ms-opts">';
        html += '<button class="ld-chip' + (!curId ? ' on' : '') + '" data-act="equipmod" data-slot="' + slot + '" data-id="">卸下</button>';
        Object.keys(ATTACH_DEFS).forEach((aid) => {
          const ad = ATTACH_DEFS[aid];
          if (ad.slot !== slot) return;
          const owned = !!meta.attachments[aid];
          if (owned) html += '<button class="ld-chip' + (curId === aid ? ' on' : '') + '" data-act="equipmod" data-slot="' + slot + '" data-id="' + aid + '">' + ad.name + '<small>' + ad.desc + '</small></button>';
          else html += '<button class="ld-chip buy" data-act="buyandmod" data-slot="' + slot + '" data-id="' + aid + '">' + ad.name + ' · ' + fmt(ad.price) + '<small>' + ad.desc + '</small></button>';
        });
        html += '</div></div>';
      });
      html += '</div><div class="mod-stats"><div class="ms-head">' + base.cn + ' · 改装后数据</div>';
      const rows = [
        ['伤害', base.dmg, cur.dmg, ''],
        ['射速 RPM', base.rpm, cur.rpm, ''],
        ['弹匣容量', base.mag, cur.mag, ''],
        ['后坐力', base.recoil.toFixed(2), cur.recoil.toFixed(2), '越低越稳'],
        ['腰射扩散', base.spread.toFixed(2), cur.spread.toFixed(2), ''],
        ['开镜扩散', base.adsSpread.toFixed(2), cur.adsSpread.toFixed(2), ''],
        ['枪声传播', '100%', Math.round(cur.noiseMult * 100) + '%', cur.suppressed ? '已消音' : ''],
        ['开镜倍率', base.scope ? '狙击镜' : '机瞄', cur.scope ? '瞄准镜' : '机瞄', '']
      ];
      rows.forEach((r) => {
        const changed = String(r[1]) !== String(r[2]);
        html += '<div class="ms-row"><span>' + r[0] + '</span><b>' + r[1] + '</b><i>' + (changed ? '→ ' + r[2] : r[3] || '—') + '</i></div>';
      });
      html += '</div></div>';
    } else if (STASH.tab === 'quests') {
      html += '<div class="stash-bar"><span>任务板 · 已接取 <b>' + meta.quests.active.length + '/3</b> · 撤离成功时结算任务进度</span></div>';
      html += '<div class="quest-grid">';
      Object.keys(QUEST_DEFS).forEach((qid) => {
        const q = QUEST_DEFS[qid];
        const done = meta.quests.done.includes(qid), active = meta.quests.active.includes(qid);
        const prog = Math.min(q.target, meta.quests.prog[qid] || 0);
        html += '<div class="quest-card' + (done ? ' done' : active ? ' active' : '') + '"><div class="qc-head"><b>' + q.name + '</b><span>' + (done ? '已完成' : active ? '进行中' : '可接取') + '</span></div>' +
          '<p>' + q.desc + '</p><div class="qc-prog"><div class="qc-bar"><i style="width:' + (prog / q.target * 100) + '%"></i></div><em>' + prog + ' / ' + q.target + '</em></div>' +
          '<div class="qc-foot"><span>奖励 <b>' + fmt(q.reward) + '</b> 哈夫币</span>' +
          (done ? '<em class="owned-tag">已领取</em>' : active ? '' : '<button class="btn-mini" data-act="acceptquest" data-id="' + qid + '"' + (meta.quests.active.length >= 3 ? ' disabled' : '') + '>接取任务</button>') +
          '</div></div>';
      });
      html += '</div>';
    }
    body.innerHTML = html;
  }

  function stashClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act'), id = btn.getAttribute('data-id');
    const spend = (price) => {
      if (game.coins < price) { Sound.deny(); stashMsg('哈夫币不足'); renderStash(); return false; }
      game.coins -= price; return true;
    };
    if (act === 'sell') {
      if ((meta.stash[id] || 0) > 0) {
        meta.stash[id]--; if (meta.stash[id] <= 0) delete meta.stash[id];
        game.coins += ITEMS[id].value;
        Sound.coin(); stashMsg('售出 ' + ITEMS[id].name + ' · +' + fmt(ITEMS[id].value) + ' 哈夫币');
        saveGame(); updateCoinDisplays(); renderStash();
      }
    } else if (act === 'sellall') {
      let gain = 0;
      for (const k in meta.stash) if (ITEMS[k]) gain += ITEMS[k].value * meta.stash[k];
      if (gain <= 0) { Sound.deny(); return; }
      meta.stash = {}; game.coins += gain;
      Sound.buy(); stashMsg('全部售出 · +' + fmt(gain) + ' 哈夫币');
      saveGame(); updateCoinDisplays(); renderStash();
    } else if (act === 'buyweapon') {
      const price = WEAPON_PRICES[id]; if (!WEAPON_MAP[id] || meta.weapons.includes(id)) return;
      if (spend(price)) { meta.weapons.push(id); Sound.buy(); stashMsg('购入 ' + WEAPON_MAP[id].name); saveGame(); updateCoinDisplays(); renderStash(); }
    } else if (act === 'buyarmor') {
      const d = ARMOR_DEFS[id]; if (!d) return;
      if (spend(d.price)) { meta.armors.push({ id, dur: d.max }); Sound.buy(); stashMsg('购入 ' + d.name); saveGame(); updateCoinDisplays(); renderStash(); }
    } else if (act === 'buyhelmet') {
      const d = HELMET_DEFS[id]; if (!d) return;
      if (spend(d.price)) { meta.helmets.push({ id, dur: d.max }); Sound.buy(); stashMsg('购入 ' + d.name); saveGame(); updateCoinDisplays(); renderStash(); }
    } else if (act === 'buymed') {
      const d = MED_DEFS[id]; if (!d) return;
      if (spend(d.price)) { meta.meds[id] = (meta.meds[id] || 0) + 1; Sound.buy(); stashMsg('购入 ' + d.name); saveGame(); updateCoinDisplays(); renderStash(); }
    } else if (act === 'buyammo') {
      const d = AMMO_DEFS[id]; if (!d) return;
      if (spend(d.price)) { meta.ammo[id] = (meta.ammo[id] || 0) + d.amount; Sound.buy(); stashMsg('购入 ' + d.name + ' ×' + d.amount); saveGame(); updateCoinDisplays(); renderStash(); }
    } else if (act === 'buyattach') {
      const d = ATTACH_DEFS[id]; if (!d || meta.attachments[id]) return;
      if (spend(d.price)) { meta.attachments[id] = true; Sound.buy(); stashMsg('购入 ' + d.name); saveGame(); updateCoinDisplays(); renderStash(); }
    } else if (act === 'modweapon') {
      STASH.modWeapon = id; Sound.ui(); renderStash();
    } else if (act === 'equipmod') {
      const slot = btn.getAttribute('data-slot');
      if (!meta.mods[STASH.modWeapon]) meta.mods[STASH.modWeapon] = {};
      if (id && meta.attachments[id]) meta.mods[STASH.modWeapon][slot] = id;
      else delete meta.mods[STASH.modWeapon][slot];
      Sound.ui(); stashMsg('配件已更新'); saveGame(); renderStash();
    } else if (act === 'buyandmod') {
      const d = ATTACH_DEFS[id], slot = btn.getAttribute('data-slot'); if (!d) return;
      if (spend(d.price)) {
        meta.attachments[id] = true;
        if (!meta.mods[STASH.modWeapon]) meta.mods[STASH.modWeapon] = {};
        meta.mods[STASH.modWeapon][slot] = id;
        Sound.buy(); stashMsg('购入并安装 ' + d.name); saveGame(); updateCoinDisplays(); renderStash();
      }
    } else if (act === 'acceptquest') {
      if (meta.quests.active.includes(id) || meta.quests.done.includes(id)) return;
      if (meta.quests.active.length >= 3) { Sound.deny(); stashMsg('最多同时接取 3 个任务'); renderStash(); return; }
      meta.quests.active.push(id);
      if (meta.quests.prog[id] === undefined) meta.quests.prog[id] = 0;
      Sound.buy(); stashMsg('已接取任务：' + QUEST_DEFS[id].name);
      saveGame(); renderStash();
    }
  }

  function openDrill() {
    const from = game.phase;
    if (!(from === 'title' || from === 'paused')) return;
    Drill.returnTo = from;
    Sound.init(); Sound.ui();
    for (const k in keys) keys[k] = false;
    game.phase = 'drill';
    $('title-screen').classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('lock-hint').classList.add('hidden');
    drillOpen();
  }
  function closeDrillOverlay() {
    drillClose();
    Sound.ui();
    if (Drill.returnTo === 'paused') {
      game.phase = 'paused';
      fillPauseStats();
      $('pause-screen').classList.remove('hidden');
    } else {
      game.phase = 'title';
      $('title-screen').classList.remove('hidden');
      updateCoinDisplays();
      $('help-panel').classList.add('hidden');
    }
  }

  function initUI() {
    $('btn-start').addEventListener('click', openDeploy);
    $('btn-deploy').addEventListener('click', deployGame);
    $('btn-deploy-close').addEventListener('click', closeDeploy);
    $('btn-title-armory').addEventListener('click', () => openStash('stash'));
    $('btn-title-drill').addEventListener('click', openDrill);
    $('btn-help').addEventListener('click', () => { Sound.init(); Sound.ui(); $('help-panel').classList.toggle('hidden'); });
    $('btn-resume').addEventListener('click', resumeGame);
    $('btn-pause-armory').addEventListener('click', () => openStash('stash'));
    $('btn-pause-drill').addEventListener('click', openDrill);
    $('btn-restart').addEventListener('click', restartRound);
    $('btn-to-title').addEventListener('click', returnToTitle);
    $('btn-redeploy').addEventListener('click', restartRound);
    $('btn-death-armory').addEventListener('click', () => openStash('stash'));
    $('btn-death-title').addEventListener('click', returnToTitle);
    $('btn-armory-close').addEventListener('click', closeArmory);
    $('btn-buy').addEventListener('click', armoryBuy);
    $('btn-drill-close').addEventListener('click', closeDrillOverlay);
    // 仓库 / 黑市 / 改装 / 任务
    const sc = $('btn-stash-close'); if (sc) sc.addEventListener('click', closeStash);
    const sbody = $('stash-body'); if (sbody) sbody.addEventListener('click', stashClick);
    document.querySelectorAll('.stash-tab').forEach((b) => {
      b.addEventListener('click', () => { STASH.tab = b.getAttribute('data-tab'); Sound.ui(); renderStash(); });
    });
    const ex1 = $('btn-ex-stash'); if (ex1) ex1.addEventListener('click', () => { $('extract-screen').classList.add('hidden'); STASH.returnPhase = 'title'; game.phase = 'title'; openStash('stash'); });
    const ex2 = $('btn-ex-redeploy'); if (ex2) ex2.addEventListener('click', restartRound);
    const ex3 = $('btn-ex-title'); if (ex3) ex3.addEventListener('click', returnToTitle);
    const ds2 = $('btn-death-stash'); if (ds2) ds2.addEventListener('click', () => { $('death-screen').classList.add('hidden'); STASH.returnPhase = 'title'; game.phase = 'title'; openStash('stash'); });
    const dr = $('btn-death-redeploy'); if (dr) dr.addEventListener('click', restartRound);
    $('btn-drill-auto').addEventListener('click', () => {
      Drill.auto = !Drill.auto;
      const b = $('btn-drill-auto');
      b.classList.toggle('active', Drill.auto);
      b.textContent = '自动轮播：' + (Drill.auto ? '开' : '关');
      Sound.ui();
    });
    document.querySelectorAll('[data-drill]').forEach((b) => {
      b.addEventListener('click', () => {
        Drill.auto = false;
        const ab = $('btn-drill-auto');
        ab.classList.remove('active'); ab.textContent = '自动轮播：关';
        Sound.ui();
        drillSetAction(b.getAttribute('data-drill'));
      });
    });
    $('sens-range').addEventListener('input', (e) => {
      game.sens = clamp(parseFloat(e.target.value) || 1.1, 0.4, 2.6);
      $('sens-val').textContent = game.sens.toFixed(2);
      saveGame();
    });
    $('btn-pause-mute').addEventListener('click', toggleMute);
    $('lock-hint').addEventListener('click', () => { Sound.init(); if (game.phase === 'playing') requestLock(); });

    // 鼠标
    document.addEventListener('mousedown', (e) => {
      if (game.phase !== 'playing') return;
      // 未锁定指针时点击画面：重新锁定（第一人称直接开火）
      if (!game.locked) { requestLock(); return; }
      if (e.button === 0) {
        mouse.fire = true;
        if (W.def && !W.def.auto) tryFire();
      } else if (e.button === 2) {
        mouse.ads = true;
      }
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) mouse.fire = false;
      else if (e.button === 2) mouse.ads = false;
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (game.phase !== 'playing' || !game.locked || player.dead) return;
      const zoomK = (W.def && (W.def.scope || W.ads > 0.45)) ? clamp(camera.fov / 78, 0.22, 1) : 1;
      const k = 0.0021 * game.sens * zoomK;
      player.yaw -= e.movementX * k;
      player.pitch -= e.movementY * k;
      player.pitch = clamp(player.pitch, -1.45, 1.45);
      vm.mouseDX = clamp(vm.mouseDX + e.movementX, -45, 45);
      vm.mouseDY = clamp(vm.mouseDY + e.movementY, -45, 45);
    });
    document.addEventListener('wheel', (e) => {
      if (game.phase !== 'playing' || !game.locked) return;
      e.preventDefault();
      cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    // 键盘
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (game.phase === 'playing') {
        if (e.target && e.target.tagName === 'INPUT') return;
        keys[e.code] = true;
        switch (e.code) {
          case 'KeyR': startReload(); break;
          case 'KeyG': playerThrowGrenade('frag'); break;
          case 'KeyN': playerThrowGrenade('smoke'); break;
          case 'KeyV': meleeAttack(); break;
          case 'KeyB': toggleThirdPerson(); break;
          case 'KeyX': useGadget(); break;
          case 'KeyC': toggleCrouch(); break;
          case 'KeyZ': toggleProne(); break;
          case 'KeyH': useMed('medkit'); break;
          case 'KeyT': useMed('bandage'); break;
          case 'KeyK': useMed('painkiller'); break;
          case 'Tab': e.preventDefault(); { const ri = $('raid-inv'); if (ri) { ri.classList.remove('hidden'); raid.inventoryDirty = true; updateRaidInvHUD(); } } break;
          case 'Space': e.preventDefault(); playerJump(); break;
          case 'KeyM': toggleMute(); break;
          case 'Escape': pauseGame(); break;
          default:
            if (e.code.indexOf('Digit') === 0) {
              const d = e.code.slice(5);
              const w = WEAPONS.find((x) => x.key === d);
              if (w && game.owned.includes(w.id)) requestSwitch(w.id);
            }
        }
      } else if (game.phase === 'paused') {
        if (e.code === 'Escape') resumeGame();
        else if (e.code === 'KeyM') toggleMute();
      } else if (game.phase === 'armory') {
        if (e.code === 'Escape' || e.code === 'KeyB') { e.preventDefault(); closeArmory(); }
        else if (e.code === 'KeyM') toggleMute();
      } else if (game.phase === 'stash') {
        if (e.code === 'Escape') { e.preventDefault(); closeStash(); }
      } else if (game.phase === 'extract') {
        if (e.code === 'Escape') { e.preventDefault(); returnToTitle(); }
      } else if (game.phase === 'drill') {
        if (e.code === 'Escape') { e.preventDefault(); closeDrillOverlay(); }
      } else if (game.phase === 'deploy') {
        if (e.code === 'Escape') { e.preventDefault(); closeDeploy(); }
        else if (e.code === 'Enter') { e.preventDefault(); deployGame(); }
      } else if (game.phase === 'title' && e.code === 'KeyM') {
        toggleMute();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
      if (e.code === 'Tab') { const ri = $('raid-inv'); if (ri) ri.classList.add('hidden'); }
    });

    // 指针锁定
    document.addEventListener('pointerlockchange', () => {
      game.locked = document.pointerLockElement === canvas;
      if (game.locked) {
        $('lock-hint').classList.add('hidden');
      } else if (game.phase === 'playing' && !player.dead) {
        pauseGame();
      }
    });
    document.addEventListener('pointerlockerror', () => {
      if (game.phase === 'playing') $('lock-hint').classList.remove('hidden');
    });

    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      if (game.phase === 'armory') armoryResize();
      if (game.phase === 'drill') drillResize();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game.phase === 'playing') pauseGame();
    });
    window.addEventListener('blur', () => {
      for (const k in keys) keys[k] = false;
    });
  }

  /* =========================================================
     16 · 主循环与启动
     ========================================================= */
  function animate(nowMs) {
    requestAnimationFrame(animate);
    const now = nowMs / 1000;
    let dt = now - animate.last || 0.016;
    animate.last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) dt = 0.0001;
    clockTime += dt;
    game.time = clockTime;

    if (game.phase === 'playing') {
      updatePlayer(dt);
      updatePlayerRig(dt);
      updateCamera(dt);
      updateWeapon(dt);
      updateViewmodel(dt);
      for (let i = enemies.length - 1; i >= 0; i--) {
        if (i < enemies.length) updateEnemy(enemies[i], dt, clockTime);
      }
      updateAllies(dt, clockTime);
      updateGrenades(dt);
      updateRaid(dt, clockTime);
      updateFX(dt);
      updateHUD(dt);
      updateWorldFX(dt, clockTime);
    } else if (game.phase === 'paused') {
      // 冻结战局，仅保留背景动态
      updateWorldFX(dt, clockTime);
    } else if (game.phase === 'dead') {
      updatePlayerRig(dt);
      updateFX(dt);
      updateWorldFX(dt, clockTime);
      $('damage-vignette').style.opacity = damp(parseFloat($('damage-vignette').style.opacity) || 0, 0, 2, dt).toFixed(3);
    } else if (game.phase === 'drill') {
      updateCamera(dt);
      drillUpdate(dt);
      updateWorldFX(dt, clockTime);
    } else if (game.phase === 'armory') {
      updateCamera(dt);
      armoryUpdate(dt);
      updateWorldFX(dt, clockTime);
    } else {
      updateCamera(dt);
      updateWorldFX(dt, clockTime);
      updateFX(dt);
    }
    renderer.render(scene, camera);
  }

  function boot() {
    loadSave();
    applyMap(game.map);
    applyOperator(game.operator);
    initUI();
    raidRoot.visible = false;
    updateCoinDisplays();
    updateWeaponPanel();
    refreshWeaponBar();
    updateHudGrenades();
    updateVitalsHUD();
    updateMedsHUD();
    updateGadgetHUD();
    equipWeapon(game.current);
    viewRoot.visible = false;
    player.rig.root.visible = false;
    Armory.returnTo = 'title';
    Drill.returnTo = 'title';
    game.phase = 'title';
    $('sens-val').textContent = Number(game.sens).toFixed(2);
    $('sens-range').value = String(game.sens);
    updateMuteUI();
    const lf = $('loading-fill'); if (lf) lf.style.width = '100%';
    const lt = $('loading-text'); if (lt) lt.textContent = '战区就绪';
    setTimeout(() => { $('loading-screen').classList.add('done'); }, 280);
    animate.last = performance.now() / 1000 - 0.016;
    requestAnimationFrame(animate);
  }

  // 调试接口（便于自动化测试与二次调整；不影响正常游玩）
  window.__delta = {
    game, player, W, vm, enemies, grenades, WEAPONS, WEAPON_MAP, world, meta, raid, ITEMS, RARITY, CONTAINERS,
    MAPS, MAP_ORDER, OPERATORS, OP_ORDER, ALLY_IDS: null, allies, DEPLOY, GADGETS, QUEST_DEFS, ATTACH_DEFS, ARMOR_DEFS, HELMET_DEFS, MED_DEFS, AMMO_DEFS, MAP_RAID, EXTRACTS,
    applyMap, applyOperator, openDeploy, closeDeploy, deployGame, renderDeploy, selectDeployMap, selectDeployOp,
    openStash, closeStash, renderStash, stashClick, beginRaid, updateRaid, spawnLootContainer, scatterContainers, openContainer, completeExtraction, failRaid, loseRaidGear,
    useGadget, meleeAttack, useMed, startRaidLoadout, evalQuests, effDef, attachFxOf,
    supportAt, buildEnterable, spawnAllies, updateAllies, activeOp, mapExposure,
    spawnEnemy, hurtEnemy, startWave, damagePlayer, spawnGrenade, explodeGrenade, spawnExplosion, updateCamera, tryFire, equipWeapon, openArmory, closeArmory, openDrill, closeDrillOverlay, drillSetAction, Drill,
    addKillFeed, addSystemFeed, showKillPopup, updateCoinDisplays, refreshArmoryPanel, startGame, pauseGame, resumeGame, toggleCrouch, toggleProne, playerJump, toggleThirdPerson, playerThrowGrenade, updateHUD, mouse, keys, saveGame, returnToTitle
  };

  boot();
})();
