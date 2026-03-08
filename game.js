// ═══════════════════════════════════════════════════════════
//  LADDER UP GAME  —  game.js
// ═══════════════════════════════════════════════════════════

'use strict';

// ── Constants ──────────────────────────────────────────────

const SPACE_SIZE   = 38;   // canvas px diameter of each space circle
const SPACE_GAP    = 62;   // canvas px between space centres (horizontal)
const ROW_GAP      = 100;  // canvas px between row centres (vertical)
const CANVAS_W     = 820;
const CANVAS_H     = 420;
const CHAR_SPEED   = [4, 6, 9, 14]; // px per frame at movementSpeed 0-3

const SPACE_COLORS = {
  normal:        '#4b5563',
  ladder_bottom: '#f59e0b',
  ladder_top:    '#fbbf24',
  race:          '#ec4899',
  shop:          '#6366f1',
  obstacle:      '#ef4444',
  finish:        '#22c55e',
};

const SPACE_ICONS = {
  normal:        '\u00b7',
  ladder_bottom: '\ud83e\udeb5',
  ladder_top:    '\u2b06',
  race:          '\ud83c\udfc1',
  shop:          '\ud83d\uded2',
  obstacle:      '\u26d4',
  finish:        '\ud83c\udfc6',
};

// ── World Templates ────────────────────────────────────────

const WORLDS = [
  {
    id: 0, name: 'World 1', subtitle: 'Easy',
    unlockCost: 0, pathLength: 28, rowLength: 7, rows: 4,
    ladderCount: 2, raceCount: 2, shopCount: 2, obstacleCount: 2,
    raceWinReward: 20, shopPriceMultiplier: 1.0,
    bgTop: '#0f4c75', bgBottom: '#1b6ca8',
    accentColor: '#4ade80', icon: '\ud83c\udf3f',
  },
  {
    id: 1, name: 'World 2', subtitle: 'Pro',
    unlockCost: 60, pathLength: 42, rowLength: 9, rows: 5,
    ladderCount: 4, raceCount: 3, shopCount: 3, obstacleCount: 4,
    raceWinReward: 30, shopPriceMultiplier: 1.5,
    bgTop: '#7c2d12', bgBottom: '#b45309',
    accentColor: '#fb923c', icon: '\ud83d\udd25',
  },
  {
    id: 2, name: 'World 3', subtitle: 'New',
    unlockCost: 150, pathLength: 56, rowLength: 10, rows: 6,
    ladderCount: 5, raceCount: 4, shopCount: 4, obstacleCount: 7,
    raceWinReward: 40, shopPriceMultiplier: 2.0,
    bgTop: '#3b0764', bgBottom: '#6d28d9',
    accentColor: '#c084fc', icon: '\u2728',
  },
  {
    id: 3, name: 'World 4', subtitle: 'Hacker',
    unlockCost: 300, pathLength: 72, rowLength: 12, rows: 7,
    ladderCount: 8, raceCount: 5, shopCount: 5, obstacleCount: 12,
    raceWinReward: 60, shopPriceMultiplier: 3.0,
    bgTop: '#000000', bgBottom: '#052e16',
    accentColor: '#00ff88', icon: '\ud83d\udcbb',
  },
];

// ── Shop Items ─────────────────────────────────────────────

const SHOP_ITEMS = [
  { id:'boost_straight', label:'Straight Boost', icon:'\u27a1\ufe0f',  type:'consumable', key:'straight', baseCost:10, desc:'Skip next obstacle or forced turn' },
  { id:'boost_left',     label:'Left Piece',     icon:'\u21a9\ufe0f',  type:'consumable', key:'left',     baseCost:10, desc:'Gain a left-path piece to hold' },
  { id:'boost_right',    label:'Right Piece',    icon:'\u21aa\ufe0f',  type:'consumable', key:'right',    baseCost:10, desc:'Gain a right-path piece to hold' },
  { id:'upg_speed',  label:'Speed Upgrade',  icon:'\u26a1', type:'upgrade', key:'movementSpeed', maxLevel:3, baseCost:30, costPerLevel:20, desc:'Faster movement animation' },
  { id:'upg_race',   label:'Race Advantage', icon:'\ud83c\udfb2', type:'upgrade', key:'raceWinChance', maxLevel:3, baseCost:40, costPerLevel:30, desc:'Higher race win probability' },
  { id:'upg_ladder', label:'Ladder Boost',   icon:'\ud83d\ude80', type:'upgrade', key:'ladderBoost',   maxLevel:2, baseCost:50, costPerLevel:50, desc:'Skip steps when climbing' },
];

// ── Game State ─────────────────────────────────────────────

const GS = {
  money: 30,
  currentWorld: 0,
  worldsUnlocked: [true, false, false, false],
  worldsComplete: [false, false, false, false],
  gameComplete: false,

  run: {
    worldIndex: 0,
    spaces: [],
    playerPosition: 0,
    isMoving: false,
    skipNextTurn: false,
    charX: 0,
    charY: 0,
    targetX: 0,
    targetY: 0,
    climbingLadder: false,
    climbProgress: 0,
    climbFrom: null,
    climbTo: null,
    scrollOffset: 0,
  },

  inventory: { straight: 0, left: 0, right: 0 },

  upgrades: { movementSpeed: 0, raceWinChance: 0, ladderBoost: 0 },

  race: { active: false, result: null, startTime: null, reward: 0 },

  ui: { shopOpen: false, raceOpen: false, worldSelectOpen: false },
};

// ── World Generation ───────────────────────────────────────

function generateWorld(wIdx) {
  const tmpl = WORLDS[wIdx];
  const n = tmpl.pathLength;

  const positions = computePositions(tmpl);

  const spaces = [];
  for (let i = 0; i < n; i++) {
    spaces.push({
      id: i,
      type: 'normal',
      x: positions[i].x,
      y: positions[i].y,
      row: positions[i].row,
      ladderTopId: null,
      ladderBottomId: null,
    });
  }

  spaces[n - 1].type = 'finish';

  const pool = shuffleIndices(2, n - 4);

  placeSome(pool, spaces, 'shop', tmpl.shopCount);
  placeSome(pool, spaces, 'race', tmpl.raceCount, 3);
  placeSome(pool, spaces, 'obstacle', tmpl.obstacleCount, 2);

  // Ladders
  let ladderPlaced = 0;
  let attempts = 0;
  while (ladderPlaced < tmpl.ladderCount && attempts < 300) {
    attempts++;
    const bi = Math.floor(Math.random() * (n - 12)) + 2;
    if (spaces[bi].type !== 'normal') continue;
    const offset = 5 + Math.floor(Math.random() * 6);
    const ti = bi + offset;
    if (ti >= n - 2) continue;
    if (spaces[ti].type !== 'normal') continue;
    if (positions[bi].row === positions[ti].row) continue;

    spaces[bi].type = 'ladder_bottom';
    spaces[bi].ladderTopId = ti;
    spaces[ti].type = 'ladder_top';
    spaces[ti].ladderBottomId = bi;
    ladderPlaced++;
  }

  return spaces;
}

function computePositions(tmpl) {
  const { rowLength } = tmpl;
  const startX = 60;
  const startY = CANVAS_H - 60;

  const positions = [];
  let row = 0;
  let col = 0;
  let dirRight = true;

  for (let i = 0; i < tmpl.pathLength; i++) {
    const x = dirRight
      ? startX + col * SPACE_GAP
      : startX + (rowLength - 1 - col) * SPACE_GAP;
    const y = startY - row * ROW_GAP;
    positions.push({ x, y, row });
    col++;
    if (col >= rowLength) {
      col = 0;
      row++;
      dirRight = !dirRight;
    }
  }
  return positions;
}

function shuffleIndices(from, to) {
  const arr = [];
  for (let i = from; i <= to; i++) arr.push(i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function placeSome(pool, spaces, type, count, minGap) {
  minGap = minGap || 1;
  let placed = 0;
  for (let pi = 0; pi < pool.length && placed < count; pi++) {
    const idx = pool[pi];
    if (spaces[idx].type !== 'normal') continue;
    if (minGap > 1) {
      let tooClose = false;
      for (let j = Math.max(0, idx - minGap); j <= Math.min(spaces.length - 1, idx + minGap); j++) {
        if (j !== idx && spaces[j].type === type) { tooClose = true; break; }
      }
      if (tooClose) continue;
    }
    spaces[idx].type = type;
    pool.splice(pi, 1);
    pi--;
    placed++;
  }
}

// ── State helpers ──────────────────────────────────────────

function startWorld(wIdx) {
  GS.run.worldIndex = wIdx;
  GS.currentWorld = wIdx;
  GS.run.spaces = generateWorld(wIdx);
  GS.run.playerPosition = 0;
  GS.run.isMoving = false;
  GS.run.skipNextTurn = false;
  GS.run.climbingLadder = false;
  GS.run.scrollOffset = 0;

  const sp = GS.run.spaces[0];
  GS.run.charX = sp.x;
  GS.run.charY = sp.y;
  GS.run.targetX = sp.x;
  GS.run.targetY = sp.y;

  updateHUD();
  closeAllModals();
  requestAnimationFrame(render);
}

function saveState() {
  try {
    localStorage.setItem('ladderUpGame', JSON.stringify({
      money:          GS.money,
      worldsUnlocked: GS.worldsUnlocked,
      worldsComplete: GS.worldsComplete,
      gameComplete:   GS.gameComplete,
      upgrades:       GS.upgrades,
      inventory:      GS.inventory,
      currentWorld:   GS.currentWorld,
    }));
  } catch(e) { /* storage unavailable */ }
}

function loadState() {
  try {
    const raw = localStorage.getItem('ladderUpGame');
    if (!raw) return;
    const s = JSON.parse(raw);
    if (s.money          !== undefined) GS.money          = s.money;
    if (s.worldsUnlocked !== undefined) GS.worldsUnlocked = s.worldsUnlocked;
    if (s.worldsComplete !== undefined) GS.worldsComplete = s.worldsComplete;
    if (s.gameComplete   !== undefined) GS.gameComplete   = s.gameComplete;
    if (s.upgrades       !== undefined) GS.upgrades       = s.upgrades;
    if (s.inventory      !== undefined) GS.inventory      = s.inventory;
    if (s.currentWorld   !== undefined) GS.currentWorld   = s.currentWorld;
  } catch(e) { /* corrupted storage */ }
}

// ── Canvas Setup ───────────────────────────────────────────

const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');
canvas.width  = CANVAS_W;
canvas.height = CANVAS_H;

// ── Render Loop ────────────────────────────────────────────

let lastTimestamp = 0;
let rafId = null;

function render(timestamp) {
  if (!GS.run.spaces.length) return;

  const dt = Math.min(timestamp - lastTimestamp, 50);
  lastTimestamp = timestamp;

  if (GS.run.isMoving && !GS.run.climbingLadder && !GS.race.active && !GS.ui.shopOpen) {
    stepMovement(dt);
  }
  if (GS.run.climbingLadder) {
    stepClimb(dt);
  }

  const wData = WORLDS[GS.run.worldIndex];
  drawBackground(wData);
  drawPath();
  drawLadders();
  drawSpaces();
  drawCharacter();

  rafId = requestAnimationFrame(render);
}

function drawBackground(wData) {
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, wData.bgTop);
  grad.addColorStop(1, wData.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  const dotOff = GS.run.scrollOffset % 40;
  for (let x = 20 - dotOff; x < CANVAS_W + 40; x += 40) {
    for (let y = 20; y < CANVAS_H; y += 40) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPath() {
  const spaces = GS.run.spaces;
  const off = GS.run.scrollOffset;

  ctx.lineWidth = 6;
  ctx.lineCap = 'round';

  for (let i = 0; i < spaces.length - 1; i++) {
    const a = spaces[i];
    const b = spaces[i + 1];

    const ax = a.x - off, ay = a.y;
    const bx = b.x - off, by = b.y;

    ctx.strokeStyle = i < GS.run.playerPosition
      ? 'rgba(255,255,255,0.38)'
      : 'rgba(255,255,255,0.12)';

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
}

function drawLadders() {
  const spaces = GS.run.spaces;
  const off = GS.run.scrollOffset;

  for (const sp of spaces) {
    if (sp.type !== 'ladder_bottom') continue;
    const top = spaces[sp.ladderTopId];

    const x1 = sp.x  - off, y1 = sp.y;
    const x2 = top.x - off, y2 = top.y;

    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) continue;
    const nx = (-dy / len) * 7, ny = (dx / len) * 7;

    ctx.setLineDash([]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f59e0b';

    ctx.beginPath();
    ctx.moveTo(x1 + nx, y1 + ny);
    ctx.lineTo(x2 + nx, y2 + ny);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1 - nx, y1 - ny);
    ctx.lineTo(x2 - nx, y2 - ny);
    ctx.stroke();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    const rungs = 5;
    for (let r = 1; r <= rungs; r++) {
      const t = r / (rungs + 1);
      const mx = x1 + dx * t, my = y1 + dy * t;
      ctx.beginPath();
      ctx.moveTo(mx + nx, my + ny);
      ctx.lineTo(mx - nx, my - ny);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}

function drawSpaces() {
  const spaces = GS.run.spaces;
  const off = GS.run.scrollOffset;
  const r = SPACE_SIZE / 2;

  for (let i = 0; i < spaces.length; i++) {
    const sp = spaces[i];
    const sx = sp.x - off, sy = sp.y;

    if (sx < -SPACE_SIZE || sx > CANVAS_W + SPACE_SIZE) continue;

    const isPlayer = i === GS.run.playerPosition;
    const isPast   = i < GS.run.playerPosition;

    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur  = 8;

    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = isPast ? '#374151' : SPACE_COLORS[sp.type];
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.lineWidth = isPlayer ? 4 : 2;
    ctx.strokeStyle = isPlayer ? '#ffffff' : 'rgba(255,255,255,0.3)';
    ctx.stroke();

    // Space number below
    ctx.fillStyle = isPast ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.85)';
    ctx.font = '10px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), sx, sy + r + 11);

    // Icon
    if (sp.type !== 'normal' && sp.type !== 'ladder_top') {
      ctx.font = Math.floor(r * 0.85) + 'px Arial';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(SPACE_ICONS[sp.type], sx, sy);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = Math.floor(r * 0.7) + 'px Arial';
      ctx.fillText(SPACE_ICONS.normal, sx, sy);
    }
  }
}

function drawCharacter() {
  const off = GS.run.scrollOffset;
  const cx = GS.run.charX - off;
  const cy = GS.run.charY;

  const grd = ctx.createRadialGradient(cx, cy, 4, cx, cy, 28);
  grd.addColorStop(0, 'rgba(255,220,0,0.6)');
  grd.addColorStop(1, 'rgba(255,220,0,0)');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '28px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.fillText('\ud83e\uddd1', cx, cy);
}

// ── Movement ───────────────────────────────────────────────

function stepMovement(dt) {
  const run = GS.run;
  const speed = CHAR_SPEED[GS.upgrades.movementSpeed] * (dt / 16);

  const dx = run.targetX - run.charX;
  const dy = run.targetY - run.charY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist < speed + 1) {
    run.charX = run.targetX;
    run.charY = run.targetY;
    run.isMoving = false;
    updateScrollOffset();
    applySpaceEffect(GS.run.playerPosition);
  } else {
    const ratio = speed / dist;
    run.charX += dx * ratio;
    run.charY += dy * ratio;
    updateScrollOffset();
  }
}

function stepClimb(dt) {
  const run = GS.run;
  const speed = 0.025 * (dt / 16) * (1 + GS.upgrades.ladderBoost * 0.7);
  run.climbProgress = Math.min(1, run.climbProgress + speed);

  const from = run.climbFrom;
  const to   = run.climbTo;
  run.charX = from.x + (to.x - from.x) * run.climbProgress;
  run.charY = from.y + (to.y - from.y) * run.climbProgress;
  updateScrollOffset();

  if (run.climbProgress >= 1) {
    run.climbingLadder = false;
    run.climbProgress  = 0;
    run.isMoving       = false;
    updateHUD();
  }
}

function updateScrollOffset() {
  const run = GS.run;
  const worldWidth = Math.max(...GS.run.spaces.map(s => s.x)) + SPACE_GAP;
  const target  = run.charX - CANVAS_W / 2;
  const clamped = Math.max(0, Math.min(worldWidth - CANVAS_W, target));
  run.scrollOffset += (clamped - run.scrollOffset) * 0.12;
}

function handlePlayerClick() {
  const run = GS.run;
  if (run.isMoving || run.climbingLadder || GS.race.active || GS.ui.shopOpen || GS.ui.worldSelectOpen) return;

  if (run.skipNextTurn) {
    run.skipNextTurn = false;
    showToast('\u26d4 Turn skipped!');
    updateHUD();
    return;
  }

  const next = run.playerPosition + 1;
  if (next >= run.spaces.length) return;

  run.playerPosition = next;
  const sp = run.spaces[next];
  run.targetX = sp.x;
  run.targetY = sp.y;
  run.isMoving = true;
  updateHUD();
}

function applySpaceEffect(pos) {
  const sp = GS.run.spaces[pos];
  switch (sp.type) {
    case 'obstacle':
      GS.run.skipNextTurn = true;
      showToast('\u26d4 Obstacle! Next turn skipped.');
      break;
    case 'ladder_bottom':
      startLadderClimb(pos, sp.ladderTopId);
      break;
    case 'race':
      openRaceModal();
      break;
    case 'shop':
      openShopModal();
      break;
    case 'finish':
      completeWorld();
      break;
    default:
      break;
  }
}

function startLadderClimb(fromIdx, toIdx) {
  const spaces = GS.run.spaces;
  const to = spaces[toIdx];

  GS.run.playerPosition  = toIdx;
  GS.run.targetX = to.x;
  GS.run.targetY = to.y;
  GS.run.climbFrom = { x: GS.run.charX, y: GS.run.charY };
  GS.run.climbTo   = { x: to.x, y: to.y };
  GS.run.climbingLadder = true;
  GS.run.climbProgress  = 0;

  showToast('\ud83e\udeb5 Climbing ladder!');
  updateHUD();
}

// ── HUD ────────────────────────────────────────────────────

function updateHUD() {
  document.getElementById('money-display').textContent = '$' + GS.money;
  const w = WORLDS[GS.run.worldIndex];
  document.getElementById('world-display').textContent = w.name + ' \u2014 ' + w.subtitle;

  const total = GS.run.spaces.length - 1;
  const prog  = total > 0 ? GS.run.playerPosition / total : 0;
  document.getElementById('progress-fill').style.width = (prog * 100).toFixed(1) + '%';

  const keys = ['straight', 'left', 'right'];
  for (const key of keys) {
    const countEl = document.getElementById('boost-count-' + key);
    if (countEl) countEl.textContent = String(GS.inventory[key]);
    const btn = document.getElementById('boost-btn-' + key);
    if (btn) {
      const empty = GS.inventory[key] === 0;
      btn.classList.toggle('empty', empty);
      btn.disabled = empty;
    }
  }

  saveState();
}

// ── Toast ──────────────────────────────────────────────────

let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ── Race ───────────────────────────────────────────────────

function openRaceModal() {
  GS.race.active = true;
  GS.ui.raceOpen = true;

  const world = WORLDS[GS.run.worldIndex];
  const baseChance = 0.40;
  const bonuses = [0, 0.15, 0.30, 0.45];
  const winChance = baseChance + bonuses[GS.upgrades.raceWinChance];
  const win = Math.random() < winChance;
  const reward = win ? world.raceWinReward : 5;

  GS.race.result = win ? 'win' : 'lose';
  GS.race.reward = reward;

  const modal = document.getElementById('race-modal');
  modal.classList.remove('hidden');

  const resultEl = document.getElementById('race-result-text');
  resultEl.textContent = '';
  resultEl.className   = '';

  const player   = document.getElementById('racer-player');
  const opponent = document.getElementById('racer-opponent');
  player.style.left      = '5%';
  opponent.style.left    = '5%';
  player.style.opacity   = '1';
  opponent.style.opacity = '1';
  player.style.transition   = 'none';
  opponent.style.transition = 'none';

  const progFill = document.getElementById('race-progress-fill');
  progFill.style.transition = 'none';
  progFill.style.width = '100%';

  // Phase 1 — start after brief delay
  setTimeout(() => {
    progFill.style.transition = 'width 1.2s linear';
    progFill.style.width = '0%';

    player.style.transition   = 'left 0.06s linear, opacity 0.4s';
    opponent.style.transition = 'left 0.06s linear, opacity 0.4s';

    let frame = 0;
    const vibrate = setInterval(() => {
      frame++;
      const jitter = (Math.random() - 0.5) * 5;
      const playerAdvance  = frame * 1.2;
      const opponentAdvance = frame * (win ? 0.85 : 1.35);
      player.style.left   = 'calc(5% + ' + playerAdvance   + 'px + ' + jitter + 'px)';
      opponent.style.left = 'calc(5% + ' + opponentAdvance + 'px + ' + (-jitter) + 'px)';
    }, 60);

    setTimeout(() => {
      clearInterval(vibrate);
      if (win) {
        opponent.style.opacity = '0.2';
        player.style.left = '70%';
      } else {
        player.style.opacity = '0.2';
        opponent.style.left = '70%';
      }

      setTimeout(() => {
        const rt = document.getElementById('race-result-text');
        rt.textContent = win
          ? '\ud83c\udfc6 YOU WIN!  +$' + reward
          : '\ud83d\ude22 You lost... +$' + reward;
        rt.className = (win ? 'win' : 'lose') + ' show';
      }, 600);
    }, 1600);
  }, 400);
}

function closeRaceModal() {
  if (!GS.ui.raceOpen) return;
  GS.money += GS.race.reward;
  GS.race.active = false;
  GS.ui.raceOpen = false;
  document.getElementById('race-modal').classList.add('hidden');
  const prefix = GS.race.result === 'win' ? '\ud83c\udfc6 ' : '\ud83d\udcb0 ';
  showToast(prefix + '+$' + GS.race.reward);
  updateHUD();
}

// ── Shop ───────────────────────────────────────────────────

function openShopModal() {
  GS.ui.shopOpen = true;
  renderShopPanel();
  document.getElementById('shop-modal').classList.remove('hidden');
}

function closeShopModal() {
  GS.ui.shopOpen = false;
  document.getElementById('shop-modal').classList.add('hidden');
}

function getItemCost(item) {
  const mult = WORLDS[GS.run.worldIndex].shopPriceMultiplier;
  if (item.type === 'consumable') {
    return Math.floor(item.baseCost * mult);
  }
  const lvl = GS.upgrades[item.key];
  return Math.floor((item.baseCost + lvl * item.costPerLevel) * mult);
}

function renderShopPanel() {
  const grid = document.getElementById('shop-items-grid');
  // Clear existing children safely
  while (grid.firstChild) grid.removeChild(grid.firstChild);

  for (const item of SHOP_ITEMS) {
    const cost     = getItemCost(item);
    const canAfford = GS.money >= cost;
    const isMaxed  = item.type === 'upgrade' && GS.upgrades[item.key] >= item.maxLevel;
    const lvl      = item.type === 'upgrade' ? GS.upgrades[item.key] : null;

    const div = document.createElement('div');
    div.className = 'shop-item'
      + ((!canAfford && !isMaxed) ? ' cant-afford' : '')
      + (isMaxed ? ' maxed' : '');

    const iconEl = document.createElement('div');
    iconEl.className = 'shop-item-icon';
    iconEl.textContent = item.icon;

    const nameEl = document.createElement('div');
    nameEl.className = 'shop-item-name';
    nameEl.textContent = item.label;

    const descEl = document.createElement('div');
    descEl.className = 'shop-item-desc';
    descEl.textContent = item.desc;

    const costEl = document.createElement('div');
    costEl.className = 'shop-item-cost';
    costEl.textContent = isMaxed ? '\u2705 MAX' : '$' + cost;

    div.appendChild(iconEl);
    div.appendChild(nameEl);
    div.appendChild(descEl);
    div.appendChild(costEl);

    if (lvl !== null) {
      const lvlEl = document.createElement('div');
      lvlEl.className = 'shop-item-level';
      lvlEl.textContent = 'Level ' + lvl + '/' + item.maxLevel;
      div.appendChild(lvlEl);
    }

    if (!isMaxed) {
      div.addEventListener('click', (function(id) {
        return function() { buyItem(id); };
      }(item.id)));
    }

    grid.appendChild(div);
  }
}

function buyItem(itemId) {
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return;

  const cost = getItemCost(item);
  if (GS.money < cost) { showToast('\ud83d\udcb8 Not enough money!'); return; }

  if (item.type === 'upgrade') {
    if (GS.upgrades[item.key] >= item.maxLevel) return;
    GS.upgrades[item.key]++;
    showToast(item.icon + ' ' + item.label + ' upgraded!');
  } else {
    GS.inventory[item.key]++;
    showToast(item.icon + ' ' + item.label + ' acquired!');
  }

  GS.money -= cost;
  updateHUD();
  renderShopPanel();
}

// ── Boost usage ────────────────────────────────────────────

function useBoost(key) {
  if (GS.inventory[key] <= 0) return;
  if (GS.run.isMoving || GS.run.climbingLadder || GS.race.active || GS.ui.shopOpen) return;

  GS.inventory[key]--;
  if (key === 'straight') {
    GS.run.skipNextTurn = false;
    showToast('\u27a1\ufe0f Straight Boost used \u2014 skip canceled!');
  } else if (key === 'left') {
    showToast('\u21a9\ufe0f Left piece used!');
  } else if (key === 'right') {
    showToast('\u21aa\ufe0f Right piece used!');
  }
  updateHUD();
}

// ── World Completion ───────────────────────────────────────

function completeWorld() {
  const wIdx = GS.run.worldIndex;
  GS.worldsComplete[wIdx] = true;
  showToast('\ud83c\udfc6 World Complete!');

  if (GS.worldsComplete.every(Boolean)) {
    GS.gameComplete = true;
    saveState();
    setTimeout(showCongratsModal, 900);
    return;
  }

  saveState();
  setTimeout(openWorldSelectModal, 900);
}

// ── World Select ───────────────────────────────────────────

function openWorldSelectModal() {
  GS.ui.worldSelectOpen = true;
  renderWorldCards();
  document.getElementById('world-select-modal').classList.remove('hidden');
}

function closeWorldSelectModal() {
  GS.ui.worldSelectOpen = false;
  document.getElementById('world-select-modal').classList.add('hidden');
}

function renderWorldCards() {
  const grid = document.getElementById('world-cards-grid');
  while (grid.firstChild) grid.removeChild(grid.firstChild);

  WORLDS.forEach(function(w, i) {
    const unlocked  = GS.worldsUnlocked[i];
    const complete  = GS.worldsComplete[i];
    const isCurrent = i === GS.run.worldIndex;
    const canUnlock = !unlocked && GS.money >= w.unlockCost;

    const card = document.createElement('div');
    card.className = 'world-card'
      + (unlocked ? '' : ' locked')
      + (isCurrent ? ' active' : '');
    card.style.background = 'linear-gradient(135deg, ' + w.bgTop + ', ' + w.bgBottom + ')';

    const iconEl = document.createElement('div');
    iconEl.className = 'world-card-icon';
    iconEl.textContent = w.icon;

    const nameEl = document.createElement('div');
    nameEl.className = 'world-card-name';
    nameEl.textContent = w.name + ' \u2014 ' + w.subtitle;

    const infoEl = document.createElement('div');
    infoEl.className = 'world-card-info';
    if (complete) {
      infoEl.textContent = '\u2705 Complete!';
    } else if (unlocked) {
      infoEl.textContent = isCurrent ? '\u25b6 Current' : '\u25b6 Play';
    } else if (canUnlock) {
      infoEl.textContent = 'Unlock for $' + w.unlockCost;
    } else {
      infoEl.textContent = '\ud83d\udd12 $' + w.unlockCost + ' to unlock';
    }

    card.appendChild(iconEl);
    card.appendChild(nameEl);
    card.appendChild(infoEl);

    if (!unlocked) {
      const lockEl = document.createElement('div');
      lockEl.className = 'world-card-lock';
      lockEl.textContent = '\ud83d\udd12';
      card.appendChild(lockEl);
    }

    if (unlocked) {
      card.addEventListener('click', (function(idx) {
        return function() {
          closeWorldSelectModal();
          startWorld(idx);
        };
      }(i)));
    } else if (canUnlock) {
      card.classList.remove('locked');
      card.addEventListener('click', (function(idx) {
        return function() { attemptUnlock(idx); };
      }(i)));
    }

    grid.appendChild(card);
  });
}

function attemptUnlock(wIdx) {
  const world = WORLDS[wIdx];
  if (GS.money < world.unlockCost) {
    showToast('\ud83d\udcb8 Not enough money!');
    return;
  }
  GS.money -= world.unlockCost;
  GS.worldsUnlocked[wIdx] = true;
  saveState();
  showToast('\ud83c\udf89 ' + world.name + ' unlocked!');
  renderWorldCards();

  // Pulse animation on the newly unlocked card
  const cards = document.querySelectorAll('.world-card');
  if (cards[wIdx]) {
    cards[wIdx].classList.add('unlocking');
    setTimeout(() => cards[wIdx].classList.remove('unlocking'), 2000);
  }
}

// ── Congrats ───────────────────────────────────────────────

function showCongratsModal() {
  document.getElementById('congrats-modal').classList.remove('hidden');
}

function replayGame() {
  GS.worldsUnlocked = [true, false, false, false];
  GS.worldsComplete = [false, false, false, false];
  GS.gameComplete   = false;
  GS.currentWorld   = 0;
  GS.inventory      = { straight: 0, left: 0, right: 0 };
  GS.upgrades       = { movementSpeed: 0, raceWinChance: 0, ladderBoost: 0 };
  GS.money          = 30;
  saveState();

  document.getElementById('congrats-modal').classList.add('hidden');
  startWorld(0);
}

// ── Modal helpers ──────────────────────────────────────────

function closeAllModals() {
  ['shop-modal','race-modal','world-select-modal','congrats-modal'].forEach(function(id) {
    document.getElementById(id).classList.add('hidden');
  });
  GS.ui.shopOpen        = false;
  GS.ui.raceOpen        = false;
  GS.ui.worldSelectOpen = false;
  GS.race.active        = false;
}

// ── Event Wiring ───────────────────────────────────────────

function initEvents() {
  canvas.addEventListener('click', handlePlayerClick);

  ['straight','left','right'].forEach(function(key) {
    const btn = document.getElementById('boost-btn-' + key);
    if (btn) {
      btn.addEventListener('click', (function(k) {
        return function() { useBoost(k); };
      }(key)));
    }
  });

  document.getElementById('race-modal').addEventListener('click', closeRaceModal);

  document.getElementById('shop-close-btn').addEventListener('click', closeShopModal);
  document.getElementById('world-select-close-btn').addEventListener('click', closeWorldSelectModal);
  document.getElementById('map-btn').addEventListener('click', function() {
    if (!GS.ui.worldSelectOpen) openWorldSelectModal();
    else closeWorldSelectModal();
  });

  document.getElementById('replay-btn').addEventListener('click', replayGame);
}

// ── Boot ───────────────────────────────────────────────────

function boot() {
  loadState();
  initEvents();
  startWorld(GS.currentWorld);
}

document.addEventListener('DOMContentLoaded', boot);
