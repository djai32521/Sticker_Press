/* cutter.js — 피사체 따기 엔진 (외부 라이브러리·서버 없음)
 * 1) 사진을 작은 크기로 줄여 Lab 색 공간으로 변환
 * 2) 배경/피사체 색 분포를 각각 가우시안 혼합 모델로 학습
 * 3) 색이 비슷한 이웃끼리 같은 편이 되도록 경계 보존 확산(random walker)으로 마스크를 풂 → 2~3 반복
 * 4) 가이디드 필터로 원본 해상도까지 경계를 다듬고, 가장자리에 묻은 배경색을 제거 */
window.Cutter = (() => {
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  function toLab(d) {
    const n = d.length / 4, o = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = LIN[d[i * 4]], g = LIN[d[i * 4 + 1]], b = LIN[d[i * 4 + 2]];
      const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
      o[i * 3] = 116 * y - 16; o[i * 3 + 1] = 500 * (x - y); o[i * 3 + 2] = 200 * (y - z);
    }
    return o;
  }

  /* ---- 가우시안 혼합 모델(대각 공분산) ---- */
  function fit(lab, idx, K = 5) {
    if (idx.length > 5000) { const s = idx.length / 5000, q = []; for (let i = 0; i < 5000; i++) q.push(idx[Math.floor(i * s)]); idx = q; }
    if (!idx.length) return null;
    const c = [[lab[idx[0] * 3], lab[idx[0] * 3 + 1], lab[idx[0] * 3 + 2]]];
    const best = new Float32Array(idx.length).fill(1e9);
    while (c.length < K) { // 가장 먼 점을 다음 중심으로
      const m = c[c.length - 1]; let bi = 0, bd = -1;
      for (let i = 0; i < idx.length; i++) { const p = idx[i] * 3, d = (lab[p] - m[0]) ** 2 + (lab[p + 1] - m[1]) ** 2 + (lab[p + 2] - m[2]) ** 2; if (d < best[i]) best[i] = d; if (best[i] > bd) { bd = best[i]; bi = i; } }
      if (bd < 9) break;
      const p = idx[bi] * 3; c.push([lab[p], lab[p + 1], lab[p + 2]]);
    }
    const k = c.length, as = new Uint8Array(idx.length);
    for (let it = 0; it < 9; it++) {
      const s = c.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < idx.length; i++) {
        const p = idx[i] * 3; let b = 0, bd = 1e9;
        for (let j = 0; j < k; j++) { const d = (lab[p] - c[j][0]) ** 2 + (lab[p + 1] - c[j][1]) ** 2 + (lab[p + 2] - c[j][2]) ** 2; if (d < bd) { bd = d; b = j; } }
        as[i] = b; const q = s[b]; q[0] += lab[p]; q[1] += lab[p + 1]; q[2] += lab[p + 2]; q[3]++;
      }
      s.forEach((q, j) => { if (q[3]) c[j] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; });
    }
    const v = c.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < idx.length; i++) { const p = idx[i] * 3, q = v[as[i]], m = c[as[i]]; q[0] += (lab[p] - m[0]) ** 2; q[1] += (lab[p + 1] - m[1]) ** 2; q[2] += (lab[p + 2] - m[2]) ** 2; q[3]++; }
    return c.map((m, j) => {
      const n = Math.max(1, v[j][3]), s = [v[j][0] / n + 14, v[j][1] / n + 7, v[j][2] / n + 7];
      return { m, s, k: -Math.log((v[j][3] + 1) / idx.length) + 0.5 * Math.log(s[0] * s[1] * s[2]) };
    });
  }
  function nll(g, l, a, b) {
    let r = 1e9;
    for (const q of g) { const d = q.k + 0.5 * ((l - q.m[0]) ** 2 / q.s[0] + (a - q.m[1]) ** 2 / q.s[1] + (b - q.m[2]) ** 2 / q.s[2]); if (d < r) r = d; }
    return Math.min(r, 60);
  }

  /* ---- 경계 보존 확산 ---- */
  function edges(lab, w, h) {
    const n = w * h, H = new Float32Array(n), V = new Float32Array(n); let sum = 0, cnt = 0;
    const d = (i, j) => (lab[i * 3] - lab[j * 3]) ** 2 + (lab[i * 3 + 1] - lab[j * 3 + 1]) ** 2 + (lab[i * 3 + 2] - lab[j * 3 + 2]) ** 2;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (x < w - 1) { H[i] = d(i, i + 1); sum += H[i]; cnt++; } if (y < h - 1) { V[i] = d(i, i + w); sum += V[i]; cnt++; } }
    const beta = 1 / Math.max(4, 1.2 * (sum / cnt));
    for (let i = 0; i < n; i++) { H[i] = i % w < w - 1 ? Math.exp(-beta * H[i]) + 0.0015 : 0; V[i] = i < n - w ? Math.exp(-beta * V[i]) + 0.0015 : 0; }
    return { H, V };
  }
  function solve(x, p, hard, E, w, h, lam, iters) {
    const { H, V } = E, om = 1.75, n = w * h;
    for (let it = 0; it < iters; it++) for (let c = 0; c < 2; c++) for (let y = 0; y < h; y++) for (let xx = (y + c) & 1, i = y * w + xx; xx < w; xx += 2, i += 2) {
      if (hard[i]) { x[i] = hard[i] === 1 ? 1 : 0; continue; }
      let s = lam * p[i], q = lam;
      if (xx > 0) { const e = H[i - 1]; s += e * x[i - 1]; q += e; }
      if (xx < w - 1) { const e = H[i]; s += e * x[i + 1]; q += e; }
      if (y > 0) { const e = V[i - w]; s += e * x[i - w]; q += e; }
      if (i + w < n) { const e = V[i]; s += e * x[i + w]; q += e; }
      const v = x[i] + om * (s / q - x[i]); x[i] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
  }

  function components(bin, w, h, val = 1) {
    const lb = new Int32Array(w * h), size = [0], edge = [0], st = new Int32Array(w * h); let id = 0;
    for (let s = 0; s < w * h; s++) {
      if (bin[s] !== val || lb[s]) continue;
      let top = 0; st[top++] = s; lb[s] = ++id; let c = 0, e = 0;
      while (top) {
        const i = st[--top], x = i % w, y = (i / w) | 0; c++; if (!x || !y || x === w - 1 || y === h - 1) e = 1;
        if (x > 0 && bin[i - 1] === val && !lb[i - 1]) { lb[i - 1] = id; st[top++] = i - 1; }
        if (x < w - 1 && bin[i + 1] === val && !lb[i + 1]) { lb[i + 1] = id; st[top++] = i + 1; }
        if (y > 0 && bin[i - w] === val && !lb[i - w]) { lb[i - w] = id; st[top++] = i - w; }
        if (y < h - 1 && bin[i + w] === val && !lb[i + w]) { lb[i + w] = id; st[top++] = i + w; }
      }
      size.push(c); edge.push(e);
    }
    return { lb, size, edge, n: id };
  }

  /** 작은 이미지에서 피사체 마스크(0~1)를 구한다.
   *  box: [x0,y0,x1,y1] 0~1 비율(선택) · hints: Uint8Array(0 없음, 1 살리기, 2 지우기) */
  function segment(img, { box = null, hints = null, fillHoles = true, single = false } = {}) {
    const { width: w, height: h, data } = img, n = w * h, lab = toLab(data), hard = new Uint8Array(n), E = edges(lab, w, h);
    const bx = box ? [box[0] * w, box[1] * h, box[2] * w, box[3] * h] : null;
    let bgI = [], inI = [];
    const bw = Math.max(2, Math.round(Math.min(w, h) * 0.035));
    if (bx) {
      const rw = (bx[2] - bx[0]) * 0.35 + 6, rh = (bx[3] - bx[1]) * 0.35 + 6;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        if (x < bx[0] || x > bx[2] || y < bx[1] || y > bx[3]) { hard[i] = 2; if (x > bx[0] - rw && x < bx[2] + rw && y > bx[1] - rh && y < bx[3] + rh) bgI.push(i); } else inI.push(i);
      }
      if (bgI.length < 60) { bgI = []; for (const i of inI) { const x = i % w, y = (i / w) | 0; if (x < bw || x >= w - bw || y < bw) bgI.push(i); } }
    } else {
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const side = x < bw || x >= w - bw, bot = y >= h - bw && (x < w * 0.18 || x > w * 0.82);
        if (side || y < bw || bot) bgI.push(i); else inI.push(i);
      }
    }
    if (hints) for (let i = 0; i < n; i++) if (hints[i]) hard[i] = hints[i];
    let G = fit(lab, bgI, 6); const nb = new Float32Array(n), prior = new Float32Array(n);
    for (let i = 0; i < n; i++) nb[i] = nll(G, lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
    const cx = bx ? (bx[0] + bx[2]) / 2 : w / 2, cy = bx ? (bx[1] + bx[3]) / 2 : h * 0.53, rx = bx ? (bx[2] - bx[0]) / 2 : w * 0.5, ry = bx ? (bx[3] - bx[1]) / 2 : h * 0.5;
    for (let i = 0; i < n; i++) { const d = Math.hypot(((i % w) - cx) / rx, (((i / w) | 0) - cy) / ry); prior[i] = bx ? 0.9 - 1.3 * d * d : 1.6 - 3.4 * d * d; }
    const sc = inI.map((i) => nb[i] + prior[i] * 2).sort((a, b) => a - b), th = Math.max(sc[Math.floor(sc.length * (bx ? 0.45 : 0.6))] || 0, 0);
    let fgI = inI.filter((i) => nb[i] + prior[i] * 2 >= th && hard[i] !== 2);
    // 붓질은 가까운 곳에만 영향을 준다: 멀리 떨어진 픽셀은 붓질 전 결과 쪽으로 끌어당긴다
    if (hints && hints.some((v) => v)) { const was = segment(img, { box, fillHoles, single }).mask, far = edt(hints.map((v) => (v ? 1 : 0)), w, h), m = Math.min(w, h); for (let i = 0; i < n; i++) { const q = Math.max(0, Math.min(1, (far[i] / m - 0.12) / 0.14)); prior[i] += (was[i] - 0.5) * 14 * q; } }
    const x = new Float32Array(n), p = new Float32Array(n);
    for (let r = 0; r < 3; r++) {
      if (hints) for (let i = 0; i < n; i++) { if (hints[i] === 1) for (let k = 0; k < 3; k++) fgI.push(i); if (hints[i] === 2) for (let k = 0; k < 3; k++) bgI.push(i); }
      const F = fit(lab, fgI, 6); G = fit(lab, bgI, 7) || G; if (!F) break;
      // 그림자 대비: 배경색이 어두워진 버전도 배경 후보로 둔다(약간의 벌점)
      G = G.concat(G.filter((q) => q.m[0] > 30).map((q) => ({ m: [q.m[0] * 0.66, q.m[1] * 0.75, q.m[2] * 0.75], s: [q.s[0] + 22, q.s[1] + 6, q.s[2] + 6], k: q.k + 2.6 })));
      for (let i = 0; i < n; i++) {
        const L = lab[i * 3], a = lab[i * 3 + 1], b = lab[i * 3 + 2], o = (nll(G, L, a, b) - nll(F, L, a, b)) * 0.75 + prior[i];
        p[i] = 1 / (1 + Math.exp(-o)); if (!r) x[i] = hard[i] === 1 ? 1 : hard[i] === 2 ? 0 : p[i];
      }
      solve(x, p, hard, E, w, h, 0.045, r === 2 ? 110 : 60);
      fgI = []; bgI = [];
      for (let i = 0; i < n; i++) { if (x[i] > 0.6) fgI.push(i); else if (x[i] < 0.4 && (hard[i] !== 2 || !bx || (hints && hints[i] === 2))) bgI.push(i); }
      if (bx) for (let y = 0, i = 0; y < h; y++) for (let xx = 0; xx < w; xx++, i++) if (hard[i] === 2 && xx > bx[0] - w * 0.12 && xx < bx[2] + w * 0.12 && y > bx[1] - h * 0.12 && y < bx[3] + h * 0.12) bgI.push(i);
      if (fgI.length < 30) break;
    }
    // 큰 덩어리만 남기고 구멍 메우기
    const bin = new Uint8Array(n); for (let i = 0; i < n; i++) bin[i] = x[i] > 0.5 ? 1 : 0;
    // 가느다란 찌꺼기(그림자·지평선 조각) 제거: 열림 연산 후 근처만 복원
    { const R = Math.max(2, Math.round(Math.min(w, h) * 0.012)), inv = bin.map((v) => 1 - v), din = edt(inv, w, h), core = bin.map((_, i) => (din[i] > R ? 1 : 0)), back = edt(core, w, h);
      for (let i = 0; i < n; i++) if (bin[i] && back[i] > R + 2.5 && !(hints && hints[i] === 1)) { bin[i] = 0; x[i] = 0; } }
    const C = components(bin, w, h, 1), big = Math.max(...C.size, 0), keep = C.size.map((s) => s >= big * (single ? 0.999 : 0.12));
    if (hints) for (let i = 0; i < n; i++) if (hints[i] === 1 && C.lb[i]) keep[C.lb[i]] = true;
    for (let i = 0; i < n; i++) if (C.lb[i] && !keep[C.lb[i]]) { x[i] = 0; bin[i] = 0; }
    const Z = components(bin, w, h, 0);
    for (let i = 0; i < n; i++) if (Z.lb[i] && !Z.edge[Z.lb[i]] && (fillHoles || Z.size[Z.lb[i]] < n * 0.002) && !(hints && hints[i] === 2)) { x[i] = 1; bin[i] = 1; }
    // 안쪽은 완전히 불투명하게, 경계 한 겹만 부드러운 값을 남긴다
    for (let i = 0; i < n; i++) { const X = i % w, v = bin[i]; if ((!X || bin[i - 1] === v) && (X === w - 1 || bin[i + 1] === v) && (i < w || bin[i - w] === v) && (i + w >= n || bin[i + w] === v)) x[i] = v; }
    let area = 0; for (let i = 0; i < n; i++) area += bin[i];
    return { mask: x, w, h, coverage: area / n };
  }

  /* ---- 원본 해상도로 다듬기 ---- */
  function boxBlur(src, w, h, r) {
    const t = new Float32Array(w * h), o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let s = 0; const q = y * w; for (let x = -r; x <= r; x++) s += src[q + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[q + x] = s; s += src[q + Math.min(w - 1, x + r + 1)] - src[q + Math.max(0, x - r)]; } }
    const k = 1 / (2 * r + 1) ** 2;
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s * k; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    return o;
  }
  function upscale(m, sw, sh, w, h) {
    const o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const fy = Math.max(0, Math.min(sh - 1, ((y + 0.5) * sh) / h - 0.5)), y0 = fy | 0, y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = Math.max(0, Math.min(sw - 1, ((x + 0.5) * sw) / w - 0.5)), x0 = fx | 0, x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
        o[y * w + x] = (m[y0 * sw + x0] * (1 - tx) + m[y0 * sw + x1] * tx) * (1 - ty) + (m[y1 * sw + x0] * (1 - tx) + m[y1 * sw + x1] * tx) * ty;
      }
    }
    return o;
  }
  /** 마스크 → 원본 크기 알파(Uint8). 가이디드 필터로 실제 경계에 붙인다 */
  function refine(seg, img) {
    const { width: w, height: h, data } = img, n = w * h, r = Math.max(2, Math.round((w / seg.w) * 1.6)), eps = 0.0006;
    const p0 = upscale(seg.mask, seg.w, seg.h, w, h), p = new Float32Array(n), I = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), T = new Float32Array(n);
    for (let i = 0; i < n; i++) { I[i] = (0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]) / 255; const v = (p0[i] - 0.5) * 9 + 0.5; p[i] = v < 0 ? 0 : v > 1 ? 1 : v; }
    const mI = boxBlur(I, w, h, r), mp = boxBlur(p, w, h, r);
    for (let i = 0; i < n; i++) T[i] = I[i] * p[i]; const mIp = boxBlur(T, w, h, r);
    for (let i = 0; i < n; i++) T[i] = I[i] * I[i]; const mII = boxBlur(T, w, h, r);
    for (let i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
    const ma = boxBlur(a, w, h, r), mb = boxBlur(b, w, h, r), out = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) { let v = ma[i] * I[i] + mb[i]; v = (v - 0.5) * 2.6 + 0.46; if (mp[i] > 0.985) v = 1; else if (mp[i] < 0.015) v = 0; out[i] = (v < 0 ? 0 : v > 1 ? 1 : v) * 255; }
    return out;
  }
  /** 반투명 가장자리의 색을 가장 가까운 안쪽 색으로 바꿔 배경색 번짐을 없앤다 */
  function decontaminate(rgba, alpha, w, h, reach = 10) {
    let q = []; const done = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (alpha[i] >= 245) done[i] = 1;
    const inner = (i) => { const x = i % w; return done[i] && (x === 0 || done[i - 1]) && (x === w - 1 || done[i + 1]) && (i < w || done[i - w]) && (i >= w * (h - 1) || done[i + w]); };
    const core = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (inner(i)) core[i] = 1;
    for (let i = 0; i < w * h; i++) if (core[i]) { const x = i % w; if ((x && !core[i - 1]) || (x < w - 1 && !core[i + 1]) || (i >= w && !core[i - w]) || (i < w * (h - 1) && !core[i + w])) q.push(i); }
    for (let k = 0; k < reach && q.length; k++) {
      const nx = [];
      for (const i of q) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !core[j]) { core[j] = 1; rgba[j * 4] = rgba[i * 4]; rgba[j * 4 + 1] = rgba[i * 4 + 1]; rgba[j * 4 + 2] = rgba[i * 4 + 2]; nx.push(j); } }
      q = nx;
    }
  }

  /* ---- 거리 변환(Felzenszwalb) : on(i) 인 픽셀까지의 거리 ---- */
  function edt(on, w, h) {
    const INF = 1e12, g = new Float64Array(w * h), m = Math.max(w, h), ff = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
    for (let i = 0; i < w * h; i++) g[i] = on[i] ? 0 : INF;
    const pass = (len) => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (ff[q] + q * q - (ff[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + ff[v[k]]; }
    };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) ff[y] = g[y * w + x]; pass(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) ff[x] = g[y * w + x]; pass(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
    const o = new Float32Array(w * h); for (let i = 0; i < w * h; i++) o[i] = Math.sqrt(g[i]); return o;
  }

  const fitSize = (w, h, max) => { const s = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; };
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function shrink(src, max) { const [w, h] = fitSize(src.width, src.height, max), c = canvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, w, h); return c; }
  const pixels = (c) => c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);

  return { segment, refine, decontaminate, edt, components, boxBlur, upscale, toLab, shrink, pixels, canvas, SMALL: 340 };
})();
