// High-Graphics Multi-Pass Neon Canvas Renderer
// Uses offscreen rink caching + additive light sprites for locked 60FPS bloom.

const THEMES = {
  cyber: {
    name: 'Cyber Cyan / Magenta',
    bg0: '#040814',
    bg1: '#081226',
    grid: 'rgba(0, 243, 255, 0.065)',
    rail: '#1dd8ff',
    p1: '#00f3ff',
    p2: '#ff2a85',
    puck: '#ffffff',
    puckGlow: '#00f3ff',
    hyper: '#ffd447',
  },
  solar: {
    name: 'Solar Flare / Ice',
    bg0: '#0d0710',
    bg1: '#1a0c18',
    grid: 'rgba(255, 160, 60, 0.06)',
    rail: '#ff9e2c',
    p1: '#3bf0ff',
    p2: '#ff5e1a',
    puck: '#fff8e8',
    puckGlow: '#ff9e2c',
    hyper: '#ff2a85',
  },
  toxic: {
    name: 'Toxic Matrix / Gold',
    bg0: '#030d09',
    bg1: '#061d14',
    grid: 'rgba(60, 255, 150, 0.065)',
    rail: '#2dff9b',
    p1: '#2dff9b',
    p2: '#ffd447',
    puck: '#eafff5',
    puckGlow: '#2dff9b',
    hyper: '#00f3ff',
  },
  hyper: {
    name: 'Hyper Violet / Crimson',
    bg0: '#090414',
    bg1: '#140826',
    grid: 'rgba(180, 90, 255, 0.07)',
    rail: '#b95cff',
    p1: '#b95cff',
    p2: '#ff2e55',
    puck: '#f6ebff',
    puckGlow: '#b95cff',
    hyper: '#00f3ff',
  },
};

const STRIKER_SKINS = {
  volt: {
    id: 'volt',
    name: 'Volt Core',
    desc: 'Classic 3-arc cyber ring',
    requirement: 'Unlocked by default',
  },
  hex: {
    id: 'hex',
    name: 'Reactor Hex',
    desc: 'Rotating hexagonal reactor & prism',
    requirement: 'Win 1 VS AI match',
  },
  aegis: {
    id: 'aegis',
    name: 'Aegis Shield',
    desc: 'Armored double ring & shield crest',
    requirement: 'Shutout win vs AI (0 goals conceded)',
  },
  turbine: {
    id: 'turbine',
    name: 'Turbo Blade',
    desc: 'High-RPM slanted turbine blades',
    requirement: 'Win vs AI with 3+ Hyper Shots or 1350+ px/s',
  },
  starburst: {
    id: 'starburst',
    name: 'Cyber Star',
    desc: '4-point star core & orbital satellites',
    requirement: 'Defeat CYBER PRO AI',
  },
  crown: {
    id: 'crown',
    name: 'Nightmare Apex',
    desc: 'Counter-rotating rings & apex crown',
    requirement: 'Defeat NIGHTMARE AI',
  },
  crest: {
    id: 'crest',
    name: 'Pilot Crest',
    desc: 'Your glowing initial forged at the core',
    requirement: 'Reach 5 total VS AI wins',
  },
};

class NeonRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.themeKey = 'cyber';
    this.theme = THEMES.cyber;
    this.dpr = 1;
    this.scale = 1;
    this.flipPerspective = false;
    this.paddleSkins = { 1: 'volt', 2: 'volt' };
    this.paddleInitials = { 1: 'P', 2: 'C' };

    // Offscreen cached rink background + glow sprites
    this.rinkCache = document.createElement('canvas');
    this.glowCache = new Map();

    // Dynamic VFX pools
    this.puckTrail = [];
    this.particles = [];
    this.shockwaves = [];
    this.wallFlashes = [];
    this.floaters = [];

    this.shakeTime = 0;
    this.shakeMag = 0;
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.scoreFlash = { player: 0, timer: 0 };
  }

  setTheme(key) {
    if (THEMES[key]) {
      this.themeKey = key;
      this.theme = THEMES[key];
      this.glowCache.clear();
      this._buildRinkCache();
    }
  }

  setFlipPerspective(flip) {
    if (this.flipPerspective !== flip) {
      this.flipPerspective = flip;
      this._buildRinkCache();
    }
  }

  setPaddleSkin(playerNum, skinId, labelText = '') {
    const num = playerNum === 2 ? 2 : 1;
    this.paddleSkins[num] = STRIKER_SKINS[skinId] ? skinId : 'volt';
    const clean = String(labelText || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean) {
      this.paddleInitials[num] = clean[0];
    }
  }

  drawSkinPreview(targetCanvas, skinId, color, initialChar = 'S') {
    if (!targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.clearRect(0, 0, w, h);
    const r = Math.min(w, h) * 0.4;
    this._drawPaddleAt(ctx, w / 2, h / 2, r, color, false, 0.7, skinId, initialChar);
  }

  resize(maxW, maxH) {
    const aspect = ARENA.W / ARENA.H;
    let cssW = maxW;
    let cssH = cssW / aspect;
    if (cssH > maxH) {
      cssH = maxH;
      cssW = cssH * aspect;
    }
    cssW = Math.max(240, Math.floor(cssW));
    cssH = Math.max(400, Math.floor(cssH));

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = Math.floor(cssW * this.dpr);
    this.canvas.height = Math.floor(cssH * this.dpr);
    this.scale = cssW / ARENA.W;

    this._buildRinkCache();
  }

  // Convert screen/client coords to virtual 600x1000 arena coordinates
  clientToArena(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    let ax = ((clientX - rect.left) / rect.width) * ARENA.W;
    let ay = ((clientY - rect.top) / rect.height) * ARENA.H;
    if (this.flipPerspective) {
      ax = ARENA.W - ax;
      ay = ARENA.H - ay;
    }
    return { x: ax, y: ay };
  }

  _vx(x) {
    return this.flipPerspective ? ARENA.W - x : x;
  }

  _vy(y) {
    return this.flipPerspective ? ARENA.H - y : y;
  }

  _getGlowSprite(color, radius = 96) {
    const key = `${color}_${radius}`;
    if (this.glowCache.has(key)) return this.glowCache.get(key);

    const size = radius * 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
    grad.addColorStop(0, this._withAlpha(color, 0.72));
    grad.addColorStop(0.28, this._withAlpha(color, 0.34));
    grad.addColorStop(0.62, this._withAlpha(color, 0.1));
    grad.addColorStop(1, this._withAlpha(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);

    this.glowCache.set(key, c);
    return c;
  }

  _withAlpha(hex, alpha) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  _buildRinkCache() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (!w || !h) return;

    this.rinkCache.width = w;
    this.rinkCache.height = h;
    const c = this.rinkCache.getContext('2d');
    const th = this.theme;
    const topColor = this.flipPerspective ? th.p1 : th.p2;
    const botColor = this.flipPerspective ? th.p2 : th.p1;

    c.save();
    c.scale(this.dpr * this.scale, this.dpr * this.scale);

    // Deep brushed ice gradient
    const bgGrad = c.createLinearGradient(0, 0, 0, ARENA.H);
    bgGrad.addColorStop(0, th.bg1);
    bgGrad.addColorStop(0.5, th.bg0);
    bgGrad.addColorStop(1, th.bg1);
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, ARENA.W, ARENA.H);

    // Subtle cyber hex/square grid
    c.strokeStyle = th.grid;
    c.lineWidth = 1;
    const step = 30;
    c.beginPath();
    for (let x = ARENA.WALL; x <= ARENA.W - ARENA.WALL; x += step) {
      c.moveTo(x, ARENA.WALL);
      c.lineTo(x, ARENA.H - ARENA.WALL);
    }
    for (let y = ARENA.WALL; y <= ARENA.H - ARENA.WALL; y += step) {
      c.moveTo(ARENA.WALL, y);
      c.lineTo(ARENA.W - ARENA.WALL, y);
    }
    c.stroke();

    // Diagonal brushed surface sheen
    const sheen = c.createLinearGradient(0, 0, ARENA.W, ARENA.H);
    sheen.addColorStop(0, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.025)');
    c.fillStyle = sheen;
    c.fillRect(0, 0, ARENA.W, ARENA.H);

    // Center line + Faceoff circles
    c.save();
    c.strokeStyle = this._withAlpha(th.rail, 0.35);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(ARENA.WALL, ARENA.H / 2);
    c.lineTo(ARENA.W - ARENA.WALL, ARENA.H / 2);
    c.stroke();

    // Center outer ring + inner core ring
    c.beginPath();
    c.arc(ARENA.W / 2, ARENA.H / 2, 84, 0, Math.PI * 2);
    c.strokeStyle = this._withAlpha(th.rail, 0.36);
    c.lineWidth = 3;
    c.stroke();

    c.beginPath();
    c.arc(ARENA.W / 2, ARENA.H / 2, 16, 0, Math.PI * 2);
    c.strokeStyle = this._withAlpha(th.rail, 0.55);
    c.lineWidth = 2;
    c.stroke();

    // Offensive/Defensive zone dashed lines
    c.setLineDash([10, 10]);
    c.strokeStyle = this._withAlpha(topColor, 0.16);
    c.beginPath();
    c.moveTo(ARENA.WALL, ARENA.H * 0.28);
    c.lineTo(ARENA.W - ARENA.WALL, ARENA.H * 0.28);
    c.stroke();

    c.strokeStyle = this._withAlpha(botColor, 0.16);
    c.beginPath();
    c.moveTo(ARENA.WALL, ARENA.H * 0.72);
    c.lineTo(ARENA.W - ARENA.WALL, ARENA.H * 0.72);
    c.stroke();
    c.setLineDash([]);

    // Goal Creases
    const goalLeft = (ARENA.W - ARENA.GOAL_W) / 2;
    const goalRight = (ARENA.W + ARENA.GOAL_W) / 2;

    // Top crease
    c.beginPath();
    c.arc(ARENA.W / 2, ARENA.WALL, ARENA.GOAL_W * 0.54, 0, Math.PI);
    c.strokeStyle = this._withAlpha(topColor, 0.48);
    c.lineWidth = 3;
    c.stroke();

    // Bottom crease
    c.beginPath();
    c.arc(ARENA.W / 2, ARENA.H - ARENA.WALL, ARENA.GOAL_W * 0.54, Math.PI, Math.PI * 2);
    c.strokeStyle = this._withAlpha(botColor, 0.48);
    c.lineWidth = 3;
    c.stroke();
    c.restore();

    // Outer Rounded Rink Rail Split by Player Half (Bold & Stylish Neon Tubing)
    const W = ARENA.W;
    const H = ARENA.H;
    const midY = H / 2;
    const wall = ARENA.WALL;
    const cr = ARENA.CORNER_R;

    const traceHalfRail = (isTop) => {
      c.beginPath();
      if (isTop) {
        // Left side from mid-court up around top-left corner to top-left goal post
        c.moveTo(wall, midY);
        c.lineTo(wall, wall + cr);
        c.arcTo(wall, wall, wall + cr, wall, cr);
        c.lineTo(goalLeft, wall);

        // Right side from mid-court up around top-right corner to top-right goal post
        c.moveTo(W - wall, midY);
        c.lineTo(W - wall, wall + cr);
        c.arcTo(W - wall, wall, W - wall - cr, wall, cr);
        c.lineTo(goalRight, wall);
      } else {
        // Left side from mid-court down around bottom-left corner to bottom-left goal post
        c.moveTo(wall, midY);
        c.lineTo(wall, H - wall - cr);
        c.arcTo(wall, H - wall, wall + cr, H - wall, cr);
        c.lineTo(goalLeft, H - wall);

        // Right side from mid-court down around bottom-right corner to bottom-right goal post
        c.moveTo(W - wall, midY);
        c.lineTo(W - wall, H - wall - cr);
        c.arcTo(W - wall, H - wall, W - wall - cr, H - wall, cr);
        c.lineTo(goalRight, H - wall);
      }
    };

    const drawStyledHalfRail = (isTop, col) => {
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';

      // Outer deep armored bevel
      traceHalfRail(isTop);
      c.strokeStyle = 'rgba(4, 8, 18, 0.9)';
      c.lineWidth = 24;
      c.stroke();

      // Wide neon outer bloom
      traceHalfRail(isTop);
      c.strokeStyle = this._withAlpha(col, 0.26);
      c.lineWidth = 20;
      c.stroke();

      // Bold colored neon body
      traceHalfRail(isTop);
      c.strokeStyle = this._withAlpha(col, 0.82);
      c.lineWidth = 10.5;
      c.stroke();

      // Crisp hot inner core
      traceHalfRail(isTop);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 3.2;
      c.stroke();

      // Stylish outer trim pinstripe
      traceHalfRail(isTop);
      c.strokeStyle = this._withAlpha(col, 0.95);
      c.lineWidth = 1.4;
      c.stroke();
      c.restore();
    };

    drawStyledHalfRail(true, topColor);
    drawStyledHalfRail(false, botColor);

    // Mid-court glowing junction nodes where player walls meet
    for (const jx of [wall, W - wall]) {
      c.beginPath();
      c.arc(jx, midY, 8, 0, Math.PI * 2);
      c.fillStyle = '#091124';
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = '#ffffff';
      c.stroke();

      c.beginPath();
      c.arc(jx, midY, 3.5, 0, Math.PI * 2);
      c.fillStyle = th.rail;
      c.fill();
    }

    // Open Goal Mouth Posts (no goal line)
    const drawGoalPosts = (y, col) => {
      for (const px of [goalLeft, goalRight]) {
        c.beginPath();
        c.arc(px, y, 12, 0, Math.PI * 2);
        c.fillStyle = this._withAlpha(col, 0.32);
        c.fill();

        c.beginPath();
        c.arc(px, y, 7.5, 0, Math.PI * 2);
        c.fillStyle = col;
        c.fill();

        c.beginPath();
        c.arc(px, y, 3.4, 0, Math.PI * 2);
        c.fillStyle = '#ffffff';
        c.fill();
      }
    };

    drawGoalPosts(ARENA.WALL, topColor);
    drawGoalPosts(ARENA.H - ARENA.WALL, botColor);

    c.restore();
  }

  clearEffects() {
    this.puckTrail = [];
    this.particles = [];
    this.shockwaves = [];
    this.wallFlashes = [];
    this.floaters = [];
    this.scoreFlash = { player: 0, timer: 0 };
  }

  handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'paddle_hit') {
        const col = ev.isHyper
          ? this.theme.hyper
          : ev.playerNum === 1
            ? this.theme.p1
            : this.theme.p2;
        this.spawnSparks(ev.x, ev.y, ev.nx, ev.ny, ev.isHyper ? 26 : 14, col, ev.isHyper ? 580 : 380);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          r: 12,
          maxR: ev.isHyper ? 125 : 75,
          alpha: ev.isHyper ? 0.95 : 0.7,
          color: col,
          lineWidth: ev.isHyper ? 4 : 2.5,
        });
        if (ev.isHyper) {
          this.triggerShake(0.18, 8);
          this.floaters.push({ x: ev.x, y: ev.y - 18, text: 'HYPER SHOT!', color: this.theme.hyper, life: 0.85, maxLife: 0.85 });
        } else {
          this.triggerShake(0.08, 3);
        }
      } else if (ev.type === 'wall_hit') {
        const intense = Math.min(1, ev.speed / 1000);
        const wallCol = ev.y < ARENA.H / 2 ? this.theme.p2 : this.theme.p1;
        // Little crisp sparks bursting off the rail in that half's user color
        this.spawnSparks(ev.x, ev.y, ev.nx, ev.ny, Math.floor(8 + intense * 10), wallCol, 220 + intense * 190, 0.72, false, 1.15, 2.2);
        this.spawnSparks(ev.x, ev.y, ev.nx, ev.ny, Math.floor(4 + intense * 6), '#ffffff', 180 + intense * 160, 0.58, false, 0.9, 1.7);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          r: 6,
          maxR: 34 + intense * 28,
          alpha: 0.78,
          color: wallCol,
          lineWidth: 2,
        });
        this.wallFlashes.push({
          x: ev.x,
          y: ev.y,
          nx: ev.nx,
          ny: ev.ny,
          alpha: 1,
          r: 42 + intense * 48,
          color: wallCol,
        });
      } else if (ev.type === 'goal') {
        const col = ev.scorer === 1 ? this.theme.p1 : this.theme.p2;
        const ny = ev.y < ARENA.H / 2 ? 1 : -1;
        this.spawnSparks(ev.x, ev.y, 0, ny, 75, col, 760, 1.3);
        this.spawnSparks(ev.x, ev.y, 0, ny, 35, '#ffffff', 520, 0.9);
        this.shockwaves.push({ x: ev.x, y: ev.y, r: 20, maxR: 280, alpha: 1, color: col, lineWidth: 6 });
        this.shockwaves.push({ x: ev.x, y: ev.y, r: 10, maxR: 180, alpha: 0.95, color: '#ffffff', lineWidth: 4 });
        this.triggerShake(0.45, 16);
        this.flashAlpha = 0.38;
        this.flashColor = col;
        this.scoreFlash = { player: ev.scorer, timer: 1.65 };
        this.puckTrail = [];
      } else if (ev.type === 'powerup') {
        this.spawnSparks(ev.x, ev.y, 0, 0, 32, ev.color, 440, 1.0, true);
        this.shockwaves.push({ x: ev.x, y: ev.y, r: 14, maxR: 150, alpha: 0.95, color: ev.color, lineWidth: 4 });
        this.floaters.push({ x: ev.x, y: ev.y, text: ev.label, color: ev.color, life: 1.15, maxLife: 1.15 });
      }
    }
  }

  triggerShake(duration, magnitude) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeMag = Math.max(this.shakeMag, magnitude);
  }

  spawnSparks(x, y, nx, ny, count, color, maxSpeed, lifeScale = 1, omni = false, minSize = 1.8, maxSize = 4.5) {
    const baseAngle = Math.atan2(ny, nx);
    for (let i = 0; i < count; i++) {
      const spread = omni ? Math.PI * 2 : 1.75;
      const angle = baseAngle + (Math.random() - 0.5) * spread;
      const spd = (0.25 + Math.random() * 0.75) * maxSpeed;
      const life = (0.24 + Math.random() * 0.34) * lifeScale;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life,
        maxLife: life,
        size: minSize + Math.random() * Math.max(0.4, maxSize - minSize),
        color,
      });
    }
  }

  updateVFX(dt, sim) {
    if (sim.phase === 'playing') {
      this.puckTrail.push({ x: sim.puck.x, y: sim.puck.y, hyper: sim.puck.isHyper });
      if (this.puckTrail.length > 20) this.puckTrail.shift();
    } else if (this.puckTrail.length > 0) {
      this.puckTrail.shift();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      if (p.x < ARENA.WALL || p.x > ARENA.W - ARENA.WALL) p.vx *= -0.7;
      if (p.y < ARENA.WALL || p.y > ARENA.H - ARENA.WALL) p.vy *= -0.7;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.r += (s.maxR - s.r) * Math.min(1, dt * 11) + 45 * dt;
      s.alpha -= dt * 2.2;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.wallFlashes.length - 1; i >= 0; i--) {
      const wf = this.wallFlashes[i];
      wf.alpha -= dt * 3.4;
      if (wf.alpha <= 0) this.wallFlashes.splice(i, 1);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i];
      fl.life -= dt;
      fl.y -= 32 * dt;
      if (fl.life <= 0) this.floaters.splice(i, 1);
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMag = 0;
    }

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }

    if (this.scoreFlash.timer > 0) {
      this.scoreFlash.timer = Math.max(0, this.scoreFlash.timer - dt);
    }
  }

  render(sim, nowSec) {
    const ctx = this.ctx;
    const th = this.theme;
    ctx.save();

    // 1. Blit cached static rink
    ctx.drawImage(this.rinkCache, 0, 0);

    // Apply screen shake + virtual arena transform
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      const damp = Math.min(1, this.shakeTime * 5);
      sx = (Math.random() - 0.5) * 2 * this.shakeMag * damp;
      sy = (Math.random() - 0.5) * 2 * this.shakeMag * damp;
    }

    ctx.scale(this.dpr * this.scale, this.dpr * this.scale);
    ctx.translate(sx, sy);

    // 2. Animated Center Ring Pulse + Right-Side Wall Score Counters
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 3.2);
    ctx.beginPath();
    ctx.arc(ARENA.W / 2, ARENA.H / 2, 84 + pulse * 5, 0, Math.PI * 2);
    ctx.strokeStyle = this._withAlpha(th.rail, 0.14 + pulse * 0.16);
    c_setLine(ctx, 2);
    ctx.stroke();

    this._drawRightWallCounters(ctx, sim);

    // 3. Goal Shields (Arcade mode)
    this._drawGoalShield(ctx, 1, sim.effects[1].shield, th.p1, nowSec);
    this._drawGoalShield(ctx, 2, sim.effects[2].shield, th.p2, nowSec);

    // 4. Additive Light Pools & Effects Layer
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Dynamic glow pools under paddles & puck
    this._drawLightPool(ctx, this._vx(sim.p1.x), this._vy(sim.p1.y), th.p1, sim.p1.r * 2.1);
    this._drawLightPool(ctx, this._vx(sim.p2.x), this._vy(sim.p2.y), th.p2, sim.p2.r * 2.1);
    if (sim.phase !== 'goal' && sim.phase !== 'countdown') {
      const puckCol = sim.puck.isHyper ? th.hyper : th.puckGlow;
      this._drawLightPool(ctx, this._vx(sim.puck.x), this._vy(sim.puck.y), puckCol, sim.puck.isHyper ? 115 : 80);
    }

    // Wall impact glow & neon rail pulse
    for (const wf of this.wallFlashes) {
      const wx = this._vx(wf.x);
      const wy = this._vy(wf.y);
      ctx.globalAlpha = wf.alpha;
      this._drawLightPool(ctx, wx, wy, wf.color, wf.r * 1.9);

      if (typeof wf.nx === 'number' && typeof wf.ny === 'number') {
        const s = this.flipPerspective ? -1 : 1;
        const tx = -wf.ny * s;
        const ty = wf.nx * s;
        const span = wf.r * 1.15;
        const x1 = Math.max(ARENA.WALL, Math.min(ARENA.W - ARENA.WALL, wx - tx * span));
        const y1 = Math.max(ARENA.WALL, Math.min(ARENA.H - ARENA.WALL, wy - ty * span));
        const x2 = Math.max(ARENA.WALL, Math.min(ARENA.W - ARENA.WALL, wx + tx * span));
        const y2 = Math.max(ARENA.WALL, Math.min(ARENA.H - ARENA.WALL, wy + ty * span));

        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = this._withAlpha(wf.color, wf.alpha * 0.7);
        ctx.lineWidth = 14;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${wf.alpha})`;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Power-up orb
    if (sim.powerOrb) {
      this._drawPowerOrb(ctx, sim.powerOrb, nowSec);
    }

    // Tapered Plasma Puck Trail
    this._drawPuckTrail(ctx, sim);

    // Shockwave Rings
    for (const sw of this.shockwaves) {
      ctx.beginPath();
      ctx.arc(this._vx(sw.x), this._vy(sw.y), sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = this._withAlpha(sw.color, Math.max(0, sw.alpha));
      ctx.lineWidth = sw.lineWidth;
      ctx.stroke();
    }

    // Sparks (crisp glowing streaks + hot dot)
    for (const p of this.particles) {
      const ratio = p.life / p.maxLife;
      const px = this._vx(p.x);
      const py = this._vy(p.y);
      const vx = this.flipPerspective ? -p.vx : p.vx;
      const vy = this.flipPerspective ? -p.vy : p.vy;

      ctx.strokeStyle = this._withAlpha(p.color, ratio * 0.9);
      ctx.lineWidth = Math.max(1, p.size * ratio * 0.9);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - vx * 0.022, py - vy * 0.022);
      ctx.stroke();

      ctx.fillStyle = this._withAlpha(p.color, ratio);
      ctx.beginPath();
      ctx.arc(px, py, p.size * ratio, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore(); // end additive

    // 5. Crisp Foreground Entities (Paddles & Puck)
    this._drawPaddle(ctx, sim.p2, th.p2, sim.effects[2].giant > 0, nowSec, this.paddleSkins[2], this.paddleInitials[2]);
    this._drawPaddle(ctx, sim.p1, th.p1, sim.effects[1].giant > 0, nowSec, this.paddleSkins[1], this.paddleInitials[1]);

    if (sim.phase !== 'goal' && sim.phase !== 'countdown') {
      this._drawPuck(ctx, sim.puck, nowSec);
    }

    // 6. Floating Callouts (always upright!)
    for (const fl of this.floaters) {
      const alpha = Math.min(1, fl.life / (fl.maxLife * 0.45));
      ctx.save();
      ctx.font = '900 20px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = this._withAlpha(fl.color, alpha);
      ctx.shadowColor = fl.color;
      ctx.shadowBlur = 12;
      ctx.fillText(fl.text, this._vx(fl.x), this._vy(fl.y));
      ctx.restore();
    }

    // 7. Full-screen Goal Flash Overlay
    if (this.flashAlpha > 0) {
      ctx.fillStyle = this._withAlpha(this.flashColor, this.flashAlpha);
      ctx.fillRect(-30, -30, ARENA.W + 60, ARENA.H + 60);
    }

    ctx.restore();
  }

  _drawRightWallCounters(ctx, sim) {
    const th = this.theme;
    const topScore = this.flipPerspective ? sim.score1 : sim.score2;
    const botScore = this.flipPerspective ? sim.score2 : sim.score1;
    const topColor = this.flipPerspective ? th.p1 : th.p2;
    const botColor = this.flipPerspective ? th.p2 : th.p1;

    const wallX = ARENA.W - ARENA.WALL;
    const boxW = 46;
    const boxH = 54;
    const topPlayerNum = this.flipPerspective ? 1 : 2;
    const botPlayerNum = this.flipPerspective ? 2 : 1;
    const boxes = [
      { y: ARENA.H / 2 - 54, score: topScore, color: topColor, playerNum: topPlayerNum },
      { y: ARENA.H / 2 + 54, score: botScore, color: botColor, playerNum: botPlayerNum },
    ];

    for (const b of boxes) {
      const isFlashing = this.scoreFlash.timer > 0 && this.scoreFlash.player === b.playerNum;
      const flashPulse = isFlashing ? 0.5 + 0.5 * Math.sin(this.scoreFlash.timer * 22) : 0;

      ctx.save();
      ctx.fillStyle = isFlashing
        ? this._withAlpha(b.color, 0.2 + flashPulse * 0.28)
        : 'rgba(5, 10, 22, 0.72)';
      ctx.strokeStyle = isFlashing ? '#ffffff' : this._withAlpha(b.color, 0.45);
      ctx.lineWidth = isFlashing ? 2.8 : 1.6;
      ctx.beginPath();
      ctx.roundRect(wallX - boxW - 2, b.y - boxH / 2, boxW, boxH, [10, 0, 0, 10]);
      ctx.fill();
      ctx.stroke();

      // Right wall glowing accent bar
      ctx.fillStyle = isFlashing ? '#ffffff' : b.color;
      ctx.fillRect(wallX - 5, b.y - boxH / 2 + 7, 3.5, boxH - 14);

      // Score numeral
      ctx.save();
      ctx.translate(wallX - boxW / 2 - 3, b.y + 1);
      if (isFlashing) {
        const s = 1 + 0.16 * flashPulse;
        ctx.scale(s, s);
      }
      ctx.font = '900 28px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isFlashing ? '#ffffff' : b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = isFlashing ? 20 : 12;
      ctx.fillText(String(b.score), 0, 0);
      ctx.restore();
      ctx.restore();
    }
  }

  _drawLightPool(ctx, x, y, color, radius) {
    const sprite = this._getGlowSprite(color, Math.round(radius));
    ctx.drawImage(sprite, x - radius, y - radius);
  }

  _drawGoalShield(ctx, playerNum, timer, color, nowSec) {
    if (timer <= 0) return;
    const isTop = this.flipPerspective ? playerNum === 1 : playerNum === 2;
    const y = isTop ? ARENA.WALL + 6 : ARENA.H - ARENA.WALL - 6;
    const left = (ARENA.W - ARENA.GOAL_W) / 2;
    const right = (ARENA.W + ARENA.GOAL_W) / 2;
    const alpha = timer < 1.8 ? 0.35 + 0.5 * Math.abs(Math.sin(nowSec * 14)) : 0.85;

    ctx.save();
    ctx.strokeStyle = this._withAlpha('#5dffb8', alpha);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(left + 4, y);
    ctx.lineTo(right - 4, y);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  _drawPowerOrb(ctx, orb, nowSec) {
    const x = this._vx(orb.x);
    const y = this._vy(orb.y);
    const pulse = 1 + 0.12 * Math.sin(nowSec * 6);
    this._drawLightPool(ctx, x, y, orb.color, 64);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(nowSec * 2.2);
    ctx.strokeStyle = orb.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * orb.r * pulse;
      const py = Math.sin(a) * orb.r * pulse;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawPuckTrail(ctx, sim) {
    const len = this.puckTrail.length;
    if (len < 2) return;

    const col = sim.puck.isHyper ? this.theme.hyper : this.theme.puckGlow;
    for (let i = 1; i < len; i++) {
      const t = i / len;
      const a = this.puckTrail[i - 1];
      const b = this.puckTrail[i];
      ctx.beginPath();
      ctx.moveTo(this._vx(a.x), this._vy(a.y));
      ctx.lineTo(this._vx(b.x), this._vy(b.y));
      ctx.strokeStyle = this._withAlpha(col, t * 0.58);
      ctx.lineWidth = sim.puck.r * 1.45 * t;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  _drawCenterKnob(ctx, r, color, radiusRatio = 0.34) {
    const kr = r * radiusRatio;
    const knobGrad = ctx.createRadialGradient(-kr * 0.25, -kr * 0.25, 1, 0, 0, kr);
    knobGrad.addColorStop(0, '#ffffff');
    knobGrad.addColorStop(0.45, color);
    knobGrad.addColorStop(1, '#091124');
    ctx.beginPath();
    ctx.arc(0, 0, kr, 0, Math.PI * 2);
    ctx.fillStyle = knobGrad;
    ctx.fill();
  }

  _drawPaddleSkinEmblem(ctx, r, color, isGiant, nowSec, skinId, initial) {
    const spinMul = isGiant ? 2.1 : 1.0;

    if (skinId === 'hex') {
      // Rotating hexagonal reactor ring + counter-rotating inner prism
      ctx.save();
      ctx.rotate(nowSec * 1.15 * spinMul);
      ctx.strokeStyle = this._withAlpha(color, 0.85);
      ctx.lineWidth = Math.max(1.8, r * 0.068);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * r * 0.68;
        const py = Math.sin(a) * r * 0.68;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-nowSec * 1.65 * spinMul);
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = this._withAlpha(color, 0.24);
      ctx.lineWidth = Math.max(1.4, r * 0.048);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        const px = Math.cos(a) * r * 0.44;
        const py = Math.sin(a) * r * 0.44;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      this._drawCenterKnob(ctx, r, color, 0.2);
      return;
    }

    if (skinId === 'aegis') {
      // Armored double ring with 4 cardinal notches + shield emblem
      ctx.strokeStyle = this._withAlpha(color, 0.72);
      ctx.lineWidth = Math.max(1.6, r * 0.06);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.rotate(nowSec * 0.55 * spinMul);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, r * 0.075);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54);
        ctx.lineTo(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76);
        ctx.stroke();
      }
      ctx.restore();

      // Central shield crest
      const s = r * 0.42;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.lineTo(s * 0.85, -s * 0.52);
      ctx.lineTo(s * 0.72, s * 0.25);
      ctx.lineTo(0, s * 1.0);
      ctx.lineTo(-s * 0.72, s * 0.25);
      ctx.lineTo(-s * 0.85, -s * 0.52);
      ctx.closePath();
      ctx.fillStyle = this._withAlpha(color, 0.34);
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, r * 0.055);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      return;
    }

    if (skinId === 'turbine') {
      // Spinning slanted turbine blades + inner hub ring
      ctx.save();
      ctx.rotate(nowSec * 3.8 * spinMul);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(r * 0.22, -r * 0.06);
        ctx.quadraticCurveTo(r * 0.52, -r * 0.24, r * 0.74, -r * 0.02);
        ctx.quadraticCurveTo(r * 0.48, -r * 0.03, r * 0.22, r * 0.09);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? this._withAlpha(color, 0.82) : 'rgba(255, 255, 255, 0.78)';
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      this._drawCenterKnob(ctx, r, color, 0.24);
      return;
    }

    if (skinId === 'starburst') {
      // Orbital dots + 4-point neon star core
      ctx.save();
      ctx.rotate(-nowSec * 1.9 * spinMul);
      ctx.strokeStyle = this._withAlpha(color, 0.45);
      ctx.lineWidth = Math.max(1.2, r * 0.035);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, Math.max(2, r * 0.075), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.rotate(nowSec * 1.2 * spinMul);
      ctx.beginPath();
      const outer = r * 0.54;
      const inner = r * 0.19;
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const a = (i * Math.PI) / 4;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = this._withAlpha(color, 0.38);
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, r * 0.055);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();

      this._drawCenterKnob(ctx, r, color, 0.16);
      return;
    }

    if (skinId === 'crown') {
      // Dual counter-rotating rings + glowing apex crown emblem
      ctx.save();
      ctx.rotate(nowSec * 1.6 * spinMul);
      ctx.strokeStyle = this._withAlpha(color, 0.85);
      ctx.lineWidth = Math.max(1.6, r * 0.055);
      for (let i = 0; i < 4; i++) {
        const s = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, s, s + 0.95);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.rotate(-nowSec * 2.1 * spinMul);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = Math.max(1.3, r * 0.042);
      for (let i = 0; i < 3; i++) {
        const s = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, s, s + 1.25);
        ctx.stroke();
      }
      ctx.restore();

      // 3-peak neon crown centered inside core
      const cw = r * 0.42;
      const ch = r * 0.34;
      ctx.beginPath();
      ctx.moveTo(-cw * 0.82, ch * 0.65);
      ctx.lineTo(-cw, -ch * 0.45);
      ctx.lineTo(-cw * 0.42, ch * 0.08);
      ctx.lineTo(0, -ch * 0.88);
      ctx.lineTo(cw * 0.42, ch * 0.08);
      ctx.lineTo(cw, -ch * 0.45);
      ctx.lineTo(cw * 0.82, ch * 0.65);
      ctx.closePath();
      ctx.fillStyle = this._withAlpha(color, 0.42);
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, r * 0.055);
      ctx.strokeStyle = '#ffd447';
      ctx.stroke();
      return;
    }

    if (skinId === 'crest') {
      // Dual crest arc + player's glowing first initial in center
      ctx.save();
      ctx.rotate(nowSec * 0.9 * spinMul);
      ctx.strokeStyle = this._withAlpha(color, 0.78);
      ctx.lineWidth = Math.max(1.8, r * 0.062);
      for (let i = 0; i < 2; i++) {
        const s = i * Math.PI;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.68, s - 0.8, s + 0.8);
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(color, 0.22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = Math.max(1.2, r * 0.038);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.max(6, r * 0.28);
      ctx.font = `900 ${Math.round(r * 0.56)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((initial || 'P')[0], 0, 1);
      ctx.shadowBlur = 0;
      return;
    }

    // Default 'volt': classic 3 rotating cyber segments + center knob
    ctx.save();
    ctx.rotate(nowSec * (isGiant ? 2.8 : 1.4));
    ctx.strokeStyle = this._withAlpha(color, 0.72);
    ctx.lineWidth = Math.max(1.6, r * 0.068);
    for (let i = 0; i < 3; i++) {
      const start = (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, start, start + 1.15);
      ctx.stroke();
    }
    ctx.restore();

    this._drawCenterKnob(ctx, r, color, 0.34);
  }

  _drawPaddleAt(ctx, x, y, r, color, isGiant, nowSec, skinId = 'volt', initial = 'P') {
    ctx.save();
    ctx.translate(x, y);

    // Outer neon halo ring
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#070d1c';
    ctx.fill();
    ctx.lineWidth = Math.max(2.6, r * 0.118);
    ctx.strokeStyle = color;
    ctx.stroke();

    // Inner bright core rim
    const rimInset = Math.max(1.6, r * 0.065);
    ctx.beginPath();
    ctx.arc(0, 0, r - rimInset, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, r * 0.036);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    this._drawPaddleSkinEmblem(ctx, r, color, isGiant, nowSec, skinId, initial);

    ctx.restore();
  }

  _drawPaddle(ctx, p, color, isGiant, nowSec, skinId = 'volt', initial = 'P') {
    this._drawPaddleAt(ctx, this._vx(p.x), this._vy(p.y), p.r, color, isGiant, nowSec, skinId, initial);
  }

  _drawPuck(ctx, puck, nowSec) {
    const x = this._vx(puck.x);
    const y = this._vy(puck.y);
    const r = puck.r;
    const speed = Math.hypot(puck.vx, puck.vy);
    const col = puck.isHyper ? this.theme.hyper : '#fff2a6';
    const rimCol = puck.isHyper ? this.theme.hyper : this.theme.puckGlow;

    ctx.save();
    ctx.translate(x, y);

    // 1. Glossy 3D Plasma Orb Body (bright & distinct from dark-centered paddles)
    const sphereGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    sphereGrad.addColorStop(0, '#ffffff');
    sphereGrad.addColorStop(0.42, col);
    sphereGrad.addColorStop(0.82, rimCol);
    sphereGrad.addColorStop(1, '#101c36');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = sphereGrad;
    ctx.fill();

    // 2. Crisp Neon Outer Ring
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // 3. Speed-reactive Rotating Hexagon Cage + Turbine Spokes
    const spinRate = 2.4 + (speed / 220);
    ctx.save();
    ctx.rotate(nowSec * spinRate);
    ctx.strokeStyle = 'rgba(8, 16, 36, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const hexR = r * 0.66;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const hx = Math.cos(a) * hexR;
      const hy = Math.sin(a) * hexR;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();

    // 3 curved turbine blades inside the orb
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r * 0.2), Math.sin(a) * (r * 0.2));
      ctx.quadraticCurveTo(
        Math.cos(a + 0.5) * (r * 0.55),
        Math.sin(a + 0.5) * (r * 0.55),
        Math.cos(a + 0.25) * (r * 0.88),
        Math.sin(a + 0.25) * (r * 0.88)
      );
      ctx.stroke();
    }
    ctx.restore();

    // 4. White-hot Reactor Jewel Center
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }
}

function c_setLine(ctx, w) {
  ctx.lineWidth = w;
}

window.THEMES = THEMES;
window.NeonRenderer = NeonRenderer;
