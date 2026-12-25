/* samples.js — 예시 '사진' 6장. 전부 캔버스로 직접 그린 그림이며 배경이 붙은 불투명 이미지다(배경 제거를 실제로 거친다). */
window.SAMPLES = (() => {
  const S = 900;
  function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const lin = (g, x0, y0, x1, y1, ...st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach((c, i) => q.addColorStop(i / (st.length - 1), c)); return q; };
  const rad = (g, x, y, r, ...st) => { const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r); st.forEach((c, i) => q.addColorStop(i / (st.length - 1), c)); return q; };
  const el = (g, x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = fill; g.fill(); };
  const path = (g, d, fill, stroke, lw = 6) => { const p = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineCap = g.lineJoin = "round"; g.stroke(p); } return p; };
  const shadow = (g, x, y, rx, ry, a = 0.28) => { g.save(); g.filter = "blur(16px)"; el(g, x, y, rx, ry, `rgba(20,20,40,${a})`); g.restore(); };
  function grain(g, seed, amt = 9) { const d = g.getImageData(0, 0, S, S), r = rng(seed); for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * amt * 2; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); }
  function make(fn, seed) { const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true }); fn(g, rng(seed)); grain(g, seed); return c; }

  function cat(g) {
    g.fillStyle = lin(g, 0, 0, 900, 640, "#7fb6b4", "#4f8f93"); g.fillRect(0, 0, S, 660);
    g.save(); g.globalAlpha = 0.35; g.fillStyle = "#e9fbf2"; g.beginPath(); g.moveTo(520, 60); g.lineTo(800, 100); g.lineTo(730, 480); g.lineTo(450, 440); g.fill(); g.restore();
    g.fillStyle = lin(g, 0, 660, 0, 900, "#7d5f7a", "#59425c"); g.fillRect(0, 655, S, 245); g.fillStyle = "#3f7579"; g.fillRect(0, 640, S, 18);
    shadow(g, 460, 800, 270, 44, 0.45);
    const O = "#f2963c", D = "#c9661d";
    path(g, "M640 760 C800 760 820 600 742 560 C708 545 690 580 716 600 C750 640 700 700 610 700Z", lin(g, 600, 560, 800, 760, "#f6a850", D));
    path(g, "M300 800 C240 640 300 470 450 460 C610 470 670 640 610 800 C540 825 370 825 300 800Z", rad(g, 450, 640, 230, "#ffb45f", O, D));
    path(g, "M385 800 C355 690 385 590 450 585 C515 590 545 690 515 800Z", "#fff1dc");
    el(g, 385, 795, 58, 30, "#ffe7c8"); el(g, 515, 795, 58, 30, "#ffe7c8");
    path(g, "M290 290 L272 130 L400 212Z", O); path(g, "M610 290 L628 130 L500 212Z", O); path(g, "M304 252 L296 172 L364 216Z", "#ff9d97"); path(g, "M596 252 L604 172 L536 216Z", "#ff9d97");
    el(g, 450, 345, 190, 162, rad(g, 450, 345, 200, "#ffb965", "#f59b42", D));
    el(g, 450, 412, 92, 66, "#fff1dc");
    path(g, "M450 190 L450 250 M405 200 L412 252 M495 200 L488 252 M272 350 L322 356 M276 400 L324 392 M628 350 L578 356 M624 400 L576 392 M322 620 L366 632 M316 680 L360 684 M578 620 L534 632 M584 680 L540 684", null, "#b4551a", 13);
    for (const x of [378, 522]) { el(g, x, 342, 31, 36, "#23201f"); el(g, x - 9, 328, 11, 13, "#fff"); el(g, x + 11, 358, 5, 6, "#fff"); }
    path(g, "M434 386 L466 386 L450 404Z", "#e2606b"); path(g, "M450 404 C448 426 420 430 412 418 M450 404 C452 426 480 430 488 418", null, "#5c3422", 6);
    path(g, "M335 500 C390 540 510 540 565 500 L558 534 C510 565 390 565 342 534Z", "#2f6fd0"); el(g, 450, 560, 23, 23, rad(g, 450, 560, 23, "#fff3a8", "#f1b51f", "#c98306"));
  }
  function cactus(g, r) {
    g.fillStyle = lin(g, 0, 0, 0, 900, "#ffd3c2", "#f7a99a"); g.fillRect(0, 0, S, S);
    g.fillStyle = "#fbe2d2"; g.beginPath(); g.arc(650, 260, 170, 0, 7); g.fill();
    g.fillStyle = lin(g, 0, 700, 0, 900, "#c9705e", "#a7503f"); g.fillRect(0, 700, S, 200); shadow(g, 470, 812, 210, 36, 0.5);
    const G = (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, w / 2); g.fillStyle = lin(g, x, 0, x + w, 0, "#74c07b", "#3f9a5b", "#1f6b43"); g.fill(); };
    g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = lin(g, 230, 0, 700, 0, "#66b872", "#287a4b"); g.lineWidth = 74; g.stroke(new Path2D("M430 470 L305 470 L305 350")); g.stroke(new Path2D("M470 420 L610 420 L610 270"));
    G(365, 160, 170, 520);
    g.strokeStyle = "rgba(20,80,45,.45)"; g.lineWidth = 6; for (const x of [408, 450, 492]) { g.beginPath(); g.moveTo(x, 215); g.lineTo(x, 610); g.stroke(); }
    g.strokeStyle = "#f6ffe6"; g.lineWidth = 4; for (let i = 0; i < 46; i++) { const x = 385 + r() * 130, y = 200 + r() * 400; g.beginPath(); g.moveTo(x - 7, y - 5); g.lineTo(x, y); g.lineTo(x + 7, y - 5); g.stroke(); }
    for (const [x, y, s] of [[450, 158, 1], [610, 222, 0.62]]) { for (let a = 0; a < 6; a++) el(g, x + Math.cos(a * 1.047) * 30 * s, y + Math.sin(a * 1.047) * 30 * s, 27 * s, 19 * s, "#ff4f8b", a * 1.047); el(g, x, y, 17 * s, 17 * s, "#ffd84a"); }
    path(g, "M300 620 L600 620 L566 816 Q450 838 334 816Z", lin(g, 300, 0, 600, 0, "#fdf6ea", "#efe0c8", "#c9b292")); g.beginPath(); g.roundRect(280, 584, 340, 62, 14); g.fillStyle = lin(g, 280, 0, 620, 0, "#fffaf0", "#f1e4cd", "#ccb797"); g.fill();
    for (const x of [404, 496]) { el(g, x, 712, 11, 14, "#3a2f2a"); } path(g, "M432 730 Q450 750 468 730", null, "#3a2f2a", 6); el(g, 376, 738, 17, 10, "#ff9e9a"); el(g, 524, 738, 17, 10, "#ff9e9a");
  }
  function donut(g, r) {
    g.fillStyle = "#3e6fb0"; g.fillRect(0, 0, S, S); for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if ((x + y) & 1) { g.fillStyle = "#6c98d0"; g.fillRect(x * 90, y * 90, 90, 90); }
    g.fillStyle = lin(g, 0, 0, 900, 900, "rgba(255,255,255,.25)", "rgba(0,0,30,.28)"); g.fillRect(0, 0, S, S); shadow(g, 478, 500, 320, 306, 0.5);
    const ring = (R, q) => { const p = new Path2D(); p.arc(450, 450, R, 0, 7); p.moveTo(450 + q, 450); p.arc(450, 450, q, 0, 7); return p; };
    g.fillStyle = rad(g, 450, 450, 320, "#f3bd72", "#dc9647", "#a96222"); g.fill(ring(310, 98), "evenodd");
    g.beginPath(); for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2, R = 268 + Math.sin(a * 7) * 14 + Math.sin(a * 11 + 1) * 8; g.lineTo(450 + Math.cos(a) * R, 450 + Math.sin(a) * R); } g.closePath(); g.moveTo(572, 450); g.arc(450, 450, 122, 0, 7);
    g.fillStyle = rad(g, 450, 450, 300, "#ffb3d3", "#fb76ab", "#d94683"); g.fill("evenodd");
    g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 16; g.lineCap = "round"; g.beginPath(); g.arc(450, 450, 232, 3.5, 4.5); g.stroke();
    const col = ["#fff", "#ffe14d", "#5fd0ff", "#7be07f", "#a06bff"]; g.lineWidth = 13;
    for (let i = 0; i < 62; i++) { const a = r() * 6.28, R = 148 + r() * 98, t = r() * 3.14, x = 450 + Math.cos(a) * R, y = 450 + Math.sin(a) * R; g.strokeStyle = col[i % 5]; g.beginPath(); g.moveTo(x - Math.cos(t) * 13, y - Math.sin(t) * 13); g.lineTo(x + Math.cos(t) * 13, y + Math.sin(t) * 13); g.stroke(); }
  }
  function van(g) {
    g.fillStyle = lin(g, 0, 0, 0, 560, "#8fd0ee", "#dff3f2"); g.fillRect(0, 0, S, 580); el(g, 730, 150, 62, 62, "#fff6c9");
    path(g, "M0 470 Q170 330 340 450 T700 420 T900 460 V620 H0Z", "#8dbb86"); path(g, "M0 530 Q260 440 520 530 T900 510 V660 H0Z", "#6fa671");
    g.fillStyle = lin(g, 0, 640, 0, 900, "#e3c48f", "#cfa368"); g.fillRect(0, 640, S, 260); shadow(g, 450, 738, 350, 30, 0.55);
    path(g, "M130 690 L130 370 Q130 270 230 262 L600 262 Q664 262 700 330 L752 440 Q790 452 792 500 L792 690 Q792 712 768 712 L156 712 Q130 712 130 690Z", lin(g, 0, 262, 0, 712, "#ff7a4d", "#f0532e", "#c43818"));
    path(g, "M130 474 L130 370 Q130 270 230 262 L600 262 Q664 262 700 330 L752 440 Q640 480 480 480Z", lin(g, 0, 262, 0, 480, "#fffdf4", "#f5e7cc")); 
    g.fillStyle = lin(g, 0, 310, 0, 420, "#24435c", "#5b8aa5"); for (const [x, w] of [[180, 118], [320, 118], [460, 118]]) { g.beginPath(); g.roundRect(x, 312, w, 104, 16); g.fill(); } path(g, "M600 312 L648 312 Q664 312 674 334 L712 416 L600 416Z", lin(g, 0, 310, 0, 420, "#24435c", "#5b8aa5"));
    g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 10; for (const x of [206, 346, 486]) { g.beginPath(); g.moveTo(x, 396); g.lineTo(x + 40, 332); g.stroke(); }
    g.beginPath(); g.roundRect(220, 214, 330, 34, 10); g.fillStyle = "#8a5a35"; g.fill(); for (const [x, c, w] of [[240, "#2c9b8a", 110], [358, "#f3b93f", 80], [446, "#4d5fc4", 86]]) { g.beginPath(); g.roundRect(x, 160, w, 62, 12); g.fillStyle = c; g.fill(); }
    path(g, "M590 440 L590 690 M150 560 L780 560", null, "rgba(100,20,0,.35)", 5); el(g, 758, 540, 25, 29, "#ffd23f"); g.beginPath(); g.roundRect(120, 672, 690, 34, 14); g.fillStyle = "#ece6da"; g.fill();
    for (const x of [268, 650]) { el(g, x, 706, 74, 74, "#26262c"); el(g, x, 706, 42, 42, rad(g, x, 706, 42, "#fff", "#cfd3da", "#8d929c")); el(g, x, 706, 13, 13, "#f0532e"); }
  }
  function mushroom(g, r) {
    g.fillStyle = lin(g, 0, 0, 0, 900, "#1d3b36", "#2f5a45", "#3d6a3c"); g.fillRect(0, 0, S, S);
    g.save(); g.filter = "blur(18px)"; for (let i = 0; i < 26; i++) el(g, r() * 900, r() * 560, 24 + r() * 60, 24 + r() * 60, `rgba(${90 + r() * 80},${150 + r() * 60},90,.28)`); g.restore();
    g.strokeStyle = "#4e8743"; g.lineWidth = 8; g.lineCap = "round"; for (let i = 0; i < 130; i++) { const x = r() * 900, y = 760 + r() * 140; g.strokeStyle = ["#4e8743", "#3a6e38", "#64a04e"][i % 3]; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - 40, x + (r() - 0.5) * 60, y - 60 - r() * 40); g.stroke(); }
    shadow(g, 450, 800, 200, 36, 0.6);
    path(g, "M370 450 C380 600 340 700 330 780 C400 822 500 822 570 780 C560 700 520 600 530 450Z", lin(g, 330, 0, 570, 0, "#fffaf0", "#f6e6cf", "#cdb394"));
    path(g, "M140 470 C120 260 290 130 450 130 C610 130 780 260 760 470 C660 530 240 530 140 470Z", rad(g, 450, 330, 340, "#ff6f61", "#e2342f", "#a3161f")); path(g, "M140 470 C240 530 660 530 760 470 C740 512 600 540 450 540 C300 540 160 512 140 470Z", "#ffe9d2");
    for (const [x, y, a, b, t] of [[330, 250, 48, 38, -0.4], [500, 205, 40, 30, 0.1], [620, 320, 52, 42, 0.5], [430, 370, 58, 44, 0], [230, 400, 38, 36, -0.4], [700, 430, 24, 26, 0.4], [560, 440, 28, 20, 0]]) el(g, x, y, a, b, "#fff8ee", t);
    for (const x of [408, 492]) { el(g, x, 640, 14, 19, "#33231f"); el(g, x - 4, 633, 5, 6, "#fff"); } path(g, "M430 672 Q450 694 470 672", null, "#33231f", 7); el(g, 378, 676, 20, 12, "#ff9f94"); el(g, 522, 676, 20, 12, "#ff9f94");
  }
  function penguin(g, r) {
    g.fillStyle = lin(g, 0, 0, 0, 640, "#f7c6d9", "#fbe3cf"); g.fillRect(0, 0, S, 640); path(g, "M0 560 L130 420 L230 520 L380 380 L520 540 L690 400 L900 560 V660 H0Z", "#b9d6ec"); g.fillStyle = lin(g, 0, 610, 0, 900, "#b5d2ea", "#8db9dc"); g.fillRect(0, 610, S, 290);
    shadow(g, 450, 806, 210, 34, 0.4);
    el(g, 368, 800, 74, 28, "#f7a11d", -0.1); el(g, 532, 800, 74, 28, "#f7a11d", 0.1);
    path(g, "M270 480 C190 540 170 640 190 700 C230 690 280 640 300 580Z", "#1d2942"); path(g, "M630 480 C710 540 730 640 710 700 C670 690 620 640 600 580Z", "#1d2942");
    path(g, "M450 130 C600 130 660 260 655 480 C655 700 590 806 450 806 C310 806 245 700 245 480 C240 260 300 130 450 130Z", rad(g, 450, 450, 380, "#44587f", "#263554", "#141d33"));
    path(g, "M450 250 C520 200 600 260 588 350 C640 560 580 780 450 780 C320 780 260 560 312 350 C300 260 380 200 450 250Z", lin(g, 300, 240, 600, 780, "#ffffff", "#eef3f8", "#cfdbe8"));
    for (const x of [384, 516]) { el(g, x, 338, 21, 26, "#1b2236"); el(g, x - 6, 329, 8, 9, "#fff"); } el(g, 340, 392, 27, 16, "#ffb0b4"); el(g, 560, 392, 27, 16, "#ffb0b4"); path(g, "M410 376 Q450 352 490 376 Q450 426 410 376Z", "#f7a11d");
    path(g, "M262 456 C360 510 540 510 638 456 L642 516 C540 566 360 566 258 516Z", "#d83a4c"); path(g, "M540 520 L604 506 L632 650 L562 664Z", "#d83a4c"); path(g, "M300 494 L296 532 M380 512 L378 548 M460 516 L460 554 M556 560 L616 548 M566 610 L626 598", null, "#ffd9dd", 12);
  }
  const LIST = [
    { id: "cat", ko: "치즈 고양이", en: "Ginger cat", fn: cat, seed: 11 }, { id: "van", ko: "캠핑 밴", en: "Camper van", fn: van, seed: 14 }, { id: "donut", ko: "딸기 도넛", en: "Berry donut", fn: donut, seed: 13 },
    { id: "cactus", ko: "꽃 선인장", en: "Cactus pot", fn: cactus, seed: 12 }, { id: "mushroom", ko: "숲 버섯", en: "Mushroom", fn: mushroom, seed: 15 }, { id: "penguin", ko: "목도리 펭귄", en: "Penguin", fn: penguin, seed: 16 },
  ];
  LIST.forEach((s) => { let c = null; s.canvas = () => (c ||= make(s.fn, s.seed)); });
  return LIST;
})();
