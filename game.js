const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const defaultRules = {
  lives: 3,
  pointsPerBrick: 10,
  rows: 5,
  cols: 9,
  paddleSpeed: 28,
  ballSpeed: 3,
  controls: 'Use the mouse or arrow keys to move the paddle.',
  objective: 'Clear every brick before you lose all lives.',
  specialBrickNote:
    'Power bricks: orange shrink the paddle, magenta add extra balls, violet turns invisible, blue echoes, teal widens the paddle, icy slows balls, crimson accelerates balls, lime makes the ball pierce through bricks, cyan grants a shield bounce, and gold boosts score.',
  powerBrickEffect: 'shrinkPaddle',
  powerBricks: [],
  randomPowerBricks: 12,
  randomPowerEffects: [
    'shrinkPaddle',
    'multiBall',
    'widenPaddle',
    'slowBall',
    'speedBall',
    'pierce',
    'shield',
    'scoreBoost',
  ],
  paddleShrinkStep: 20,
  minPaddleWidth: 40,
  multiBallCount: 3,
  pierceDuration: 180,
  reverseGravityThreshold: 10,
  timeChainHits: 3,
  timeChainWindowMs: 2000,
  timeSlowFactor: 0.5,
  timeSlowDurationMs: 1500,
  ghostDurationMs: 5000,
  ghostTrailLength: 30,
  shapeshiftIntervalMs: 20000,
  echoDelayMs: 1000,
};

const rules =
  typeof window !== 'undefined' && window.bricksGameRules
    ? { ...defaultRules, ...window.bricksGameRules }
    : defaultRules;

canvas.width = Number.isFinite(rules.canvasWidth) ? rules.canvasWidth : canvas.width;
canvas.height = Number.isFinite(rules.canvasHeight) ? rules.canvasHeight : canvas.height;

const brickConfig = {
  rows: rules.rows,
  cols: rules.cols,
};

const brickWidth = 70;
const brickHeight = 20;
const brickPadding = 10;
const gridWidth = brickConfig.cols * brickWidth + (brickConfig.cols - 1) * brickPadding;
const gridHeight = brickConfig.rows * brickHeight + (brickConfig.rows - 1) * brickPadding;
const offsetLeft = Math.max((canvas.width - gridWidth) / 2, brickPadding);
const offsetTop = Math.max((canvas.height - gridHeight) / 2, brickPadding);

function shuffleArray(source) {
  const array = source.slice();
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

const powerBrickMap = new Map();
const configuredPowerBricks = Array.isArray(rules.powerBricks) ? rules.powerBricks : [];
const powerBrickEffect = rules.powerBrickEffect || 'shrinkPaddle';
const randomPowerEffects =
  Array.isArray(rules.randomPowerEffects) && rules.randomPowerEffects.length
    ? rules.randomPowerEffects
    : [powerBrickEffect];

const allPositions = [];
for (let row = 0; row < brickConfig.rows; row += 1) {
  for (let col = 0; col < brickConfig.cols; col += 1) {
    allPositions.push(`${row}-${col}`);
  }
}

configuredPowerBricks.forEach((power) => {
  const row = Number.isInteger(power.row) ? power.row : -1;
  const col = Number.isInteger(power.col) ? power.col : -1;
  if (
    row >= 0 &&
    row < brickConfig.rows &&
    col >= 0 &&
    col < brickConfig.cols
  ) {
    const key = `${row}-${col}`;
    powerBrickMap.set(key, power.effect || powerBrickEffect);
  }
});

const randomPowerBrickCount = Number.isInteger(rules.randomPowerBricks)
  ? Math.max(0, Math.min(allPositions.length, rules.randomPowerBricks))
  : 0;

if (randomPowerBrickCount > 0 && randomPowerEffects.length > 0) {
  const availablePositions = allPositions.filter((key) => !powerBrickMap.has(key));

  if (availablePositions.length > 0) {
    const shuffledPositions = shuffleArray(availablePositions);
    const selections = Math.min(randomPowerBrickCount, shuffledPositions.length);
    const effectQueue = [];
    while (effectQueue.length < selections) {
      effectQueue.push(...shuffleArray(randomPowerEffects));
    }
    effectQueue.length = selections;

    if (
      randomPowerEffects.includes('invisibility') &&
      !effectQueue.includes('invisibility')
    ) {
      effectQueue[effectQueue.length - 1] = 'invisibility';
    }

    for (let i = 0; i < selections; i += 1) {
      powerBrickMap.set(shuffledPositions[i], effectQueue[i]);
    }
  }
}

const BASE_BALL_COLOR = '#f97316';
const ECHO_BALL_COLOR = '#38bdf8';
const COLOR_BOOST_FRAMES = 300;
const BRICK_BASE_COLOR = '#22c55e';
const BRICK_POWER_COLOR = '#60a5fa';
const BRICK_SHADOW_COLOR = 'rgba(0,0,0,0.35)';
const PATTERN_CACHE = new Map();
const SOUND_BANK = {
  brick: { freq: 360, endFreq: 240, duration: 0.1, type: 'triangle', volume: 0.35 },
  paddle: { freq: 220, endFreq: 460, duration: 0.08, type: 'square', volume: 0.32 },
  power: { freq: 520, endFreq: 780, duration: 0.2, type: 'sawtooth', volume: 0.36 },
  pierce: { freq: 720, endFreq: 520, duration: 0.24, type: 'triangle', volume: 0.36 },
  multiBall: { freq: 680, endFreq: 340, duration: 0.22, type: 'square', volume: 0.34 },
  echo: { freq: 440, endFreq: 440, duration: 0.28, type: 'sine', volume: 0.34 },
  lifeLost: { freq: 180, endFreq: 90, duration: 0.4, type: 'sawtooth', volume: 0.34 },
  gameOver: { freq: 140, endFreq: 70, duration: 0.7, type: 'square', volume: 0.36 },
  win: { freq: 540, endFreq: 820, duration: 0.55, type: 'triangle', volume: 0.36 },
  shield: { freq: 360, endFreq: 180, duration: 0.2, type: 'sine', volume: 0.3 },
};
const ASSET_FNS = (typeof window !== 'undefined' && window.bricksAssets) || {};
const brickSkin = ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#34d399', '#16a34a') : null;
const powerBrickSkins = {
  shrinkPaddle: ASSET_FNS.makeBrickSkin
    ? ASSET_FNS.makeBrickSkin('#facc15', '#fbbf24')
    : null,
  multiBall: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#ec4899', '#db2777') : null,
  invisibility: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#a855f7', '#8b5cf6') : null,
  echo: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#38bdf8', '#0ea5e9') : null,
  widenPaddle: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#0ea5e9', '#06b6d4') : null,
  slowBall: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#67e8f9', '#22d3ee') : null,
  speedBall: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#ef4444', '#dc2626') : null,
  shield: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#22d3ee', '#38bdf8') : null,
  scoreBoost: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#f59e0b', '#fbbf24') : null,
  pierce: ASSET_FNS.makeBrickSkin ? ASSET_FNS.makeBrickSkin('#84cc16', '#65a30d') : null,
};
const paddleSkin = ASSET_FNS.makePaddleSkin ? ASSET_FNS.makePaddleSkin() : null;
const decalTex = ASSET_FNS.makeDecal ? ASSET_FNS.makeDecal('#38bdf8') : null;
const ballSkinCache = new Map();

function createSkinPattern(color) {
  const size = 32;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');

  const grad = octx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, `${color}33`);
  grad.addColorStop(0.5, `${color}18`);
  grad.addColorStop(1, `${color}4d`);
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);

  octx.strokeStyle = `${color}88`;
  octx.lineWidth = 2;
  octx.beginPath();
  octx.moveTo(0, size * 0.25);
  octx.lineTo(size * 0.75, size);
  octx.moveTo(size * 0.25, 0);
  octx.lineTo(size, size * 0.75);
  octx.stroke();

  for (let i = 0; i < 6; i += 1) {
    octx.fillStyle = `${color}aa`;
    octx.beginPath();
    const x = Math.random() * size;
    const y = Math.random() * size;
    octx.arc(x, y, 1.4, 0, Math.PI * 2);
    octx.fill();
  }

  return octx.createPattern(off, 'repeat');
}

function getPattern(color) {
  if (!PATTERN_CACHE.has(color)) {
    PATTERN_CACHE.set(color, createSkinPattern(color));
  }
  return PATTERN_CACHE.get(color);
}

function getBallSkin(color) {
  const key = color || BASE_BALL_COLOR;
  if (ballSkinCache.has(key)) {
    return ballSkinCache.get(key);
  }
  if (!ASSET_FNS.makeBallSkin) {
    return null;
  }
  const img = ASSET_FNS.makeBallSkin(key);
  ballSkinCache.set(key, img);
  return img;
}

function ensureAudio() {
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(SOUND_MASTER_GAIN, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);
  }
  if (isMuted && masterGain) {
    masterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  }
  return audioCtx;
}

function setMute(state) {
  isMuted = state;
  if (muteToggle) {
    muteToggle.checked = !!state;
  }
  const ctx = ensureAudio();
  if (ctx && masterGain) {
    masterGain.gain.setValueAtTime(isMuted ? 0.0001 : SOUND_MASTER_GAIN, ctx.currentTime);
  }
  persistSettings();
}

function setLowEffects(state) {
  lowEffects = state;
  if (fxToggle) {
    fxToggle.checked = !!state;
  }
  persistSettings();
}

function playSound(name) {
  const def = SOUND_BANK[name];
  if (!def) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = def.type || 'sine';
  const vol = def.volume || 0.2;
  osc.frequency.setValueAtTime(def.freq, now);
  if (def.endFreq && def.endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(def.endFreq, now + def.duration);
  }
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + def.duration);
  osc.connect(gain);
  if (masterGain) {
    gain.connect(masterGain);
  } else {
    gain.connect(ctx.destination);
  }
  osc.start(now);
  osc.stop(now + def.duration);
}

const bricks = [];
const initialBrickLayout = [];
for (let r = 0; r < brickConfig.rows; r += 1) {
  bricks[r] = [];
  initialBrickLayout[r] = [];
  for (let c = 0; c < brickConfig.cols; c += 1) {
    const key = `${r}-${c}`;
    const x = c * (brickWidth + brickPadding) + offsetLeft;
    const y = r * (brickHeight + brickPadding) + offsetTop;
    bricks[r][c] = {
      x,
      y,
      width: brickWidth,
      height: brickHeight,
      status: 1,
      effect: powerBrickMap.get(key),
    };
    initialBrickLayout[r][c] = { x, y };
  }
}

const totalBricks = brickConfig.rows * brickConfig.cols;
const pointsPerBrick = rules.pointsPerBrick;
const winningScore = totalBricks * pointsPerBrick;
let bricksRemaining = totalBricks;

const paddle = {
  width: 100,
  height: 12,
  x: (canvas.width - 100) / 2,
  y: canvas.height - 30,
  speed: rules.paddleSpeed,
};

const MIN_PADDLE_WIDTH = Number.isFinite(rules.minPaddleWidth)
  ? Math.max(20, rules.minPaddleWidth)
  : 40;
const MAX_PADDLE_WIDTH = 220;
const PADDLE_SHRINK_STEP = Number.isFinite(rules.paddleShrinkStep)
  ? Math.max(1, rules.paddleShrinkStep)
  : 20;

const BALL_RADIUS = 8;
const multiBallTarget = Number.isFinite(rules.multiBallCount)
  ? Math.max(1, rules.multiBallCount)
  : 3;
const SCORE_BOOST_POINTS = 150;
const INVISIBILITY_DURATION = Number.isFinite(rules.invisibilityDuration)
  ? Math.max(30, rules.invisibilityDuration)
  : 240;
const PIERCE_DURATION = Number.isFinite(rules.pierceDuration)
  ? Math.max(30, rules.pierceDuration)
  : 180;
const REVERSE_GRAVITY_THRESHOLD = Number.isFinite(rules.reverseGravityThreshold)
  ? Math.max(1, rules.reverseGravityThreshold)
  : 10;
const GHOST_DURATION_FRAMES = Math.max(
  1,
  Math.floor((rules.ghostDurationMs || 5000) / (1000 / 60))
);
const GHOST_TRAIL_LENGTH = Number.isFinite(rules.ghostTrailLength)
  ? Math.max(5, rules.ghostTrailLength)
  : 30;
const SHAPESHIFT_INTERVAL_FRAMES = Math.max(
  1,
  Math.floor((rules.shapeshiftIntervalMs || 20000) / (1000 / 60))
);
const ECHO_HISTORY_FRAMES = 120;
const TRAIL_LENGTH = 14;
const SHAKE_DURATION = 10;
const SHAKE_MAGNITUDE = 4;
const SOUND_MASTER_GAIN = 0.7;
const AudioContextClass =
  typeof window !== 'undefined'
    ? window.AudioContext || window.webkitAudioContext
    : null;

function createBall({ x, y, dx, dy, color } = {}) {
  const startX = typeof x === 'number' ? x : canvas.width / 2;
  const startY = typeof y === 'number' ? y : canvas.height - 40;
  const startDx = typeof dx === 'number' ? dx : rules.ballSpeed;
  const startDy = typeof dy === 'number' ? dy : -Math.abs(rules.ballSpeed);
  return {
    radius: BALL_RADIUS,
    x: startX,
    y: startY,
    dx: startDx,
    dy: startDy,
    isInvisible: false,
    invisibilityTimer: 0,
    pierceTimer: 0,
    color: color || BASE_BALL_COLOR,
    colorTimer: 0,
    trail: [],
  };
}

let balls = [createBall()];
let audioCtx;
let masterGain;
let isMuted = false;
let lowEffects = false;

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const highScoreEl = document.getElementById('highScore');
const comboEl = document.getElementById('comboMultiplier');
const instructionsEl = document.getElementById('instructions');
const overlayEl = document.getElementById('gameOverlay');
const overlayTitleEl = document.getElementById('overlayTitle');
const overlaySubtitleEl = document.getElementById('overlaySubtitle');
const restartButton = document.getElementById('restartButton');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const muteToggle = document.getElementById('muteToggle');
const fxToggle = document.getElementById('fxToggle');
const touchLeftBtn = document.getElementById('touchLeft');
const touchRightBtn = document.getElementById('touchRight');
const HIGH_SCORE_KEY = 'bricksHighScore';
const SETTINGS_KEY = 'bricksSettings';

let score = 0;
let lives = rules.lives;
let rightPressed = false;
let leftPressed = false;
let animationId;
let isPaused = false;
let isGameOver = false;
let highScore = 0;
let comboCount = 0;
let reverseGravityActive = false;
let ghostTimer = 0;
let ghostTrail = [];
let shapeshiftTimer = SHAPESHIFT_INTERVAL_FRAMES;
let echoScheduled = false;
let frameCounter = 0;
let leadHistory = [];
let shakeTimer = 0;
let isStarted = false;
let touchLeftActive = false;
let touchRightActive = false;
let shieldCharges = 0;

function loadHighScore() {
  if (typeof localStorage === 'undefined') {
    return 0;
  }
  const value = localStorage.getItem(HIGH_SCORE_KEY);
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function loadSettings() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function persistSettings() {
  if (typeof localStorage === 'undefined') return;
  const payload = { isMuted, lowEffects };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
  } catch (e) {
    // ignore
  }
}

function persistHighScore(value) {
  highScore = value;
  if (highScoreEl) {
    highScoreEl.textContent = highScore;
  }
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
  } catch (err) {
    // ignore storage failures
  }
}

function updateHighScore() {
  if (score > highScore) {
    persistHighScore(score);
  }
}

function resetCombo() {
  comboCount = 0;
  if (comboEl) {
    comboEl.textContent = '1x';
  }
}

function updateComboDisplay(multiplier) {
  if (comboEl) {
    comboEl.textContent = `${multiplier}x`;
  }
}

function showOverlay(title, subtitle) {
  if (!overlayEl) return;
  overlayTitleEl.textContent = title;
  overlaySubtitleEl.textContent = subtitle;
  overlayEl.classList.add('active');
}

function hideOverlay() {
  if (!overlayEl) return;
  overlayEl.classList.remove('active');
}

function resetGame() {
  bricks.forEach((row, rIdx) => {
    row.forEach((brick, cIdx) => {
      brick.status = 1;
      const pos = initialBrickLayout[rIdx][cIdx];
      if (pos) {
        brick.x = pos.x;
        brick.y = pos.y;
      }
    });
  });
  bricksRemaining = totalBricks;
  score = 0;
  scoreEl.textContent = score;
  lives = rules.lives;
  livesEl.textContent = lives;
  comboCount = 0;
  updateComboDisplay(1);
  reverseGravityActive = false;
  paddle.width = 100;
  paddle.x = (canvas.width - paddle.width) / 2;
  paddle.y = canvas.height - 30;
  ghostTimer = 0;
  ghostTrail = [];
  shapeshiftTimer = SHAPESHIFT_INTERVAL_FRAMES;
  shakeTimer = 0;
  shieldCharges = 0;
  hitParticles.length = 0;
  leadHistory = [];
  balls = [createBall()];
  isGameOver = false;
  isPaused = false;
  isStarted = true;
  hideOverlay();
  if (pauseButton) pauseButton.textContent = 'Pause';
  cancelAnimationFrame(animationId);
  draw();
}

function startGame() {
  if (isGameOver) {
    resetGame();
    return;
  }
  primeAudio();
  isStarted = true;
  isPaused = false;
  hideOverlay();
  if (pauseButton) pauseButton.textContent = 'Pause';
}

function togglePause() {
  if (isGameOver) return;
  isPaused = !isPaused;
  if (pauseButton) {
    pauseButton.textContent = isPaused ? 'Resume' : 'Pause';
  }
  if (isPaused) {
    showOverlay('Paused', 'Press Space or Resume to continue');
  } else {
    hideOverlay();
  }
}

scoreEl.textContent = score;
livesEl.textContent = lives;
persistHighScore(loadHighScore());
resetCombo();
persistHighScore(loadHighScore());
if (instructionsEl) {
  const instructionPieces = [rules.controls, rules.objective, rules.specialBrickNote].filter(
    Boolean
  );
  instructionPieces.push('Click or press any key once to enable sound.');
  instructionPieces.push('Touch buttons or drag on mobile to move the paddle.');
  instructionsEl.textContent = instructionPieces.join(' ');
}

restartButton?.addEventListener('click', () => {
  resetGame();
});

const storedSettings = loadSettings();
setMute(Boolean(storedSettings.isMuted));
setLowEffects(Boolean(storedSettings.lowEffects));

startButton?.addEventListener('click', () => {
  primeAudio();
  startGame();
});

pauseButton?.addEventListener('click', () => {
  if (!isStarted) {
    startGame();
  } else {
    togglePause();
  }
});

muteToggle?.addEventListener('change', (e) => {
  setMute(e.target.checked);
});

fxToggle?.addEventListener('change', (e) => {
  setLowEffects(e.target.checked);
});

function setTouchActive(dir, active) {
  if (dir === 'left') {
    touchLeftActive = active;
  } else {
    touchRightActive = active;
  }
}

['touchstart', 'mousedown'].forEach((evt) => {
  touchLeftBtn?.addEventListener(evt, (e) => {
    e.preventDefault();
    setTouchActive('left', true);
  });
  touchRightBtn?.addEventListener(evt, (e) => {
    e.preventDefault();
    setTouchActive('right', true);
  });
});

['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach((evt) => {
  touchLeftBtn?.addEventListener(evt, () => setTouchActive('left', false));
  touchRightBtn?.addEventListener(evt, () => setTouchActive('right', false));
});

isPaused = true;
showOverlay('Ready?', 'Press Start to play');
if (pauseButton) {
  pauseButton.textContent = 'Resume';
}

function drawBall(ball) {
  if (ball.isInvisible) {
    return;
  }
  drawBallTrail(ball);
  const skin = getBallSkin(ball.color || BASE_BALL_COLOR);
  if (skin) {
    ctx.save();
    ctx.shadowColor = ball.color || BASE_BALL_COLOR;
    ctx.shadowBlur = 15;
    ctx.drawImage(skin, ball.x - ball.radius, ball.y - ball.radius, ball.radius * 2, ball.radius * 2);
    ctx.restore();
  } else {
    const gradient = ctx.createRadialGradient(
      ball.x - ball.radius * 0.4,
      ball.y - ball.radius * 0.4,
      ball.radius * 0.2,
      ball.x,
      ball.y,
      ball.radius * 1.4
    );
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.35, ball.color || BASE_BALL_COLOR);
    gradient.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.save();
    ctx.shadowColor = ball.color || BASE_BALL_COLOR;
    ctx.shadowBlur = 20;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (ball.pierceTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.7, 0.3 + ball.pierceTimer / (PIERCE_DURATION * 2));
    ctx.strokeStyle = effectColors.pierce;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBallTrail(ball) {
  if (!ball.trail || ball.trail.length === 0) {
    return;
  }
  for (let i = ball.trail.length - 1; i >= 0; i -= 1) {
    const t = ball.trail[i];
    const alpha = (i + 1) / ball.trail.length;
    const size = ball.radius * (0.6 + alpha * 0.8);
    ctx.save();
    ctx.globalAlpha = 0.2 * alpha;
    const grad = ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, size);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, ball.color || BASE_BALL_COLOR);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(t.x, t.y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPaddle() {
  ctx.save();
  ctx.shadowColor = 'rgba(34, 211, 238, 0.6)';
  ctx.shadowBlur = 25;
  if (paddleSkin) {
    ctx.drawImage(paddleSkin, paddle.x, paddle.y, paddle.width, paddle.height);
  } else {
    const gradient = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x, paddle.y + paddle.height);
    gradient.addColorStop(0, '#22d3ee');
    gradient.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = gradient;
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = getPattern('#22d3ee');
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
  }
  ctx.restore();

  if (ghostTimer > 0 && ghostTrail.length) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.fillRect(ghostTrail[0], paddle.y, paddle.width, paddle.height);
  }
}

const effectColors = {
  shrinkPaddle: '#facc15',
  multiBall: '#f472b6',
  invisibility: '#a855f7',
  echo: '#38bdf8',
  widenPaddle: '#22d3ee',
  slowBall: '#67e8f9',
  speedBall: '#ef4444',
  shield: '#38bdf8',
  scoreBoost: '#f59e0b',
  pierce: '#84cc16',
};

const hitParticles = [];

function fillColorForBrick(brick) {
  const effectColor = brick.effect && effectColors[brick.effect];
  return effectColor || BRICK_BASE_COLOR;
}

function emitHitParticles(brick, color) {
  const count = lowEffects ? 6 : 14;
  for (let i = 0; i < count; i += 1) {
    hitParticles.push({
      x: brick.x + brick.width / 2,
      y: brick.y + brick.height / 2,
      dx: (Math.random() * 2 - 1) * 4,
      dy: (Math.random() * 2 - 1) * 4,
      life: 30 + Math.random() * 10,
      color,
      size: 2 + Math.random() * 2,
      useDecal: Boolean(decalTex) && Math.random() > 0.5,
    });
  }
}

function drawParticles() {
  for (let i = hitParticles.length - 1; i >= 0; i -= 1) {
    const p = hitParticles[i];
    p.life -= 1;
    p.x += p.dx;
    p.y += p.dy;
    if (p.life <= 0) {
      hitParticles.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / 40);
    ctx.globalCompositeOperation = 'lighter';
    if (p.useDecal && decalTex) {
      const size = p.size * 6;
      ctx.drawImage(decalTex, p.x - size / 2, p.y - size / 2, size, size);
    } else {
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.4, p.color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBricks() {
  bricks.forEach((row) => {
    row.forEach((brick) => {
      if (brick.status === 1) {
        const effectColor = brick.effect && effectColors[brick.effect];
        const fillColor = effectColor || '#22c55e';
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 12;
        const skin =
          (brick.effect && powerBrickSkins[brick.effect]) ||
          brickSkin ||
          null;
        if (skin) {
          ctx.drawImage(skin, brick.x, brick.y, brick.width, brick.height);
        } else {
          const gradient = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + brick.height);
          gradient.addColorStop(0, '#ffffff20');
          gradient.addColorStop(0.4, fillColor);
          gradient.addColorStop(1, '#0f172a');
          ctx.fillStyle = gradient;
          ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = getPattern(fillColor);
          ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(brick.x + 2, brick.y + 2, brick.width - 4, 4);
        ctx.restore();
      }
    });
  });
}

function draw() {
  frameCounter += 1;
  if (ghostTimer > 0) {
    ghostTimer -= 1;
  }
  if (shapeshiftTimer > 0 && !isGameOver) {
    shapeshiftTimer -= 1;
    if (shapeshiftTimer === 0) {
      reshuffleBricks();
      shapeshiftTimer = SHAPESHIFT_INTERVAL_FRAMES;
    }
  }

  if (isPaused) {
    animationId = requestAnimationFrame(draw);
    return;
  }
  const shakeX =
    !lowEffects && shakeTimer > 0 ? (Math.random() * 2 - 1) * SHAKE_MAGNITUDE : 0;
  const shakeY =
    !lowEffects && shakeTimer > 0 ? (Math.random() * 2 - 1) * SHAKE_MAGNITUDE : 0;
  if (shakeTimer > 0) {
    shakeTimer -= 1;
  }
  const bgGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGradient.addColorStop(0, '#0b1220');
  bgGradient.addColorStop(1, '#020617');
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < canvas.height; y += 32) {
    ctx.fillRect(0, y, canvas.width, 1);
  }
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBricks();
  drawPaddle();
  if (shieldCharges > 0) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = 'rgba(56,189,248,0.6)';
    const barrierY = reverseGravityActive ? 4 : canvas.height - 8;
    ctx.fillRect(0, barrierY, canvas.width, 6);
    ctx.restore();
  }
  drawParticles();

  let lifeLostThisFrame = false;
  for (let i = balls.length - 1; i >= 0; i -= 1) {
    const ball = balls[i];
    const { active, lifeLost } = updateBall(ball, i);
    if (lifeLost) {
      lifeLostThisFrame = true;
      break;
    }
    if (active) {
      drawBall(ball);
    }
  }

  if (!lifeLostThisFrame) {
    handlePaddleInput();
  }

  ghostTrail.unshift(paddle.x);
  if (ghostTrail.length > GHOST_TRAIL_LENGTH) {
    ghostTrail.length = GHOST_TRAIL_LENGTH;
  }

  ctx.restore();

  ctx.save();
  const vignette = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    Math.min(canvas.width, canvas.height) / 3,
    canvas.width / 2,
    canvas.height / 2,
    Math.max(canvas.width, canvas.height)
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  animationId = requestAnimationFrame(draw);
}

function handlePaddleInput() {
  const moveRight = rightPressed || touchRightActive;
  const moveLeft = leftPressed || touchLeftActive;
  if (moveRight && paddle.x + paddle.width < canvas.width) {
    paddle.x += paddle.speed;
  } else if (moveLeft && paddle.x > 0) {
    paddle.x -= paddle.speed;
  }
}

function updateBall(ball, index) {
  ball.x += ball.dx;
  ball.y += ball.dy;
  ball.trail.push({ x: ball.x, y: ball.y });
  const maxTrail = lowEffects ? Math.max(4, Math.floor(TRAIL_LENGTH / 2)) : TRAIL_LENGTH;
  if (ball.trail.length > maxTrail) {
    ball.trail.shift();
  }

  if (index === 0) {
    leadHistory.push({ x: ball.x, y: ball.y, dx: ball.dx, dy: ball.dy });
    if (leadHistory.length > ECHO_HISTORY_FRAMES) {
      leadHistory.shift();
    }
  }

  if (ball.colorTimer > 0) {
    ball.colorTimer -= 1;
    if (ball.colorTimer <= 0) {
      ball.color = BASE_BALL_COLOR;
    }
  }

  if (ball.pierceTimer > 0) {
    ball.pierceTimer -= 1;
  }

  if (ball.isInvisible && ball.invisibilityTimer > 0) {
    ball.invisibilityTimer -= 1;
    if (ball.invisibilityTimer <= 0) {
      ball.isInvisible = false;
      ball.invisibilityTimer = 0;
    }
  }

  if (ball.x + ball.radius > canvas.width || ball.x - ball.radius < 0) {
    ball.dx *= -1;
  }

  if (!reverseGravityActive) {
    if (ball.y - ball.radius < 0) {
      ball.dy *= -1;
    }
  } else if (ball.y + ball.radius > canvas.height) {
    ball.dy *= -1;
  }

  detectCollisions(ball);

  if (!reverseGravityActive && ball.y + ball.radius > paddle.y) {
    if (ball.x > paddle.x && ball.x < paddle.x + paddle.width) {
      const collidePoint = ball.x - (paddle.x + paddle.width / 2);
      const normalized = collidePoint / (paddle.width / 2);
      const maxBounce = Math.PI / 3;
      const bounceAngle = normalized * maxBounce;
      const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
      ball.dx = speed * Math.sin(bounceAngle);
      ball.dy = -Math.abs(speed * Math.cos(bounceAngle));
      playSound('paddle');
    } else if (ball.y + ball.radius > canvas.height) {
      if (tryShieldBounce(ball, false)) {
        return { active: true, lifeLost: false };
      }
      const lifeLost = handleBallLost(index);
      return { active: false, lifeLost };
    }
  }

  if (reverseGravityActive && ball.y - ball.radius < paddle.height) {
    if (ball.x > paddle.x && ball.x < paddle.x + paddle.width) {
      const collidePoint = ball.x - (paddle.x + paddle.width / 2);
      const normalized = collidePoint / (paddle.width / 2);
      const maxBounce = Math.PI / 3;
      const bounceAngle = normalized * maxBounce;
      const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
      ball.dx = speed * Math.sin(bounceAngle);
      ball.dy = Math.abs(speed * Math.cos(bounceAngle));
      playSound('paddle');
    } else if (ball.y - ball.radius < 0) {
      if (tryShieldBounce(ball, true)) {
        return { active: true, lifeLost: false };
      }
      const lifeLost = handleBallLost(index);
      return { active: false, lifeLost };
    }
  }

  if (ghostTimer > 0 && ghostTrail.length > 0) {
    const ghostX = ghostTrail[0];
    const ghostY = paddle.y;
  if (
    ball.y + ball.radius > ghostY &&
    ball.y - ball.radius < ghostY + paddle.height &&
    ball.x > ghostX &&
    ball.x < ghostX + paddle.width
  ) {
    const collidePoint = ball.x - (ghostX + paddle.width / 2);
    const normalized = collidePoint / (paddle.width / 2);
    const maxBounce = Math.PI / 3;
    const bounceAngle = normalized * maxBounce;
    const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
    ball.dx = speed * Math.sin(bounceAngle);
    ball.dy = reverseGravityActive ? Math.abs(speed * Math.cos(bounceAngle)) : -Math.abs(speed * Math.cos(bounceAngle));
    playSound('paddle');
  }
  }

  return { active: true, lifeLost: false };
}

function detectCollisions(ball) {
  bricks.forEach((row) => {
    row.forEach((brick) => {
      if (brick.status === 1) {
        if (
          ball.x > brick.x &&
          ball.x < brick.x + brick.width &&
          ball.y > brick.y &&
          ball.y < brick.y + brick.height
        ) {
          const shouldBounce = ball.pierceTimer <= 0;
          if (shouldBounce) {
            ball.dy *= -1;
          }
          brick.status = 0;
          playSound('brick');

          const effectColor = brick.effect ? effectColors[brick.effect] : null;
          const colorMatch = effectColor && ball.color === effectColor;
          if (brick.effect) {
            applyBrickEffect(brick.effect, ball, colorMatch);
          }
          if (effectColor) {
            ball.color = effectColor;
            ball.colorTimer = COLOR_BOOST_FRAMES;
          }
          comboCount += 1;
          const comboMultiplier = 1 + Math.floor((comboCount - 1) / 3);
          const gainedPoints = pointsPerBrick * comboMultiplier;
          score += gainedPoints;
          scoreEl.textContent = score;
          shakeTimer = lowEffects ? 0 : SHAKE_DURATION;
          updateHighScore();
          updateComboDisplay(comboMultiplier);
          bricksRemaining -= 1;
          emitHitParticles(brick, effectColor || fillColorForBrick(brick));
          if (!reverseGravityActive && bricksRemaining <= REVERSE_GRAVITY_THRESHOLD) {
            activateReverseGravity();
          }
          if (comboCount >= 6 && ghostTimer <= 0) {
            activateGhostPaddle();
          }
          if (bricksRemaining === 0) {
            endGame('You cleared the wall!');
          }
        }
      }
    });
  });
}

function applyBrickEffect(effect, sourceBall, colorMatch = false) {
  if (effect === 'shrinkPaddle') {
    const step = colorMatch ? PADDLE_SHRINK_STEP * 2 : PADDLE_SHRINK_STEP;
    paddle.width = Math.max(MIN_PADDLE_WIDTH, paddle.width - step);
    if (paddle.x + paddle.width > canvas.width) {
      paddle.x = canvas.width - paddle.width;
    }
    playSound('power');
  } else if (effect === 'multiBall') {
    addExtraBalls(sourceBall);
    if (colorMatch) {
      addExtraBalls(sourceBall);
    }
    playSound('multiBall');
  } else if (effect === 'invisibility') {
    applyInvisibility(sourceBall, colorMatch);
    playSound('power');
  } else if (effect === 'echo') {
    spawnEchoBall();
  } else if (effect === 'widenPaddle') {
    const step = colorMatch ? PADDLE_SHRINK_STEP * 2 : PADDLE_SHRINK_STEP;
    paddle.width = Math.min(MAX_PADDLE_WIDTH, paddle.width + step);
    playSound('power');
  } else if (effect === 'slowBall') {
    scaleBallSpeed(sourceBall, colorMatch ? 0.6 : 0.8);
    playSound('power');
  } else if (effect === 'speedBall') {
    scaleBallSpeed(sourceBall, colorMatch ? 1.5 : 1.2);
    playSound('power');
  } else if (effect === 'pierce') {
    applyPierce(sourceBall, colorMatch);
    playSound('pierce');
  } else if (effect === 'shield') {
    const bonus = colorMatch ? 2 : 1;
    shieldCharges = Math.min(shieldCharges + bonus, 3);
    playSound('power');
  } else if (effect === 'scoreBoost') {
    const bonus = colorMatch ? SCORE_BOOST_POINTS * 2 : SCORE_BOOST_POINTS;
    score += bonus;
    scoreEl.textContent = score;
    updateHighScore();
    playSound('power');
  }
}

function applyInvisibility(ball, boosted) {
  if (!ball) {
    return;
  }
  ball.isInvisible = true;
  ball.invisibilityTimer = boosted ? INVISIBILITY_DURATION * 2 : INVISIBILITY_DURATION;
}

function applyPierce(ball, boosted) {
  if (!ball) {
    return;
  }
  const duration = boosted ? PIERCE_DURATION * 2 : PIERCE_DURATION;
  ball.pierceTimer = Math.max(ball.pierceTimer || 0, duration);
}

function scaleBallSpeed(ball, factor) {
  if (!ball || !Number.isFinite(factor)) return;
  const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy) || 1;
  const target = Math.max(0.5, Math.min(speed * factor, 18));
  const dir = { x: ball.dx / speed, y: ball.dy / speed };
  ball.dx = dir.x * target;
  ball.dy = dir.y * target;
}

function activateReverseGravity() {
  reverseGravityActive = true;
  paddle.y = 10;
  balls.forEach((b) => {
    b.dy = -Math.abs(b.dy);
  });
}

function activateGhostPaddle() {
  ghostTimer = GHOST_DURATION_FRAMES;
  ghostTrail = [];
}

function reshuffleBricks() {
  const activeBricks = [];
  bricks.forEach((row) => {
    row.forEach((brick) => {
      if (brick.status === 1) {
        activeBricks.push(brick);
      }
    });
  });
  const positions = [];
  for (let r = 0; r < brickConfig.rows; r += 1) {
    for (let c = 0; c < brickConfig.cols; c += 1) {
      positions.push({
        x: c * (brickWidth + brickPadding) + offsetLeft,
        y: r * (brickHeight + brickPadding) + offsetTop,
      });
    }
  }
  const shuffled = shuffleArray(positions);
  const count = Math.min(activeBricks.length, shuffled.length);
  for (let i = 0; i < count; i += 1) {
    activeBricks[i].x = shuffled[i].x;
    activeBricks[i].y = shuffled[i].y;
  }
}

function spawnEchoBall() {
  const snapshot = leadHistory[leadHistory.length - 1] || balls[0];
  if (!snapshot) return;
  balls.push(
    createBall({
      x: snapshot.x,
      y: snapshot.y,
      dx: snapshot.dx,
      dy: snapshot.dy,
      color: ECHO_BALL_COLOR,
    })
  );
  playSound('echo');
}

function addExtraBalls(originBall) {
  if (!originBall) {
    return;
  }
  if (balls.length >= multiBallTarget) {
    return;
  }
  const needed = multiBallTarget - balls.length;
  const baseSpeed = Math.sqrt(originBall.dx * originBall.dx + originBall.dy * originBall.dy) || rules.ballSpeed;
  for (let i = 0; i < needed; i += 1) {
    const dx = (Math.random() * 2 - 1) * baseSpeed;
    const dy = -Math.abs(Math.sqrt(Math.max(baseSpeed * baseSpeed - dx * dx, 0)) || baseSpeed);
    balls.push(createBall({ x: originBall.x, y: originBall.y, dx, dy }));
  }
}

function handleBallLost(index) {
  balls.splice(index, 1);
  if (balls.length === 0) {
    loseLife();
    return true;
  }
  return false;
}

function loseLife() {
  resetCombo();
  lives -= 1;
  livesEl.textContent = lives;
  ghostTimer = 0;
  ghostTrail = [];
  playSound('lifeLost');
  if (lives === 0) {
    endGame('Game Over');
  } else {
    resetBall();
  }
}

function resetBall() {
  balls = [createBall()];
  leadHistory = [];
  paddle.x = (canvas.width - paddle.width) / 2;
  shieldCharges = 0;
}

function tryShieldBounce(ball, atTop) {
  if (shieldCharges <= 0) return false;
  shieldCharges -= 1;
  const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy) || rules.ballSpeed;
  ball.dy = atTop ? Math.abs(speed) : -Math.abs(speed);
  playSound('shield');
  return true;
}

function endGame(message) {
  cancelAnimationFrame(animationId);
  isPaused = true;
  isGameOver = true;
  showOverlay(message, 'Press Play Again');
  if (message.toLowerCase().includes('clear')) {
    playSound('win');
  } else {
    playSound('gameOver');
  }
}

function keyDownHandler(e) {
  if (e.key === 'ArrowRight' || e.key === 'Right') {
    rightPressed = true;
  } else if (e.key === 'ArrowLeft' || e.key === 'Left') {
    leftPressed = true;
  }
}

function keyUpHandler(e) {
  if (e.key === 'ArrowRight' || e.key === 'Right') {
    rightPressed = false;
  } else if (e.key === 'ArrowLeft' || e.key === 'Left') {
    leftPressed = false;
  }
}

function mouseMoveHandler(e) {
  const relativeX = e.clientX - canvas.getBoundingClientRect().left;
  if (relativeX > 0 && relativeX < canvas.width) {
    paddle.x = relativeX - paddle.width / 2;
  }
}

function pointerMoveHandler(e) {
  const rect = canvas.getBoundingClientRect();
  const relativeX = e.clientX - rect.left;
  if (relativeX > 0 && relativeX < canvas.width) {
    paddle.x = relativeX - paddle.width / 2;
  }
}

document.addEventListener('keydown', keyDownHandler);
document.addEventListener('keyup', keyUpHandler);
document.addEventListener('mousemove', mouseMoveHandler);
canvas.addEventListener('pointermove', pointerMoveHandler);
document.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    if (!isStarted) {
      startGame();
    } else {
      togglePause();
    }
  }
});

function primeAudio() {
  ensureAudio();
}

document.addEventListener('pointerdown', primeAudio, { once: true });
document.addEventListener('keydown', primeAudio, { once: true });
document.getElementById('gameCanvas')?.addEventListener('click', primeAudio, { once: true });

resetBall();
draw();
  
