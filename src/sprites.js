// GENÈSE — assets procéduraux détaillés, dessinés en code (zéro dépendance,
// aucune ressource externe : voir README, section licences).
// Chaque bâtiment, merveille et élément de décor a sa silhouette propre,
// ses matériaux et ses détails de métier. Les sprites sont rendus une fois
// dans des canvas hors écran (cache dans main.js), puis simplement blités.
//
// Repère d'un sprite : canvas 220×220, sol à y=178, centre x=110.

export const SPRITE_W = 220;
export const SPRITE_H = 220;
export const SPRITE_GROUND = 178;

const ROOF_VARIANTS = [
  ['#a33f2e', '#8a5a33', '#5a6b7a'],
  ['#b5522f', '#7a4a2c', '#4a6b5a'],
  ['#8f3a34', '#9a6b3a', '#6b5a7a'],
];
const WALL_VARIANTS = ['#e6dcc4', '#e0d0ae', '#dcc7a8'];

function poly(c, pts, fill) {
  c.fillStyle = fill; c.beginPath();
  pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath(); c.fill();
}
function rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
function circ(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function ellipse(c, x, y, rx, ry, fill) {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
}
function line(c, x1, y1, x2, y2, stroke, w = 2) {
  c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function shadow(c, w = 62) { ellipse(c, 110, SPRITE_GROUND + 6, w, 10, 'rgba(0,0,0,.30)'); }
function snowCap(c, pts) { poly(c, pts, 'rgba(240,246,250,.92)'); }
function win(c, x, y, w = 11, h = 14, lit = true) {
  rect(c, x - 1.5, y - 1.5, w + 3, h + 3, '#4a3620');
  rect(c, x, y, w, h, lit ? '#ffd166' : '#2c3e50');
  line(c, x + w / 2, y, x + w / 2, y + h, 'rgba(74,54,32,.8)', 1.6);
  line(c, x, y + h / 2, x + w, y + h / 2, 'rgba(74,54,32,.8)', 1.6);
}
function door(c, x, y, w = 16, h = 28, fill = '#4a3620') {
  c.fillStyle = fill; c.beginPath();
  c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h + w / 2);
  c.arc(x, y - h + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w / 2, y);
  c.closePath(); c.fill();
  circ(c, x + w / 2 - 4, y - h / 2, 2, '#e9b949');
}
function gableRoof(c, x, y, w, h, color, season) {
  poly(c, [[x - w / 2 - 8, y], [x, y - h], [x + w / 2 + 8, y]], color);
  poly(c, [[x, y - h], [x + w / 2 + 8, y], [x + w / 2 - 6, y]], 'rgba(0,0,0,.18)');
  // tuiles
  c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 1.6;
  for (let i = 1; i < 4; i++) {
    const yy = y - (h * i) / 4, spread = (w / 2 + 8) * (1 - i / 4);
    c.beginPath(); c.moveTo(x - spread, yy); c.lineTo(x + spread, yy); c.stroke();
  }
  if (season === 'Hiver') snowCap(c, [[x - 26, y - h + 15], [x, y - h], [x + 26, y - h + 15], [x + 12, y - h + 10], [x, y - h + 17], [x - 12, y - h + 10]]);
}
function chimney(c, x, y, h = 26) {
  rect(c, x - 6, y - h, 12, h, '#8a6a55');
  rect(c, x - 8, y - h - 5, 16, 6, '#6b4a3a');
  line(c, x - 6, y - h + 8, x + 6, y - h + 8, 'rgba(0,0,0,.2)', 1.5);
  line(c, x - 6, y - h + 16, x + 6, y - h + 16, 'rgba(0,0,0,.2)', 1.5);
}
function stoneBase(c, x, y, w, h = 12) {
  rect(c, x - w / 2, y - h, w, h, '#7d7d84');
  for (let i = 0; i < 6; i++) circ(c, x - w / 2 + 8 + i * (w - 16) / 5, y - h / 2 + (i % 2 ? 2 : -2), 4, '#8f8f96');
}
function banner(c, x, y, color, symbol) {
  line(c, x, y - 30, x, y + 6, '#4a3620', 3);
  poly(c, [[x, y - 30], [x + 26, y - 24], [x, y - 16]], color);
  if (symbol) { c.fillStyle = '#f2efe3'; c.font = '700 13px serif'; c.textAlign = 'center'; c.fillText(symbol, x + 9, y - 19); }
}
function fence(c, x, y, w) {
  for (let i = 0; i <= 4; i++) rect(c, x + (w / 4) * i - 2, y - 16, 4, 18, '#7a5a3a');
  line(c, x - 2, y - 11, x + w + 2, y - 11, '#8a6a45', 3);
  line(c, x - 2, y - 4, x + w + 2, y - 4, '#8a6a45', 3);
}

const BUILDING_DRAW = {
  hutte(c, v, season) {
    shadow(c, 48);
    // murs de boue séchée, forme ronde
    c.fillStyle = ['#c9a877', '#bd9a68', '#d2b184'][v];
    c.beginPath(); c.ellipse(110, 150, 40, 32, 0, Math.PI, 0); c.lineTo(150, SPRITE_GROUND); c.lineTo(70, SPRITE_GROUND); c.closePath(); c.fill();
    for (let i = 0; i < 7; i++) circ(c, 82 + i * 9, 162 + (i % 2) * 7, 3.5, 'rgba(120,90,55,.5)');
    // toit de chaume conique
    poly(c, [[58, 138], [110, 66], [162, 138]], ['#b98a3e', '#a87c34', '#c49a4a'][v]);
    c.strokeStyle = 'rgba(90,60,20,.45)'; c.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(110 + i * 4, 72); c.lineTo(110 + i * 15, 136); c.stroke(); }
    if (season === 'Hiver') snowCap(c, [[88, 96], [110, 66], [132, 96], [118, 88], [110, 98], [100, 88]]);
    circ(c, 110, 64, 5, '#8a5a33');
    door(c, 110, SPRITE_GROUND, 20, 34, '#5a3d22');
    win(c, 84, 146, 10, 11); win(c, 128, 146, 10, 11, false);
    // bois de chauffage + pierres du foyer
    for (let i = 0; i < 3; i++) { rect(c, 148, 164 - i * 7, 26, 6, '#7a5230'); circ(c, 174, 167 - i * 7, 3, '#c9a877'); }
    circ(c, 52, 172, 6, '#8f8f96'); circ(c, 63, 175, 5, '#7d7d84');
  },
  maison(c, v, season) {
    shadow(c, 56);
    const wall = WALL_VARIANTS[v], roof = ROOF_VARIANTS[v][0];
    rect(c, 66, 108, 88, 70, wall);
    rect(c, 66, 108, 88, 70, 'rgba(0,0,0,0)');
    line(c, 66, 142, 154, 142, 'rgba(120,90,55,.55)', 3); // colombage
    line(c, 88, 108, 88, 178, 'rgba(120,90,55,.4)', 3);
    line(c, 132, 108, 132, 178, 'rgba(120,90,55,.4)', 3);
    stoneBase(c, 110, SPRITE_GROUND, 92);
    gableRoof(c, 110, 110, 96, 46, roof, season);
    chimney(c, 138, 84, 30);
    win(c, 78, 118); win(c, 131, 118); win(c, 78, 150); win(c, 131, 150, 11, 14, false);
    // volets + jardinières
    for (const x of [78, 131]) {
      rect(c, x - 8, 118, 6, 14, '#4a7a4f'); rect(c, x + 13, 118, 6, 14, '#4a7a4f');
      rect(c, x - 2, 133, 15, 5, '#7a5230');
      circ(c, x + 2, 132, 3, '#c95d7b'); circ(c, x + 8, 131, 3, '#e9b949');
    }
    door(c, 110, SPRITE_GROUND, 18, 32);
    poly(c, [[100, 178], [120, 178], [128, 190], [92, 190]], 'rgba(160,140,105,.8)');
  },
  immeuble(c, v, season) {
    shadow(c, 60);
    const wall = ['#d8cdb4', '#cfc0a4', '#e2d6bc'][v];
    rect(c, 62, 52, 96, 126, wall);
    rect(c, 62, 52, 30, 126, 'rgba(0,0,0,.10)');
    rect(c, 56, 42, 108, 12, ROOF_VARIANTS[v][2]);
    if (season === 'Hiver') rect(c, 56, 38, 108, 6, 'rgba(240,246,250,.92)');
    line(c, 140, 42, 140, 18, '#555', 2.5); circ(c, 140, 16, 3, '#ff8a70');
    for (let floor = 0; floor < 4; floor++) {
      const y = 64 + floor * 28;
      line(c, 62, y + 20, 158, y + 20, 'rgba(120,90,55,.35)', 2);
      for (let i = 0; i < 3; i++) {
        const x = 74 + i * 30;
        win(c, x, y, 13, 16, (floor + i + v) % 3 !== 0);
        if (floor < 3) { // balcon
          rect(c, x - 4, y + 17, 21, 3, '#6b6b72');
          for (let b = 0; b < 5; b++) line(c, x - 2 + b * 5, y + 17, x - 2 + b * 5, y + 24, '#6b6b72', 1.4);
        }
      }
    }
    // auvent d'entrée + porte double
    poly(c, [[92, 152], [128, 152], [134, 162], [86, 162]], '#4a7a4f');
    rect(c, 99, 162, 10, 16, '#4a3620'); rect(c, 111, 162, 10, 16, '#5a4230');
  },
  ferme(c, v, season) {
    shadow(c, 88);
    // champ labouré au premier plan
    const field = season === 'Hiver' ? '#dfe6ea' : season === 'Automne' ? '#c9a227' : '#7a9a3a';
    poly(c, [[14, 196], [206, 196], [186, 158], [34, 158]], field);
    c.strokeStyle = season === 'Hiver' ? 'rgba(160,175,185,.7)' : 'rgba(70,95,35,.65)'; c.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      c.beginPath(); c.moveTo(30 + i * 32, 194); c.lineTo(52 + i * 24, 160); c.stroke();
    }
    if (season !== 'Hiver') for (let i = 0; i < 26; i++) {
      const x = 30 + ((i * 53) % 160), y = 164 + ((i * 29) % 26);
      circ(c, x, y, 2.6, season === 'Automne' ? '#e9b949' : '#a8c95a');
    }
    // grange rouge
    rect(c, 66, 104, 76, 58, ['#a33f2e', '#9a3826', '#b04a32'][v]);
    for (let i = 0; i < 5; i++) line(c, 74 + i * 15, 104, 74 + i * 15, 162, 'rgba(0,0,0,.18)', 2.5);
    poly(c, [[58, 106], [88, 76], [120, 76], [150, 106]], '#6b4a3a');
    poly(c, [[88, 76], [120, 76], [150, 106], [58, 106]], 'rgba(255,255,255,.06)');
    if (season === 'Hiver') snowCap(c, [[80, 84], [96, 72], [116, 72], [130, 84], [104, 80]]);
    rect(c, 92, 124, 26, 38, '#7a2e20');
    line(c, 92, 124, 118, 162, '#e6dcc4', 3); line(c, 118, 124, 92, 162, '#e6dcc4', 3);
    win(c, 99, 108, 12, 12);
    // silo
    rect(c, 148, 92, 24, 70, '#b8bcc2');
    c.fillStyle = '#8f959e'; c.beginPath(); c.arc(160, 92, 12, Math.PI, 0); c.fill();
    for (let i = 0; i < 4; i++) line(c, 148, 108 + i * 14, 172, 108 + i * 14, 'rgba(0,0,0,.18)', 2);
    // meule de foin + clôture
    ellipse(c, 46, 156, 17, 12, '#d9b84a'); ellipse(c, 46, 150, 12, 8, '#e9c95e');
    fence(c, 16, 168, 44); fence(c, 168, 168, 40);
  },
  bucheron(c, v, season) {
    shadow(c, 58);
    // cabane de rondins
    for (let i = 0; i < 6; i++) {
      rect(c, 68, 118 + i * 10, 84, 9, i % 2 ? '#7a5230' : '#8a6038');
      circ(c, 68, 122 + i * 10, 4.5, '#c9a877'); circ(c, 152, 122 + i * 10, 4.5, '#c9a877');
    }
    gableRoof(c, 110, 120, 92, 40, '#4a5a3a', season);
    chimney(c, 134, 96, 24);
    door(c, 96, SPRITE_GROUND, 17, 30);
    win(c, 122, 134, 12, 13);
    // pile de troncs
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) {
      const x = 164 + i * 15 + r * 7, y = 170 - r * 12;
      circ(c, x, y, 7, '#a87c4a'); circ(c, x, y, 4, '#c9a877'); circ(c, x, y, 1.6, '#8a6038');
    }
    // souche + hache
    rect(c, 36, 160, 22, 16, '#8a6038'); ellipse(c, 47, 160, 11, 4, '#c9a877');
    line(c, 52, 158, 66, 138, '#7a5230', 4);
    poly(c, [[66, 138], [78, 144], [70, 154], [60, 148]], '#9aa0a8');
    drawTreeShape(c, 30, 168, 0.75, 'pin', season);
  },
  carriere(c, v, season) {
    shadow(c, 84);
    // falaise en terrasses
    poly(c, [[30, 178], [44, 96], [84, 62], [150, 58], [188, 96], [196, 178]], '#8a8a92');
    poly(c, [[44, 96], [84, 62], [150, 58], [132, 96], [70, 104]], '#9a9aa2');
    poly(c, [[70, 104], [132, 96], [160, 132], [56, 140]], '#7d7d86');
    poly(c, [[56, 140], [160, 132], [188, 178], [30, 178]], '#6f6f78');
    c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2;
    for (const [x1, y1, x2, y2] of [[70, 104, 84, 62], [132, 96, 150, 58], [96, 140, 104, 100], [140, 136, 150, 100]]) {
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    if (season === 'Hiver') snowCap(c, [[70, 76], [96, 56], [138, 54], [156, 70], [112, 64]]);
    // grue de bois
    line(c, 158, 178, 158, 84, '#7a5230', 6);
    line(c, 158, 88, 196, 104, '#7a5230', 5);
    line(c, 188, 102, 188, 132, '#4a3620', 2.5);
    rect(c, 176, 132, 24, 18, '#a8a8b0'); line(c, 176, 141, 200, 141, 'rgba(0,0,0,.2)', 2);
    // blocs taillés + wagonnet
    rect(c, 38, 158, 26, 18, '#b0b0b8'); rect(c, 58, 164, 22, 14, '#9a9aa2');
    rect(c, 96, 162, 34, 14, '#6b4a3a');
    circ(c, 104, 180, 6, '#3a3a40'); circ(c, 122, 180, 6, '#3a3a40');
    poly(c, [[100, 162], [112, 148], [126, 162]], '#a8a8b0');
    line(c, 84, 186, 146, 186, '#555', 3);
  },
  temple(c, v, season) {
    shadow(c, 64);
    stoneBase(c, 110, SPRITE_GROUND, 118, 10);
    rect(c, 66, 164, 88, 6, '#cfc4a8'); rect(c, 60, 170, 100, 6, '#bfb298');
    rect(c, 76, 96, 68, 70, '#e9e2ce');
    // colonnes
    for (let i = 0; i < 4; i++) {
      const x = 62 + i * 32;
      rect(c, x, 92, 11, 74, '#f2ecd8');
      rect(c, x - 2, 86, 15, 7, '#d8cdb0'); rect(c, x - 2, 164, 15, 7, '#d8cdb0');
      line(c, x + 5, 96, x + 5, 162, 'rgba(150,135,100,.5)', 2);
    }
    poly(c, [[48, 88], [110, 52], [172, 88]], '#d8cdb0');
    poly(c, [[64, 84], [110, 60], [156, 84]], '#c9b98f');
    if (season === 'Hiver') snowCap(c, [[84, 68], [110, 52], [136, 68], [118, 62], [110, 70], [100, 62]]);
    circ(c, 110, 76, 9, '#e9b949'); circ(c, 110, 76, 5, '#fff3c9');
    door(c, 110, 166, 20, 40, '#5a4230');
    banner(c, 52, 120, '#7a4a8a', '✦'); banner(c, 168, 120, '#7a4a8a', '✦');
    // braseros
    for (const x of [66, 154]) {
      rect(c, x - 3, 158, 6, 14, '#6b6b72');
      circ(c, x, 154, 6, '#ff9a3c'); circ(c, x, 152, 3.5, '#ffd166');
    }
  },
  ecole(c, v, season) {
    shadow(c, 56);
    rect(c, 62, 112, 96, 66, ['#e8d9b8', '#e2d0a8', '#ecdcc0'][v]);
    stoneBase(c, 110, SPRITE_GROUND, 100);
    gableRoof(c, 110, 114, 102, 38, '#4a7fb5', season);
    // clocher + horloge
    rect(c, 98, 52, 24, 44, '#e8d9b8');
    poly(c, [[92, 54], [110, 30], [128, 54]], '#3a5a8a');
    circ(c, 110, 68, 10, '#f7f2df'); circ(c, 110, 68, 10, 'rgba(0,0,0,0)');
    c.strokeStyle = '#4a3620'; c.lineWidth = 2; c.beginPath(); c.arc(110, 68, 10, 0, 7); c.stroke();
    line(c, 110, 68, 110, 61, '#4a3620', 2); line(c, 110, 68, 115, 71, '#4a3620', 2);
    banner(c, 122, 44, '#7fc8e8', '✎');
    for (let i = 0; i < 3; i++) win(c, 74 + i * 30, 126, 14, 18, i !== 1);
    door(c, 110, SPRITE_GROUND, 18, 30, '#3a5a8a');
    // panneau livre + cour
    rect(c, 142, 150, 22, 16, '#f7f2df'); line(c, 153, 150, 153, 166, '#b8a888', 2);
    fence(c, 30, 176, 36);
  },
  clinique(c, v, season) {
    shadow(c, 54);
    rect(c, 64, 104, 92, 74, '#f0ede2');
    stoneBase(c, 110, SPRITE_GROUND, 96);
    gableRoof(c, 110, 106, 98, 36, '#7a9a8a', season);
    // croix rouge sur panneau
    rect(c, 94, 76, 32, 32, '#ffffff');
    c.strokeStyle = '#c9c2ae'; c.lineWidth = 2; c.strokeRect(94, 76, 32, 32);
    rect(c, 105, 81, 10, 22, '#c93a3a'); rect(c, 99, 87, 22, 10, '#c93a3a');
    for (let i = 0; i < 3; i++) win(c, 74 + i * 30, 120, 13, 16, true);
    poly(c, [[92, 148], [128, 148], [134, 158], [86, 158]], '#7a9a8a');
    door(c, 110, SPRITE_GROUND, 18, 30, '#4a6b5a');
    // jardin d'herbes médicinales
    for (let i = 0; i < 6; i++) {
      const x = 34 + i * 9;
      line(c, x, 178, x - 3, 164, '#4a7a4f', 2.5); line(c, x, 178, x + 3, 162, '#5a8a5f', 2.5);
      circ(c, x, 162, 3, i % 2 ? '#c95d7b' : '#e9b949');
    }
    fence(c, 158, 178, 36);
  },
  marche(c, v, season) {
    shadow(c, 86);
    // trois étals à auvents rayés
    const stalls = [[46, '#c95d7b'], [110, '#e9b949'], [174, '#4a7fb5']];
    for (const [x, col] of stalls) {
      rect(c, x - 26, 138, 52, 34, '#8a6038');
      rect(c, x - 26, 138, 52, 8, '#a87c4a');
      for (let i = 0; i < 5; i++) {
        poly(c, [[x - 32 + i * 13, 122], [x - 19 + i * 13, 122], [x - 24 + i * 13, 104], [x - 37 + i * 13, 104]],
          i % 2 ? '#f2efe3' : col);
      }
      line(c, x - 28, 122, x - 28, 172, '#6b4a3a', 4);
      line(c, x + 28, 122, x + 28, 172, '#6b4a3a', 4);
      // marchandises
      for (let i = 0; i < 5; i++) circ(c, x - 18 + i * 9, 134, 4.5, ['#c93a3a', '#e9b949', '#7a9a3a', '#d97b29', '#c95d7b'][i]);
    }
    // fanions entre les étals
    c.strokeStyle = 'rgba(74,54,32,.8)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(20, 92); c.quadraticCurveTo(110, 112, 200, 92); c.stroke();
    for (let i = 0; i < 9; i++) {
      const x = 30 + i * 20, y = 96 + Math.sin(i / 8 * Math.PI) * 9;
      poly(c, [[x, y], [x + 11, y + 1], [x + 5, y + 12]], ['#c95d7b', '#e9b949', '#7fc8e8', '#bfea3c'][i % 4]);
    }
    // caisses et tonneaux
    rect(c, 24, 160, 20, 18, '#a87c4a'); line(c, 24, 160, 44, 178, '#7a5230', 2.5);
    ellipse(c, 196, 164, 10, 13, '#8a6038'); line(c, 186, 158, 206, 158, '#5a3d22', 3); line(c, 186, 170, 206, 170, '#5a3d22', 3);
  },
  atelier(c, v, season) {
    shadow(c, 58);
    rect(c, 62, 112, 92, 66, ['#dcc7a8', '#d2b894', '#e4d0ae'][v]);
    stoneBase(c, 110, SPRITE_GROUND, 96);
    gableRoof(c, 110, 114, 98, 38, '#6b4a3a', season);
    chimney(c, 140, 88, 40);
    // fenêtre de forge incandescente
    rect(c, 72, 130, 26, 30, '#3a2a1a');
    circ(c, 85, 148, 9, '#ff9a3c'); circ(c, 85, 150, 5, '#ffd166');
    win(c, 124, 122, 13, 15);
    door(c, 130, SPRITE_GROUND, 18, 32);
    // enclume + roue
    poly(c, [[36, 166], [58, 166], [52, 156], [42, 156]], '#5a5a62');
    rect(c, 43, 166, 9, 10, '#4a4a52');
    c.strokeStyle = '#7a5230'; c.lineWidth = 4; c.beginPath(); c.arc(176, 162, 15, 0, 7); c.stroke();
    for (let i = 0; i < 4; i++) line(c, 176, 162, 176 + Math.cos(i * 1.57) * 14, 162 + Math.sin(i * 1.57) * 14, '#7a5230', 3);
    banner(c, 58, 104, '#d97b29', '⚒');
  },
  mine(c, v, season) {
    shadow(c, 62);
    poly(c, [[34, 178], [74, 82], [112, 58], [154, 92], [190, 178]], ['#7d7468', '#6e665c', '#8a7f70'][v]);
    poly(c, [[74, 82], [112, 58], [128, 96], [92, 118]], 'rgba(255,255,255,.14)');
    // galerie sombre + étais de bois
    poly(c, [[84, 178], [92, 122], [110, 108], [128, 122], [136, 178]], '#241d18');
    rect(c, 88, 118, 8, 60, '#6b4a2e'); rect(c, 124, 118, 8, 60, '#6b4a2e');
    rect(c, 84, 112, 52, 9, '#7a5636');
    // rails + wagonnet de minerai
    line(c, 62, 186, 164, 186, '#5a5a62', 4); line(c, 62, 192, 164, 192, '#5a5a62', 3);
    for (let x = 70; x < 160; x += 16) line(c, x, 183, x, 195, '#6b4a2e', 4);
    poly(c, [[142, 158], [176, 158], [170, 180], [148, 180]], '#4a4a52');
    for (const [x, y] of [[150, 154], [160, 148], [170, 154]]) poly(c, [[x - 7, y + 6], [x, y - 6], [x + 8, y + 6]], '#8f959e');
    circ(c, 152, 184, 6, '#33333a'); circ(c, 168, 184, 6, '#33333a');
    banner(c, 52, 104, '#8a6a2e', '⛏');
    if (season === 'Hiver') snowCap(c, [[92, 76], [112, 58], [134, 80], [112, 70]]);
  },
  fonderie(c, v, season) {
    shadow(c, 66);
    rect(c, 48, 104, 116, 74, ['#8a5a48', '#7d5040', '#96634e'][v]);
    for (let r = 0; r < 5; r++) line(c, 48, 116 + r * 13, 164, 116 + r * 13, 'rgba(0,0,0,.16)', 2);
    poly(c, [[38, 106], [110, 66], [182, 106]], '#4a3a34');
    // grande cheminée + fumée
    rect(c, 138, 30, 22, 72, '#6e4638'); rect(c, 134, 24, 30, 10, '#55362c');
    circ(c, 149, 16, 8, 'rgba(216,220,200,.55)'); circ(c, 160, 8, 6, 'rgba(216,220,200,.4)');
    // bouche du four incandescente
    poly(c, [[78, 178], [82, 132], [110, 118], [138, 132], [142, 178]], '#2c1c14');
    circ(c, 110, 156, 20, '#ff8a3c'); circ(c, 110, 158, 12, '#ffd166'); circ(c, 110, 160, 6, '#fff3c9');
    // lingots empilés
    for (let i = 0; i < 3; i++) poly(c, [[24 + i * 4, 176 - i * 10], [52 + i * 4, 176 - i * 10], [48 + i * 4, 166 - i * 10], [28 + i * 4, 166 - i * 10]], '#c9a227');
    banner(c, 58, 92, '#b5522f', '🔥');
    if (season === 'Hiver') snowCap(c, [[76, 86], [110, 66], [144, 86], [110, 76]]);
  },
  banque(c, v, season) {
    shadow(c, 66);
    rect(c, 42, 104, 136, 74, ['#e6ddc6', '#ded2b4', '#eee4cc'][v]);
    stoneBase(c, 110, SPRITE_GROUND, 148, 10);
    for (let i = 0; i < 5; i++) {
      const x = 52 + i * 26;
      rect(c, x, 100, 11, 72, '#f7f2df');
      rect(c, x - 3, 94, 17, 8, '#cfc09c'); rect(c, x - 3, 168, 17, 8, '#cfc09c');
    }
    poly(c, [[32, 96], [110, 56], [188, 96]], '#8a6a2e');
    circ(c, 110, 80, 13, '#e9b949'); circ(c, 110, 80, 9, '#c9972f');
    c.fillStyle = '#5a4230'; c.font = '700 13px sans-serif'; c.textAlign = 'center';
    c.fillText('§', 110, 85);
    door(c, 110, 178, 20, 38, '#4a3620');
    banner(c, 44, 112, '#2e6b4f', '🏦'); banner(c, 176, 112, '#2e6b4f', '🪙');
    if (season === 'Hiver') snowCap(c, [[78, 76], [110, 56], [142, 76], [110, 66]]);
  },

  garde(c, v, season) {
    shadow(c, 50);
    // tour de pierre crénelée
    rect(c, 78, 74, 64, 104, '#9a9aa2');
    for (let r = 0; r < 6; r++) for (let i = 0; i < 3; i++) {
      rect(c, 82 + i * 21 + (r % 2) * 8, 84 + r * 16, 17, 12, r % 2 ? '#8f8f98' : '#a4a4ac');
    }
    for (let i = 0; i < 4; i++) rect(c, 74 + i * 19, 56, 13, 20, '#8a8a92');
    rect(c, 72, 72, 76, 8, '#7d7d86');
    if (season === 'Hiver') rect(c, 72, 52, 76, 6, 'rgba(240,246,250,.9)');
    poly(c, [[92, 58], [110, 34], [128, 58]], '#4a4a55');
    banner(c, 110, 42, '#c93a3a', '♜');
    win(c, 104, 92, 12, 18, true);
    win(c, 104, 122, 12, 18, false);
    door(c, 110, SPRITE_GROUND, 20, 36, '#3a3a40');
    // torches
    for (const x of [84, 136]) {
      line(c, x, 156, x, 140, '#5a3d22', 4);
      circ(c, x, 136, 6, '#ff9a3c'); circ(c, x, 134, 3.5, '#ffd166');
    }
    fence(c, 24, 178, 40); fence(c, 156, 178, 40);
  },
  grenier(c, v, season) {
    shadow(c, 54);
    // sur pilotis, toit très pentu
    for (const x of [76, 96, 124, 144]) line(c, x, 178, x - 4, 140, '#6b4a3a', 6);
    rect(c, 64, 96, 92, 48, ['#c9a86a', '#bd9a5a', '#d4b478'][v]);
    for (let i = 0; i < 6; i++) line(c, 72 + i * 15, 96, 72 + i * 15, 144, 'rgba(110,80,40,.5)', 2.5);
    poly(c, [[54, 98], [110, 44], [166, 98]], '#8a6038');
    c.strokeStyle = 'rgba(70,45,20,.5)'; c.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(110 + i * 5, 50); c.lineTo(110 + i * 16, 96); c.stroke(); }
    if (season === 'Hiver') snowCap(c, [[88, 66], [110, 44], [132, 66], [118, 58], [110, 68], [100, 58]]);
    rect(c, 98, 108, 24, 26, '#7a5230');
    line(c, 98, 108, 122, 134, '#c9a877', 3); line(c, 122, 108, 98, 134, '#c9a877', 3);
    // échelle + sacs de grain
    line(c, 130, 178, 124, 132, '#7a5230', 4); line(c, 144, 178, 138, 132, '#7a5230', 4);
    for (let i = 0; i < 5; i++) line(c, 129 - i, 168 - i * 9, 143 - i, 168 - i * 9, '#8a6038', 3);
    ellipse(c, 52, 170, 13, 10, '#d9c49a'); ellipse(c, 70, 174, 11, 8, '#cbb488');
    circ(c, 52, 162, 4, '#e9b949');
  },
  aqueduc(c, v, season) {
    shadow(c, 92);
    // trois arches de pierre, canal d'eau au sommet
    rect(c, 16, 78, 188, 14, '#b8b0a0');
    rect(c, 16, 72, 188, 8, '#7fc8e8');
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(30 + i * 38, 76); c.lineTo(48 + i * 38, 76); c.stroke(); }
    for (let i = 0; i < 4; i++) {
      const x = 24 + i * 56;
      rect(c, x, 92, 16, 86, '#a8a090');
      rect(c, x - 3, 92, 22, 8, '#98907e');
      for (let r = 0; r < 4; r++) line(c, x, 112 + r * 18, x + 16, 112 + r * 18, 'rgba(0,0,0,.16)', 2);
    }
    for (let i = 0; i < 3; i++) {
      const x = 68 + i * 56;
      c.strokeStyle = '#98907e'; c.lineWidth = 9;
      c.beginPath(); c.arc(x, 128, 21, Math.PI, 0); c.stroke();
    }
    if (season === 'Hiver') rect(c, 16, 68, 188, 5, 'rgba(240,246,250,.9)');
    // fontaine au pied
    ellipse(c, 110, 182, 26, 7, '#7fc8e8');
    line(c, 110, 178, 110, 160, '#98907e', 5);
    circ(c, 110, 156, 5, '#bfe6f7');
  },
  universite(c, v, season) {
    shadow(c, 70);
    rect(c, 52, 108, 116, 70, '#e9e2ce');
    stoneBase(c, 110, SPRITE_GROUND, 122);
    for (let i = 0; i < 5; i++) {
      const x = 60 + i * 25;
      rect(c, x, 104, 9, 66, '#f2ecd8');
      rect(c, x - 2, 98, 13, 7, '#d8cdb0');
    }
    poly(c, [[42, 100], [110, 72], [178, 100]], '#3a5a8a');
    // dôme central
    c.fillStyle = '#4a7fb5'; c.beginPath(); c.arc(110, 74, 27, Math.PI, 0); c.fill();
    c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(100, 66, 15, Math.PI, 0); c.fill();
    line(c, 110, 47, 110, 30, '#e9b949', 3); circ(c, 110, 27, 5, '#e9b949');
    if (season === 'Hiver') snowCap(c, [[92, 56], [110, 46], [128, 56], [116, 52], [110, 58], [102, 52]]);
    for (let i = 0; i < 4; i++) win(c, 72 + i * 25, 122, 12, 20, i % 2 === 0);
    door(c, 110, SPRITE_GROUND, 20, 34, '#3a5a8a');
    banner(c, 46, 122, '#3a5a8a', '🎓'); banner(c, 174, 122, '#3a5a8a', '📚');
  },
  usine(c, v, season) {
    shadow(c, 76);
    rect(c, 44, 108, 118, 70, ['#a86a55', '#9a5f4a', '#b2745e'][v]);
    for (let r = 0; r < 5; r++) line(c, 44, 120 + r * 13, 162, 120 + r * 13, 'rgba(0,0,0,.16)', 2);
    // toit en dents de scie vitré
    for (let i = 0; i < 3; i++) {
      const x = 44 + i * 40;
      poly(c, [[x, 108], [x + 26, 84], [x + 40, 108]], '#5a6b7a');
      poly(c, [[x + 26, 84], [x + 40, 108], [x + 30, 108]], '#a8c8d8');
    }
    // cheminées
    for (const x of [64, 138]) {
      rect(c, x - 8, 34, 16, 62, '#8a5545');
      rect(c, x - 10, 28, 20, 9, '#6b4034');
      line(c, x - 8, 52, x + 8, 52, 'rgba(0,0,0,.2)', 2);
      line(c, x - 8, 70, x + 8, 70, 'rgba(0,0,0,.2)', 2);
    }
    for (let i = 0; i < 4; i++) win(c, 56 + i * 28, 122, 15, 18, i !== 2);
    rect(c, 92, 148, 36, 30, '#5a4230');
    line(c, 92, 148, 128, 178, '#8a6a45', 3); line(c, 128, 148, 92, 178, '#8a6a45', 3);
    // engrenage + tuyaux
    circ(c, 180, 152, 17, '#6b6b72'); circ(c, 180, 152, 7, '#4a4a52');
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      rect(c, 180 + Math.cos(a) * 17 - 3, 152 + Math.sin(a) * 17 - 3, 7, 7, '#6b6b72');
    }
    line(c, 162, 132, 180, 140, '#8f959e', 6);
  },
  parc(c, v, season) {
    shadow(c, 92);
    // pelouse en légère perspective, teinte selon la saison
    const lawn = season === 'Hiver' ? '#dfe6ea' : season === 'Automne' ? '#8a9a3e' : ['#4a8a42', '#548f45', '#427f3c'][v];
    const lawnDark = season === 'Hiver' ? '#c9d4da' : season === 'Automne' ? '#7a8a34' : '#3a7436';
    poly(c, [[16, 194], [204, 194], [188, 128], [32, 128]], lawn);
    poly(c, [[16, 194], [110, 194], [110, 128], [32, 128]], lawnDark);
    // allées croisées en gravier clair
    const gravel = season === 'Hiver' ? '#eef3f6' : '#d8c9a3';
    poly(c, [[100, 194], [120, 194], [116, 128], [104, 128]], gravel);
    poly(c, [[24, 168], [196, 168], [190, 156], [30, 156]], gravel);
    ellipse(c, 110, 162, 30, 10, gravel);
    // fontaine centrale : bassin, colonne, jets (gelée en hiver)
    ellipse(c, 110, 164, 24, 8, '#8a8a92');
    ellipse(c, 110, 162, 20, 6.5, season === 'Hiver' ? '#cfe4ee' : '#7fc8e8');
    rect(c, 107, 138, 6, 24, '#9a9aa2');
    ellipse(c, 110, 140, 11, 3.6, '#a8a8b0');
    ellipse(c, 110, 139, 8, 2.6, season === 'Hiver' ? '#cfe4ee' : '#a8dcf2');
    circ(c, 110, 132, 3.5, '#b8b8c0');
    if (season !== 'Hiver') {
      c.strokeStyle = 'rgba(191,230,247,.9)'; c.lineWidth = 2; c.lineCap = 'round';
      for (const dx of [-16, -8, 8, 16]) {
        c.beginPath(); c.moveTo(110, 134);
        c.quadraticCurveTo(110 + dx * 0.7, 142, 110 + dx, 160); c.stroke();
      }
      circ(c, 96, 158, 2, '#e6f5fc'); circ(c, 124, 158, 2, '#e6f5fc');
    }
    // arbres d'alignement (positions décalées selon la variante)
    const shift = (v - 1) * 7;
    drawTreeShape(c, 44 + shift, 146, 1.05, 'feuillu', season);
    drawTreeShape(c, 176 - shift, 146, 1.05, v === 1 ? 'saule' : 'feuillu', season);
    drawTreeShape(c, 70 - shift, 134, 0.8, 'pin', season);
    drawTreeShape(c, 152 + shift, 134, 0.8, 'feuillu', season);
    // haies taillées + massifs de fleurs
    for (const x of [34, 58, 146, 170]) drawBushShape(c, x, 186, 0.95, season);
    if (season === 'Printemps' || season === 'Été') {
      for (let i = 0; i < 14; i++) {
        const x = 30 + ((i * 41 + v * 17) % 160), y = 176 + ((i * 13) % 14);
        if (Math.abs(x - 110) > 34) circ(c, x, y, 2.4, ['#c95d7b', '#e9b949', '#f2efe3', '#bfea3c'][i % 4]);
      }
    }
    if (season === 'Automne') for (let i = 0; i < 12; i++) {
      circ(c, 32 + ((i * 47) % 156), 172 + ((i * 11) % 18), 2.6, i % 2 ? '#c47a2c' : '#d99a3c');
    }
    // bancs face à la fontaine + lampadaires
    for (const x of [66, 138]) {
      rect(c, x, 172, 20, 4, '#7a5230'); rect(c, x, 164, 20, 3.5, '#8a6038');
      rect(c, x + 2, 176, 3, 8, '#4a4a52'); rect(c, x + 15, 176, 3, 8, '#4a4a52');
      line(c, x + 2, 164, x + 2, 176, '#4a4a52', 2.5); line(c, x + 18, 164, x + 18, 176, '#4a4a52', 2.5);
    }
    for (const x of [88, 132]) {
      line(c, x, 150, x, 126, '#3a3a40', 3);
      circ(c, x, 122, 5, '#ffd166'); circ(c, x, 122, 8, 'rgba(255,209,102,.22)');
      poly(c, [[x - 6, 120], [x, 112], [x + 6, 120]], '#3a3a40');
    }
    // portail d'entrée
    for (const x of [98, 122]) { rect(c, x - 3, 178, 6, 16, '#8a8a92'); circ(c, x, 176, 4.5, '#a8a8b0'); }
  },
  entrepot(c, v, season) {
    shadow(c, 84);
    const wall = ['#b8a888', '#a89a7c', '#c2b294'][v];
    const tin = ['#7a8a96', '#6b7d8c', '#87959f'][v];
    // hangar : murs bas, grand toit en tôle ondulée
    rect(c, 38, 116, 144, 62, wall);
    for (let i = 0; i < 9; i++) line(c, 46 + i * 16, 116, 46 + i * 16, 178, 'rgba(90,75,50,.28)', 2.5);
    poly(c, [[30, 118], [110, 76], [190, 118]], tin);
    poly(c, [[110, 76], [190, 118], [168, 118], [110, 88]], 'rgba(0,0,0,.16)');
    // ondulations de la tôle
    c.strokeStyle = 'rgba(0,0,0,.20)'; c.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      c.beginPath(); c.moveTo(110 - i * 13.5, 76 + i * 7); c.lineTo(110 - i * 13.5 + 8, 118); c.stroke();
      c.beginPath(); c.moveTo(110 + i * 13.5, 76 + i * 7); c.lineTo(110 + i * 13.5 - 8, 118); c.stroke();
    }
    line(c, 30, 118, 190, 118, '#55636e', 4);
    if (season === 'Hiver') snowCap(c, [[76, 94], [110, 76], [144, 94], [124, 86], [110, 96], [94, 86]]);
    // lucarnes hautes
    for (let i = 0; i < 3; i++) win(c, 56 + i * 18, 124, 11, 11, i === v);
    win(c, 158, 124, 11, 11, v !== 1);
    // grande porte coulissante sur rail, marquée d'un X
    line(c, 92, 130, 168, 130, '#4a4a52', 3.5);
    circ(c, 104, 130, 3.5, '#6b6b72'); circ(c, 148, 130, 3.5, '#6b6b72');
    rect(c, 96, 134, 60, 44, ['#8a6a45', '#7d5f3c', '#94744e'][v]);
    for (let i = 0; i < 4; i++) line(c, 108 + i * 14, 134, 108 + i * 14, 178, 'rgba(0,0,0,.22)', 2.5);
    line(c, 96, 134, 156, 178, 'rgba(60,40,20,.55)', 4);
    line(c, 156, 134, 96, 178, 'rgba(60,40,20,.55)', 4);
    rect(c, 120, 152, 12, 5, '#3a3a40');
    // quai de chargement + rampe
    rect(c, 88, 176, 84, 8, '#8f8f96');
    poly(c, [[172, 184], [198, 184], [182, 176], [172, 176]], '#7d7d86');
    // caisses, tonneaux, sacs en attente
    for (const [x, y, s] of [[44, 158, 22], [52, 140, 18], [68, 164, 16]]) {
      rect(c, x, y, s, s * 0.85, '#a87c4a');
      line(c, x, y, x + s, y + s * 0.85, '#7a5230', 2.2);
      line(c, x + s, y, x, y + s * 0.85, '#7a5230', 2.2);
    }
    ellipse(c, 186, 162, 10, 14, '#8a6038');
    line(c, 176, 155, 196, 155, '#5a3d22', 3); line(c, 176, 169, 196, 169, '#5a3d22', 3);
    ellipse(c, 30, 172, 11, 8, '#d9c49a'); ellipse(c, 44, 176, 9, 6.5, '#cbb488');
    // enseigne peinte : balance des stocks
    rect(c, 48, 96, 34, 18, '#e6dcc4');
    c.fillStyle = '#5a4230'; c.font = '700 13px serif'; c.textAlign = 'center';
    c.fillText('⚖', 65, 110);
    banner(c, 188, 108, '#c9a227', '▥');
  },
  laboratoire(c, v, season) {
    shadow(c, 68);
    // bâtiment moderne : socle clair, bandeaux vitrés bleutés
    rect(c, 56, 104, 108, 74, ['#eef1f4', '#e4e9ee', '#f2f0e8'][v]);
    rect(c, 56, 104, 34, 74, 'rgba(58,90,138,.10)');
    stoneBase(c, 110, SPRITE_GROUND, 112, 9);
    // verrière en coupole (géodésique suggérée)
    c.fillStyle = 'rgba(127,200,232,.55)';
    c.beginPath(); c.arc(110, 106, 40, Math.PI, 0); c.fill();
    c.strokeStyle = 'rgba(58,90,138,.75)'; c.lineWidth = 2.2;
    c.beginPath(); c.arc(110, 106, 40, Math.PI, 0); c.stroke();
    for (const r of [14, 27]) { c.beginPath(); c.arc(110, 106, r, Math.PI, 0); c.stroke(); }
    for (let i = 0; i <= 4; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      line(c, 110, 106, 110 + Math.cos(a) * 40, 106 + Math.sin(a) * 40, 'rgba(58,90,138,.55)', 1.8);
    }
    circ(c, 110, 92, 9, 'rgba(191,230,247,.8)'); // reflet / plante sous verre
    circ(c, 104, 98, 6, 'rgba(127,176,105,.75)'); circ(c, 117, 99, 5, 'rgba(127,176,105,.6)');
    if (season === 'Hiver') snowCap(c, [[84, 78], [110, 64], [136, 78], [120, 72], [110, 80], [98, 72]]);
    circ(c, 110, 62, 4, '#e9b949');
    // bandeaux de vitres, allumés en damier selon la variante
    for (let floor = 0; floor < 2; floor++) {
      const y = 116 + floor * 26;
      rect(c, 64, y, 92, 17, '#2c4a66');
      for (let i = 0; i < 5; i++) {
        const x = 67 + i * 18.5;
        rect(c, x, y + 2, 15, 13, (floor + i + v) % 3 === 0 ? '#ffd166' : '#7fc8e8');
        rect(c, x, y + 2, 15, 5, 'rgba(255,255,255,.35)');
      }
    }
    // cheminée fine + panache de vapeur propre
    rect(c, 152, 58, 9, 62, '#c9d2da');
    rect(c, 150, 52, 13, 8, '#8f9aa8');
    line(c, 152, 76, 161, 76, 'rgba(0,0,0,.16)', 2); line(c, 152, 94, 161, 94, 'rgba(0,0,0,.16)', 2);
    for (const [x, y, r] of [[157, 42, 7], [166, 32, 9], [178, 24, 11]]) circ(c, x, y, r, 'rgba(240,246,250,.55)');
    // entrée vitrée + auvent
    poly(c, [[92, 156], [128, 156], [134, 164], [86, 164]], '#3a5a8a');
    rect(c, 99, 164, 9, 14, '#7fc8e8'); rect(c, 112, 164, 9, 14, '#a8dcf2');
    // éprouvettes géantes en enseigne + cuve latérale
    for (const [x, col] of [[42, '#bfea3c'], [52, '#c95d7b']]) {
      rect(c, x, 146, 7, 24, 'rgba(220,238,248,.85)');
      rect(c, x + 1, 158, 5, 11, col);
      circ(c, x + 3.5, 154, 1.8, col);
    }
    rect(c, 170, 132, 18, 46, '#b8c4ce');
    c.fillStyle = '#9fb0bc'; c.beginPath(); c.arc(179, 132, 9, Math.PI, 0); c.fill();
    line(c, 164, 142, 170, 142, '#8f9aa8', 5);
    banner(c, 60, 124, '#7fc8e8', '⚗');
  },
  theatre(c, v, season) {
    shadow(c, 72);
    // façade classique : marches, colonnes, fronton
    stoneBase(c, 110, SPRITE_GROUND, 132, 9);
    rect(c, 58, 166, 104, 6, '#cfc4a8'); rect(c, 52, 172, 116, 6, '#bfb298');
    rect(c, 62, 92, 96, 76, ['#e9dfc8', '#e2d4b8', '#efe6d2'][v]);
    // rideau rouge visible entre les colonnes centrales
    rect(c, 88, 104, 44, 64, '#7a1f2b');
    for (let i = 0; i < 6; i++) {
      const x = 90 + i * 7.5;
      line(c, x, 104, x + 2, 168, i % 2 ? '#5f1620' : '#a83242', 4);
    }
    poly(c, [[88, 104], [110, 116], [132, 104], [132, 96], [88, 96]], '#c93a4a'); // lambrequin
    line(c, 88, 104, 132, 104, '#e9b949', 3);
    // colonnes
    for (let i = 0; i < 4; i++) {
      const x = 56 + i * 36;
      rect(c, x, 90, 12, 78, '#f7f2df');
      rect(c, x - 2, 84, 16, 7, '#d8cdb0'); rect(c, x - 2, 166, 16, 7, '#d8cdb0');
      line(c, x + 6, 94, x + 6, 164, 'rgba(150,135,100,.45)', 2);
    }
    // fronton + masques
    poly(c, [[44, 86], [110, 50], [176, 86]], '#d8cdb0');
    poly(c, [[62, 82], [110, 58], [158, 82]], '#c9b98f');
    c.font = '20px serif'; c.textAlign = 'center'; c.fillText('🎭', 110, 80);
    if (season === 'Hiver') snowCap(c, [[84, 64], [110, 50], [136, 64], [118, 58], [110, 66], [100, 58]]);
    // marquee lumineuse : enseigne + rangées d'ampoules
    rect(c, 70, 120, 80, 22, '#3a2a3a');
    c.strokeStyle = '#e9b949'; c.lineWidth = 2.5; c.strokeRect(70, 120, 80, 22);
    c.fillStyle = '#ffd166'; c.font = '700 14px serif';
    c.fillText(['THÉÂTRE', 'SCÈNE', 'SPECTACLE'][v], 110, 136);
    for (let i = 0; i < 9; i++) {
      const x = 74 + i * 9;
      circ(c, x, 117, 2.6, i % 2 ? '#ffd166' : '#fff3c9');
      circ(c, x, 145, 2.6, i % 2 ? '#fff3c9' : '#ffd166');
    }
    // affiches latérales + fenêtres de loges
    for (const [x, col] of [[66, '#c95d7b'], [140, '#4a7fb5']]) {
      rect(c, x, 148, 14, 20, '#f7f2df');
      rect(c, x + 2, 150, 10, 9, col);
      line(c, x + 2, 163, x + 12, 163, '#8a8578', 1.6); line(c, x + 2, 166, x + 10, 166, '#8a8578', 1.6);
    }
    win(c, 70, 98, 10, 13, v !== 0); win(c, 140, 98, 10, 13, v !== 2);
    // tapis rouge sur les marches
    poly(c, [[100, 168], [120, 168], [128, 190], [92, 190]], '#a83242');
    for (const x of [84, 136]) { line(c, x, 168, x, 150, '#6b6b72', 3); circ(c, x, 146, 4.5, '#ffd166'); }
  },
  television(c, v, season) {
    shadow(c, 76);
    // studio : bloc moderne, grande baie vitrée du plateau
    rect(c, 40, 112, 104, 66, ['#d8dee6', '#ccd6e2', '#e2e0d8'][v]);
    rect(c, 40, 112, 104, 10, '#3a5a8a');
    stoneBase(c, 110, SPRITE_GROUND, 150, 9);
    if (season === 'Hiver') rect(c, 40, 106, 104, 7, 'rgba(240,246,250,.92)');
    // baie du plateau : décor, présentateur suggéré, projecteurs
    rect(c, 50, 128, 62, 38, '#22364e');
    rect(c, 50, 128, 62, 38, 'rgba(127,200,232,.18)');
    poly(c, [[50, 166], [112, 166], [102, 148], [60, 148]], '#35506e');
    rect(c, 68, 150, 26, 7, '#e9b949'); // bureau du journal
    circ(c, 81, 143, 5, '#f0c8a0'); rect(c, 76, 148, 10, 6, '#3a5a8a');
    for (const x of [58, 104]) {
      poly(c, [[x - 5, 130], [x + 5, 130], [x + 9, 146], [x - 9, 146]], 'rgba(255,243,201,.30)');
      circ(c, x, 132, 3.5, '#fff3c9');
    }
    c.strokeStyle = '#8f9aa8'; c.lineWidth = 2.5; c.strokeRect(50, 128, 62, 38);
    // enseigne EN DIRECT + nom de la chaîne selon variante
    rect(c, 118, 126, 24, 15, '#c93a3a');
    c.fillStyle = '#f2efe3'; c.font = '800 8.5px sans-serif'; c.textAlign = 'center';
    c.fillText('EN DIRECT', 130, 136.5);
    c.fillStyle = '#f2efe3'; c.font = '700 12px serif';
    c.fillText(['GENÈSE TV', 'TV RIVIÈRE', 'CANAL CITÉ'][v], 92, 120);
    // fenêtres des régies
    win(c, 119, 147, 11, 13, v !== 1);
    door(c, 130, SPRITE_GROUND, 15, 24, '#3a5a8a');
    // tour émettrice en treillis derrière le studio
    const tx = 172;
    line(c, tx - 16, SPRITE_GROUND, tx, 44, '#6b727c', 4);
    line(c, tx + 16, SPRITE_GROUND, tx, 44, '#6b727c', 4);
    for (let i = 0; i < 6; i++) {
      const y1 = 168 - i * 21, w1 = 15 - i * 2.4, y2 = y1 - 21, w2 = w1 - 2.4;
      line(c, tx - w1, y1, tx + w1, y1, '#8f959e', 2.5);
      line(c, tx - w1, y1, tx + w2, y2, '#8f959e', 2);
      line(c, tx + w1, y1, tx - w2, y2, '#8f959e', 2);
    }
    line(c, tx, 44, tx, 18, '#6b727c', 3.5);
    for (const [y, r] of [[16, 4.5], [44, 3.5], [86, 3], [128, 3]]) {
      circ(c, tx, y, r, '#ff8a70'); circ(c, tx, y, r * 2.1, 'rgba(255,138,112,.20)');
    }
    // ondes émises
    c.strokeStyle = 'rgba(127,200,232,.8)'; c.lineWidth = 2.5; c.lineCap = 'round';
    for (const r of [12, 20, 28]) {
      c.beginPath(); c.arc(tx, 16, r, -0.7, 0.7); c.stroke();
      c.beginPath(); c.arc(tx, 16, r, Math.PI - 0.7, Math.PI + 0.7); c.stroke();
    }
    // antenne parabolique sur le toit, pointée vers le ciel
    line(c, 62, 112, 62, 96, '#6b727c', 4);
    c.fillStyle = '#eef1f4';
    c.beginPath(); c.ellipse(66, 90, 17, 10, -0.6, 0, 7); c.fill();
    c.strokeStyle = '#8f9aa8'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(66, 90, 17, 10, -0.6, 0, 7); c.stroke();
    line(c, 66, 90, 80, 80, '#6b727c', 2.5); circ(c, 81, 79, 3, '#c93a3a');
    // câble de la tour au studio
    c.strokeStyle = 'rgba(58,58,64,.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(tx - 8, 150); c.quadraticCurveTo(152, 162, 144, 140); c.stroke();
  },

  tour_ciel(c, v, season) {
    shadow(c, 58);
    poly(c, [[78,178],[88,34],[126,22],[140,178]], ['#d8e2e8','#c9d8e2','#e2dcc8'][v]);
    poly(c, [[126,22],[140,178],[154,178],[142,42]], 'rgba(70,90,110,.55)');
    for (let r=0;r<9;r++) for (let col=0;col<3;col++)
      rect(c, 91+col*14, 48+r*14, 8, 8, (r+col+v)%3 ? '#ffd166' : '#7fc8e8');
    line(c, 112, 22, 112, 6, '#8f959e', 3); circ(c,112,5,4,'#ff8a70');
    ellipse(c,110,181,52,8,'rgba(90,120,90,.55)');
    door(c,110,SPRITE_GROUND,18,30,'#33424f');
    if (season==='Hiver') snowCap(c,[[88,34],[126,22],[132,34],[104,38]]);
  },
  dome_climatique(c, v, season) {
    shadow(c, 88);
    ellipse(c,110,182,94,14,'#6d8a5a');
    c.fillStyle='rgba(127,200,232,.34)'; c.beginPath(); c.arc(110,178,86,Math.PI,0); c.closePath(); c.fill();
    c.strokeStyle='rgba(220,245,255,.9)'; c.lineWidth=3; c.beginPath(); c.arc(110,178,86,Math.PI,0); c.stroke();
    for (const r of [58,34]) { c.strokeStyle='rgba(220,245,255,.45)'; c.lineWidth=2; c.beginPath(); c.arc(110,178,r,Math.PI,0); c.stroke(); }
    for (const x of [58,84,110,136,162]) line(c,110,92,x,178,'rgba(220,245,255,.4)',2);
    rect(c,82,132,56,46,'#e6dcc4'); poly(c,[[76,132],[110,108],[144,132]],'#4a7a4f');
    win(c,92,144,10,12); win(c,120,144,10,12); door(c,110,SPRITE_GROUND,16,28);
    for (const x of [52,168]) { circ(c,x,150,16,'#4a7a4f'); rect(c,x-3,158,6,20,'#6b4a2c'); }
    circ(c,110,88,6,'#e9b949');
  },
  cite_souterraine(c, v, season) {
    shadow(c, 82);
    poly(c,[[28,178],[58,82],[96,54],[140,66],[182,178]],['#8a7a68','#7d6c5c','#96846e'][v]);
    poly(c,[[96,54],[140,66],[182,178],[126,178]],'rgba(0,0,0,.18)');
    c.fillStyle='#2c2620'; c.beginPath(); c.arc(110,178,42,Math.PI,0); c.closePath(); c.fill();
    c.strokeStyle='#e9b949'; c.lineWidth=4; c.beginPath(); c.arc(110,178,42,Math.PI,0); c.stroke();
    for (const [x,y] of [[66,112],[82,92],[140,96],[156,124],[58,142],[164,152]]) { circ(c,x,y,7,'#ffd166'); circ(c,x,y,3,'#fff3b0'); }
    line(c,58,82,96,54,'rgba(255,255,255,.25)',3);
    rect(c,104,142,12,36,'#171310');
    for (let i=0;i<5;i++) circ(c,42+i*8,174-(i%2)*5,5,'#6e6258');
    if (season==='Hiver') snowCap(c,[[72,72],[96,54],[124,62],[104,76]]);
  },
  ville_flottante(c, v, season) {
    shadow(c, 90);
    ellipse(c,110,188,98,13,'rgba(70,140,180,.75)');
    for (let i=0;i<4;i++) { c.strokeStyle='rgba(220,245,255,.65)'; c.lineWidth=2; c.beginPath(); c.ellipse(110,188,72-i*13,8-i,0,0.2,Math.PI-0.2); c.stroke(); }
    poly(c,[[34,168],[186,168],[168,186],[52,186]],'#6b4a2c');
    rect(c,46,158,128,12,'#8a6238');
    for (const [x,w,h,col] of [[58,34,52,'#e6dcc4'],[96,42,72,'#d8e2e8'],[142,32,46,'#e0d0ae']]) {
      rect(c,x,158-h,w,h,col); poly(c,[[x-4,158-h],[x+w/2,138-h],[x+w+4,158-h]],'#3a6b7a');
      for(let r=0;r<Math.floor(h/18);r++) win(c,x+7,146-h+r*17,8,10,(r+v)%2===0);
    }
    line(c,117,66,117,38,'#5a4230',3); poly(c,[[117,38],[142,48],[117,58]],'#bfea3c');
    circ(c,52,150,12,'#4a7a4f'); circ(c,170,150,12,'#4a7a4f');
  },
  spatioport(c, v, season) {
    shadow(c, 90);
    // aire de lancement
    ellipse(c, 110, 182, 92, 16, '#5a6068');
    ellipse(c, 110, 180, 76, 12, '#6b727c');
    c.strokeStyle = '#e9b949'; c.lineWidth = 3; c.setLineDash([10, 8]);
    c.beginPath(); c.ellipse(110, 180, 58, 9, 0, 0, 7); c.stroke(); c.setLineDash([]);
    // tour de service
    rect(c, 158, 74, 12, 104, '#8f959e');
    for (let i = 0; i < 5; i++) line(c, 158, 92 + i * 18, 170, 104 + i * 18, '#6b727c', 3);
    rect(c, 128, 88, 34, 7, '#8f959e');
    circ(c, 164, 68, 5, '#ff8a70');
    // fusée
    c.fillStyle = '#eef1f4';
    c.beginPath(); c.moveTo(110, 18); c.quadraticCurveTo(130, 52, 128, 108);
    c.lineTo(128, 158); c.lineTo(92, 158); c.lineTo(92, 108);
    c.quadraticCurveTo(90, 52, 110, 18); c.fill();
    poly(c, [[110, 18], [122, 44], [98, 44]], '#c93a3a');
    circ(c, 110, 72, 11, '#7fc8e8'); c.strokeStyle = '#8f959e'; c.lineWidth = 3;
    c.beginPath(); c.arc(110, 72, 11, 0, 7); c.stroke();
    rect(c, 92, 104, 36, 9, '#c93a3a');
    poly(c, [[92, 128], [72, 164], [92, 164]], '#c93a3a');
    poly(c, [[128, 128], [148, 164], [128, 164]], '#a83232');
    poly(c, [[100, 158], [120, 158], [116, 172], [104, 172]], '#5a6068');
    c.fillStyle = '#3a5a8a'; c.font = '700 13px sans-serif'; c.textAlign = 'center';
    c.fillText('GENÈSE', 110, 96);
    banner(c, 40, 150, '#3a5a8a', '✦');
    for (const x of [34, 186]) { circ(c, x, 176, 4, '#ffd166'); }
  },
};

export function drawBuildingSprite(c, type, variant = 0, season = 'Printemps') {
  c.clearRect(0, 0, SPRITE_W, SPRITE_H);
  (BUILDING_DRAW[type] || BUILDING_DRAW.hutte)(c, variant % 3, season);
}
export const BUILDING_TYPES = Object.keys(BUILDING_DRAW);

// ---------- merveilles : monuments uniques, plus grands que tout ----------
const WONDER_DRAW = {
  phare(c, season) {
    shadow(c, 54);
    ellipse(c, 110, 184, 66, 12, '#7fc8e8');
    poly(c, [[86, 178], [96, 62], [124, 62], [134, 178]], '#f0ede2');
    for (let i = 0; i < 4; i++) {
      const y = 84 + i * 26, w = 26 + i * 3;
      poly(c, [[110 - w / 2 - 2, y], [110 + w / 2 + 2, y], [110 + w / 2 + 5, y + 15], [110 - w / 2 - 5, y + 15]], '#c93a3a');
    }
    rect(c, 92, 44, 36, 20, '#3a3a40');
    circ(c, 110, 54, 9, '#ffd166');
    poly(c, [[88, 44], [110, 24], [132, 44]], '#c93a3a');
    door(c, 110, SPRITE_GROUND, 16, 28);
    poly(c, [[44, 186], [66, 168], [86, 186]], '#8a8a92');
    poly(c, [[136, 186], [156, 170], [176, 186]], '#7d7d86');
  },
  bibliotheque(c, season) {
    shadow(c, 82);
    stoneBase(c, 110, SPRITE_GROUND, 150, 10);
    rect(c, 44, 96, 132, 74, '#e9e2ce');
    for (let i = 0; i < 6; i++) {
      const x = 52 + i * 22;
      rect(c, x, 92, 10, 78, '#f7f2df');
      rect(c, x - 2, 86, 14, 7, '#d8cdb0'); rect(c, x - 2, 168, 14, 7, '#d8cdb0');
    }
    poly(c, [[34, 88], [110, 48], [186, 88]], '#c9b98f');
    poly(c, [[56, 84], [110, 58], [164, 84]], '#b8a87e');
    c.fillStyle = '#4a7fb5'; c.beginPath(); c.arc(110, 50, 22, Math.PI, 0); c.fill();
    circ(c, 110, 24, 5, '#e9b949');
    door(c, 110, 170, 22, 40, '#5a4230');
    banner(c, 40, 124, '#3a5a8a', '📚'); banner(c, 180, 124, '#3a5a8a', '✎');
    if (season === 'Hiver') snowCap(c, [[84, 64], [110, 48], [136, 64], [118, 58], [110, 66], [100, 58]]);
  },
  cathedrale(c, season) {
    shadow(c, 76);
    rect(c, 70, 96, 80, 82, '#d8d2c2');
    for (const x of [58, 142]) {
      rect(c, x, 76, 22, 102, '#cfc8b4');
      poly(c, [[x - 4, 78], [x + 11, 26], [x + 26, 78]], '#5a6b7a');
      line(c, x + 11, 26, x + 11, 14, '#e9b949', 3);
      line(c, x + 6, 19, x + 16, 19, '#e9b949', 3);
      win(c, x + 6, 92, 10, 20, true); win(c, x + 6, 126, 10, 20, false);
    }
    poly(c, [[66, 98], [110, 62], [154, 98]], '#6b7a8a');
    // rosace
    circ(c, 110, 108, 17, '#7a4a8a');
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      circ(c, 110 + Math.cos(a) * 10, 108 + Math.sin(a) * 10, 5, ['#c95d7b', '#7fc8e8', '#e9b949', '#bfea3c'][i % 4]);
    }
    circ(c, 110, 108, 5, '#ffd166');
    door(c, 110, SPRITE_GROUND, 24, 42, '#4a3620');
    for (const x of [84, 128]) win(c, x, 138, 11, 24, true);
    if (season === 'Hiver') snowCap(c, [[88, 76], [110, 62], [132, 76], [118, 70], [110, 78], [100, 70]]);
  },
  palais(c, season) {
    shadow(c, 88);
    rect(c, 34, 116, 152, 62, '#e9dfc8');
    rect(c, 78, 92, 64, 86, '#f0e6ce');
    for (let i = 0; i < 6; i++) win(c, 46 + i * 24, 128, 12, 18, i % 2 === 0);
    for (let i = 0; i < 3; i++) win(c, 88 + i * 20, 104, 11, 16, true);
    poly(c, [[28, 118], [192, 118], [182, 104], [38, 104]], '#8a5a33');
    c.fillStyle = '#b5522f'; c.beginPath(); c.arc(110, 94, 30, Math.PI, 0); c.fill();
    line(c, 110, 64, 110, 40, '#e9b949', 3);
    banner(c, 110, 52, '#c93a3a', '♜');
    door(c, 110, SPRITE_GROUND, 24, 40, '#5a4230');
    stoneBase(c, 110, SPRITE_GROUND, 160, 9);
    for (const x of [48, 172]) { circ(c, x, 150, 13, '#4a7a4f'); rect(c, x - 3, 158, 6, 18, '#6b4a3a'); }
  },
  observatoire(c, season) {
    shadow(c, 66);
    rect(c, 72, 104, 76, 74, '#d8d2c2');
    for (let r = 0; r < 4; r++) line(c, 72, 120 + r * 15, 148, 120 + r * 15, 'rgba(120,110,90,.4)', 2);
    c.fillStyle = '#8f9aa8'; c.beginPath(); c.arc(110, 106, 42, Math.PI, 0); c.fill();
    poly(c, [[104, 64], [122, 70], [116, 106], [102, 106]], '#2c3e50'); // fente du dôme
    line(c, 112, 92, 146, 48, '#c9a227', 9);
    line(c, 146, 48, 154, 40, '#e9b949', 12);
    circ(c, 110, 106, 42, 'rgba(0,0,0,0)');
    win(c, 84, 126, 12, 16, true); win(c, 124, 126, 12, 16, false);
    door(c, 110, SPRITE_GROUND, 18, 32, '#3a4a5a');
    for (const [x, y] of [[44, 52], [66, 34], [168, 40], [186, 70], [34, 88]]) {
      circ(c, x, y, 2.6, '#fff3c9');
      line(c, x - 6, y, x + 6, y, 'rgba(255,243,201,.7)', 1.6);
      line(c, x, y - 6, x, y + 6, 'rgba(255,243,201,.7)', 1.6);
    }
  },
  arche(c, season) {
    shadow(c, 84);
    ellipse(c, 110, 184, 88, 13, '#4a5568');
    // arche monumentale + anneau
    c.strokeStyle = '#cfd8e3'; c.lineWidth = 17;
    c.beginPath(); c.arc(110, 150, 66, Math.PI, 0); c.stroke();
    c.strokeStyle = '#8f9aa8'; c.lineWidth = 5;
    c.beginPath(); c.arc(110, 150, 66, Math.PI, 0); c.stroke();
    rect(c, 34, 146, 20, 34, '#a8b4c2'); rect(c, 166, 146, 20, 34, '#a8b4c2');
    c.strokeStyle = '#e9b949'; c.lineWidth = 6;
    c.beginPath(); c.arc(110, 96, 30, 0, 7); c.stroke();
    circ(c, 110, 96, 17, 'rgba(127,200,232,.35)');
    circ(c, 110, 96, 7, '#bfe6f7');
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      circ(c, 110 + Math.cos(a) * 30, 96 + Math.sin(a) * 30, 3, '#ffd166');
    }
    for (const [x, y] of [[36, 44], [64, 26], [158, 30], [188, 58], [180, 100]]) circ(c, x, y, 2.6, '#fff3c9');
    banner(c, 44, 140, '#3a5a8a', '✦'); banner(c, 176, 140, '#3a5a8a', '✦');
  },
};
export function drawWonderSprite(c, id, season = 'Printemps') {
  c.clearRect(0, 0, SPRITE_W, SPRITE_H);
  (WONDER_DRAW[id] || WONDER_DRAW.phare)(c, season);
}
export const WONDER_IDS = Object.keys(WONDER_DRAW);

// ---------- décor : arbres, rochers, buissons ----------
export function drawTreeShape(c, x, y, s, kind, season) {
  const leaf = season === 'Hiver' ? '#5a7268' : season === 'Automne' ? '#c47a2c' : kind === 'pin' ? '#2c5a34' : '#35703c';
  const leafLight = season === 'Hiver' ? '#7a9288' : season === 'Automne' ? '#d99a3c' : '#47884a';
  ellipse(c, x, y + 3 * s, 13 * s, 3.5 * s, 'rgba(0,0,0,.25)');
  if (kind === 'pin') {
    rect(c, x - 2.5 * s, y - 12 * s, 5 * s, 13 * s, '#5a3d22');
    for (let i = 0; i < 3; i++) {
      const w = (30 - i * 7) * s, yy = y - 10 * s - i * 15 * s;
      poly(c, [[x - w / 2, yy], [x, yy - 24 * s], [x + w / 2, yy]], i % 2 ? leafLight : leaf);
    }
    if (season === 'Hiver') poly(c, [[x - 7 * s, y - 52 * s], [x, y - 64 * s], [x + 7 * s, y - 52 * s]], 'rgba(240,246,250,.9)');
  } else if (kind === 'saule') {
    rect(c, x - 3 * s, y - 22 * s, 6 * s, 23 * s, '#6b4a3a');
    c.strokeStyle = season === 'Automne' ? '#b8a03c' : '#6a9a4a'; c.lineWidth = 3 * s; c.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      c.beginPath(); c.moveTo(x + i * 3 * s, y - 34 * s);
      c.quadraticCurveTo(x + i * 8 * s, y - 18 * s, x + i * 9 * s, y - 4 * s); c.stroke();
    }
    circ(c, x, y - 36 * s, 15 * s, leaf);
    circ(c, x - 8 * s, y - 30 * s, 10 * s, leafLight);
  } else {
    rect(c, x - 3 * s, y - 18 * s, 6 * s, 19 * s, '#5a3d22');
    line(c, x, y - 16 * s, x - 10 * s, y - 28 * s, '#5a3d22', 3.5 * s);
    line(c, x, y - 16 * s, x + 10 * s, y - 30 * s, '#5a3d22', 3.5 * s);
    circ(c, x, y - 38 * s, 17 * s, leaf);
    circ(c, x - 13 * s, y - 28 * s, 12 * s, leaf);
    circ(c, x + 13 * s, y - 29 * s, 12 * s, leafLight);
    circ(c, x - 5 * s, y - 45 * s, 9 * s, leafLight);
    if (season === 'Printemps') for (let i = 0; i < 5; i++) circ(c, x - 12 * s + i * 6 * s, y - 34 * s + (i % 2) * 7 * s, 2.2 * s, '#f2c9d8');
    if (season === 'Hiver') circ(c, x - 4 * s, y - 48 * s, 8 * s, 'rgba(240,246,250,.85)');
  }
}
export function drawRockShape(c, x, y, s, season) {
  ellipse(c, x, y + 2 * s, 14 * s, 3.5 * s, 'rgba(0,0,0,.25)');
  poly(c, [[x - 14 * s, y], [x - 8 * s, y - 13 * s], [x + 2 * s, y - 18 * s], [x + 13 * s, y - 9 * s], [x + 15 * s, y]], '#8a8a92');
  poly(c, [[x - 8 * s, y - 13 * s], [x + 2 * s, y - 18 * s], [x + 5 * s, y - 6 * s], [x - 3 * s, y - 4 * s]], '#a4a4ac');
  if (season === 'Hiver') poly(c, [[x - 6 * s, y - 15 * s], [x + 2 * s, y - 19 * s], [x + 8 * s, y - 13 * s]], 'rgba(240,246,250,.9)');
}
export function drawBushShape(c, x, y, s, season) {
  const leaf = season === 'Hiver' ? '#6a8278' : season === 'Automne' ? '#b87a34' : '#3f7a42';
  circ(c, x, y - 6 * s, 9 * s, leaf);
  circ(c, x - 8 * s, y - 3 * s, 6.5 * s, leaf);
  circ(c, x + 8 * s, y - 3 * s, 6.5 * s, leaf);
  if (season === 'Printemps' || season === 'Été') {
    circ(c, x - 4 * s, y - 9 * s, 2 * s, '#e9b949');
    circ(c, x + 5 * s, y - 6 * s, 2 * s, '#c95d7b');
  }
}

// ---------- habitants : petits personnages lisibles, métier visible ----------
const JOB_COAT = {
  agriculteur: '#7a9a3a', bucheron: '#5a7a3a', tailleur: '#8a8a92', pretre: '#e8ddff',
  enseignant: '#4a7fb5', soignant: '#f0ede2', marchand: '#d97b29', artisan: '#a86a3a',
  garde: '#4a4a55', magasinier: '#c9a227', ingenieur: '#7fc8e8', savant: '#3a5a8a',
  ouvrier: '#6b6b72', cueilleur: '#a89a6a', enfant: '#e9b949', retraite: '#9a8a7a', sans: '#8a8578',
};
const SKIN = ['#f0c8a0', '#d9a877', '#b87f52', '#8a5a3a'];
const HAIR = ['#3a2a1a', '#6b4a2c', '#a87c4a', '#222222', '#c9c2b8'];
export function drawAgent(c, x, y, s, a, t, night = 0) {
  const child = a.age < 14;
  const h = (child ? 13 : 19) * s;
  const bob = Math.abs(Math.sin(t / 160 + a.id * 1.7)) * 1.6 * s;
  ellipse(c, x, y + 2 * s, 5.5 * s, 1.8 * s, 'rgba(0,0,0,.32)');
  const coat = a.sick > 0 ? '#9db38a' : (JOB_COAT[a.job] || '#8a8578');
  // jambes en marche
  const step = Math.sin(t / 130 + a.id * 2.3) * 3 * s;
  line(c, x, y - h * 0.38 - bob, x - step, y, '#4a4038', 2.6 * s);
  line(c, x, y - h * 0.38 - bob, x + step, y, '#4a4038', 2.6 * s);
  // manteau / robe
  poly(c, [[x - 5 * s, y - h * 0.34 - bob], [x - 3.6 * s, y - h * 0.78 - bob],
           [x + 3.6 * s, y - h * 0.78 - bob], [x + 5 * s, y - h * 0.34 - bob]], coat);
  line(c, x - 3.6 * s, y - h * 0.72 - bob, x - 6.5 * s, y - h * 0.42 - bob + step * 0.4, coat, 2.6 * s);
  line(c, x + 3.6 * s, y - h * 0.72 - bob, x + 6.5 * s, y - h * 0.42 - bob - step * 0.4, coat, 2.6 * s);
  // tête, cheveux, couvre-chef selon métier
  const hy = y - h * 0.9 - bob;
  circ(c, x, hy, 4.4 * s, SKIN[a.id % SKIN.length]);
  c.fillStyle = HAIR[a.id % HAIR.length];
  c.beginPath(); c.arc(x, hy - 1 * s, 4.4 * s, Math.PI, 0); c.fill();
  if (a.sex === 'f') rect(c, x - 4.6 * s, hy - 1 * s, 2.4 * s, 6 * s, HAIR[a.id % HAIR.length]);
  if (a.job === 'agriculteur' || a.job === 'cueilleur') ellipse(c, x, hy - 3.4 * s, 6.5 * s, 1.8 * s, '#d9b84a');
  else if (a.job === 'garde') { c.fillStyle = '#9aa0a8'; c.beginPath(); c.arc(x, hy - 1.4 * s, 4.8 * s, Math.PI, 0); c.fill(); }
  else if (a.job === 'pretre') circ(c, x, hy - 7 * s, 2.2 * s, '#e9b949');
  else if (a.job === 'soignant') rect(c, x - 1.2 * s, hy - 6.4 * s, 2.4 * s, 4.4 * s, '#c93a3a');
  if (a.faith && night > 0.25) circ(c, x, hy - 8 * s, 1.8 * s, 'rgba(255,209,102,.9)');
}
