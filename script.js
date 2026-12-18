const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const timerEl = document.getElementById('timer');
const modeSelect = document.getElementById('modeSelect');
const restartBtn = document.getElementById('restartBtn');
const playersHud = document.getElementById('playersHud');
const overlayMessage = document.getElementById('overlayMessage');
const overlayTitle = document.getElementById('overlayTitle');
const overlaySub = document.getElementById('overlaySub');
const overlayBtn = document.getElementById('overlayBtn');

const TILE_SIZE = 40;
const COLS = 15;
const ROWS = 13;

let grid = [];
let players = [];
let dynamites = [];
let flames = [];
let powerups = [];
let gameOver = false;
let timeLeft = 180; // 3 minutes comme dans Playing with Fire 2
let timerInterval;
let animationId;

function initPlayers() {
  const isTwoPlayers = modeSelect.value === '2';

  players = [
    {
      id: 0, name: 'J1', color: '#2979ff', hatColor: '#004ecb',
      x: 1, y: 1, isBot: false, lives: 3, invulnTimer: 0,
      maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveCooldown: 0,
      canKick: false, hasRemote: false
    },
    {
      id: 1, name: isTwoPlayers ? 'J2' : 'Bot 1', color: '#ff1744', hatColor: '#b2102f',
      x: COLS - 2, y: ROWS - 2, isBot: !isTwoPlayers, lives: 3, invulnTimer: 0,
      maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveCooldown: 0, moveTimer: 0,
      canKick: false, hasRemote: false
    },
    {
      id: 2, name: 'Bot 2', color: '#00e676', hatColor: '#00a152',
      x: COLS - 2, y: 1, isBot: true, lives: 3, invulnTimer: 0,
      maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveTimer: 0,
      canKick: false, hasRemote: false
    },
    {
      id: 3, name: 'Bot 3', color: '#ffea00', hatColor: '#c7b800',
      x: 1, y: ROWS - 2, isBot: true, lives: 3, invulnTimer: 0,
      maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveTimer: 0,
      canKick: false, hasRemote: false
    }
  ];
  updateHUD();
}

function updateHUD() {
  playersHud.innerHTML = '';
  players.forEach(p => {
    const card = document.createElement('div');
    card.className = `hud-card ${p.lives <= 0 ? 'dead' : ''}`;
    card.style.borderLeftColor = p.color;

    const hearts = p.lives > 0 ? '❤️'.repeat(p.lives) : '💀';
    const extras = `${p.canKick ? '👟' : ''}${p.hasRemote ? '🕹️' : ''}`;

    card.innerHTML = `
      <div class="hud-name">
        <span style="color:${p.color}">${p.name}</span>
        <span>${hearts}</span>
      </div>
      <div class="hud-icons">🧨${p.maxBombs} 🔥${p.range} ⚡${p.speed} ${extras}</div>
    `;
    playersHud.appendChild(card);
  });
}

function initGrid() {
  grid = [];
  for (let r = 0; r < ROWS; r++) {
    let row = [];
    for (let c = 0; c < COLS; c++) {
      // Murs indestructibles (bordures + piliers)
      if (r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1 || (r % 2 === 0 && c % 2 === 0)) {
        row.push(1);
      } else {
        // Coins de départ dégagés
        const isCorner =
          (r <= 2 && c <= 2) ||
          (r <= 2 && c >= COLS - 3) ||
          (r >= ROWS - 3 && c <= 2) ||
          (r >= ROWS - 3 && c >= COLS - 3);

        if (isCorner) {
          row.push(0);
        } else {
          // 75% de caisses destructibles
          row.push(Math.random() < 0.75 ? 2 : 0);
        }
      }
    }
    grid.push(row);
  }
}

function startTimer() {
  clearInterval(timerInterval);
  timeLeft = 180;
  updateTimerDisplay();

  timerInterval = setInterval(() => {
    if (gameOver) return;
    timeLeft--;
    updateTimerDisplay();

    if (timeLeft <= 0) {
      endGame('TEMPS ÉCOULÉ !', 'Match nul par manque de temps.');
    }
  }, 1000);
}

function updateTimerDisplay() {
  const mins = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const secs = String(timeLeft % 60).padStart(2, '0');
  timerEl.textContent = `${mins}:${secs}`;
  timerEl.style.color = timeLeft <= 30 ? '#ff1744' : '#ffdd00';
}

function resetGame() {
  cancelAnimationFrame(animationId);
  dynamites = [];
  flames = [];
  powerups = [];
  gameOver = false;
  overlayMessage.classList.add('hidden');
  initGrid();
  initPlayers();
  startTimer();
  gameLoop();
}

function endGame(title, subtitle) {
  gameOver = true;
  clearInterval(timerInterval);
  overlayTitle.textContent = title;
  overlaySub.textContent = subtitle;
  overlayMessage.classList.remove('hidden');
}

function isTileFree(x, y) {
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return false;
  if (grid[y][x] !== 0) return false;
  if (dynamites.some(d => d.x === x && d.y === y)) return false;
  return true;
}

function tryMove(entity, dx, dy) {
  if (entity.lives = COLS || ny < 0 || ny >= ROWS) return false;

  // Pousser la dynamite avec le bonus Coup de pied
  const dyn = dynamites.find(d => d.x === nx && d.y === ny);
  if (dyn) {
    if (entity.canKick && dyn.vx === 0 && dyn.vy === 0) {
      dyn.vx = dx;
      dyn.vy = dy;
    }
    return false;
  }

  if (grid[ny][nx] === 0) {
    entity.x = nx;
    entity.y = ny;
    return true;
  }
  return false;
}

function placeDynamite(player) {
  if (player.lives <= 0 || player.activeBombs >= player.maxBombs) return;
  if (dynamites.some(d => d.x === player.x && d.y === player.y)) return;

  player.activeBombs++;
  dynamites.push({
    x: player.x,
    y: player.y,
    owner: player,
    range: player.range,
    timer: player.hasRemote ? 99999 : 140,
    isRemote: player.hasRemote,
    vx: 0,
    vy: 0,
    slideTimer: 0
  });
}

function detonateRemote(player) {
  if (player.lives <= 0 || !player.hasRemote) return;
  dynamites.forEach(d => {
    if (d.owner.id === player.id && d.isRemote) {
      d.timer = 1;
    }
  });
}

function spawnPowerup(x, y) {
  const rand = Math.random();
  let type = 'range';
  if (rand < 0.28) type = 'range';
  else if (rand < 0.52) type = 'bomb';
  else if (rand < 0.72) type = 'speed';
  else if (rand < 0.85) type = 'kick';
  else if (rand < 0.95) type = 'remote';
  else type = 'life'; // Bonus rare de vie supplémentaire

  powerups.push({ x, y, type });
}

function explodeDynamite(dyn) {
  dyn.owner.activeBombs = Math.max(0, dyn.owner.activeBombs - 1);
  const dirs = [
    { dx: 0, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 }
  ];

  dirs.forEach(dir => {
    const steps = dir.dx === 0 && dir.dy === 0 ? 0 : dyn.range;
    for (let i = (dir.dx === 0 && dir.dy === 0 ? 0 : 1); i <= steps; i++) {
      const nx = dyn.x + dir.dx * i;
      const ny = dyn.y + dir.dy * i;

      if (grid[ny][nx] === 1) break;

      flames.push({ x: nx, y: ny, timer: 25 });

      // Réaction en chaîne
      const otherDyn = dynamites.find(d => d.x === nx && d.y === ny);
      if (otherDyn && otherDyn.timer > 1) {
        otherDyn.timer = 1;
      }

      // Destruction des bonus exposés aux flammes (comme dans Playing with Fire 2)
      const pwIdx = powerups.findIndex(p => p.x === nx && p.y === ny);
      if (pwIdx !== -1 && i > 0) {
        powerups.splice(pwIdx, 1);
      }

      if (grid[ny][nx] === 2) {
        grid[ny][nx] = 0;
        if (Math.random() < 0.45) {
          spawnPowerup(nx, ny);
        }
        break;
      }
    }
  });
}

function isDangerTile(x, y) {
  if (flames.some(f => f.x === x && f.y === y)) return true;
  for (let d of dynamites) {
    if (d.x === x && Math.abs(d.y - y) <= d.range) return true;
    if (d.y === y && Math.abs(d.x - x) <= d.range) return true;
  }
  return false;
}

function updateBots() {
  players.forEach(bot => {
    if (!bot.isBot || bot.lives <= 0) return;

    const delay = Math.max(7, 17 - (bot.speed - 1) * 3);
    bot.moveTimer++;
    if (bot.moveTimer < delay) return;
    bot.moveTimer = 0;

    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 }
    ];

    const validMoves = dirs.filter(d => isTileFree(bot.x + d.dx, bot.y + d.dy));
    const inDanger = isDangerTile(bot.x, bot.y);

    if (inDanger) {
      const safeMoves = validMoves.filter(d => !isDangerTile(bot.x + d.dx, bot.y + d.dy));
      if (safeMoves.length > 0) {
        const move = safeMoves[Math.floor(Math.random() * safeMoves.length)];
        tryMove(bot, move.dx, move.dy);
      } else if (validMoves.length > 0) {
        const move = validMoves[Math.floor(Math.random() * validMoves.length)];
        tryMove(bot, move.dx, move.dy);
      }
    } else {
      if (bot.hasRemote && bot.activeBombs > 0) {
        detonateRemote(bot);
      }

      const nearTarget = dirs.some(d => {
        const nx = bot.x + d.dx;
        const ny = bot.y + d.dy;
        return grid[ny][nx] === 2 || players.some(p => p.lives > 0 && p.id !== bot.id && p.x === nx && p.y === ny);
      });

      if (nearTarget && validMoves.length > 0 && Math.random() < 0.45) {
        placeDynamite(bot);
      }

      const safeMoves = validMoves.filter(d => !isDangerTile(bot.x + d.dx, bot.y + d.dy));
      if (safeMoves.length > 0) {
        const move = safeMoves[Math.floor(Math.random() * safeMoves.length)];
        tryMove(bot, move.dx, move.dy);
      }
    }
  });
}

function update() {
  if (gameOver) return;

  // Cooldowns joueurs humains & invulnérabilité
  players.forEach(p => {
    if (p.moveCooldown > 0) p.moveCooldown--;
    if (p.invulnTimer > 0) p.invulnTimer--;
  });

  // Dynamites
  for (let i = dynamites.length - 1; i >= 0; i--) {
    const d = dynamites[i];

    if (d.vx !== 0 || d.vy !== 0) {
      d.slideTimer++;
      if (d.slideTimer >= 4) {
        d.slideTimer = 0;
        const nextX = d.x + d.vx;
        const nextY = d.y + d.vy;
        const hitPlayer = players.some(p => p.lives > 0 && p.x === nextX && p.y === nextY);

        if (isTileFree(nextX, nextY) && !hitPlayer) {
          d.x = nextX;
          d.y = nextY;
        } else {
          d.vx = 0;
