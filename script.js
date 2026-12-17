const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const restartBtn = document.getElementById('restartBtn');

// Éléments d'inventaire UI
const statBombs = document.getElementById('statBombs');
const statRange = document.getElementById('statRange');
const statSpeed = document.getElementById('statSpeed');
const statKick = document.getElementById('statKick');
const statRemote = document.getElementById('statRemote');

const TILE_SIZE = 40;
const COLS = 15;
const ROWS = 13;

let grid = [];
let players = [];
let bombs = [];
let explosions = [];
let powerups = [];
let gameOver = false;
let animationId;

function initEntities() {
  players = [
    { id: 0, name: 'Joueur', x: 1, y: 1, color: '#89b4fa', isBot: false, alive: true, maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveCooldown: 0, canKick: false, hasRemote: false },
    { id: 1, name: 'Bot Rouge', x: COLS - 2, y: 1, color: '#f38ba8', isBot: true, alive: true, maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveTimer: 0, canKick: false, hasRemote: false },
    { id: 2, name: 'Bot Vert', x: 1, y: ROWS - 2, color: '#a6e3a1', isBot: true, alive: true, maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveTimer: 0, canKick: false, hasRemote: false },
    { id: 3, name: 'Bot Jaune', x: COLS - 2, y: ROWS - 2, color: '#f9e2af', isBot: true, alive: true, maxBombs: 1, activeBombs: 0, range: 2, speed: 1, moveTimer: 0, canKick: false, hasRemote: false }
  ];
  updateInventoryUI();
}

function updateInventoryUI() {
  const p = players[0];
  if (!p) return;
  statBombs.textContent = p.maxBombs;
  statRange.textContent = p.range;
  statSpeed.textContent = p.speed;
  
  statKick.className = p.canKick ? 'badge on' : 'badge off';
  statRemote.className = p.hasRemote ? 'badge on' : 'badge off';
}

function initGrid() {
  grid = [];
  for (let r = 0; r < ROWS; r++) {
    let row = [];
    for (let c = 0; c < COLS; c++) {
      if (r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1 || (r % 2 === 0 && c % 2 === 0)) {
        row.push(1);
      } else {
        const isSafeCorner =
          (r <= 2 && c <= 2) ||
          (r <= 2 && c >= COLS - 3) ||
          (r >= ROWS - 3 && c <= 2) ||
          (r >= ROWS - 3 && c >= COLS - 3);

        if (isSafeCorner) {
          row.push(0);
        } else {
          row.push(Math.random() < 0.7 ? 2 : 0);
        }
      }
    }
    grid.push(row);
  }
}

function resetGame() {
  cancelAnimationFrame(animationId);
  bombs = [];
  explosions = [];
  powerups = [];
  gameOver = false;
  statusEl.textContent = 'En cours...';
  statusEl.style.color = '#a6e3a1';
  initGrid();
  initEntities();
  gameLoop();
}

function isTileFree(x, y) {
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return false;
  if (grid[y][x] !== 0) return false;
  if (bombs.some(b => b.x === x && b.y === y)) return false;
  return true;
}

// Déplacement d'un personnage (gère aussi le Coup de pied)
function tryMove(entity, dx, dy) {
  const nx = entity.x + dx;
  const ny = entity.y + dy;

  if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return false;

  // Vérifier s'il y a une bombe sur la case cible
  const bombAtTarget = bombs.find(b => b.x === nx && b.y === ny);
  if (bombAtTarget) {
    // Si le joueur a le coup de pied, on fait glisser la bombe
    if (entity.canKick && bombAtTarget.vx === 0 && bombAtTarget.vy === 0) {
      bombAtTarget.vx = dx;
      bombAtTarget.vy = dy;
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

function placeBomb(player) {
  if (!player.alive || player.activeBombs >= player.maxBombs) return;
  if (bombs.some(b => b.x === player.x && b.y === player.y)) return;

  player.activeBombs++;
  bombs.push({
    x: player.x,
    y: player.y,
    owner: player,
    range: player.range,
    timer: player.hasRemote ? 99999 : 150, // Si télécommande, n'explose pas toute seule tout de suite
    isRemote: player.hasRemote,
    vx: 0, // Vitesse de glissade horizontale (coup de pied)
    vy: 0, // Vitesse de glissade verticale (coup de pied)
    slideTimer: 0
  });
}

// Déclencher toutes les bombes télécommandées d'un joueur
function detonateRemoteBombs(player) {
  if (!player.alive || !player.hasRemote) return;
  bombs.forEach(b => {
    if (b.owner.id === player.id && b.isRemote) {
      b.timer = 1;
    }
  });
}

function spawnRandomPowerup(x, y) {
  const types = ['range', 'bomb', 'speed', 'kick', 'remote'];
  // Probabilités pondérées pour équilibrer les bonus spéciaux
  const rand = Math.random();
  let chosenType = 'range';
  
  if (rand < 0.30) chosenType = 'range';
  else if (rand < 0.55) chosenType = 'bomb';
  else if (rand < 0.75) chosenType = 'speed';
  else if (rand < 0.88) chosenType = 'kick';
  else chosenType = 'remote';

  powerups.push({ x, y, type: chosenType });
}

function triggerExplosion(bomb) {
  bomb.owner.activeBombs = Math.max(0, bomb.owner.activeBombs - 1);
  const dirs = [
    { dx: 0, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 }
  ];

  dirs.forEach(dir => {
    const steps = dir.dx === 0 && dir.dy === 0 ? 0 : bomb.range;
    for (let i = (dir.dx === 0 && dir.dy === 0 ? 0 : 1); i <= steps; i++) {
      const nx = bomb.x + dir.dx * i;
      const ny = bomb.y + dir.dy * i;

      if (grid[ny][nx] === 1) break;

      explosions.push({ x: nx, y: ny, timer: 25 });

      // Réaction en chaîne
      const otherBomb = bombs.find(b => b.x === nx && b.y === ny);
      if (otherBomb && otherBomb.timer > 1) {
        otherBomb.timer = 1;
      }

      if (grid[ny][nx] === 2) {
        grid[ny][nx] = 0;
        if (Math.random() < 0.45) { // 45% de chance d'obtenir un bonus
          spawnRandomPowerup(nx, ny);
        }
        break;
      }
    }
  });
}

function isDangerTile(x, y) {
  if (explosions.some(e => e.x === x && e.y === y)) return true;
  for (let b of bombs) {
    if (b.x === x && Math.abs(b.y - y) <= b.range) return true;
    if (b.y === y && Math.abs(b.x - x) <= b.range) return true;
  }
  return false;
}

function updateBots() {
  players.forEach(bot => {
    if (!bot.isBot || !bot.alive) return;

    // La vitesse du bot s'adapte à ses bonus ⚡
    const speedDelay = Math.max(8, 18 - (bot.speed - 1) * 3);
    bot.moveTimer++;
    if (bot.moveTimer < speedDelay) return;
    bot.moveTimer = 0;

    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 }
    ];

    const validMoves = directions.filter(d => isTileFree(bot.x + d.dx, bot.y + d.dy));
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
      // Si le bot a la télécommande et qu'il n'est plus en danger, il fait péter sa bombe
      if (bot.hasRemote && bot.activeBombs > 0) {
        detonateRemoteBombs(bot);
      }

      const adjacentToTarget = directions.some(d => {
        const nx = bot.x + d.dx;
        const ny = bot.y + d.dy;
        return grid[ny][nx] === 2 || players.some(p => p.alive && p.id !== bot.id && p.x === nx && p.y === ny);
      });

      if (adjacentToTarget && validMoves.length > 0 && Math.random() < 0.4) {
        placeBomb(bot);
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

  // Délai de déplacement du joueur (réduit par le bonus ⚡ Vitesse)
  if (players[0].moveCooldown > 0) {
    players[0].moveCooldown--;
  }

  // Mise à jour des bombes (minuterie + glissade du coup de pied)
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i];

    // Glissade si la bombe a été poussée
    if (b.vx !== 0 || b.vy !== 0) {
      b.slideTimer++;
      if (b.slideTimer >= 4) { // Vitesse de glissade de la bombe
        b.slideTimer = 0;
        const nextX = b.x + b.vx;
        const nextY = b.y + b.vy;
        const blockedByPlayer = players.some(p => p.alive && p.x === nextX && p.y === nextY);

        if (isTileFree(nextX, nextY) && !blockedByPlayer) {
          b.x = nextX;
          b.y = nextY;
        } else {
          b.vx = 0;
          b.vy = 0;
        }
      }
    }

    if (!b.isRemote || b.timer <= 1) {
      b.timer--;
    }

    if (b.timer <= 0) {
      bombs.splice(i, 1);
      triggerExplosion(b);
    }
  }

  // Mise à jour des explosions
  for (let i = explosions.length - 1; i >= 0; i--) {
    explosions[i].timer--;
    if (explosions[i].timer <= 0) {
      explosions.splice(i, 1);
    }
  }

  // Collisions & Ramassage de bonus
  players.forEach(p => {
    if (!p.alive) return;

    if (explosions.some(e => e.x === p.x && e.y === p.y)) {
      p.alive = false;
    }

    const pIdx = powerups.findIndex(pw => pw.x === p.x && pw.y === p.y);
    if (pIdx !== -1) {
      const pw = powerups.splice(pIdx, 1)[0];
      if (pw.type === 'range') p.range++;
      if (pw.type === 'bomb') p.maxBombs++;
      if (pw.type === 'speed') p.speed = Math.min(4, p.speed + 1);
      if (pw.type === 'kick') p.canKick = true;
      if (pw.type === 'remote') p.hasRemote = true;

      if (p.id === 0) updateInventoryUI();
    }
  });

  updateBots();

  const human = players[0];
  const aliveBots = players.filter(p => p.isBot && p.alive);

  if (!human.alive) {
    gameOver = true;
statusEl.textContent = 'Défaite ! Vous avez explosé.';
statusEl.style.color = '#f38ba8';
} else if (aliveBots.length === 0) {
gameOver = true;
statusEl.textContent = 'Victoire ! Tous les bots sont éliminés.';
statusEl.style.color = '#f9e2af';
}
}
function draw() {
ctx.clearRect(0, 0, canvas.width, canvas.height);
// Carte
for (let r = 0; r < ROWS; r++) {
for (let c = 0; c < COLS; c++) {
const x = c * TILE_SIZE;
const y = r * TILE_SIZE;
if (grid[r][c] === 1) {
ctx.fillStyle = '#585b70';
ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
ctx.strokeStyle = '#313244';
ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
} else if (grid[r][c] === 2) {
ctx.fillStyle = '#fab387';
ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
}
}
}
// Bonus
const icons = {
range: '🔥',
bomb: '💣',
speed: '⚡',
kick: '👟',
remote: '🕹️'
};
powerups.forEach(pw => {
// Fond léger pour mieux voir les bonus
ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
ctx.beginPath();
ctx.arc(pw.x * TILE_SIZE + TILE_SIZE / 2, pw.y * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE / 2.5, 0, Math.PI * 2);
ctx.fill();
ctx.font = '22px Arial';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(icons[pw.type], pw.x * TILE_SIZE + TILE_SIZE / 2, pw.y * TILE_SIZE + TILE_SIZE / 2);
});
// Bombes
bombs.forEach(b => {
ctx.fillStyle = b.isRemote ? '#cba6f7' : '#11111b'; // Violette si télécommandée
ctx.beginPath();
ctx.arc(b.x * TILE_SIZE + TILE_SIZE / 2, b.y * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE / 3, 0, Math.PI * 2);
ctx.fill();
if (Math.floor(b.timer / 10) % 2 === 0 || b.isRemote) {
ctx.fillStyle = b.isRemote ? '#f9e2af' : '#f38ba8';
ctx.beginPath();
ctx.arc(b.x * TILE_SIZE + TILE_SIZE / 2 + 5, b.y * TILE_SIZE + TILE_SIZE / 2 - 8, 4, 0, Math.PI * 2);
ctx.fill();
}
});
// Explosions
explosions.forEach(e => {
ctx.fillStyle = 'rgba(243, 139, 168, 0.85)';
ctx.fillRect(e.x * TILE_SIZE, e.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
});
// Joueurs et Bots
players.forEach(p => {
if (!p.alive) return;
ctx.fillStyle = p.color;
ctx.beginPath();
ctx.arc(p.x * TILE_SIZE + TILE_SIZE / 2, p.y * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE / 2.6, 0, Math.PI * 2);
ctx.fill();
ctx.lineWidth = 2;
ctx.strokeStyle = '#11111b';
ctx.stroke();
});
}
function gameLoop() {
update();
draw();
animationId = requestAnimationFrame(gameLoop);
}
// Contrôles clavier
window.addEventListener('keydown', e => {
if (gameOver) return;
const player = players[0];
if (!player.alive) return;
if (e.code === 'Space') {
e.preventDefault();
placeBomb(player);
return;
}
if (e.key === 'Enter') {
e.preventDefault();
detonateRemoteBombs(player);
return;
}
// Gestion de la vitesse de déplacement (plus speed est élevé, plus on peut enchaîner les pas vite)
if (player.moveCooldown > 0) return;
let dx = 0;
let dy = 0;
if (e.key === 'ArrowUp') dy = -1;
else if (e.key === 'ArrowDown') dy = 1;
else if (e.key === 'ArrowLeft') dx = -1;
else if (e.key === 'ArrowRight') dx = 1;
if (dx !== 0 || dy !== 0) {
e.preventDefault();
tryMove(player, dx, dy);
// Cooldown réduit selon le niveau de vitesse (8 frames de base, jusqu'à 2 frames au max)
player.moveCooldown = Math.max(2, 10 - player.speed * 2);
}
});
restartBtn.addEventListener('click', resetGame);
resetGame();
