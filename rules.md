# Bricks Game Rules

## Objective
- [x] Clear every gleaming, stubborn, resilient brick on the screen without letting the ball fall past the paddle.
- [x] Each brick awards 10 points; destroying them all wins the game.
- [x] There are special blocks which give you powers. Implement these powers
  - [x] a block which makes the paddle smaller when it is hit
  - [x] that block appears in a random spot on the wall each round
  - [x] another block adds enough balls to reach three in the air
  - [x] you only lose a life when the very last ball falls
  - [x] a block that makes the ball invisible
  - [x] a block that lets the ball pierce straight through bricks for a brief burst
- [x] Reverse-Gravity Finale: flip gravity for the last 10 bricks so the ball falls upward and you must catch it at the top edge.
- [ ] Time-Dilation Chain: removed (no slow-motion on hit chains).
- [x] Ghost Paddle Shadow: trigger a phantom paddle that mirrors your last movement trail for 5 seconds to rescue near-misses.
- [x] Shapeshift Wall: every 20 seconds the remaining bricks rearrange into a new pattern, forcing you to adapt mid-round.
- [x] Color Surge: matching the ball color to a power brick color doubles its effect duration for that hit window.
- [x] Echo Ball: your next serve spawns a delayed “echo” ball that follows the original path 1 second later for surprise double-hits.
- [x] Track and surface a persistent high score so players see their best effort.
- [x] Reward consecutive brick hits with a combo multiplier that boosts the score.
- [x] Allow pausing/resuming the game so players can take a break without losing progress.

## Player Resources
- [x] Start with 3 lives.
- [x] Missing the ball reduces a life and resets its position.
- [x] Game over when lives reach zero.

## Controls
- [x] Move the paddle using the left/right arrow keys or by moving the mouse over the canvas.
- [x] The paddle deflects the ball, and the angle depends on where the ball hits the paddle.

## Difficulty Settings (modifiable in `rules.js`)
- [x] Rows/columns: 5 × 9 grid.
- [x] Paddle speed: 6 pixels per frame.
- [x] Ball speed: 3 pixels per frame.
- [x] Paddle shrink step: 20 pixels (configurable along with minimum width).
- [x] Multi-ball power tops out at 3 simultaneous balls.
- [x] Canvas size is configurable so the grid can stretch to any resolution.

## Flow
1. Ball launches from just above the paddle.
2. Bounce the ball to destroy bricks while keeping it in play.
3. Score updates after each brick; reaching the maximum score shows the victory message.
