// Deterministic Sub-Stepped Air Hockey Physics & AI Engine
// Virtual arena coordinates: 600 x 1000 (Player 1 = Bottom, Player 2 = Top)

const ARENA = {
  W: 600,
  H: 1000,
  WALL: 18,
  CORNER_R: 72,
  GOAL_W: 215,
  PUCK_R: 22,
  PADDLE_R: 57,
  MAX_PUCK_SPEED: 1280,
  HYPER_SPEED: 840,
  FRICTION: 0.9945, // per 60Hz frame equivalent
  WALL_RESTITUTION: 0.9,
  PADDLE_RESTITUTION: 0.78,
  SUBSTEPS: 5,
};

const POWERUP_TYPES = [
  { id: 'giant', label: 'GIANT STRIKER', color: '#00f3ff', duration: 7.5 },
  { id: 'turbo', label: 'TURBO PUCK', color: '#ffd447', duration: 6.0 },
  { id: 'shield', label: 'GOAL SHIELD', color: '#5dffb8', duration: 8.0 },
];

class HockeySimulation {
  constructor() {
    this.resetMatch(7, 'classic');
  }

  resetMatch(targetScore = 7, ruleset = 'classic') {
    this.targetScore = targetScore;
    this.ruleset = ruleset; // 'classic' | 'arcade'
    this.score1 = 0;
    this.score2 = 0;
    this.phase = 'idle'; // 'idle' | 'countdown' | 'playing' | 'goal' | 'finished'
    this.phaseTimer = 0;
    this.countdownVal = 3;
    this.lastScorer = 0; // 1 or 2
    this.winner = 0;

    // Match telemetry stats
    this.stats = {
      hits: 0,
      hyperShots: 0,
      topSpeed: 0,
      rallies: 0,
    };

    // Power-up state (Arcade Overdrive mode)
    this.powerOrb = null;
    this.powerSpawnTimer = 6.5;
    this.effects = {
      1: { giant: 0, shield: 0 },
      2: { giant: 0, shield: 0 },
      turboPuck: 0,
    };

    this.puck = {
      x: ARENA.W / 2,
      y: ARENA.H / 2,
      vx: 0,
      vy: 0,
      r: ARENA.PUCK_R,
      lastHitter: 0,
      isHyper: false,
      spin: 0,
    };

    this.p1 = {
      x: ARENA.W / 2,
      y: ARENA.H - 150,
      vx: 0,
      vy: 0,
      tx: ARENA.W / 2,
      ty: ARENA.H - 150,
      r: ARENA.PADDLE_R,
      hitCooldown: 0,
    };

    this.p2 = {
      x: ARENA.W / 2,
      y: 150,
      vx: 0,
      vy: 0,
      tx: ARENA.W / 2,
      ty: 150,
      r: ARENA.PADDLE_R,
      hitCooldown: 0,
    };

    this.aiTarget = { x: ARENA.W / 2, y: 150 };
    this.stuckTimer = 0;
    this.aiDirector = {
      roll: Math.random(),
      shotTracking: false,
      shotSlip: false,
      slipSide: 1,
    };
  }

  startCountdown(serveTo = 0) {
    this.phase = 'countdown';
    this.phaseTimer = 2.1;
    this.countdownVal = 3;
    this.resetPositions(serveTo);
  }

  resetPositions(serveTo = 0) {
    this.p1.x = ARENA.W / 2;
    this.p1.y = ARENA.H - 145;
    this.p1.vx = 0;
    this.p1.vy = 0;
    this.p1.tx = this.p1.x;
    this.p1.ty = this.p1.y;
    this.p1.hitCooldown = 0;

    this.p2.x = ARENA.W / 2;
    this.p2.y = 145;
    this.p2.vx = 0;
    this.p2.vy = 0;
    this.p2.tx = this.p2.x;
    this.p2.ty = this.p2.y;
    this.p2.hitCooldown = 0;

    this.puck.x = ARENA.W / 2;
    if (serveTo === 1) {
      this.puck.y = ARENA.H / 2 + 85;
    } else if (serveTo === 2) {
      this.puck.y = ARENA.H / 2 - 85;
    } else {
      this.puck.y = ARENA.H / 2;
    }
    this.puck.vx = 0;
    this.puck.vy = 0;
    this.puck.isHyper = false;
    this.puck.lastHitter = 0;
    this.stuckTimer = 0;
  }

  setTarget(playerNum, x, y) {
    const p = playerNum === 1 ? this.p1 : this.p2;
    const r = this.getPaddleRadius(playerNum);
    const minX = ARENA.WALL + r;
    const maxX = ARENA.W - ARENA.WALL - r;
    const minY = playerNum === 1 ? ARENA.H / 2 + r + 4 : ARENA.WALL + r;
    const maxY = playerNum === 1 ? ARENA.H - ARENA.WALL - r : ARENA.H / 2 - r - 4;

    p.tx = Math.max(minX, Math.min(maxX, x));
    p.ty = Math.max(minY, Math.min(maxY, y));
  }

  getPaddleRadius(playerNum) {
    return this.effects[playerNum].giant > 0 ? ARENA.PADDLE_R * 1.32 : ARENA.PADDLE_R;
  }

  // Step simulation by dt seconds; returns array of discrete events for audio/VFX/network
  step(dt, options = {}) {
    const events = [];
    const { aiDifficulty = null, attractMode = false } = options;

    // Decay active power-up timers
    for (const pNum of [1, 2]) {
      if (this.effects[pNum].giant > 0) this.effects[pNum].giant = Math.max(0, this.effects[pNum].giant - dt);
      if (this.effects[pNum].shield > 0) this.effects[pNum].shield = Math.max(0, this.effects[pNum].shield - dt);
    }
    if (this.effects.turboPuck > 0) this.effects.turboPuck = Math.max(0, this.effects.turboPuck - dt);

    this.p1.r = this.getPaddleRadius(1);
    this.p2.r = this.getPaddleRadius(2);

    if (this.phase === 'countdown') {
      const prevCount = this.countdownVal;
      this.phaseTimer -= dt;
      this.countdownVal = Math.max(0, Math.ceil(this.phaseTimer / 0.7));
      if (this.countdownVal !== prevCount && this.countdownVal > 0) {
        events.push({ type: 'countdown', value: this.countdownVal });
      }
      this._movePaddleTowardTarget(this.p1, dt, 1);
      if (!aiDifficulty && !attractMode) {
        this._movePaddleTowardTarget(this.p2, dt, 2);
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'playing';
        events.push({ type: 'countdown', value: 0 });
      }
      return events;
    }

    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      // Allow paddles to keep drifting smoothly during goal celebration
      this._movePaddleTowardTarget(this.p1, dt, 1);
      if (!aiDifficulty && !attractMode) this._movePaddleTowardTarget(this.p2, dt, 2);
      if (this.phaseTimer <= 0) {
        if (attractMode) {
          this.score1 = 0;
          this.score2 = 0;
          this.startCountdown(Math.random() < 0.5 ? 1 : 2);
          this.phase = 'playing';
          this.puck.vx = (Math.random() - 0.5) * 260;
          this.puck.vy = this.puck.y < ARENA.H / 2 ? -220 : 220;
        } else if (this.score1 >= this.targetScore || this.score2 >= this.targetScore) {
          this.phase = 'finished';
          this.winner = this.score1 >= this.targetScore ? 1 : 2;
          events.push({ type: 'match_end', winner: this.winner });
        } else {
          const serveTo = this.lastScorer === 1 ? 2 : 1;
          this.startCountdown(serveTo);
          events.push({ type: 'countdown', value: 3 });
        }
      }
      return events;
    }

    if (this.phase !== 'playing') {
      return events;
    }

    // AI Decision
    if (attractMode) {
      this._updateAI(dt, 'pro', 1, true);
      this._updateAI(dt, 'pro', 2, true);
    } else if (aiDifficulty) {
      this._updateAI(dt, aiDifficulty, 2, false);
    }

    // Arcade Power-Up Orb Spawning
    if (this.ruleset === 'arcade') {
      if (!this.powerOrb) {
        this.powerSpawnTimer -= dt;
        if (this.powerSpawnTimer <= 0) {
          const tpl = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
          this.powerOrb = {
            x: 130 + Math.random() * (ARENA.W - 260),
            y: ARENA.H / 2 + (Math.random() - 0.5) * 220,
            r: 20,
            type: tpl.id,
            label: tpl.label,
            color: tpl.color,
            duration: tpl.duration,
            age: 0,
          };
          this.powerSpawnTimer = 9 + Math.random() * 5;
        }
      } else {
        this.powerOrb.age += dt;
        const dx = this.puck.x - this.powerOrb.x;
        const dy = this.puck.y - this.powerOrb.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= this.puck.r + this.powerOrb.r) {
          const owner = this.puck.lastHitter || (this.puck.vy < 0 ? 1 : 2);
          if (this.powerOrb.type === 'giant') {
            this.effects[owner].giant = this.powerOrb.duration;
          } else if (this.powerOrb.type === 'shield') {
            this.effects[owner].shield = this.powerOrb.duration;
          } else if (this.powerOrb.type === 'turbo') {
            this.effects.turboPuck = this.powerOrb.duration;
            this.puck.vx *= 1.32;
            this.puck.vy *= 1.32;
          }
          events.push({
            type: 'powerup',
            x: this.powerOrb.x,
            y: this.powerOrb.y,
            label: this.powerOrb.label,
            color: this.powerOrb.color,
            owner,
          });
          this.powerOrb = null;
        }
      }
    }

    // Sub-stepped physics loop prevents tunneling at ultra-high puck speeds
    const subDt = dt / ARENA.SUBSTEPS;
    const frameFriction = Math.pow(ARENA.FRICTION, (dt * 60) / ARENA.SUBSTEPS);

    for (let s = 0; s < ARENA.SUBSTEPS; s++) {
      if (this.p1.hitCooldown > 0) this.p1.hitCooldown = Math.max(0, this.p1.hitCooldown - subDt);
      if (this.p2.hitCooldown > 0) this.p2.hitCooldown = Math.max(0, this.p2.hitCooldown - subDt);

      this._movePaddleTowardTarget(this.p1, subDt, 1);
      this._movePaddleTowardTarget(this.p2, subDt, 2);

      this.puck.x += this.puck.vx * subDt;
      this.puck.y += this.puck.vy * subDt;

      // Air table friction
      this.puck.vx *= frameFriction;
      this.puck.vy *= frameFriction;

      // Clamp max puck velocity
      const maxSpd = this.effects.turboPuck > 0 ? ARENA.MAX_PUCK_SPEED * 1.2 : ARENA.MAX_PUCK_SPEED;
      const curSpd = Math.hypot(this.puck.vx, this.puck.vy);
      if (curSpd > maxSpd) {
        const scale = maxSpd / curSpd;
        this.puck.vx *= scale;
        this.puck.vy *= scale;
      }

      // Paddle collisions
      const hit1 = this._resolvePaddlePuckCollision(this.p1, 1);
      if (hit1) events.push(hit1);

      const hit2 = this._resolvePaddlePuckCollision(this.p2, 2);
      if (hit2) events.push(hit2);

      // Wall & Goal collisions
      const wallOrGoal = this._resolveWallsAndGoals();
      if (wallOrGoal) {
        events.push(wallOrGoal);
        if (wallOrGoal.type === 'goal') {
          return events;
        }
      }
    }

    let spd = Math.hypot(this.puck.vx, this.puck.vy);

    // Anti-stuck watchdog: free the ball if wedged near walls/corners or pinned by a paddle (not on serve)
    const nearBoundary =
      this.puck.x < ARENA.WALL + this.puck.r + 10 ||
      this.puck.x > ARENA.W - ARENA.WALL - this.puck.r - 10 ||
      this.puck.y < ARENA.WALL + this.puck.r + 10 ||
      this.puck.y > ARENA.H - ARENA.WALL - this.puck.r - 10;

    const nearP1 = Math.hypot(this.puck.x - this.p1.x, this.puck.y - this.p1.y) <= this.puck.r + this.p1.r + 6;
    const nearP2 = Math.hypot(this.puck.x - this.p2.x, this.puck.y - this.p2.y) <= this.puck.r + this.p2.r + 6;

    if ((nearBoundary && spd < 75) || ((nearP1 || nearP2) && spd < 45)) {
      this.stuckTimer += dt;
      if (this.stuckTimer >= 0.45) {
        const dx = ARENA.W / 2 - this.puck.x;
        const dy = ARENA.H / 2 - this.puck.y;
        const len = Math.hypot(dx, dy) || 1;
        const ex = dx / len;
        const ey = dy / len;
        this.puck.x += ex * 8;
        this.puck.y += ey * 8;
        this.puck.vx = ex * 380;
        this.puck.vy = ey * 380;
        this.p1.hitCooldown = 0.08;
        this.p2.hitCooldown = 0.08;
        this.stuckTimer = 0;
        spd = 380;
      }
    } else {
      this.stuckTimer = 0;
    }

    this.puck.isHyper = spd >= ARENA.HYPER_SPEED || this.effects.turboPuck > 0;
    if (spd > this.stats.topSpeed) this.stats.topSpeed = Math.round(spd);

    return events;
  }

  _movePaddleTowardTarget(p, dt, playerNum) {
    const prevX = p.x;
    const prevY = p.y;

    // Fast, crisp spring-damper follow tuned for smooth mobile touch & desktop play
    const maxStep = 1650 * dt;
    let dx = p.tx - p.x;
    let dy = p.ty - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001) {
      const move = Math.min(dist, maxStep);
      p.x += (dx / dist) * move;
      p.y += (dy / dist) * move;
    }

    // Enforce half-rink & wall constraints
    const minX = ARENA.WALL + p.r;
    const maxX = ARENA.W - ARENA.WALL - p.r;
    const minY = playerNum === 1 ? ARENA.H / 2 + p.r + 4 : ARENA.WALL + p.r;
    const maxY = playerNum === 1 ? ARENA.H - ARENA.WALL - p.r : ARENA.H / 2 - p.r - 4;
    p.x = Math.max(minX, Math.min(maxX, p.x));
    p.y = Math.max(minY, Math.min(maxY, p.y));

    if (dt > 0) {
      p.vx = (p.x - prevX) / dt;
      p.vy = (p.y - prevY) / dt;
    }
  }

  _resolvePaddlePuckCollision(paddle, playerNum) {
    const dx = this.puck.x - paddle.x;
    const dy = this.puck.y - paddle.y;
    const minDist = this.puck.r + paddle.r;
    const distSq = dx * dx + dy * dy;

    if (distSq >= minDist * minDist || distSq === 0) return null;

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;

    // Separate overlapping circles
    const overlap = minDist - dist + 0.5;
    this.puck.x += nx * overlap;
    this.puck.y += ny * overlap;

    // Relative velocity along normal
    const rvx = this.puck.vx - paddle.vx;
    const rvy = this.puck.vy - paddle.vy;
    const velAlongNormal = rvx * nx + rvy * ny;

    // Prevent substep/follow-through chaining while still keeping paddle & puck separated
    if (paddle.hitCooldown > 0) {
      if (velAlongNormal < 0) {
        this.puck.vx -= velAlongNormal * nx;
        this.puck.vy -= velAlongNormal * ny;
      }
      // If pinched against a wall/corner during cooldown, slide the puck cleanly toward open arena
      const margin = this.puck.r + 5;
      const pinLeft = this.puck.x <= ARENA.WALL + margin;
      const pinRight = this.puck.x >= ARENA.W - ARENA.WALL - margin;
      const pinTop = this.puck.y <= ARENA.WALL + margin;
      const pinBot = this.puck.y >= ARENA.H - ARENA.WALL - margin;
      if (pinLeft || pinRight || pinTop || pinBot) {
        const toCx = ARENA.W / 2 - this.puck.x;
        const toCy = ARENA.H / 2 - this.puck.y;
        const len = Math.hypot(toCx, toCy) || 1;
        this.puck.vx += (toCx / len) * 240;
        this.puck.vy += (toCy / len) * 240;
      }
      return null;
    }

    if (velAlongNormal < 0) {
      const impulse = -(1 + ARENA.PADDLE_RESTITUTION) * velAlongNormal;
      this.puck.vx += impulse * nx;
      this.puck.vy += impulse * ny;

      // Add paddle momentum transfer for crisp directional shots
      this.puck.vx += paddle.vx * 0.22;
      this.puck.vy += paddle.vy * 0.22;
    } else if (velAlongNormal < 120) {
      // Gentle pop only if paddle and puck are nearly co-moving
      this.puck.vx += nx * 140 + paddle.vx * 0.25;
      this.puck.vy += ny * 140 + paddle.vy * 0.25;
    } else {
      return null;
    }

    paddle.hitCooldown = 0.095;

    const speed = Math.hypot(this.puck.vx, this.puck.vy);
    const paddleSpeed = Math.hypot(paddle.vx, paddle.vy);
    const isHyper = speed >= ARENA.HYPER_SPEED || (speed >= ARENA.HYPER_SPEED * 0.88 && paddleSpeed >= 620);

    if (this.puck.lastHitter !== playerNum) {
      this.stats.rallies++;
    }
    this.puck.lastHitter = playerNum;
    this.stats.hits++;
    if (isHyper) this.stats.hyperShots++;

    return {
      type: 'paddle_hit',
      x: this.puck.x - nx * this.puck.r,
      y: this.puck.y - ny * this.puck.r,
      nx,
      ny,
      speed,
      playerNum,
      isHyper,
    };
  }

  _resolveWallsAndGoals() {
    const W = ARENA.W;
    const H = ARENA.H;
    const wall = ARENA.WALL;
    const r = this.puck.r;
    const goalLeft = (W - ARENA.GOAL_W) / 2;
    const goalRight = (W + ARENA.GOAL_W) / 2;

    // Goal post circle collisions so shots off the post ricochet authentically
    const posts = [
      { x: goalLeft, y: wall },
      { x: goalRight, y: wall },
      { x: goalLeft, y: H - wall },
      { x: goalRight, y: H - wall },
    ];
    for (const post of posts) {
      const dx = this.puck.x - post.x;
      const dy = this.puck.y - post.y;
      const minD = r + 7;
      const dSq = dx * dx + dy * dy;
      if (dSq < minD * minD && dSq > 0.001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const ny = dy / d;
        this.puck.x = post.x + nx * (minD + 0.5);
        this.puck.y = post.y + ny * (minD + 0.5);
        const dot = this.puck.vx * nx + this.puck.vy * ny;
        if (dot < 0) {
          this.puck.vx -= (1 + ARENA.WALL_RESTITUTION) * dot * nx;
          this.puck.vy -= (1 + ARENA.WALL_RESTITUTION) * dot * ny;
          return {
            type: 'wall_hit',
            x: post.x + nx * 7,
            y: post.y + ny * 7,
            nx,
            ny,
            speed: Math.hypot(this.puck.vx, this.puck.vy),
          };
        }
      }
    }

    // Rounded corner arcs (prevents corner trapping!)
    const cr = ARENA.CORNER_R;
    const cornerCenters = [
      { cx: wall + cr, cy: wall + cr, sx: -1, sy: -1 },
      { cx: W - wall - cr, cy: wall + cr, sx: 1, sy: -1 },
      { cx: wall + cr, cy: H - wall - cr, sx: -1, sy: 1 },
      { cx: W - wall - cr, cy: H - wall - cr, sx: 1, sy: 1 },
    ];

    for (const c of cornerCenters) {
      const inCornerQuad =
        (c.sx < 0 ? this.puck.x < c.cx : this.puck.x > c.cx) &&
        (c.sy < 0 ? this.puck.y < c.cy : this.puck.y > c.cy);

      if (inCornerQuad) {
        const dx = this.puck.x - c.cx;
        const dy = this.puck.y - c.cy;
        const dist = Math.hypot(dx, dy);
        const maxR = cr - r;
        if (dist > maxR && dist > 0.001) {
          const nx = -dx / dist;
          const ny = -dy / dist;
          this.puck.x = c.cx + (dx / dist) * maxR;
          this.puck.y = c.cy + (dy / dist) * maxR;
          const dot = this.puck.vx * nx + this.puck.vy * ny;
          if (dot < 0) {
            this.puck.vx -= (1 + ARENA.WALL_RESTITUTION) * dot * nx;
            this.puck.vy -= (1 + ARENA.WALL_RESTITUTION) * dot * ny;
            return {
              type: 'wall_hit',
              x: this.puck.x - nx * r,
              y: this.puck.y - ny * r,
              nx,
              ny,
              speed: Math.hypot(this.puck.vx, this.puck.vy),
            };
          }
        }
      }
    }

    // Side walls
    if (this.puck.x - r < wall) {
      this.puck.x = wall + r;
      this.puck.vx = Math.abs(this.puck.vx) * ARENA.WALL_RESTITUTION;
      return {
        type: 'wall_hit',
        x: wall,
        y: this.puck.y,
        nx: 1,
        ny: 0,
        speed: Math.hypot(this.puck.vx, this.puck.vy),
      };
    }
    if (this.puck.x + r > W - wall) {
      this.puck.x = W - wall - r;
      this.puck.vx = -Math.abs(this.puck.vx) * ARENA.WALL_RESTITUTION;
      return {
        type: 'wall_hit',
        x: W - wall,
        y: this.puck.y,
        nx: -1,
        ny: 0,
        speed: Math.hypot(this.puck.vx, this.puck.vy),
      };
    }

    const inGoalMouth = this.puck.x > goalLeft + r * 0.45 && this.puck.x < goalRight - r * 0.45;

    // Top Wall / Player 2 Goal
    if (this.puck.y - r < wall) {
      if (inGoalMouth && this.effects[2].shield <= 0) {
        if (this.puck.y + r * 0.3 < wall) {
          this.score1++;
          this.lastScorer = 1;
          this.phase = 'goal';
          this.phaseTimer = 1.65;
          return {
            type: 'goal',
            scorer: 1,
            x: this.puck.x,
            y: wall,
          };
        }
      } else {
        this.puck.y = wall + r;
        this.puck.vy = Math.abs(this.puck.vy) * ARENA.WALL_RESTITUTION;
        return {
          type: 'wall_hit',
          x: this.puck.x,
          y: wall,
          nx: 0,
          ny: 1,
          speed: Math.hypot(this.puck.vx, this.puck.vy),
        };
      }
    }

    // Bottom Wall / Player 1 Goal
    if (this.puck.y + r > H - wall) {
      if (inGoalMouth && this.effects[1].shield <= 0) {
        if (this.puck.y - r * 0.3 > H - wall) {
          this.score2++;
          this.lastScorer = 2;
          this.phase = 'goal';
          this.phaseTimer = 1.65;
          return {
            type: 'goal',
            scorer: 2,
            x: this.puck.x,
            y: H - wall,
          };
        }
      } else {
        this.puck.y = H - wall - r;
        this.puck.vy = -Math.abs(this.puck.vy) * ARENA.WALL_RESTITUTION;
        return {
          type: 'wall_hit',
          x: this.puck.x,
          y: H - wall,
          nx: 0,
          ny: -1,
          speed: Math.hypot(this.puck.vx, this.puck.vy),
        };
      }
    }

    return null;
  }

  _updateAI(dt, difficulty, playerNum = 2, isAttract = false) {
    const cfg = {
      easy: { speed: 310, reactY: ARENA.H * 0.44, aggression: 0.35, loseRate: 0.8 },
      pro: { speed: 540, reactY: ARENA.H * 0.52, aggression: 0.72, loseRate: 0.5 },
      nightmare: { speed: 820, reactY: ARENA.H * 0.56, aggression: 0.96, loseRate: 0.3 },
    }[difficulty] || { speed: 540, reactY: ARENA.H * 0.5, aggression: 0.7, loseRate: 0.5 };

    // Work in top-half coordinates by mirroring P1 vertically
    const isBottom = playerNum === 1;
    const puckX = this.puck.x;
    const puckY = isBottom ? ARENA.H - this.puck.y : this.puck.y;
    const puckVx = this.puck.vx;
    const puckVy = isBottom ? -this.puck.vy : this.puck.vy;

    const ai = isBottom ? this.p1 : this.p2;
    const aiY = isBottom ? ARENA.H - ai.y : ai.y;
    let targetX = ARENA.W / 2;
    let targetY = 120;

    // Match win/loss director (80% lose on easy, 50% on medium/pro, 30% on hard/nightmare)
    const cpuShouldLose = !isAttract && this.aiDirector.roll < cfg.loseRate;
    let moveSpeed = cfg.speed;
    let defenseOffset = 0;

    if (!isAttract) {
      if (puckVy < -90 && puckY < ARENA.H * 0.68) {
        if (!this.aiDirector.shotTracking) {
          this.aiDirector.shotTracking = true;
          let slipProb = difficulty === 'easy' ? 0.22 : difficulty === 'pro' ? 0.12 : 0.05;
          if (cpuShouldLose) {
            slipProb = difficulty === 'easy' ? 0.62 : difficulty === 'pro' ? 0.52 : 0.45;
            if (this.score2 >= this.score1) slipProb = Math.max(slipProb, 0.78);
            if (this.score2 >= this.targetScore - 1) slipProb = 0.94;
          }
          this.aiDirector.shotSlip = Math.random() < slipProb;
          this.aiDirector.slipSide = puckX < ARENA.W / 2 ? 1 : -1;
        }
      } else if (puckVy >= -30 || puckY > ARENA.H * 0.72) {
        this.aiDirector.shotTracking = false;
        this.aiDirector.shotSlip = false;
      }

      if (this.aiDirector.shotSlip) {
        const atMatchPoint = cpuShouldLose && this.score2 >= this.targetScore - 1;
        moveSpeed *= atMatchPoint ? 0.44 : 0.6;
        defenseOffset = this.aiDirector.slipSide * (atMatchPoint ? 92 : 70);
      }
    }

    // Predict where the puck will be shortly
    const leadTime = difficulty === 'nightmare' ? 0.18 : difficulty === 'pro' ? 0.12 : 0.05;
    const predX = Math.max(ARENA.WALL + 30, Math.min(ARENA.W - ARENA.WALL - 30, puckX + puckVx * leadTime));
    const predY = puckY + puckVy * leadTime;

    if (puckY < aiY + 10 && puckY < 165) {
      // Puck is trapped behind AI near top wall/corner: pull back into mid-half to free it
      const clear = ai.r + this.puck.r + 36;
      targetX = puckX < ARENA.W / 2 ? puckX + clear : puckX - clear;
      targetY = Math.max(ai.r + 105, 170);
    } else if (!this.aiDirector.shotSlip && puckY < cfg.reactY && puckVy <= 260) {
      // Attack mode: get behind puck and strike toward opponent goal
      const behindOffset = ai.r + this.puck.r + 12;
      if (puckY > aiY - 10) {
        const goalAimX = ARENA.W / 2 + (puckX > ARENA.W / 2 ? -40 : 40);
        const dirX = goalAimX - puckX;
        const dirY = ARENA.H - puckY;
        const len = Math.hypot(dirX, dirY) || 1;
        targetX = predX - (dirX / len) * (behindOffset * (1 - cfg.aggression * 0.7));
        targetY = predY - (dirY / len) * 6;
      } else {
        // Puck is behind AI! Retreat laterally around it without own-goaling
        const clear = ai.r + this.puck.r + 18;
        targetX = puckX < ARENA.W / 2 ? puckX + clear : puckX - clear;
        targetY = Math.max(ARENA.WALL + ai.r + 8, puckY - clear * 0.85);
      }
    } else {
      // Defensive posture: track puck's predicted X trajectory near goal crease
      const timeToGoal = puckVy < -40 ? Math.min(0.6, (puckY - 115) / -puckVy) : 0.1;
      let interceptX = puckX + puckVx * timeToGoal;
      if (interceptX < ARENA.WALL) interceptX = ARENA.WALL + (ARENA.WALL - interceptX);
      if (interceptX > ARENA.W - ARENA.WALL) interceptX = 2 * (ARENA.W - ARENA.WALL) - interceptX;

      targetX = Math.max(ARENA.W / 2 - 125, Math.min(ARENA.W / 2 + 125, interceptX + defenseOffset));
      targetY = 105 + Math.sin(performance.now() * 0.003 + playerNum) * 14;
    }

    // Clamp AI target inside its half and un-mirror for P1
    const r = ai.r;
    targetX = Math.max(ARENA.WALL + r, Math.min(ARENA.W - ARENA.WALL - r, targetX));
    targetY = Math.max(ARENA.WALL + r, Math.min(ARENA.H / 2 - r - 8, targetY));
    const finalY = isBottom ? ARENA.H - targetY : targetY;

    const dx = targetX - ai.x;
    const dy = finalY - ai.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const step = Math.min(dist, moveSpeed * dt);
      ai.tx = ai.x + (dx / dist) * step;
      ai.ty = ai.y + (dy / dist) * step;
    } else {
      ai.tx = ai.x;
      ai.ty = ai.y;
    }
  }
}

window.ARENA = ARENA;
window.HockeySimulation = HockeySimulation;
