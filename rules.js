/*
 * Gameplay rules for the bricks clone.
 * Updating this file lets us tweak difficulty and messaging without touching game logic.
 */
window.bricksGameRules = {
  name: 'Brick Breaker Classic',
  lives: 3,
  pointsPerBrick: 10,
  rows: 12,
  cols: 12,
  paddleSpeed: 10,
  ballSpeed: 10,
  controls: 'Move the paddle with the mouse or arrow keys to keep the ball in play.',
  objective: 'The goal is to clear every brick before running out of lives.',
  specialBrickNote:
    'Orange bricks shrink the paddle, magenta bricks add extra balls, violet bricks make the ball invisible, and blue bricks spawn an echo ball that trails your last shot. Combos multiply every three consecutive hits, Space pauses/resumes, and new twists unlock as you play.',
  powerBrickEffect: 'shrinkPaddle',
  powerBricks: [],
  randomPowerBricks: 3,
  randomPowerEffects: ['shrinkPaddle', 'multiBall', 'invisibility', 'echo'],
  paddleShrinkStep: 20,
  minPaddleWidth: 40,
  multiBallCount: 3,
  invisibilityDuration: 240,
  canvasWidth: 1024,
  canvasHeight: 840,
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
