function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

export function paintArena(canvas) {
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 230);
  ['#11182f', '#25284c', '#665471', '#b77b74'].forEach((color, index, stops) =>
    sky.addColorStop(index / (stops.length - 1), color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 640, 240);
  const sun = ctx.createRadialGradient(320, 100, 8, 320, 100, 84);
  sun.addColorStop(0, '#f4ab76a0');
  sun.addColorStop(1, '#e99a6900');
  ctx.fillStyle = sun;
  ctx.fillRect(228, 8, 184, 184);
  ctx.fillStyle = '#e9a47e';
  ctx.beginPath(); ctx.arc(320, 99, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e6bca950';
  for (let index = 0; index < 49; index++) {
    ctx.fillRect((index * 131 + 31) % 640, (index * 37 + 11) % 95, index % 8 ? 1 : 2, 1);
  }
  ctx.fillStyle = '#f2b89d2c';
  for (const [x, y, width] of [[45, 50, 75], [61, 54, 95], [484, 83, 105], [470, 86, 90], [280, 114, 110], [288, 117, 70]]) {
    ctx.fillRect(x, y, width, 2);
  }
  polygon(ctx, '#514460', [[0, 126], [41, 101], [77, 111], [132, 72], [182, 110], [223, 91], [280, 133], [334, 115], [378, 126], [431, 90], [477, 103], [523, 75], [591, 108], [640, 90], [640, 189], [0, 189]]);
  polygon(ctx, '#39354e', [[0, 140], [57, 124], [104, 139], [156, 106], [199, 143], [252, 131], [321, 153], [364, 143], [426, 123], [479, 138], [561, 102], [604, 123], [640, 116], [640, 186], [0, 186]]);
  polygon(ctx, '#292b43', [[0, 144], [65, 159], [143, 148], [200, 156], [262, 147], [314, 161], [343, 153], [394, 158], [467, 144], [541, 152], [590, 134], [640, 145], [640, 185], [0, 185]]);
  // The roof and pillars sit behind the playable training floor.
  ctx.fillStyle = '#1e2339';
  ctx.fillRect(279, 108, 8, 60); ctx.fillRect(353, 108, 8, 60);
  ctx.fillRect(267, 121, 106, 5);
  polygon(ctx, '#1b2036', [[251, 91], [279, 100], [361, 100], [389, 91], [375, 105], [365, 109], [275, 109], [265, 105]]);
  ctx.fillStyle = '#c77b68'; ctx.fillRect(285, 111, 3, 54); ctx.fillRect(352, 111, 3, 54);
  ctx.fillStyle = '#cf9079'; ctx.fillRect(277, 106, 87, 2);
  for (const x of [44, 595]) {
    ctx.fillStyle = '#232840'; ctx.fillRect(x, 119, 3, 57);
    ctx.fillRect(x - 9, 117, 21, 4);
    ctx.fillStyle = '#f2b563'; ctx.fillRect(x - 4, 122, 11, 12);
    ctx.fillStyle = '#ce795f'; ctx.fillRect(x - 4, 131, 11, 3);
  }
  ctx.fillStyle = '#242840'; ctx.fillRect(0, 167, 640, 73);
  ctx.fillStyle = '#7b6873'; ctx.fillRect(0, 175, 640, 2);
  ctx.fillStyle = '#3e3a51'; ctx.fillRect(0, 177, 640, 24);
  ctx.fillStyle = '#292b42'; ctx.fillRect(0, 201, 640, 39);
  ctx.fillStyle = '#5b4e60';
  for (const [y, alpha] of [[185, '60'], [194, '8a'], [206, 'a0'], [223, 'ae']]) {
    ctx.fillStyle = '#705968' + alpha; ctx.fillRect(0, y, 640, 1);
  }
  ctx.strokeStyle = '#78647654';
  for (let offset = -360; offset <= 360; offset += 80) {
    ctx.beginPath(); ctx.moveTo(320 + offset * .57, 177); ctx.lineTo(320 + offset * 1.7, 240); ctx.stroke();
  }
  ctx.fillStyle = '#ca986563'; ctx.fillRect(298, 187, 44, 2);
  ctx.fillRect(314, 191, 12, 1);
}

export function paintFighter(canvas, rival) {
  const ctx = canvas.getContext('2d');
  const ink = '#121a30', light = rival ? '#f6965b' : '#67e2e8', mid = rival ? '#c75956' : '#3992c9';
  const dark = rival ? '#80415a' : '#32638f';
  const rect = (color, x, y, width, height) => { ctx.fillStyle = color; ctx.fillRect(x, y, width, height); };
  ctx.fillStyle = '#070c1f75';
  ctx.beginPath(); ctx.ellipse(32, 67, 25, 4, 0, 0, Math.PI * 2); ctx.fill();
  if (rival) { ctx.translate(64, 0); ctx.scale(-1, 1); }
  polygon(ctx, ink, [[21, 9], [38, 9], [44, 15], [44, 28], [41, 33], [48, 34], [51, 30], [59, 30], [63, 35], [60, 44], [53, 47], [44, 44], [42, 51], [48, 59], [56, 61], [56, 67], [41, 67], [33, 55], [26, 56], [21, 66], [7, 66], [7, 60], [14, 57], [18, 46], [12, 41], [13, 30], [18, 27], [17, 15]]);
  polygon(ctx, dark, [[22, 38], [39, 38], [39, 49], [47, 62], [52, 63], [52, 64], [43, 64], [33, 53], [24, 53], [18, 63], [11, 63], [18, 58]]);
  polygon(ctx, mid, [[20, 32], [27, 28], [38, 30], [43, 35], [42, 43], [37, 48], [22, 48], [18, 42]]);
  rect(light, 21, 35, 13, 4);
  rect(ink, 21, 45, 19, 3);
  rect('#ffe398', 31, 45, 5, 3);
  rect(mid, 16, 32, 8, 9);
  rect(light, 15, 33, 5, 6);
  polygon(ctx, mid, [[36, 34], [46, 37], [52, 34], [59, 34], [59, 39], [55, 43], [48, 42], [39, 39]]);
  rect(light, 52, 34, 7, 4);
  polygon(ctx, dark, [[21, 15], [25, 12], [37, 12], [41, 16], [41, 26], [37, 31], [24, 29], [20, 24]]);
  rect(light, 24, 14, 14, 4);
  rect(mid, 21, 17, 20, 5);
  rect(ink, 28, 21, 14, 5);
  rect('#fcf6cd', 35, 22, 5, 2);
  rect(mid, 22, 24, 7, 4);
  rect(light, 22, 24, 3, 3);
  if (!rival) {
    polygon(ctx, light, [[20, 19], [6, 21], [0, 17], [4, 25], [17, 24], [7, 31], [20, 27]]);
  } else {
    rect(light, 29, 7, 6, 5);
    rect(mid, 29, 38, 5, 4);
  }
}
