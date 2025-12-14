const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const defaultRules = {
  lives: 3,
  pointsPerBrick: 10,
  rows: 5,
  cols: 9,
  paddleSpeed: 6,
  ballSpeed: 3,
  controls: 'Use the mouse or arrow keys to move the paddle.',
  objective: 'Clear every brick before you lose all lives.',
  specialBrickNote: 'Orange bricks shrink the paddle and magenta bricks add extra balls—both spawn randomly.',
  powerBrickEffect: 'shrinkPaddle',
  powerBricks: [],
  randomPowerBricks: 2,
  randomPowerEffects: ['shrinkPaddle', 'multiBall'],
  paddleShrinkStep: 20,
  minPaddleWidth: 40,
  multiBallCount: 3,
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

const bricks = [];
for (let r = 0; r < brickConfig.rows; r += 1) {
  bricks[r] = [];
  for (let c = 0; c < brickConfig.cols; c += 1) {
    const key = `${r}-${c}`;
    bricks[r][c] = {
      x: c * (brickWidth + brickPadding) + offsetLeft,
      y: r * (brickHeight + brickPadding) + offsetTop,
      width: brickWidth,
      height: brickHeight,
      status: 1,
      effect: powerBrickMap.get(key),
    };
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
const PADDLE_SHRINK_STEP = Number.isFinite(rules.paddleShrinkStep)
  ? Math.max(1, rules.paddleShrinkStep)
  : 20;

const BALL_RADIUS = 8;
const multiBallTarget = Number.isFinite(rules.multiBallCount)
  ? Math.max(1, rules.multiBallCount)
  : 3;
const INVISIBILITY_DURATION = Number.isFinite(rules.invisibilityDuration)
  ? Math.max(30, rules.invisibilityDuration)
  : 240;
const REVERSE_GRAVITY_THRESHOLD = Number.isFinite(rules.reverseGravityThreshold)
  ? Math.max(1, rules.reverseGravityThreshold)
  : 10;
const TIME_CHAIN_HITS = Number.isFinite(rules.timeChainHits) ? rules.timeChainHits : 3;
const TIME_CHAIN_WINDOW_FRAMES = Math.max(
  1,
  Math.floor((rules.timeChainWindowMs || 2000) / (1000 / 60))
);
const TIME_SLOW_FRAMES = Math.max(
  1,
  Math.floor((rules.timeSlowDurationMs || 1500) / (1000 / 60))
);
const TIME_SLOW_FACTOR = Number.isFinite(rules.timeSlowFactor) ? rules.timeSlowFactor : 0.5;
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
    color: color || BASE_BALL_COLOR,
    colorTimer: 0,
  };
}

let balls = [createBall()];

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const highScoreEl = document.getElementById('highScore');
const comboEl = document.getElementById('comboMultiplier');
const instructionsEl = document.getElementById('instructions');
const overlayEl = document.getElementById('gameOverlay');
const overlayTitleEl = document.getElementById('overlayTitle');
const overlaySubtitleEl = document.getElementById('overlaySubtitle');
const restartButton = document.getElementById('restartButton');
const HIGH_SCORE_KEY = 'bricksHighScore';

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
let timeSlowTimer = 0;
let hitFrames = [];
let ghostTimer = 0;
let ghostTrail = [];
let shapeshiftTimer = SHAPESHIFT_INTERVAL_FRAMES;
let echoScheduled = false;
let frameCounter = 0;
let leadHistory = [];

function loadHighScore() {
  if (typeof localStorage === 'undefined') {
    return 0;
  }
  const value = localStorage.getItem(HIGH_SCORE_KEY);
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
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

function togglePause() {
  if (isGameOver) return;
  isPaused = !isPaused;
  if (isPaused) {
    showOverlay('Paused', 'Press Space to resume');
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
  instructionsEl.textContent = instructionPieces.join(' ');
}

restartButton?.addEventListener('click', () => {
  window.location.reload();
});

function drawBall(ball) {
  if (ball.isInvisible) {
    return;
  }
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = ball.color || '#f97316';
  ctx.fill();
  ctx.closePath();
}

function drawPaddle() {
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);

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
};

function drawBricks() {
  bricks.forEach((row) => {
    row.forEach((brick) => {
      if (brick.status === 1) {
        const effectColor = brick.effect && effectColors[brick.effect];
        const fillColor = effectColor || '#22c55e';
        ctx.fillStyle = fillColor;
        ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
      }
    });
  });
}

function draw() {
  frameCounter += 1;
  if (timeSlowTimer > 0) {
    timeSlowTimer -= 1;
  }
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
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBricks();
  drawPaddle();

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

  animationId = requestAnimationFrame(draw);
}

function handlePaddleInput() {
  if (rightPressed && paddle.x + paddle.width < canvas.width) {
    paddle.x += paddle.speed;
  } else if (leftPressed && paddle.x > 0) {
    paddle.x -= paddle.speed;
  }
}

function updateBall(ball, index) {
  const speedFactor = timeSlowTimer > 0 ? TIME_SLOW_FACTOR : 1;
  ball.x += ball.dx * speedFactor;
  ball.y += ball.dy * speedFactor;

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
    } else if (ball.y + ball.radius > canvas.height) {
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
    } else if (ball.y - ball.radius < 0) {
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
          ball.dy *= -1;
          brick.status = 0;
          const nowFrame = frameCounter;
          hitFrames.push(nowFrame);
          while (hitFrames.length && nowFrame - hitFrames[0] > TIME_CHAIN_WINDOW_FRAMES) {
            hitFrames.shift();
          }
          if (hitFrames.length >= TIME_CHAIN_HITS) {
            timeSlowTimer = TIME_SLOW_FRAMES;
            hitFrames.length = 0;
          }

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
          updateHighScore();
          updateComboDisplay(comboMultiplier);
          bricksRemaining -= 1;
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
  } else if (effect === 'multiBall') {
    addExtraBalls(sourceBall);
    if (colorMatch) {
      addExtraBalls(sourceBall);
    }
  } else if (effect === 'invisibility') {
    applyInvisibility(sourceBall, colorMatch);
  } else if (effect === 'echo') {
    spawnEchoBall();
  }
}

function applyInvisibility(ball, boosted) {
  if (!ball) {
    return;
  }
  ball.isInvisible = true;
  ball.invisibilityTimer = boosted ? INVISIBILITY_DURATION * 2 : INVISIBILITY_DURATION;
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
}

function endGame(message) {
  cancelAnimationFrame(animationId);
  isPaused = true;
  isGameOver = true;
  showOverlay(message, 'Press Play Again');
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

document.addEventListener('keydown', keyDownHandler);
document.addEventListener('keyup', keyUpHandler);
document.addEventListener('mousemove', mouseMoveHandler);
document.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    togglePause();
  }
});

resetBall();
draw();
  
