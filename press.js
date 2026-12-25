/* press.js — 칼선(벡터) 만들기, 시트 자동 배치, 300DPI PNG·PDF·SVG 내보내기 */
window.Press = (() => {
  const C = window.Cutter, DPI = 300, MM = 25.4;
  const px = (mm, dpi = DPI) => Math.round((mm / MM) * dpi);
  const PAPERS = { a4: { w: 210, h: 297, n: "A4" }, a5: { w: 148, h: 210, n: "A5" }, a6: { w: 105, h: 148, n: "A6" }, letter: { w: 215.9, h: 279.4, n: "Letter" }, p4x6: { w: 101.6, h: 152.4, n: "4×6 in" } };

  /* ---------- 스티커 그림(누끼 + 글자) ---------- */
  const capFont = (s) => `400 ${s}px "Black Han Sans","Jua","Malgun Gothic",sans-serif`;
  /** 누끼 캔버스 아래에 글자를 얹어 한 장의 투명 그림으로 만든다 */
  function artwork(cut, caption, color = "#17181c") {
    const W = cut.width, H = cut.height; if (!caption) return cut;
    const c0 = C.canvas(8, 8).getContext("2d"); let fs = Math.round(Math.max(W, H) * 0.19); c0.font = capFont(fs);
    let tw = c0.measureText(caption).width; const maxW = Math.max(W, H) * 1.12; if (tw > maxW) { fs = Math.max(14, Math.floor((fs * maxW) / tw)); c0.font = capFont(fs); tw = c0.measureText(caption).width; }
    const lw = fs * 0.34, cw = Math.ceil(Math.max(W, tw + lw * 2)), over = fs * 0.42, ch = Math.ceil(H - over + fs * 1.12 + lw), o = C.canvas(cw, ch), g = o.getContext("2d");
    g.drawImage(cut, (cw - W) / 2, 0); g.font = capFont(fs); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    const y = H - over + fs * 0.92; g.strokeStyle = "#fff"; g.lineWidth = lw; g.strokeText(caption, cw / 2, y); g.fillStyle = color; g.fillText(caption, cw / 2, y); return o;
  }

  /* ---------- 칼선: 거리 변환 → 닫힘 → 등고선 → 단순화 ---------- */
  function contourOf(art, borderFrac, smoothFrac) {
    const G = 380, s = G / Math.max(art.width, art.height), aw = Math.max(1, Math.round(art.width * s)), ah = Math.max(1, Math.round(art.height * s));
    const b = borderFrac * G, c = smoothFrac * G, pad = Math.ceil(b + c + 4), w = aw + pad * 2, h = ah + pad * 2;
    const t = C.canvas(w, h), g = t.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(art, pad, pad, aw, ah);
    const d = g.getImageData(0, 0, w, h).data, on = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) on[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    const dOut = C.edt(on, w, h), A = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) A[i] = dOut[i] <= b + c ? 0 : 1; // A = 바깥
    const dIn = C.edt(A, w, h); let F = new Float32Array(w * h); for (let i = 0; i < w * h; i++) F[i] = dIn[i] > 0 ? dIn[i] - c - 0.5 : -Math.min(40, dOut[i] - b);
    F = C.boxBlur(C.boxBlur(F, w, h, 2), w, h, 2);
    const loops = march(F, w, h).filter((l) => Math.abs(area(l)) > 60 && area(l) !== 0);
    // 가장 바깥 고리만: 다른 고리 안에 들어 있는 구멍은 버린다
    loops.sort((a, b2) => Math.abs(area(b2)) - Math.abs(area(a))); const keep = [];
    for (const l of loops) if (!keep.some((k) => inside(k, l[0]))) keep.push(l);
    return { loops: keep.map((l) => smooth(simplify(l, 0.35)).map(([x, y]) => [(x + 0.5 - pad) / s, (y + 0.5 - pad) / s])), on, w, h, pad, s };
  }
  const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return a / 2; };
  const inside = (p, [x, y]) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
  function march(F, w, h) { // 마칭 스퀘어 → 닫힌 고리
    const seg = new Map(), key = (a, b) => a * 2 + b; // 가로 변: (i,0) · 세로 변: (i,1)
    const pt = (k) => { const i = k >> 1, x = i % w, y = (i / w) | 0; if (k & 1) { const a = F[i], b = F[i + w]; return [x, y + a / (a - b)]; } const a = F[i], b = F[i + 1]; return [x + a / (a - b), y]; };
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = y * w + x, v = (F[i] > 0 ? 8 : 0) | (F[i + 1] > 0 ? 4 : 0) | (F[i + w + 1] > 0 ? 2 : 0) | (F[i + w] > 0 ? 1 : 0); if (!v || v === 15) continue;
      const T = key(i, 0), B = key(i + w, 0), L = key(i, 1), R = key(i + 1, 1), add = (a, b) => seg.set(a, b);
      switch (v) { case 1: add(L, B); break; case 2: add(B, R); break; case 3: add(L, R); break; case 4: add(R, T); break; case 5: add(L, T); add(R, B); break; case 6: add(B, T); break; case 7: add(L, T); break; case 8: add(T, L); break; case 9: add(T, B); break; case 10: add(T, R); add(B, L); break; case 11: add(T, R); break; case 12: add(R, L); break; case 13: add(R, B); break; case 14: add(B, L); break; }
    }
    const out = []; while (seg.size) { const s0 = seg.keys().next().value; let k = s0; const p = []; while (seg.has(k)) { p.push(pt(k)); const n = seg.get(k); seg.delete(k); k = n; } if (k === s0 && p.length > 8) out.push(p); } return out;
  }
  function simplify(p, eps) { // 닫힌 고리 Douglas–Peucker
    let far = 0, fd = -1; p.forEach((q, i) => { const d = (q[0] - p[0][0]) ** 2 + (q[1] - p[0][1]) ** 2; if (d > fd) { fd = d; far = i; } });
    const dp = (a) => { const keep = new Uint8Array(a.length); keep[0] = keep[a.length - 1] = 1; const st = [[0, a.length - 1]]; while (st.length) { const [i, j] = st.pop(), [x0, y0] = a[i], dx = a[j][0] - x0, dy = a[j][1] - y0, L = Math.hypot(dx, dy) || 1; let m = 0, k = -1; for (let q = i + 1; q < j; q++) { const d = Math.abs(dy * (a[q][0] - x0) - dx * (a[q][1] - y0)) / L; if (d > m) { m = d; k = q; } } if (m > eps) { keep[k] = 1; st.push([i, k], [k, j]); } } return a.filter((_, i) => keep[i]); };
    return [...dp(p.slice(0, far + 1)).slice(0, -1), ...dp([...p.slice(far), p[0]]).slice(0, -1)];
  }
  function smooth(p) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } return o; }

  /** 스티커 → mm 단위 기하 정보. 원점은 칼선 경계 상자의 왼쪽 위 */
  function geometry(art, { size = 50, border = 2, shape = "die" }) {
    const L = Math.max(art.width, art.height), inner = Math.max(5, size - border * 2); let loops, bf = (border / inner);
    if (shape === "die") loops = contourOf(art, bf, Math.max(0.03, bf * 0.9)).loops;
    if (!loops || !loops.length) {
      const d = C.pixels(C.shrink(art, 200)), k = art.width / d.width; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
      for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) if (d.data[(y * d.width + x) * 4 + 3] > 100) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      x0 *= k; x1 *= k; y0 *= k; y1 *= k; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, b = bf * L, p = [];
      if (shape === "circle") { const R = Math.hypot(x1 - x0, y1 - y0) / 2 * 0.93 + b; for (let i = 0; i < 120; i++) p.push([cx + Math.cos(i / 60 * Math.PI) * R, cy + Math.sin(i / 60 * Math.PI) * R]); }
      else { const hw = (x1 - x0) / 2 + b * 1.4, hh = (y1 - y0) / 2 + b * 1.4, r = Math.min(hw, hh) * 0.28; for (const [sx, sy, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= 12; i++) { const a = ((a0 + i * 7.5) * Math.PI) / 180; p.push([cx + sx * (hw - r) + Math.cos(a) * r, cy + sy * (hh - r) + Math.sin(a) * r]); } }
      loops = [p];
    }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = size / Math.max(x1 - x0, y1 - y0); // mm / art px
    return { loops: loops.map((l) => l.map(([x, y]) => [(x - x0) * k, (y - y0) * k])), w: (x1 - x0) * k, h: (y1 - y0) * k, k, ax: -x0 * k, ay: -y0 * k };
  }
  const path2d = (loops, s = 1) => { const p = new Path2D(); for (const l of loops) { l.forEach(([x, y], i) => (i ? p.lineTo(x * s, y * s) : p.moveTo(x * s, y * s))); p.closePath(); } return p; };
  /** s: px/mm. 칼선 안쪽(+블리드)에 테두리 색을 깔고 그림을 얹는다 */
  function draw(g, st, s, { bleed = 0, cutline = false } = {}) {
    const q = st.geo, p = path2d(q.loops, s); g.save(); g.lineJoin = "round"; g.fillStyle = st.color; g.strokeStyle = st.color; g.fill(p); if (bleed) { g.lineWidth = bleed * 2 * s; g.stroke(p); }
    g.save(); g.clip(p); g.imageSmoothingQuality = "high"; g.drawImage(st.art, q.ax * s, q.ay * s, st.art.width * q.k * s, st.art.height * q.k * s); g.restore();
    if (cutline) { g.strokeStyle = "#e6007e"; g.lineWidth = Math.max(1, 0.25 * s); g.stroke(p); } g.restore();
  }

  /* ---------- 자동 배치(1mm 격자, 실제 모양끼리 끼워 맞춤) ---------- */
  const rot = (geo, r) => { const m = { 0: ([x, y]) => [x, y], 90: ([x, y]) => [geo.h - y, x], 180: ([x, y]) => [geo.w - x, geo.h - y], 270: ([x, y]) => [y, geo.w - x] }[r]; return { loops: geo.loops.map((l) => l.map(m)), w: r % 180 ? geo.h : geo.w, h: r % 180 ? geo.w : geo.h }; };
  function raster(q, grow) {
    const pad = Math.ceil(grow) + 1, w = Math.ceil(q.w) + pad * 2, h = Math.ceil(q.h) + pad * 2, c = C.canvas(w, h), g = c.getContext("2d", { willReadFrequently: true }); g.translate(pad, pad);
    const p = path2d(q.loops); g.fill(p); g.lineJoin = "round"; g.lineWidth = Math.max(0.6, grow * 2); g.stroke(p); const d = g.getImageData(0, 0, w, h).data, cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 6) cells.push([x - pad, y - pad]); return cells;
  }
  function shuffle(a, seed) { let s = seed >>> 0 || 1; for (let i = a.length - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  /** items: [{st, count}] · fill: 남는 자리를 돌아가며 채움 → [{st, x, y, rot}] (mm) */
  function nest(items, sheet, { gap = 2, margin = 8, rotate = true, fill = true } = {}) {
    const W = Math.floor(sheet.w - margin * 2), H = Math.floor(sheet.h - margin * 2), occ = new Uint8Array(W * H), out = [], rots = rotate ? [0, 90, 180, 270] : [0], shapes = new Map();
    const shape = (st) => { if (!shapes.has(st)) shapes.set(st, rots.map((r) => { const q = rot(st.geo, r), body = shuffle(raster(q, 0), 7); return { r, q, w: Math.ceil(q.w), h: Math.ceil(q.h), body, halo: raster(q, gap), cur: 0 }; })); return shapes.get(st); };
    const place = (st) => {
      let best = null;
      for (const s of shape(st)) {
        const mx = W - s.w, my = H - s.h; if (mx < 0 || my < 0) continue; const cols = mx + 1; let k = s.cur; const end = cols * (my + 1);
        for (; k < end; k++) { const x = k % cols, y = (k / cols) | 0; if (best && y + s.h * 0.5 > best.key + 0.01 && y > best.y) break; let ok = true; for (const [a, b] of s.body) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H && occ[Y * W + X]) { ok = false; break; } } if (ok) break; }
        if (!best || k >= end) s.cur = k; if (k >= end) continue; const x = k % cols, y = (k / cols) | 0, key = y + s.h * 0.5 + x * 0.001; if (!best || key < best.key) best = { s, x, y, key };
      }
      if (!best) return false; const { s, x, y } = best; for (const [a, b] of s.halo) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H) occ[Y * W + X] = 1; }
      out.push({ st, x: x + margin, y: y + margin, rot: s.r, w: s.q.w, h: s.q.h }); return true;
    };
    let miss = 0; const q = []; for (const it of items) for (let i = 0; i < it.count; i++) q.push(it.st); q.sort((a, b) => b.geo.w * b.geo.h - a.geo.w * a.geo.h);
    for (const st of q) if (!place(st)) miss++;
    if (fill && items.length) { let alive = items.map((i) => i.st); for (let guard = 0; alive.length && guard < 600; guard++) alive = alive.filter((st) => place(st)); }
    let used = 0; for (const o of out) used += shapes.get(o.st)[0].body.length; return { items: out, miss, used: used / (sheet.w * sheet.h) };
  }

  /* ---------- 시트 그리기 ---------- */
  function drawSheet(g, sheet, plan, s, o = {}) {
    const { cutline = true, bleed = 0.6, ruler = true, bg = "#ffffff" } = o; g.save(); g.fillStyle = bg; g.fillRect(0, 0, sheet.w * s + 1, sheet.h * s + 1);
    for (const it of plan.items) { g.save(); g.translate(it.x * s, it.y * s); const q = it.st.geo; if (it.rot === 90) g.transform(0, 1, -1, 0, q.h * s, 0); if (it.rot === 180) g.transform(-1, 0, 0, -1, q.w * s, q.h * s); if (it.rot === 270) g.transform(0, -1, 1, 0, 0, q.w * s); draw(g, it.st, s, { bleed, cutline }); g.restore(); }
    if (ruler) rulerOn(g, sheet, s); g.restore();
  }
  function rulerOn(g, sheet, s) { // 50mm 눈금: 인쇄 뒤 자로 재서 100% 출력인지 확인
    const y = (sheet.h - 3) * s, x = 5 * s; g.strokeStyle = g.fillStyle = "#17181c"; g.lineWidth = 0.2 * s; g.lineCap = "butt"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 50 * s, y); for (let i = 0; i <= 10; i++) { g.moveTo(x + i * 5 * s, y); g.lineTo(x + i * 5 * s, y - (i % 10 ? (i % 2 ? 0.8 : 1.3) : 2) * s); } g.stroke();
    g.font = `600 ${2.1 * s}px system-ui,sans-serif`; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText("50 mm · print at 100%", x + 52 * s, y);
  }

  /* ---------- 파일 만들기 ---------- */
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const toBlob = (c, t = "image/png", q) => new Promise((r) => c.toBlob(r, t, q));
  /** PNG에 pHYs 청크(300DPI)를 넣는다 — 캔버스가 만든 PNG에는 해상도 정보가 없어서 인쇄 크기가 틀어진다 */
  async function pngWithDpi(canvas, dpi = DPI) {
    const src = new Uint8Array(await (await toBlob(canvas)).arrayBuffer()), ppm = Math.round(dpi / 0.0254), ch = new Uint8Array(21), v = new DataView(ch.buffer);
    v.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); ch[16] = 1; v.setUint32(17, crc(ch.subarray(4, 17)));
    return new Blob([src.subarray(0, 33), ch, src.subarray(33)], { type: "image/png" });
  }
  async function sheetPng(sheet, plan, o) { const W = px(sheet.w), H = px(sheet.h), c = C.canvas(W, H), g = c.getContext("2d"); g.scale(W / ((sheet.w / MM) * DPI), H / ((sheet.h / MM) * DPI)); drawSheet(g, sheet, plan, DPI / MM, o); return { blob: await pngWithDpi(c), w: W, h: H, canvas: c }; }
  async function stickerPng(st) { const W = Math.max(1, px(st.geo.w)), H = Math.max(1, px(st.geo.h)), c = C.canvas(W, H); draw(c.getContext("2d"), st, DPI / MM); return { blob: await pngWithDpi(c), w: W, h: H, canvas: c }; }
  const place = (it) => { const q = rot(it.st.geo, it.rot); return q.loops.map((l) => l.map(([x, y]) => [x + it.x, y + it.y])); };
  function sheetSvg(sheet, plan) { const f = (n) => n.toFixed(3); return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.w}mm" height="${sheet.h}mm" viewBox="0 0 ${sheet.w} ${sheet.h}">\n<g id="CutContour" fill="none" stroke="#e6007e" stroke-width="0.25">\n${plan.items.map((it, i) => `<path id="cut-${i + 1}" d="${place(it).map((l) => "M" + l.map(([x, y]) => f(x) + " " + f(y)).join("L") + "Z").join("")}"/>`).join("\n")}\n</g>\n</svg>\n`; }
  /** PDF 한 장: 300DPI 그림 + 별색 이름이 CutContour 인 벡터 칼선 */
  async function sheetPdf(sheet, plan, o = {}) {
    const { canvas: c } = await sheetPng(sheet, plan, { ...o, cutline: false }), jpg = new Uint8Array(await (await toBlob(c, "image/jpeg", 0.95)).arrayBuffer()), enc = new TextEncoder(), P = 72 / MM, pw = (sheet.w * P).toFixed(3), ph = (sheet.h * P).toFixed(3), f = (n) => n.toFixed(2);
    let ops = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q\n`; if (o.cutline !== false) ops += `/Cut CS 1 SCN 0.71 w 1 j\n` + plan.items.map((it) => place(it).map((l) => l.map(([x, y], i) => `${f(x * P)} ${f((sheet.h - y) * P)} ${i ? "l" : "m"}`).join(" ") + " h S").join("\n")).join("\n");
    const objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</Im0 4 0 R>>/ColorSpace<</Cut 6 0 R>>>>/Contents 5 0 R>>`, [`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, "\nendstream"], `<</Length ${ops.length}>>\nstream\n${ops}\nendstream`, "[/Separation/CutContour/DeviceCMYK<</FunctionType 2/Domain[0 1]/C0[0 0 0 0]/C1[0 1 0 0]/N 1>>]"];
    const parts = [], off = []; let n = 0; const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); n += b.length; };
    push("%PDF-1.4\n%\u00e2\u00e3\n"); objs.forEach((x, i) => { off.push(n); push(`${i + 1} 0 obj\n`); (Array.isArray(x) ? x : [x]).forEach(push); push("\nendobj\n"); });
    const xr = n; push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((v) => String(v).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`); return new Blob(parts, { type: "application/pdf" });
  }
  return { DPI, MM, PAPERS, px, artwork, geometry, path2d, draw, nest, drawSheet, sheetPng, stickerPng, sheetSvg, sheetPdf, toBlob };
})();
