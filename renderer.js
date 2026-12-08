/**
 * js/renderer.js
 * Retro-futurist brass-and-celestial Canvas 2D renderer for Orrery: Bimetallic.
 */
(function (root) {
  'use strict';

  const Orrery = (root.Orrery = root.Orrery || {});

  function createStarfield(count, width, height) {
    const stars = [];
    // Deterministic pseudo-random seed for crisp consistent star layout
    let seed = 42197;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rand() * width,
        y: rand() * height,
        r: 0.7 + rand() * 1.6,
        alpha: 0.25 + rand() * 0.65,
        phase: rand() * Math.PI * 2,
        speed: 1.2 + rand() * 2.2,
      });
    }
    return stars;
  }

  class ArenaRenderer {
    constructor(canvas, constants) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.constants = constants || Orrery.CONSTANTS;
      this.stars = createStarfield(95, this.constants.CANVAS_WIDTH, this.constants.CANVAS_HEIGHT);
      this.particles = [];
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.reducedMotion = false;
      this.animClock = 0;
    }

    setReducedMotion(enabled) {
      this.reducedMotion = Boolean(enabled);
      if (this.reducedMotion) {
        this.shakeTimer = 0;
      }
    }

    spawnBurst(x, y, color, count = 12, speed = 110) {
      const n = this.reducedMotion ? Math.min(4, count) : count;
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
        const spd = speed * (0.45 + Math.random() * 0.65);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          size: 2 + Math.random() * 2.5,
          color,
        });
      }
    }

    handleEvents(events) {
      for (const ev of events) {
        if (ev.type === 'arm_hit') {
          this.spawnBurst(ev.x, ev.y, '#fb7185', 16, 150);
          if (!this.reducedMotion) {
            this.shakeTimer = 0.24;
            this.shakeIntensity = 5;
          }
        } else if (ev.type === 'tile_collapse') {
          this.spawnBurst(ev.x, ev.y, '#d97706', 14, 95);
        } else if (ev.type === 'dial_tick' && ev.matched) {
          this.spawnBurst(ev.x, ev.y, '#34d399', 14, 110);
        } else if (ev.type === 'exit_unlocked') {
          this.spawnBurst(ev.x, ev.y, '#f5d388', 22, 135);
        }
      }
    }

    updateEffects(dt) {
      this.animClock += dt;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }
    }

    render(state) {
      const ctx = this.ctx;
      const { CANVAS_WIDTH, CANVAS_HEIGHT } = this.constants;

      ctx.save();
      if (!this.reducedMotion && this.shakeTimer > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.24);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      this.drawSpaceBackdrop(ctx, CANVAS_WIDTH, CANVAS_HEIGHT, state);
      this.drawCircuitTraces(ctx, state);
      this.drawTiles(ctx, state);
      this.drawExit(ctx, state);
      this.drawSwitches(ctx, state);
      this.drawArms(ctx, state);
      this.drawPlayer(ctx, state);
      this.drawParticles(ctx);

      ctx.restore();
    }

    drawSpaceBackdrop(ctx, w, h, state) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.68);
      grad.addColorStop(0, '#101d3b');
      grad.addColorStop(1, '#060b16');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Stars
      for (const s of this.stars) {
        const twinkle = this.reducedMotion
          ? 1
          : 0.65 + 0.35 * Math.sin(this.animClock * s.speed + s.phase);
        ctx.fillStyle = `rgba(235, 224, 198, ${(s.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Engraved astrolabe rings
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.strokeStyle = 'rgba(212, 168, 83, 0.11)';
      ctx.lineWidth = 1;
      for (const r of [110, 200, 290, 385]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Compass crosshairs & outer degree ticks
      ctx.beginPath();
      ctx.moveTo(cx - 420, cy);
      ctx.lineTo(cx + 420, cy);
      ctx.moveTo(cx, cy - 260);
      ctx.lineTo(cx, cy + 260);
      ctx.stroke();

      // Engraved sweep rings around each planetary arm hub
      for (const arm of state.arms) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.2)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(arm.hubX, arm.hubY, arm.length, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(212, 168, 83, 0.16)';
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(arm.hubX, arm.hubY, arm.length + arm.planetRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawCircuitTraces(ctx, state) {
      const exit = state.exit;
      for (const sw of state.switches) {
        ctx.save();
        ctx.lineWidth = 3;
        ctx.strokeStyle = sw.latched
          ? 'rgba(52, 211, 153, 0.55)'
          : 'rgba(212, 168, 83, 0.2)';
        ctx.setLineDash(sw.latched ? [] : [5, 5]);
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y);
        // Right-angle brass circuit elbow
        ctx.lineTo(sw.x, exit.y);
        ctx.lineTo(exit.x, exit.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawTiles(ctx, state) {
      const ts = this.constants.TILE_SIZE;
      const pad = 2;

      for (let r = 0; r < state.tiles.length; r++) {
        for (let c = 0; c < state.tiles[r].length; c++) {
          const tile = state.tiles[r][c];
          if (tile.type === 'void') continue;

          const x = c * ts + pad;
          const y = r * ts + pad;
          const size = ts - pad * 2;

          if (tile.collapsed) {
            // Ghost outline of collapsed plate
            ctx.save();
            ctx.strokeStyle = 'rgba(180, 83, 9, 0.25)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 4, y + 4, size - 8, size - 8);
            ctx.restore();
            continue;
          }

          if (tile.unstable) {
            this.drawUnstableTile(ctx, tile, x, y, size);
          } else {
            this.drawSolidTile(ctx, x, y, size);
          }
        }
      }
    }

    drawSolidTile(ctx, x, y, size) {
      const grad = ctx.createLinearGradient(x, y, x, y + size);
      grad.addColorStop(0, '#233154');
      grad.addColorStop(1, '#16203a');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, size, size);

      // Brass bevel border
      ctx.strokeStyle = '#9c7834';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, size, size);

      // Inner etched frame
      ctx.strokeStyle = 'rgba(245, 211, 136, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 5, y + 5, size - 10, size - 10);

      // Four corner brass rivets
      ctx.fillStyle = '#d4a853';
      for (const [rx, ry] of [
        [x + 6, y + 6],
        [x + size - 6, y + 6],
        [x + 6, y + size - 6],
        [x + size - 6, y + size - 6],
      ]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawUnstableTile(ctx, tile, x, y, size) {
      const ratio = tile.triggered ? tile.timer / tile.maxTimer : 1;
      const urgency = 1 - ratio;

      ctx.save();
      // Subtle vibration just before collapse (disabled under reduced motion)
      if (!this.reducedMotion && tile.triggered && tile.timer < 0.65) {
        ctx.translate((Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2.5);
      }

      // Base color shifts from copper-amber to urgent crimson
      const rCol = Math.round(78 + urgency * 120);
      const gCol = Math.round(48 + (1 - urgency) * 18);
      const bCol = Math.round(28 - urgency * 14);
      ctx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
      ctx.fillRect(x, y, size, size);

      ctx.strokeStyle = tile.triggered
        ? urgency > 0.6
          ? '#ef4444'
          : '#f59e0b'
        : '#c27834';
      ctx.lineWidth = tile.triggered ? 2 : 1.5;
      ctx.strokeRect(x, y, size, size);

      // Lattice / crack lines
      ctx.strokeStyle = tile.triggered
        ? 'rgba(254, 215, 170, 0.72)'
        : 'rgba(245, 158, 11, 0.32)';
      ctx.lineWidth = tile.triggered ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 8);
      ctx.lineTo(x + size * 0.48, y + size * 0.45);
      ctx.lineTo(x + size - 10, y + 14);
      ctx.moveTo(x + size * 0.48, y + size * 0.45);
      ctx.lineTo(x + 14, y + size - 10);
      if (tile.triggered && urgency > 0.35) {
        ctx.lineTo(x + size - 8, y + size - 8);
      }
      ctx.stroke();

      // Countdown ring & numeric readout when triggered
      if (tile.triggered) {
        const cx = x + size / 2;
        const cy = y + size / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.strokeStyle = urgency > 0.6 ? '#fca5a5' : '#fde68a';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        ctx.fillStyle = '#fffbeb';
        ctx.font = 'bold 12px "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${tile.timer.toFixed(1)}`, cx, cy);
      }

      ctx.restore();
    }

    drawExit(ctx, state) {
      const exit = state.exit;
      const cx = exit.x;
      const cy = exit.y;
      const unlocked = exit.unlocked;

      ctx.save();
      ctx.translate(cx, cy);

      // Outer radiant halo when unlocked
      if (unlocked) {
        const pulse = this.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(this.animClock * 4);
        const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 30 * pulse);
        glow.addColorStop(0, 'rgba(52, 211, 153, 0.85)');
        glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
      }

      // Octagonal brass lock frame
      ctx.fillStyle = unlocked ? '#064e3b' : '#26181c';
      ctx.strokeStyle = unlocked ? '#6ee7b7' : '#d4a853';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i + Math.PI / 8;
        const px = Math.cos(a) * 23;
        const py = Math.sin(a) * 23;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Latch pips around bezel
      const total = state.switches.length;
      for (let i = 0; i < total; i++) {
        const sw = state.switches[i];
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / Math.max(1, total);
        const px = Math.cos(a) * 16;
        const py = Math.sin(a) * 16;
        ctx.fillStyle = sw.latched ? '#34d399' : '#fb7185';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center icon
      ctx.fillStyle = unlocked ? '#ecfdf5' : '#f5d388';
      ctx.font = 'bold 11px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(unlocked ? 'EXIT' : 'LOCK', 0, 0);

      ctx.restore();
    }

    drawSwitches(ctx, state) {
      const p = state.player;
      for (const sw of state.switches) {
        const isNearest = state.nearestSwitchId === sw.id;
        const diff = sw.temp - sw.targetTemp;
        const coreColor = sw.latched
          ? '#34d399'
          : diff < 0
            ? '#38bdf8'
            : '#fb7185';

        // Caliper tether when player is in range
        if (isNearest) {
          ctx.save();
          ctx.strokeStyle = 'rgba(245, 211, 136, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(sw.x, sw.y);
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, 29, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(245, 211, 136, 0.5)';
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(sw.x, sw.y);

        // Outer brass dial housing
        ctx.fillStyle = '#121b30';
        ctx.strokeStyle = sw.latched ? '#34d399' : '#d4a853';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Thermal arc gauge around dial (-135° to +135°)
        const arcStart = Math.PI * 0.75;
        const arcSpan = Math.PI * 1.5;
        const curFrac = sw.temp / sw.maxTemp;
        const tgtFrac = sw.targetTemp / sw.maxTemp;

        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, arcStart, arcStart + arcSpan);
        ctx.stroke();

        ctx.strokeStyle = coreColor;
        ctx.beginPath();
        ctx.arc(0, 0, 15, arcStart, arcStart + arcSpan * curFrac);
        ctx.stroke();

        // Target temperature pin on the arc
        const tgtAngle = arcStart + arcSpan * tgtFrac;
        ctx.strokeStyle = '#f5d388';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(tgtAngle) * 11, Math.sin(tgtAngle) * 11);
        ctx.lineTo(Math.cos(tgtAngle) * 19, Math.sin(tgtAngle) * 19);
        ctx.stroke();

        // Bending bimetallic coil needle inside center
        const bendAngle = arcStart + arcSpan * curFrac;
        ctx.strokeStyle = coreColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(
          Math.cos(bendAngle - 0.5) * 6,
          Math.sin(bendAngle - 0.5) * 6,
          Math.cos(bendAngle) * 11,
          Math.sin(bendAngle) * 11
        );
        ctx.stroke();

        // Center brass rivet
        ctx.fillStyle = '#f5d388';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();

        // Compact readable temperature tag below dial
        ctx.fillStyle = 'rgba(7, 12, 24, 0.9)';
        ctx.strokeStyle = sw.latched ? '#34d399' : 'rgba(212, 168, 83, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(-27, 20, 54, 15, 4);
        } else {
          ctx.rect(-27, 20, 54, 15);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = sw.latched ? '#6ee7b7' : '#f4ebd6';
        ctx.font = 'bold 10px "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${sw.temp}°/${sw.targetTemp}°`, 0, 27.5);

        ctx.restore();
      }
    }

    drawArms(ctx, state) {
      for (const arm of state.arms) {
        const cos = Math.cos(arm.angle);
        const sin = Math.sin(arm.angle);
        const tipX = arm.hubX + cos * arm.length;
        const tipY = arm.hubY + sin * arm.length;

        ctx.save();

        // Brass axle hub
        ctx.fillStyle = arm.telegraphing ? '#38bdf8' : '#3a2710';
        ctx.strokeStyle = arm.telegraphing ? '#bae6fd' : '#f5d388';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(arm.hubX, arm.hubY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Direction indicator arc around hub (shows retrograde/prograde & impending reversal)
        const dirAngle = arm.angle + arm.direction * 0.9;
        ctx.strokeStyle = arm.telegraphing ? '#38bdf8' : 'rgba(245, 211, 136, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(
          arm.hubX,
          arm.hubY,
          24,
          arm.angle - arm.direction * 0.45,
          dirAngle,
          arm.direction < 0
        );
        ctx.stroke();

        // Rotating brass rod
        ctx.strokeStyle = '#d4a853';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(arm.hubX + cos * arm.innerRadius, arm.hubY + sin * arm.innerRadius);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(arm.hubX + cos * arm.innerRadius, arm.hubY + sin * arm.innerRadius);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Hazard planet sphere at arm tip
        const pGrad = ctx.createRadialGradient(
          tipX - 3,
          tipY - 3,
          2,
          tipX,
          tipY,
          arm.planetRadius + 4
        );
        pGrad.addColorStop(0, '#fecdd3');
        pGrad.addColorStop(0.55, '#e11d48');
        pGrad.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(tipX, tipY, arm.planetRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.restore();
      }
    }

    drawPlayer(ctx, state) {
      const p = state.player;
      if (state.status === 'game_over') return;

      // Blink slightly during post-hit invulnerability
      if (!this.reducedMotion && p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0) {
        ctx.save();
        ctx.globalAlpha = 0.45;
      } else {
        ctx.save();
      }

      ctx.translate(p.x, p.y);

      // Stun indicator ring
      if (p.stunTimer > 0) {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.rotate(p.facingAngle);

      // Thruster flame when moving
      if (p.isMoving) {
        const flicker = this.reducedMotion ? 8 : 7 + Math.random() * 5;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(-12, -5);
        ctx.lineTo(-12 - flicker, 0);
        ctx.lineTo(-12, 5);
        ctx.closePath();
        ctx.fill();
      }

      // Copper caliper antennae in front
      ctx.strokeStyle = '#f5d388';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(9, -6);
      ctx.lineTo(17, -4);
      ctx.moveTo(9, 6);
      ctx.lineTo(17, 4);
      ctx.stroke();

      // Main brass craft hull
      const hullGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, p.radius);
      hullGrad.addColorStop(0, '#fef08a');
      hullGrad.addColorStop(0.65, '#d4a853');
      hullGrad.addColorStop(1, '#784e12');
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cockpit glass dome
      ctx.fillStyle = p.stunTimer > 0 ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(4, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawParticles(ctx) {
      for (const pt of this.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  Orrery.ArenaRenderer = ArenaRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
