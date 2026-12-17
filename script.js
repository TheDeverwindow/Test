const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const restartBtn = document.getElementById('restartBtn');

const TILE_SIZE = 40;
const COLS = 15; // Impair obligatoire pour la grille
const ROWS = 13; // Impair obligatoire pour la grille

// Types de cases : 0 = vide, 1 = mur indestructible, 2 = brique destructible
let grid = [];
let players = [];
let bombs = [];
let explosions = [];
let powerups = [];
let gameOver = false;
let animationId;

// Configuration des entités
function initEntities() {
  players = [
    { id: 0, name: 'Joueur', x: 1, y: 1, color: '#89b4fa', isBot: false, alive: true, maxBombs: 1, activeBombs: 0, range: 2 },
    { id: 1, name: 'Bot Rouge', x: COLS - 2, y: 1, color: '#f38ba8', isBot: true, alive: true, maxBombs: 1, activeBombs: 0, range: 2, moveTimer: 0 },
    { id: 2, name: 'Bot Vert', x: 1, y: ROWS - 2, color: '#a6e3a1', isBot: true, alive: true, maxBombs: 1, activeBombs: 0, range: 2, moveTimer: 0 },
    { id: 3, name: 'Bot Jaune', x: COLS - 2, y: ROWS - 2, color: '#f9e2af', isBot: true, alive: true, maxBombs: 1, activeBombs: 0, range: 2, moveTimer: 0 }
  ];
}

// Génération de la carte
function initGrid() {
  grid = [];
  for (let r = 0; r < ROWS; r++) {
    let row = [];
    for (let c = 0; c < COLS; c++) {
      // Murs extérieurs ou piliers intérieurs
      if (r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1 || (r % 2 === 0 && c % 2 === 0)) {
        row.push(1);
      } else {
        // Zones de départ sécurisées (les 4 coins)
        const isSafeCorner =
          (r <= 2 && c <= 2) ||
          (r <= 2 && c >= COLS - 3) ||
          (r >= ROWS - 3 && c <= 2) ||
          (r >= ROWS - 3 && c >= COLS - 3);

        if (isSafeCorner) {
          row.push(0);
        } else {
          row.push(Math.random() < 0.7 ? 2 : 0); // 70% de chance d'avoir une brique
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

// Vérifier si une case est libre pour se déplacer
function isWalkable(x, y) {
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return false;
  if (grid[y][x] !== 0) return false;
  if (bombs.some(b => b.x === x && b.y === y)) return false;
  return true;
}

// Poser une bombe
function placeBomb(player) {
  if (!player.alive || player.activeBombs >= player.maxBombs) return;
  if (bombs.some(b => b.x === player.x && b.y === player.y)) return;

  player.activeBombs++;
  bombs.push({
    x: player.x,
    y: player.y,
    owner: player,
    range: player.range,
    timer: 150 // ~2.5 secondes à 60 FPS
  });
}

// Explosion d'une bombe
function triggerExplosion(bomb) {
  bomb.owner.activeBombs--;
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

      if (grid[ny][nx] === 1) break; // Bloqué par mur indestructible

      explosions.push({ x: nx, y: ny, timer: 25 });

      // Réaction en chaîne avec d'autres bombes
      const otherBomb = bombs.find(b => b.x === nx && b.y === ny);
      if (otherBomb && otherBomb.timer > 1) {
        otherBomb.timer = 1;
      }

      // Destruction des briques et apparition de bonus
      if (grid[ny][nx] === 2) {
        grid[ny][nx] = 0;
        if (Math.random() < 0.35) {
          powerups.push({
            x: nx,
            y: ny,
            type: Math.random() < 0.5 ? 'range' : 'bomb'
          });
        }
        break; // L'explosion s'arrête après avoir cassé une brique
      }
    }
  });
}

// Vérifier si une case est dangereuse (pour l'IA des bots)
function isDangerTile(x, y) {
  if (explosions.some(e => e.x === x && e.y === y)) return true;
  for (let b of bombs) {
    if (b.x === x && Math.abs(b.y - y) <= b.range) return true;
    if (b.y === y && Math.abs(b.x - x) <= b.range) return true;
  }
  return false;
}

// Logique des Bots
function updateBots() {
  players.forEach(bot => {
    if (!bot.isBot || !bot.alive) return;

    bot.moveTimer++;
    if (bot.moveTimer < 18) return; // Vitesse de déplacement du bot
    bot.moveTimer = 0;

    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 }
    ];

    const validMoves = directions.filter(d => isWalkable(bot.x + d.dx, bot.y + d.dy));
    const inDanger = isDangerTile(bot.x, bot.y);

    if (inDanger) {
      // Chercher une case sûre
      const safeMoves = validMoves.filter(d => !isDangerTile(bot.x + d.dx, bot.y + d.dy));
      if (safeMoves.length > 0) {
        const move = safeMoves[Math.floor(Math.random() * safeMoves.length)];
        bot.x += move.dx;
        bot.y += move.dy;
      } else if (validMoves.length > 0) {
        const move = validMoves[Math.floor(Math.random() * validMoves.length)];
        bot.x += move.dx;
        bot.y += move.dy;
      }
    } else {
      // Vérifier s'il est à côté d'une brique ou d'un joueur pour poser une bombe
      const adjacentToTarget = directions.some(d => {
        const nx = bot.x + d.dx;
        const ny = bot.y + d.dy;
        return grid[ny][nx] === 2 || players.some(p => p.alive && p.id !== bot.id && p.x === nx && p.y === ny);
      });

      if (adjacentToTarget && validMoves.length > 0 && Math.random() < 0.4) {
        placeBomb(bot);
      }

      // Se déplacer vers une case non dangereuse
      const safeMoves = validMoves.filter(d => !isDangerTile(bot.x + d.dx, bot.y + d.dy));
      if (safeMoves.length > 0) {
        const move = safeMoves[Math.floor(Math.random() * safeMoves.length)];
        bot.x += move.dx;
        bot.y += move.dy;
      }
    }
  });
}

// Mise à jour globale du jeu
function update() {
  if (gameOver) return;

  // Mise à jour des bombes
  for (let i = bombs.length - 1; i >= 0; i--) {
    bombs[i].timer--;
    if (bombs[i].timer <= 0) {
      const b = bombs.splice(i, 1)[0];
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

  // Collision joueurs / explosions & ramassage des bonus
  players.forEach(p => {
    if (!p.alive) return;

    // Mort par explosion
    if (explosions.some(e => e.x === p.x && e.y === p.y)) {
      p.alive = false;
    }

    // Ramassage de bonus
    const pIdx = powerups.findIndex(pw => pw.x === p.x && pw.y === p.y);
    if (pIdx !== -1) {
      const pw = powerups.splice(pIdx, 1)[0];
      if (pw.type === 'range') p.range++;
      if (pw.type === 'bomb') p.maxBombs++;
    }
  });

  updateBots();

  // Vérification des conditions de victoire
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

// Rendu graphique
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Carte
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * TILE_SIZE;
      const y = r * TILE_SIZE;

      if (grid[r][c] === 1) {
        ctx.fillStyle = '#585b70'; // Mur indestructible
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = '#313244';
        ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
      } else if (grid[r][c] === 2) {
        ctx.fillStyle = '#fab387'; // Brique destructible
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      }
    }
  }

  // Bonus
  powerups.forEach(pw => {
    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const icon = pw.type === 'range' ? '🔥' : '💣';
    ctx.fillText(icon, pw.x * TILE_SIZE + TILE_SIZE / 2, pw.y * TILE_SIZE + TILE_SIZE / 2);
  });

  // Bombes
  bombs.forEach(b => {
    ctx.fillStyle = '#11111b';
    ctx.beginPath();
    ctx.arc(b.x * TILE_SIZE + TILE_SIZE / 2, b.y * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE / 3, 0, Math.PI * 2);
    ctx.fill();

    // Mèche clignotante
    if (Math.floor(b.timer / 10) % 2 === 0) {
      ctx.fillStyle = '#f38ba8';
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

  let dx = 0;
  let dy = 0;

  if (e.key === 'ArrowUp') dy = -1;
  else if (e.key === 'ArrowDown') dy = 1;
  else if (e.key === 'ArrowLeft') dx = -1;
  else if (e.key === 'ArrowRight') dx = 1;
  else if (e.code === 'Space') {
    e.preventDefault();
    placeBomb(player);
return;
}
if (dx !== 0 || dy !== 0) {
e.preventDefault();
if (isWalkable(player.x + dx, player.y + dy)) {
player.x += dx;
player.y += dy;
}
}
});
restartBtn.addEventListener('click', resetGame);
// Lancement initial
resetGame();
