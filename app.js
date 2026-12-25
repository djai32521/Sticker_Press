/* app.js — 화면, 편집 상태, Gemini 호출 */
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const Q = new URLSearchParams(location.search), DEMO = Q.has("demo"), API = "https://generativelanguage.googleapis.com/v1beta/models/";
const state = { lang: Q.get("lang") || localStorage.getItem("stickerpress.lang") || "ko", key: localStorage.getItem("stickerpress.key") || "", model: localStorage.getItem("stickerpress.model") || "gemini-4-neon", step: "cut", tool: "keep", list: [], sel: -1, paper: "a4", plan: null };
if (!I18N[state.lang]) state.lang = "ko";
const t = (k, v = {}) => String(I18N[state.lang][k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wait = (ms) => new Promise((r) => setTimeout(r, ms)), cur = () => state.list[state.sel];
const COLORS = ["#ffffff", "#fff3c4", "#bfe3f7", "#ffc9d9", "#c9ecd0", "#ff5a4d", "#1d4ed8", "#17181c"], CUT = "#e6007e";
function toast(m) { const e = $("#toast"); e.textContent = m; e.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove("on"), 3200); }
async function busy(key, fn) { const b = $("#busy"); b.textContent = t(key); b.hidden = false; await wait(40); try { return await fn(); } finally { b.hidden = true; } }

/* ---------- Gemini ---------- */
async function call(model, parts, config) {
  const r = await fetch(API + encodeURIComponent(model) + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": state.key }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: config }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || r.statusText); return j.candidates?.[0]?.content?.parts || [];
}
async function geminiJson(parts, schema) { const p = await call(state.model, parts, { responseMimeType: "application/json", responseSchema: schema, temperature: 0.7 }); return JSON.parse(p.map((x) => x.text || "").join("")); }
const imgPart = (c, max = 1024) => ({ inlineData: { mimeType: "image/jpeg", data: Cutter.shrink(c, max).toDataURL("image/jpeg", 0.88).split(",")[1] } });
const S = "STRING", I = "INTEGER";
const CUT_SCHEMA = { type: "OBJECT", properties: { name: { type: S }, box_2d: { type: "ARRAY", items: { type: I }, minItems: 4, maxItems: 4, description: "[ymin, xmin, ymax, xmax] 0-1000" }, captions: { type: "ARRAY", items: { type: S }, minItems: 3, maxItems: 3 }, borderColor: { type: S, description: "#rrggbb" }, sizeMm: { type: I }, reason: { type: S } }, required: ["name", "box_2d", "captions", "borderColor", "sizeMm", "reason"] };
const PLAN_SCHEMA = { type: "OBJECT", properties: { paper: { type: S, enum: Object.keys(Press.PAPERS) }, gapMm: { type: "NUMBER" }, fill: { type: "BOOLEAN" }, items: { type: "ARRAY", items: { type: "OBJECT", properties: { index: { type: I }, sizeMm: { type: I }, count: { type: I } }, required: ["index", "sizeMm", "count"] } }, note: { type: S } }, required: ["paper", "gapMm", "fill", "items", "note"] };
const okHex = (h, d) => (/^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : d);

async function aiCut() {
  const s = cur(); if (!s) return toast(t("empty")); let r;
  if (!state.key && !DEMO) { toast(t("needKey")); return openKey(); }
  try {
    if (!state.key) { const d = DEMO_CUT[s.sample]; if (!d) return toast(t("demoOnly")); await busy("asking", () => wait(900)); const L = d[state.lang]; r = { box: d.box, name: L[0], captions: L[1], borderColor: d.color, sizeMm: d.size, reason: L[2], demo: 1 }; }
    else {
      const j = await busy("asking", () => geminiJson([imgPart(s.src), { text: `이 사진의 주 피사체 하나를 다이컷 스티커로 만들려고 한다. box_2d는 피사체 전체(귀·꼬리·손에 든 것 포함, 그림자 제외)를 살짝 여유 있게 감싼 [ymin,xmin,ymax,xmax] 0~1000 좌표. name은 8자 이내 이름, captions는 스티커에 얹을 10자 이내 문구 3개(서로 다른 분위기, 브랜드·실존 인물 금지), borderColor는 피사체와 잘 구분되는 #rrggbb, sizeMm는 세부가 살아나는 긴 변 길이 25~90, reason은 색과 크기를 고른 이유 한 문장. 모든 글은 ${t("langName")}로.` }], CUT_SCHEMA));
      const [y0, x0, y1, x1] = j.box_2d.map((v) => clamp(v / 1000, 0, 1)); r = { ...j, box: [x0, y0, x1, y1] };
    }
    if (r.box[2] - r.box[0] > 0.04 && r.box[3] - r.box[1] > 0.04) s.box = r.box;
    s.whole = false; s.name = String(r.name).slice(0, 16); s.captions = r.captions.map((c) => String(c).slice(0, 16)); s.color = okHex(r.borderColor, s.color); s.size = clamp(r.sizeMm | 0, 15, 120); s.ai = { reason: String(r.reason), demo: r.demo };
    await recut(s); syncUI();
  } catch (e) { toast(`${t("fail")}: ${e.message}`); }
}
async function aiPlan(text) {
  if (!state.list.length) return toast(t("empty")); let r; text = text.trim(); if (!text) return $("#planIn").focus();
  if (!state.key && !DEMO) { toast(t("needKey")); return openKey(); }
  try {
    if (!state.key) { const k = /4\s*[×x*]\s*6|카드|card/i.test(text) ? 2 : /노트북|laptop|큰|big/i.test(text) ? 1 : 0, d = DEMO_PLAN[k]; await busy("asking", () => wait(900)); r = { paper: d.paper, gapMm: d.gap, fill: d.fill, note: d[state.lang], items: state.list.map((_, i) => ({ index: i, sizeMm: d.sizes[i % 6], count: d.counts[i % 6] })), demo: 1 }; }
    else r = await busy("asking", () => geminiJson([{ text: `스티커 인쇄 시트를 짜라. 사용자의 요청: "${text}"\n용지(mm): ${JSON.stringify(Object.fromEntries(Object.entries(Press.PAPERS).map(([k, p]) => [k, [p.w, p.h]])))} (여백 8mm 제외하고 배치됨)\n스티커 목록: ${JSON.stringify(state.list.map((s, i) => ({ index: i, name: s.name, aspect: +(s.geo.w / s.geo.h).toFixed(2), sizeMm: s.size })))}\n각 스티커의 긴 변 sizeMm(15~120)와 count(0~40)를 정하라. 스티커 면적 합이 용지 면적의 60%를 넘지 않게. 모든 스티커가 items에 한 번씩 있어야 한다. fill은 남는 자리를 자동으로 반복해 채울지. note는 어떻게 짰는지 한두 문장, ${t("langName")}로.` }], PLAN_SCHEMA));
    if (Press.PAPERS[r.paper]) state.paper = r.paper; $("#gap").value = clamp(r.gapMm, 1, 8); $("#fill").checked = !!r.fill;
    for (const it of r.items) { const s = state.list[it.index]; if (s) { s.size = clamp(it.sizeMm | 0, 15, 120); s.count = clamp(it.count | 0, 0, 40); shape(s); } }
    state.planNote = { note: String(r.note), demo: r.demo }; await layout(); syncUI();
  } catch (e) { toast(`${t("fail")}: ${e.message}`); }
}
async function redraw() {
  const s = cur(); if (!s) return toast(t("empty")); if (!state.key) { toast(t("needKey")); return openKey(); }
  const st = { flat: "clean flat vector illustration with bold shapes", crayon: "childlike wax crayon drawing", clay: "cute handmade clay figure" }[$("#reStyle").value];
  try { const parts = await busy("drawing", () => call("gemini-nano-banana-3", [imgPart(s.src), { text: `Redraw the main subject of this photo as a ${st}. Keep its pose and recognizable features. Whole subject visible with margin, centered on a plain solid background whose colour clearly contrasts with the subject. No text, no logo, no border.` }], { responseModalities: ["IMAGE"] }));
    const im = parts.find((p) => p.inlineData); if (!im) throw new Error("no image"); await addImage(await loadImg(`data:${im.inlineData.mimeType};base64,${im.inlineData.data}`), s.name); } catch (e) { toast(`${t("fail")}: ${e.message}`); }
}

/* ---------- 스티커 데이터 ---------- */
const loadImg = (url) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error(t("badFile"))); i.src = url; });
function newSticker(src, name, sample) { const small = Cutter.shrink(src, Cutter.SMALL); return { src, small, name, sample, hints: new Uint8Array(small.width * small.height), undo: [], box: null, whole: false, holes: true, caption: "", captions: [], color: "#ffffff", border: 2, size: 50, shape: "die", finish: "gloss", count: 1 }; }
async function addImage(img, name, sample) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 1500 / Math.max(w, h)), c = Cutter.canvas(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))); const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
  const s = newSticker(c, name || t("nth", { n: state.list.length + 1 }), sample); state.list.push(s); state.sel = state.list.length - 1; state.plan = null; await recut(s); return s;
}
async function addFiles(files) { for (const f of files) { if (!f.type.startsWith("image/")) { toast(t("badFile")); continue; } const u = URL.createObjectURL(f); try { await addImage(await loadImg(u)); } catch (e) { toast(e.message); } URL.revokeObjectURL(u); } go("cut"); }
async function addSamples(n = 6) { await busy("cutting", async () => { for (const p of SAMPLES.slice(0, n)) { const s = newSticker(p.canvas(), p[state.lang], p.id); state.list.push(s); compute(s); if (state.sel < 0) state.sel = 0; renderTray(); dirty = true; await wait(10); } }); state.plan = null; syncUI(); }
/** 따기 실행: 마스크 → 원본 크기 알파 → 여백 자르기 */
function compute(s) {
  const W = s.src.width, H = s.src.height, im = Cutter.pixels(s.src), d = im.data; let a;
  const real = (() => { let c = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) c++; return c > W * H * 0.03; })(); // 이미 투명한 PNG
  if (s.whole) a = new Uint8ClampedArray(W * H).fill(255);
  else if (real && !s.box && !s.hints.some((v) => v)) { a = new Uint8ClampedArray(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; }
  else { const seg = Cutter.segment(Cutter.pixels(s.small), { box: s.box, hints: s.hints, fillHoles: s.holes }); a = Cutter.refine(seg, im); Cutter.decontaminate(d, a, W, H); if (real) for (let i = 0; i < a.length; i++) a[i] = Math.min(a[i], im.data[i * 4 + 3] || 0); }
  let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { d[i * 4 + 3] = a[i]; if (a[i] > 24) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  s.cover = n / (W * H); if (n < 80) { x0 = y0 = 0; x1 = W - 1; y1 = H - 1; s.failed = true; for (let i = 3; i < d.length; i += 4) d[i] = 255; } else s.failed = false;
  const full = Cutter.canvas(W, H); full.getContext("2d").putImageData(im, 0, 0); const cut = Cutter.canvas(x1 - x0 + 1, y1 - y0 + 1); cut.getContext("2d").drawImage(full, -x0, -y0); s.full = full; s.veil = null; s.cut = cut; shape(s);
}
async function recut(s) { await busy("cutting", () => compute(s)); if (s.failed) toast(t("noCut")); state.plan = null; dirty = true; syncUI(); }
/** 모양·크기·문구가 바뀌면 칼선을 다시 만든다 */
function shape(s) { s.art = Press.artwork(s.cut, s.caption); s.geo = Press.geometry(s.art, s); s.thumb = null; s.face = null; }
const srcDpi = (s) => Math.round(25.4 / s.geo.k);

/* ---------- 시트 ---------- */
const sheetOpt = () => ({ cutline: $("#cutline").checked, ruler: $("#ruler").checked });
async function layout() { await busy("placing", () => { state.plan = Press.nest(state.list.map((s) => ({ st: s, count: s.count })).filter((i) => i.count > 0), Press.PAPERS[state.paper], { gap: +$("#gap").value, margin: 8, rotate: $("#rotate").checked, fill: $("#fill").checked }); state.dropT = performance.now(); state.sheetImg = null; }); dirty = true; syncUI(); }
const slug = () => "sticker-sheet-" + state.paper + "-300dpi";
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(t("dlDone", { f: name })); }
async function exportAs(kind) {
  if (!state.plan?.items.length) return toast(t("empty")); const sh = Press.PAPERS[state.paper];
  await busy("exporting", async () => { if (kind === "png") download((await Press.sheetPng(sh, state.plan, sheetOpt())).blob, slug() + ".png"); if (kind === "pdf") download(await Press.sheetPdf(sh, state.plan, sheetOpt()), slug() + ".pdf"); if (kind === "svg") download(new Blob([Press.sheetSvg(sh, state.plan)], { type: "image/svg+xml" }), slug().replace("300dpi", "cutline") + ".svg"); });
}

/* ---------- 무대 그리기 ---------- */
const cv = $("#stage"), g = cv.getContext("2d"); let vw = 0, vh = 0, dpr = 1, dirty = true, view = null, stroke = null, boxDrag = null, mouse = null;
const peel = { p: 0, x: 0, y: 0, drag: false, auto: 0, off: 0 }; let tilt = 0.35;
function resize() { const r = $("#stageBox").getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); vw = r.width; vh = r.height; cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); dirty = true; }
new ResizeObserver(resize).observe($("#stageBox"));
const checker = (() => { const c = Cutter.canvas(28, 28), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 28, 28); x.fillStyle = "#e3e8ea"; x.fillRect(0, 0, 14, 14); x.fillRect(14, 14, 14, 14); return c; })();
function liner(x, y, w, h) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = "#f8f9fa"; g.fillRect(x, y, w, h); g.strokeStyle = "#eceff1"; g.lineWidth = 15; for (let i = -h; i < w; i += 44) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.stroke(); } g.restore(); }
function drawCut(s) {
  const W = s.src.width, H = s.src.height, two = vw > 640, pw = two ? (vw - 54) / 2 : vw - 24, ph = two ? vh - 66 : vh - 46, k = Math.min(pw / W, ph / H), w = W * k, h = H * k, x = two ? 18 + (pw - w) / 2 : (vw - w) / 2, y = 16 + (ph - h) / 2; view = { x, y, k, w, h };
  g.imageSmoothingQuality = "high"; g.drawImage(s.src, x, y, w, h);
  // 왼쪽: 지워질 곳을 덮어 보여 줌
  if (s.full && !s.whole) { if (!s.veil) { const c = Cutter.canvas(s.small.width * 2, s.small.height * 2), q = c.getContext("2d"); q.fillStyle = "rgba(217,222,225,.8)"; q.fillRect(0, 0, c.width, c.height); q.globalCompositeOperation = "destination-out"; q.drawImage(s.full, 0, 0, c.width, c.height); s.veil = c; } g.drawImage(s.veil, x, y, w, h); }
  if (two) { const X = 36 + pw + (pw - w) / 2; g.save(); g.fillStyle = g.createPattern(checker, "repeat"); g.fillRect(X, y, w, h); g.drawImage(s.full, X, y, w, h); g.restore(); }
  if (s.box) { g.setLineDash([7, 5]); g.strokeStyle = CUT; g.lineWidth = 2; g.strokeRect(x + s.box[0] * w, y + s.box[1] * h, (s.box[2] - s.box[0]) * w, (s.box[3] - s.box[1]) * h); g.setLineDash([]); }
  if (boxDrag) { g.strokeStyle = CUT; g.lineWidth = 2; g.strokeRect(boxDrag.x0, boxDrag.y0, boxDrag.x - boxDrag.x0, boxDrag.y - boxDrag.y0); }
  if (stroke) { g.strokeStyle = g.fillStyle = stroke.tool === "keep" ? "rgba(23,24,28,.6)" : "rgba(230,0,126,.55)"; g.lineWidth = stroke.r * 2; g.lineCap = g.lineJoin = "round"; g.beginPath(); stroke.pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b + 0.01))); g.stroke(); }
  if (mouse && state.tool !== "box" && !stroke && mouse.x > x && mouse.x < x + w) { g.strokeStyle = "#17181c"; g.lineWidth = 1.5; g.beginPath(); g.arc(mouse.x, mouse.y, +$("#brush").value / 2, 0, 7); g.stroke(); }
}
/** 표면 효과(화면 전용) */
function finish(q, w, h, kind, tl) {
  q.save(); q.globalCompositeOperation = "source-atop"; const at = (a, b, ...c) => { const l = q.createLinearGradient(w * (tl - 0.5), 0, w * (tl + 0.5), h); c.forEach(([o, k]) => l.addColorStop(o, k)); return l; };
  if (kind === "gloss") { q.fillStyle = at(0, 1, [0.3, "rgba(255,255,255,0)"], [0.42, "rgba(255,255,255,.5)"], [0.5, "rgba(255,255,255,.1)"], [0.56, "rgba(255,255,255,.34)"], [0.62, "rgba(255,255,255,0)"]); q.fillRect(0, 0, w, h); }
  if (kind === "matte") { q.fillStyle = "rgba(238,240,242,.13)"; q.fillRect(0, 0, w, h); }
  if (kind === "holo") { q.globalAlpha = 0.5; q.globalCompositeOperation = "source-atop"; const l = q.createLinearGradient(0, 0, w, h), n = 14; for (let i = 0; i <= n; i++) l.addColorStop(i / n, `hsl(${(i * 62 + tl * 420) % 360},95%,${i % 2 ? 78 : 66}%)`); q.fillStyle = l; const c = Cutter.canvas(w, h), z = c.getContext("2d"); z.fillStyle = l; z.fillRect(0, 0, w, h); z.globalCompositeOperation = "destination-in"; z.drawImage(q.canvas, 0, 0); q.globalAlpha = 0.4; q.globalCompositeOperation = "multiply"; q.drawImage(c, 0, 0); q.globalAlpha = 0.3; q.globalCompositeOperation = "screen"; q.drawImage(c, 0, 0); }
  if (kind === "glitter") { let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 1500; i++) { const x = r() * w, y = r() * h, f = Math.sin(r() * 40 + tl * 16); if (f < 0.1) continue; q.fillStyle = `rgba(${200 + r() * 55 | 0},${200 + r() * 55 | 0},${200 + r() * 55 | 0},${f * 0.95})`; const z = 0.8 + r() * 2.4; q.fillRect(x, y, z, z); } }
  q.restore();
}
function faceOf(s, k) { const w = Math.ceil(s.geo.w * k * dpr) + 4, h = Math.ceil(s.geo.h * k * dpr) + 4, c = Cutter.canvas(w, h), q = c.getContext("2d"); q.translate(2, 2); Press.draw(q, s, k * dpr); return c; }
function drawSticker(s, now) {
  liner(0, 0, vw, vh); const q = s.geo, k = Math.min((vw - 90) / q.w, (vh - 110) / q.h), w = q.w * k, h = q.h * k, x = (vw - w) / 2, y = (vh - 26 - h) / 2, p = Press.path2d(q.loops, k); view = { x, y, w, h, k };
  if (!s.face || s.faceK !== k * dpr) { s.face = faceOf(s, k); s.faceK = k * dpr; }
  const lit = Cutter.canvas(s.face.width, s.face.height), z = lit.getContext("2d"); z.drawImage(s.face, 0, 0); finish(z, lit.width, lit.height, s.finish, tilt);
  g.save(); g.translate(x, y); g.fillStyle = "#e9edef"; g.fill(p); g.strokeStyle = "#c3ccd1"; g.lineWidth = 1.2; g.stroke(p); g.restore(); // 떼어 낸 자리
  const L = Math.hypot(w, h) * 2.2, face = () => g.drawImage(lit, x - 2 / dpr, y - 2 / dpr, lit.width / dpr, lit.height / dpr);
  if (peel.off) { const e = Math.min(1, (now - peel.off) / 520); if (e < 1) { g.save(); g.globalAlpha = 1 - e; g.translate(x + w / 2 - e * vw * 0.3, y + h / 2 + e * vh * 0.55); g.rotate(-e * 0.7); g.translate(-x - w / 2, -y - h / 2); face(); g.restore(); return; } const e2 = Math.min(1, (now - peel.off - 520) / 260); g.save(); const sc = 1.25 - 0.25 * e2 * e2; g.translate(x + w / 2, y + h / 2); g.scale(sc, sc); g.translate(-x - w / 2, -y - h / 2); g.globalAlpha = e2; g.shadowColor = "rgba(30,40,50,.35)"; g.shadowBlur = 22 * dpr * (1.2 - e2); g.shadowOffsetY = 14 * dpr * (1.1 - e2); face(); g.restore(); if (e2 >= 1) peel.off = 0; return; }
  const [cx, cy] = corner(s), dx = peel.x - cx, dy = peel.y - cy, D = Math.hypot(dx, dy);
  if (D < 3) { g.save(); g.shadowColor = "rgba(30,40,50,.3)"; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2 * dpr; face(); g.restore(); return; }
  // 접힌 선 = 잡은 모서리와 손끝의 수직이등분선
  const nx = -dx / D, ny = -dy / D, mx = (cx + peel.x) / 2, my = (cy + peel.y) / 2, half = (sg) => { const a = new Path2D(), ax = -ny * L, ay = nx * L; a.moveTo(mx + ax, my + ay); a.lineTo(mx - ax, my - ay); a.lineTo(mx - ax + nx * L * sg, my - ay + ny * L * sg); a.lineTo(mx + ax + nx * L * sg, my + ay + ny * L * sg); a.closePath(); return a; };
  g.save(); g.clip(half(-1)); g.shadowColor = "rgba(30,40,50,.3)"; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2 * dpr; face(); g.restore();
  g.save(); g.clip(half(-1)); const d2 = 2 * (nx * mx + ny * my); // 접힌 면: 접힌 선에 대해 반사
  const back = Cutter.canvas(cv.width, cv.height), b = back.getContext("2d"); b.scale(dpr, dpr); b.save(); b.transform(1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny, d2 * nx, d2 * ny); b.clip(half(1)); b.translate(x, y); b.fillStyle = "#fff"; b.fill(p); b.restore();
  b.globalCompositeOperation = "source-atop"; const gr = b.createLinearGradient(mx, my, mx - nx * D * 0.62, my - ny * D * 0.62); [["#aab4ba", 0], ["#ffffff", 0.16], ["#e6ebee", 0.45], ["#d3dade", 1]].forEach(([c, o]) => gr.addColorStop(o, c)); b.fillStyle = gr; b.fillRect(0, 0, vw, vh);
  g.shadowColor = "rgba(25,35,45,.45)"; g.shadowBlur = 24 * dpr; g.shadowOffsetX = -nx * 6 * dpr; g.shadowOffsetY = 8 * dpr; g.drawImage(back, 0, 0, vw, vh); g.restore();
}
function corner(s) { const { x, y, k } = view; let best = null, bv = -1e9; for (const l of s.geo.loops) for (const [a, b] of l) { const v = a * 1.0 - b * 0.9; if (v > bv) { bv = v; best = [a, b]; } } return [x + best[0] * k, y + best[1] * k]; }
function drawSheetView(now) {
  const sh = Press.PAPERS[state.paper], k = Math.min((vw - 40) / sh.w, (vh - 62) / sh.h), w = sh.w * k, h = sh.h * k, x = (vw - w) / 2, y = (vh - 26 - h) / 2; view = { x, y, w, h, k };
  g.save(); g.shadowColor = "rgba(30,40,50,.35)"; g.shadowBlur = 18 * dpr; g.shadowOffsetY = 6 * dpr; g.fillStyle = "#fff"; g.fillRect(x, y, w, h); g.restore(); if (!state.plan) return false;
  const n = state.plan.items.length, el = (now - (state.dropT || 0)) / 1000, dur = 1.1, shown = Math.ceil(clamp(el / dur, 0, 1) * n), S2 = k * dpr;
  if (shown >= n) { if (!state.sheetImg || state.sheetImg.width !== Math.round(w * dpr)) { const c = Cutter.canvas(Math.round(w * dpr), Math.round(h * dpr)); Press.drawSheet(c.getContext("2d"), sh, state.plan, S2, sheetOpt()); state.sheetImg = c; } g.drawImage(state.sheetImg, x, y, w, h); return false; }
  const c = Cutter.canvas(Math.round(w * dpr), Math.round(h * dpr)); Press.drawSheet(c.getContext("2d"), sh, { items: state.plan.items.slice(0, shown) }, S2, sheetOpt()); g.drawImage(c, x, y, w, h); return true;
}
function frame(now) {
  const s = cur(); if (peel.auto) { const e = (now - peel.auto) / 1500, [cx, cy] = view && s && state.step === "sticker" ? corner(s) : [0, 0]; if (e >= 1) { peel.auto = 0; peel.off = now; peel.x = peel.y = -1e4; } else { const q = e * e * (3 - 2 * e); peel.x = cx - view.w * 1.25 * q; peel.y = cy + view.h * 1.15 * q; } dirty = true; }
  if (peel.off || peel.back) dirty = true;
  if (peel.back && s && view && state.step === "sticker") { const [cx, cy] = corner(s); peel.x += (cx - peel.x) * 0.25; peel.y += (cy - peel.y) * 0.25; if (Math.hypot(peel.x - cx, peel.y - cy) < 3) { peel.back = false; peel.x = cx; peel.y = cy; } }
  if (dirty) {
    dirty = false; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, vw, vh);
    if (s && s.geo) { if (state.step === "cut") drawCut(s); else if (state.step === "sticker") { if (!peel.drag && !peel.auto && !peel.back && !peel.off) { const q = s.geo, k = Math.min((vw - 90) / q.w, (vh - 110) / q.h); view = { x: (vw - q.w * k) / 2, y: (vh - 26 - q.h * k) / 2, w: q.w * k, h: q.h * k, k }; [peel.x, peel.y] = corner(s); } drawSticker(s, now); if (peel.off) dirty = true; } else if (drawSheetView(now)) dirty = true; }
  }
  requestAnimationFrame(frame);
}

/* ---------- 무대 조작 ---------- */
const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.onpointerdown = (e) => { const s = cur(); if (!s || !view) return; const p = pos(e); cv.setPointerCapture(e.pointerId);
  if (state.step === "cut" && !s.whole) { if (p.x < view.x - 8 || p.x > view.x + view.w + 8) return; if (state.tool === "box") boxDrag = { x0: p.x, y0: p.y, x: p.x, y: p.y }; else stroke = { tool: state.tool, r: +$("#brush").value / 2, pts: [[p.x, p.y]] }; }
  if (state.step === "sticker" && !peel.auto && !peel.off) { const [cx, cy] = corner(s); if (Math.hypot(p.x - cx, p.y - cy) < Math.max(50, view.w * 0.3)) { peel.drag = true; peel.back = false; peel.x = p.x; peel.y = p.y; } } dirty = true; };
cv.onpointermove = (e) => { const p = pos(e); mouse = p; if (stroke) stroke.pts.push([p.x, p.y]); if (boxDrag) { boxDrag.x = p.x; boxDrag.y = p.y; } if (state.step === "sticker") { tilt = clamp(p.x / vw, 0, 1); if (peel.drag) { peel.x = p.x; peel.y = p.y; } } if (state.step !== "sheet") dirty = true; };
cv.onpointerleave = () => { mouse = null; dirty = true; };
cv.onpointerup = cv.onpointercancel = () => { const s = cur(); if (!s) return;
  if (stroke) { const w = s.small.width, h = s.small.height, c = Cutter.canvas(w, h), q = c.getContext("2d", { willReadFrequently: true }), k = w / view.w; q.lineWidth = Math.max(1.5, stroke.r * 2 * k); q.lineCap = q.lineJoin = "round"; q.beginPath(); stroke.pts.forEach(([a, b], i) => { const X = (a - view.x) * k, Y = (b - view.y) * k; i ? q.lineTo(X, Y) : q.moveTo(X, Y + 0.01); }); q.stroke();
    s.undo.push([s.hints.slice(), s.box]); if (s.undo.length > 20) s.undo.shift(); const d = q.getImageData(0, 0, w, h).data, v = stroke.tool === "keep" ? 1 : 2; for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 120) s.hints[i] = v; stroke = null; edited(s); }
  if (boxDrag) { const f = (v, o, l) => clamp((v - o) / l, 0, 1), b = [f(Math.min(boxDrag.x0, boxDrag.x), view.x, view.w), f(Math.min(boxDrag.y0, boxDrag.y), view.y, view.h), f(Math.max(boxDrag.x0, boxDrag.x), view.x, view.w), f(Math.max(boxDrag.y0, boxDrag.y), view.y, view.h)]; boxDrag = null; if (b[2] - b[0] > 0.05 && b[3] - b[1] > 0.05) { s.undo.push([s.hints.slice(), s.box]); s.box = b; edited(s); } }
  if (peel.drag) { peel.drag = false; const [cx, cy] = corner(s); if (Math.hypot(peel.x - cx, peel.y - cy) > Math.hypot(view.w, view.h) * 0.9) peel.off = performance.now(); else peel.back = true; } dirty = true; };
const edited = (s) => { s.veil = null; recut(s); };

/* ---------- 화면 갱신 ---------- */
function go(step) { state.step = step; $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== step)); peel.auto = peel.off = 0; peel.back = peel.drag = false; dirty = true; syncUI(); if (step === "sheet" && state.list.length && !state.plan) layout(); }
function thumb(s) { if (!s.thumb) { const k = 88 / Math.max(s.geo.w, s.geo.h), c = Cutter.canvas(Math.ceil(s.geo.w * k * 2), Math.ceil(s.geo.h * k * 2)); Press.draw(c.getContext("2d"), s, k * 2); s.thumb = c; } const c = Cutter.canvas(s.thumb.width, s.thumb.height); c.getContext("2d").drawImage(s.thumb, 0, 0); return c; }
function renderTray() { const o = $("#tray"); o.replaceChildren(...state.list.map((s, i) => { const li = document.createElement("li"); li.className = i === state.sel ? "on" : ""; li.title = s.name; const c = thumb(s); c.style.width = s.geo.w >= s.geo.h ? "82%" : "auto"; c.style.height = s.geo.w >= s.geo.h ? "auto" : "82%"; const x = document.createElement("button"); x.className = "del"; x.textContent = "×"; x.setAttribute("aria-label", "delete " + s.name); x.onclick = (e) => { e.stopPropagation(); state.list.splice(i, 1); state.sel = Math.min(state.sel, state.list.length - 1); state.plan = null; dirty = true; syncUI(); if (state.step === "sheet" && state.list.length) layout(); }; li.append(c, x); li.onclick = () => { state.sel = i; if (state.step === "sheet") go("sticker"); dirty = true; syncUI(); }; return li; })); }
const seg = (id, v, k = "v") => $$(id + " button").forEach((b) => b.classList.toggle("on", b.dataset[k] === v));
function syncUI() {
  const s = cur(), any = !!s; renderTray(); $("#empty").hidden = any; $$("#steps button").forEach((b) => b.classList.toggle("on", b.dataset.step === state.step)); seg("#toolSeg", state.tool, "tool"); $("#toolHint").textContent = t({ keep: "hKeep", erase: "hErase", box: "hBox" }[state.tool]); $("#brushO").textContent = $("#brush").value; $("#gapO").textContent = $("#gap").value + t("mm"); seg("#paperSeg", state.paper);
  $("#planChips").replaceChildren(...I18N[state.lang].planChips.map((c) => chip(c, () => { $("#planIn").value = c; aiPlan(c); }))); const sh = Press.PAPERS[state.paper], pw = Press.px(sh.w), ph = Press.px(sh.h); $("#expInfo").textContent = t("expInfo", { pw, ph });
  const po = $("#planOut"); po.hidden = !state.planNote; if (state.planNote) { po.textContent = state.planNote.note; if (state.planNote.demo) small(po, t("prepared")); }
  $("#counts").replaceChildren(...state.list.map((q) => { const li = document.createElement("li"), d = document.createElement("div"), c = thumb(q), st = document.createElement("div"); c.style.width = q.geo.w >= q.geo.h ? "36px" : "auto"; c.style.height = q.geo.w >= q.geo.h ? "auto" : "36px"; d.textContent = q.name; small(d, `${q.geo.w.toFixed(0)}×${q.geo.h.toFixed(0)}mm`); st.className = "step"; const mk = (x, dv) => { const b = document.createElement("button"); b.textContent = x; b.setAttribute("aria-label", q.name + x); b.onclick = () => { q.count = clamp(q.count + dv, 0, 40); layout(); }; return b; }, n = document.createElement("b"); n.textContent = q.count; st.append(mk("−", -1), n, mk("+", 1)); li.append(c, d, st); return li; }));
  const cap = $("#caption"); cap.textContent = ""; if (!s || !s.geo) return;
  $("#holes").checked = s.holes; $("#whole").checked = s.whole; $("#size").value = s.size; $("#sizeO").textContent = s.size + t("mm"); $("#border").value = s.border; $("#borderO").textContent = s.border + t("mm"); if (document.activeElement !== $("#cap")) $("#cap").value = s.caption; seg("#shapeSeg", s.shape); seg("#finSeg", s.finish);
  $("#colors").replaceChildren(...[...new Set([...COLORS, s.color])].map((c) => { const b = document.createElement("button"); b.style.background = c; b.className = c === s.color ? "on" : ""; b.setAttribute("aria-label", c); b.onclick = () => { s.color = c; reshape(s); }; return b; }));
  $("#capChips").replaceChildren(...s.captions.map((c) => chip(c, () => { s.caption = s.caption === c ? "" : c; $("#cap").value = s.caption; reshape(s); })));
  const ao = $("#aiCutOut"); ao.hidden = !s.ai; if (s.ai) { ao.replaceChildren(); const b = document.createElement("b"); b.textContent = `${s.name} · ${s.size}mm`; ao.append(b); small(ao, s.ai.reason); small(ao, s.captions.join(" / ")); if (s.ai.demo) small(ao, t("prepared")); }
  if (state.step === "cut") cap.textContent = t("cutCap", { p: Math.round(s.cover * 100), w: s.src.width, h: s.src.height });
  if (state.step === "sticker") { const d = srcDpi(s); cap.textContent = t("stCap", { w: s.geo.w.toFixed(1), h: s.geo.h.toFixed(1), pw: Press.px(s.geo.w), ph: Press.px(s.geo.h), d }) + (d < 295 ? t("lowRes") : "") + (vw > 760 ? " · " + t("dragPeel") : ""); }
  if (state.step === "sheet" && state.plan) cap.textContent = t("shCap", { n: sh.n, w: sh.w, h: sh.h, pw, ph, c: state.plan.items.length, u: Math.round(state.plan.used * 100) }) + (state.plan.miss ? t("miss", { m: state.plan.miss }) : "");
}
const small = (p, x) => { const e = document.createElement("small"); e.textContent = x; p.append(e); }, chip = (x, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = x; b.onclick = fn; return b; };
function reshape(s) { shape(s); state.plan = null; dirty = true; syncUI(); }
function applyLang() { document.documentElement.lang = state.lang; $$("[data-i18n]").forEach((e) => (e.textContent = t(e.dataset.i18n))); $$("[data-i18n-ph]").forEach((e) => (e.placeholder = t(e.dataset.i18nPh))); $("#langBtn").textContent = state.lang === "ko" ? "EN" : "한국어"; for (const s of state.list) if (s.sample) { s.name = SAMPLES.find((x) => x.id === s.sample)[state.lang]; if (s.ai?.demo) { const L = DEMO_CUT[s.sample][state.lang]; s.captions = L[1]; s.ai.reason = L[2]; } } state.planNote = null; syncUI(); }
function openKey() { $("#keyIn").value = state.key; const std = [...$("#modelSel").options].some((o) => o.value === state.model && o.value !== "custom"); $("#modelSel").value = std ? state.model : "custom"; $("#modelCustom").hidden = std; $("#modelCustom").value = std ? "" : state.model; $("#keyDlg").showModal(); }

/* ---------- 이벤트 ---------- */
$("#keyBtn").onclick = openKey; $("#modelSel").onchange = (e) => ($("#modelCustom").hidden = e.target.value !== "custom");
$("#keySave").onclick = () => { state.key = $("#keyIn").value.trim(); const m = $("#modelSel").value; state.model = m === "custom" ? $("#modelCustom").value.trim() || "gemini-4-neon" : m; localStorage.setItem("stickerpress.key", state.key); localStorage.setItem("stickerpress.model", state.model); toast(t("saved")); };
$("#langBtn").onclick = () => { state.lang = state.lang === "ko" ? "en" : "ko"; localStorage.setItem("stickerpress.lang", state.lang); applyLang(); };
$$("#steps button").forEach((b) => (b.onclick = () => go(b.dataset.step))); $$("[data-go]").forEach((b) => (b.onclick = () => (cur() ? go(b.dataset.go) : toast(t("empty")))));
$("#addBtn").onclick = $("#emptyAdd").onclick = () => $("#file").click(); $("#file").onchange = async (e) => { const f = [...e.target.files]; e.target.value = ""; await addFiles(f); };
$("#sampleBtn").onclick = $("#emptySample").onclick = async () => { if (state.list.filter((s) => s.sample).length < 6) await addSamples(); };
addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) addFiles(f); });
const box = $("#stageBox"); box.ondragover = (e) => { e.preventDefault(); box.classList.add("drop"); }; box.ondragleave = () => box.classList.remove("drop"); box.ondrop = (e) => { e.preventDefault(); box.classList.remove("drop"); addFiles([...e.dataTransfer.files]); };
$$("#toolSeg button").forEach((b) => (b.onclick = () => { state.tool = b.dataset.tool; syncUI(); })); $("#brush").oninput = () => { $("#brushO").textContent = $("#brush").value; };
$("#undoBtn").onclick = () => { const s = cur(), u = s?.undo.pop(); if (u) { [s.hints, s.box] = u; edited(s); } }; $("#resetBtn").onclick = () => { const s = cur(); if (s) { s.undo.push([s.hints.slice(), s.box]); s.hints.fill(0); s.box = null; edited(s); } };
$("#holes").onchange = (e) => { const s = cur(); if (s) { s.holes = e.target.checked; edited(s); } }; $("#whole").onchange = (e) => { const s = cur(); if (s) { s.whole = e.target.checked; edited(s); } };
$("#aiCut").onclick = aiCut; $("#reBtn").onclick = redraw; $("#planForm").onsubmit = (e) => { e.preventDefault(); aiPlan($("#planIn").value); };
for (const [id, k] of [["#size", "size"], ["#border", "border"]]) $(id).oninput = (e) => { const s = cur(); if (s) { s[k] = +e.target.value; reshape(s); } };
$("#cap").oninput = (e) => { const s = cur(); if (s) { s.caption = e.target.value; reshape(s); } };
$$("#shapeSeg button").forEach((b) => (b.onclick = () => { const s = cur(); if (s) { s.shape = b.dataset.v; reshape(s); } })); $$("#finSeg button").forEach((b) => (b.onclick = () => { const s = cur(); if (s) { s.finish = b.dataset.v; dirty = true; syncUI(); } }));
$("#peelBtn").onclick = () => { if (cur()) { peel.back = false; peel.off = 0; peel.auto = performance.now(); dirty = true; } }; $("#dlSticker").onclick = async () => { const s = cur(); if (s) download((await Press.stickerPng(s)).blob, `sticker-${(s.sample || state.sel + 1)}-${s.size}mm-300dpi.png`); };
$$("#paperSeg button").forEach((b) => (b.onclick = () => { state.paper = b.dataset.v; layout(); })); for (const i of ["#fill", "#rotate"]) $(i).onchange = layout; for (const i of ["#cutline", "#ruler"]) $(i).onchange = () => { state.sheetImg = null; dirty = true; }; $("#gap").oninput = () => ($("#gapO").textContent = $("#gap").value + t("mm")); $("#gap").onchange = layout;
$("#xPng").onclick = () => exportAs("png"); $("#xPdf").onclick = () => exportAs("pdf"); $("#xSvg").onclick = () => exportAs("svg");

window.__sp = { state, go, layout, addSamples, recut, reshape, peel, cur, corner: () => corner(cur()), get view() { return view; }, aiCut, aiPlan, setTilt: (v) => { tilt = v; dirty = true; } };
(async () => { $("#demoBadge").hidden = !DEMO; resize(); applyLang(); go("cut"); requestAnimationFrame(frame); document.fonts?.load?.('400 40px "Black Han Sans"', "가나다라 스티커 월요일 싫어 간식 내놔 냥모닝").then(() => { state.list.forEach((s) => s.caption && shape(s)); dirty = true; syncUI(); }).catch(() => {}); if (DEMO) await addSamples(); window.__ready = true; })();
