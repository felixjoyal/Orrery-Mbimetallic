/**
 * js/engine.js
 * Core simulation & explicit state management for Orrery: Bimetallic.
 * Runs cleanly in both browser (window.Orrery) and Node.js (require) for automated testing.
 */
(function (root) {
  'use strict';

  const Orrery = (root.Orrery = root.Orrery || {});

  const PLAYER_RADIUS = 15;
  const PLAYER_MAX_SPEED = 215;
  const PLAYER_ACCEL = 1900;
  const PLAYER_FRICTION = 1750;
  const SWITCH_RANGE = 52;
  const SWITCH_STEP = 5;
  const SWITCH_MIN_TEMP = 0;
  const SWITCH_MAX_TEMP = 100;
  const EXIT_RADIUS = 25;
  const ARM_ROD_HALF_WIDTH = 5;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function distSq(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  /** Closest point on segment AB to point P. */
  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 1e-6) return { x: ax, y: ay };
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    return { x: ax + abx * t, y: ay + aby * t };
  }

  class GameEngine {
    constructor(levels, constants) {
      this.levels = levels || Orrery.LEVELS;
      this.constants = constants || Orrery.CONSTANTS;

      // Explicit top-level state object inspected by renderer, HUD, and tests
      this.state = {
        status: 'start', // 'start' | 'playing' | 'paused' | 'level_complete' | 'game_over' | 'victory'
        currentLevelIndex: 0,
        currentLevelId: 1,
        levelName: '',
        levelSubtitle: '',
        levelHint: '',
        elapsedTime: 0,
        gameOverReason: '',
        player: {
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: PLAYER_RADIUS,
          facingAngle: 0,
          stunTimer: 0,
          invulnTimer: 0,
          isMoving: false,
        },
        tiles: [],
        switches: [],
        arms: [],
        exit: {
          col: 0,
          row: 0,
          x: 0,
          y: 0,
          unlocked: false,
        },
        nearestSwitchId: null,
        activeTileWarning: null,
        collisions: {
          armHits: 0,
          wallBumps: 0,
          lastHitPoint: null,
          lastCollisionTime: -1,
        },
        completionStatus: {
          unlockedLevelIndex: 0,
          completedLevels: [],
          bestTimes: {},
          latchesActive: 0,
          latchesTotal: 0,
          exitOpen: false,
        },
        events: [],
      };

      this.loadLevel(0, 'start');
    }

    /** Restores saved progression metadata (unlocked levels, completed list, best times). */
    loadProgress(progress) {
      if (!progress || typeof progress !== 'object') return;
      const maxIdx = this.levels.length - 1;
      if (typeof progress.unlockedLevelIndex === 'number') {
        this.state.completionStatus.unlockedLevelIndex = clamp(
          Math.floor(progress.unlockedLevelIndex),
          0,
          maxIdx
        );
      }
      if (Array.isArray(progress.completedLevels)) {
        this.state.completionStatus.completedLevels = progress.completedLevels.filter(
          (id) => typeof id === 'number'
        );
      }
      if (progress.bestTimes && typeof progress.bestTimes === 'object') {
        this.state.completionStatus.bestTimes = { ...progress.bestTimes };
      }
    }

    getProgressSnapshot() {
      return {
        unlockedLevelIndex: this.state.completionStatus.unlockedLevelIndex,
        completedLevels: [...this.state.completionStatus.completedLevels],
        bestTimes: { ...this.state.completionStatus.bestTimes },
      };
    }

    /** Initializes or resets a specific level by 0-based index. */
    loadLevel(levelIndex, nextStatus = 'playing') {
      const idx = clamp(levelIndex, 0, this.levels.length - 1);
      const level = this.levels[idx];
      const { TILE_SIZE, GRID_COLS, GRID_ROWS, CRUMBLE_DURATION } = this.constants;

      const switchDefMap = {};
      for (const sw of level.switches) {
        switchDefMap[sw.id] = sw;
      }

      const tiles = [];
      const switches = [];
      let startCol = 1;
      let startRow = 1;
      let exitCol = 1;
      let exitRow = 1;

      for (let r = 0; r < GRID_ROWS; r++) {
        const rowStr = level.map[r] || '';
        const tileRow = [];
        for (let c = 0; c < GRID_COLS; c++) {
          const ch = rowStr[c] || '.';
          const isVoid = ch === '.';
          const isUnstable = ch === '~';

          if (ch === 'S') {
            startCol = c;
            startRow = r;
          } else if (ch === 'E') {
            exitCol = c;
            exitRow = r;
          } else if (switchDefMap[ch]) {
            const def = switchDefMap[ch];
            switches.push({
              id: def.id,
              label: def.label,
              col: c,
              row: r,
              x: (c + 0.5) * TILE_SIZE,
              y: (r + 0.5) * TILE_SIZE,
              temp: def.startTemp,
              targetTemp: def.targetTemp,
              minTemp: SWITCH_MIN_TEMP,
              maxTemp: SWITCH_MAX_TEMP,
              step: SWITCH_STEP,
              latched: def.startTemp === def.targetTemp,
            });
          }

          tileRow.push({
            col: c,
            row: r,
            char: ch,
            type: isVoid ? 'void' : isUnstable ? 'unstable' : 'solid',
            passable: !isVoid,
            unstable: isUnstable,
            triggered: false,
            timer: CRUMBLE_DURATION,
            maxTimer: CRUMBLE_DURATION,
            collapsed: false,
          });
        }
        tiles.push(tileRow);
      }

      // Sort switches alphabetically so HUD/circuit pips remain consistent
      switches.sort((a, b) => a.id.localeCompare(b.id));

      const arms = level.arms.map((armDef) => ({
        id: armDef.id,
        hubX: (armDef.hubCol + 0.5) * TILE_SIZE,
        hubY: (armDef.hubRow + 0.5) * TILE_SIZE,
        innerRadius: armDef.innerRadius,
        length: armDef.length,
        planetRadius: armDef.planetRadius,
        angle: armDef.startAngle,
        angularSpeed: armDef.angularSpeed,
        direction: armDef.direction,
        reverseInterval: armDef.reverseInterval || 0,
        reverseTimer: armDef.reverseInterval || 0,
        telegraphing: false,
      }));

      this.state.status = nextStatus;
      this.state.currentLevelIndex = idx;
      this.state.currentLevelId = level.id;
      this.state.levelName = level.name;
      this.state.levelSubtitle = level.subtitle;
      this.state.levelHint = level.hint;
      this.state.elapsedTime = 0;
      this.state.gameOverReason = '';

      this.state.player = {
        x: (startCol + 0.5) * TILE_SIZE,
        y: (startRow + 0.5) * TILE_SIZE,
        vx: 0,
        vy: 0,
        radius: PLAYER_RADIUS,
        facingAngle: 0,
        stunTimer: 0,
        invulnTimer: 0,
        isMoving: false,
      };

      this.state.tiles = tiles;
      this.state.switches = switches;
      this.state.arms = arms;
      this.state.exit = {
        col: exitCol,
        row: exitRow,
        x: (exitCol + 0.5) * TILE_SIZE,
        y: (exitRow + 0.5) * TILE_SIZE,
        unlocked: switches.every((s) => s.latched),
      };

      this.state.nearestSwitchId = null;
      this.state.activeTileWarning = null;
      this.state.collisions = {
        armHits: 0,
        wallBumps: 0,
        lastHitPoint: null,
        lastCollisionTime: -1,
      };

      this.syncCompletionSummary();
      this.updateNearestSwitch();
      this.state.events = [];
    }

    restartLevel() {
      this.loadLevel(this.state.currentLevelIndex, 'playing');
    }

    pause() {
      if (this.state.status === 'playing') {
        this.state.status = 'paused';
      }
    }

    resume() {
      if (this.state.status === 'paused') {
        this.state.status = 'playing';
      }
    }

    togglePause() {
      if (this.state.status === 'playing') {
        this.pause();
      } else if (this.state.status === 'paused') {
        this.resume();
      }
    }

    syncCompletionSummary() {
      const latchesActive = this.state.switches.filter((s) => s.latched).length;
      const latchesTotal = this.state.switches.length;
      const exitOpen = latchesTotal > 0 ? latchesActive === latchesTotal : true;
      this.state.exit.unlocked = exitOpen;
      this.state.completionStatus.latchesActive = latchesActive;
      this.state.completionStatus.latchesTotal = latchesTotal;
      this.state.completionStatus.exitOpen = exitOpen;
    }

    getTileAtPixel(x, y) {
      const { TILE_SIZE, GRID_COLS, GRID_ROWS } = this.constants;
      const col = Math.floor(x / TILE_SIZE);
      const row = Math.floor(y / TILE_SIZE);
      if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) {
        return null;
      }
      return this.state.tiles[row][col];
    }

    /** Finds the closest switch within interaction radius, or null. */
    updateNearestSwitch() {
      const p = this.state.player;
      let best = null;
      let bestD2 = SWITCH_RANGE * SWITCH_RANGE;
      for (const sw of this.state.switches) {
        const d2 = distSq(p.x, p.y, sw.x, sw.y);
        if (d2 <= bestD2) {
          bestD2 = d2;
          best = sw;
        }
      }
      this.state.nearestSwitchId = best ? best.id : null;
      return best;
    }

    getNearestSwitch() {
      if (!this.state.nearestSwitchId) return null;
      return this.state.switches.find((s) => s.id === this.state.nearestSwitchId) || null;
    }

    /**
     * Adjusts the nearest switch's temperature by `stepDelta * 5°`.
     * Returns true if adjustment occurred.
     */
    adjustNearestSwitch(stepDelta) {
      if (this.state.status !== 'playing') return false;
      if (this.state.player.stunTimer > 0) return false;
      const sw = this.updateNearestSwitch();
      if (!sw) return false;

      const nextTemp = clamp(sw.temp + stepDelta * sw.step, sw.minTemp, sw.maxTemp);
      if (nextTemp === sw.temp) return false;

      const wasUnlocked = this.state.exit.unlocked;
      sw.temp = nextTemp;
      sw.latched = sw.temp === sw.targetTemp;
      this.syncCompletionSummary();

      this.state.events.push({
        type: 'dial_tick',
        switchId: sw.id,
        temp: sw.temp,
        matched: sw.latched,
        x: sw.x,
        y: sw.y,
      });

      if (!wasUnlocked && this.state.exit.unlocked) {
        this.state.events.push({
          type: 'exit_unlocked',
          x: this.state.exit.x,
          y: this.state.exit.y,
        });
      }
      return true;
    }

    /**
     * Advances the simulation by `dt` seconds given normalized/raw input `{ moveX, moveY }`.
     * Returns array of events emitted during this step.
     */
    step(dt, input = { moveX: 0, moveY: 0 }) {
      this.state.events = [];
      if (this.state.status !== 'playing') {
        return this.state.events;
      }

      const clampedDt = Math.min(Math.max(dt, 0), 0.05);
      this.state.elapsedTime += clampedDt;

      this.updatePlayer(clampedDt, input);
      this.updateTiles(clampedDt);
      if (this.state.status !== 'playing') {
        return this.state.events;
      }

      this.updateArms(clampedDt);
      this.resolveArmCollisions();
      this.updateNearestSwitch();
      this.checkExitReached();

      return this.state.events;
    }

    updatePlayer(dt, input) {
      const p = this.state.player;
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);

      let ix = input.moveX || 0;
      let iy = input.moveY || 0;
      const mag = Math.hypot(ix, iy);
      if (mag > 1) {
        ix /= mag;
        iy /= mag;
      }

      if (p.stunTimer > 0) {
        // Apply damping during stun knockback
        const drag = Math.exp(-6.5 * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.isMoving = false;
      } else if (mag > 0.05) {
        p.vx += ix * PLAYER_ACCEL * dt;
        p.vy += iy * PLAYER_ACCEL * dt;
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > PLAYER_MAX_SPEED) {
          p.vx = (p.vx / speed) * PLAYER_MAX_SPEED;
          p.vy = (p.vy / speed) * PLAYER_MAX_SPEED;
        }
        p.facingAngle = Math.atan2(p.vy, p.vx);
        p.isMoving = true;
      } else {
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > 0) {
          const drop = PLAYER_FRICTION * dt;
          const newSpeed = Math.max(0, speed - drop);
          const ratio = newSpeed / speed;
          p.vx *= ratio;
          p.vy *= ratio;
        }
        p.isMoving = Math.hypot(p.vx, p.vy) > 12;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      this.resolveTileCollisions();
    }

    /**
     * Resolves player circle against canvas bounds and impassable (void or collapsed) tiles.
     * Iterative circle-vs-AABB push-out enables smooth sliding around 1-tile corners.
     */
    resolveTileCollisions() {
      const p = this.state.player;
      const { TILE_SIZE, GRID_COLS, GRID_ROWS, CANVAS_WIDTH, CANVAS_HEIGHT } = this.constants;

      p.x = clamp(p.x, p.radius, CANVAS_WIDTH - p.radius);
      p.y = clamp(p.y, p.radius, CANVAS_HEIGHT - p.radius);

      const minCol = clamp(Math.floor((p.x - p.radius) / TILE_SIZE) - 1, 0, GRID_COLS - 1);
      const maxCol = clamp(Math.floor((p.x + p.radius) / TILE_SIZE) + 1, 0, GRID_COLS - 1);
      const minRow = clamp(Math.floor((p.y - p.radius) / TILE_SIZE) - 1, 0, GRID_ROWS - 1);
      const maxRow = clamp(Math.floor((p.y + p.radius) / TILE_SIZE) + 1, 0, GRID_ROWS - 1);

      for (let pass = 0; pass < 2; pass++) {
        for (let r = minRow; r <= maxRow; r++) {
          for (let c = minCol; c <= maxCol; c++) {
            const tile = this.state.tiles[r][c];
            if (tile.passable && !tile.collapsed) continue;

            const left = c * TILE_SIZE;
            const right = left + TILE_SIZE;
            const top = r * TILE_SIZE;
            const bottom = top + TILE_SIZE;

            const closestX = clamp(p.x, left, right);
            const closestY = clamp(p.y, top, bottom);
            const dx = p.x - closestX;
            const dy = p.y - closestY;
            const d2 = dx * dx + dy * dy;

            if (d2 < p.radius * p.radius) {
              if (d2 > 1e-6) {
                const d = Math.sqrt(d2);
                const overlap = p.radius - d;
                const nx = dx / d;
                const ny = dy / d;
                p.x += nx * overlap;
                p.y += ny * overlap;

                // Cancel inward velocity component along collision normal
                const vn = p.vx * nx + p.vy * ny;
                if (vn < 0) {
                  p.vx -= vn * nx;
                  p.vy -= vn * ny;
                }
              } else {
                // Center is inside an impassable tile; push out along shortest axis
                const dLeft = Math.abs(p.x - left);
                const dRight = Math.abs(right - p.x);
                const dTop = Math.abs(p.y - top);
                const dBottom = Math.abs(bottom - p.y);
                const m = Math.min(dLeft, dRight, dTop, dBottom);
                if (m === dLeft) p.x = left - p.radius;
                else if (m === dRight) p.x = right + p.radius;
                else if (m === dTop) p.y = top - p.radius;
                else p.y = bottom + p.radius;
              }
              this.state.collisions.wallBumps += 1;
            }
          }
        }
      }
    }

    /**
     * Triggers unstable floor tiles stepped on by the player, counts down 2.0s timers,
     * and handles collapse + craft fall detection.
     */
    updateTiles(dt) {
      const p = this.state.player;
      const standingTile = this.getTileAtPixel(p.x, p.y);

      if (standingTile && standingTile.unstable && !standingTile.triggered && !standingTile.collapsed) {
        standingTile.triggered = true;
        this.state.events.push({
          type: 'tile_step',
          col: standingTile.col,
          row: standingTile.row,
        });
      }

      let activeWarning = null;

      for (let r = 0; r < this.state.tiles.length; r++) {
        for (let c = 0; c < this.state.tiles[r].length; c++) {
          const tile = this.state.tiles[r][c];
          if (!tile.triggered || tile.collapsed) continue;

          tile.timer = Math.max(0, tile.timer - dt);
          if (tile.timer <= 0) {
            tile.collapsed = true;
            tile.passable = false;
            this.state.events.push({
              type: 'tile_collapse',
              col: tile.col,
              row: tile.row,
              x: (tile.col + 0.5) * this.constants.TILE_SIZE,
              y: (tile.row + 0.5) * this.constants.TILE_SIZE,
            });
          } else if (
            standingTile &&
            standingTile.col === tile.col &&
            standingTile.row === tile.row
          ) {
            activeWarning = {
              col: tile.col,
              row: tile.row,
              remaining: tile.timer,
              maxTimer: tile.maxTimer,
            };
          }
        }
      }

      // Also track most urgent triggered tile near player if standing on solid adjacent tile
      if (!activeWarning) {
        let minRemaining = Infinity;
        for (let r = 0; r < this.state.tiles.length; r++) {
          for (let c = 0; c < this.state.tiles[r].length; c++) {
            const tile = this.state.tiles[r][c];
            if (tile.triggered && !tile.collapsed && tile.timer < minRemaining) {
              minRemaining = tile.timer;
              activeWarning = {
                col: tile.col,
                row: tile.row,
                remaining: tile.timer,
                maxTimer: tile.maxTimer,
              };
            }
          }
        }
      }

      this.state.activeTileWarning = activeWarning;

      // Check if the tile under the player's center collapsed beneath them
      const currentUnderfoot = this.getTileAtPixel(p.x, p.y);
      if (!currentUnderfoot || currentUnderfoot.collapsed || currentUnderfoot.type === 'void') {
        this.triggerGameOver('An unstable floor plate collapsed beneath your craft.');
      }
    }

    updateArms(dt) {
      for (const arm of this.state.arms) {
        if (arm.reverseInterval > 0) {
          arm.reverseTimer -= dt;
          arm.telegraphing = arm.reverseTimer <= 0.6;
          if (arm.reverseTimer <= 0) {
            arm.direction *= -1;
            arm.reverseTimer += arm.reverseInterval;
            arm.telegraphing = false;
          }
        }
        arm.angle += arm.angularSpeed * arm.direction * dt;
      }
    }

    resolveArmCollisions() {
      const p = this.state.player;
      if (p.invulnTimer > 0) return;

      for (const arm of this.state.arms) {
        const cos = Math.cos(arm.angle);
        const sin = Math.sin(arm.angle);
        const ax = arm.hubX + cos * arm.innerRadius;
        const ay = arm.hubY + sin * arm.innerRadius;
        const bx = arm.hubX + cos * arm.length;
        const by = arm.hubY + sin * arm.length;

        const closest = closestPointOnSegment(p.x, p.y, ax, ay, bx, by);
        const rodDistSq = distSq(p.x, p.y, closest.x, closest.y);
        const rodHitRadius = p.radius + ARM_ROD_HALF_WIDTH;

        const tipDistSq = distSq(p.x, p.y, bx, by);
        const tipHitRadius = p.radius + arm.planetRadius;

        if (rodDistSq < rodHitRadius * rodHitRadius || tipDistSq < tipHitRadius * tipHitRadius) {
          // Knockback away from impact point + tangent push in arm's motion direction
          const hitX = tipDistSq < tipHitRadius * tipHitRadius ? bx : closest.x;
          const hitY = tipDistSq < tipHitRadius * tipHitRadius ? by : closest.y;

          let kx = p.x - hitX;
          let ky = p.y - hitY;
          const kMag = Math.hypot(kx, ky);
          if (kMag > 1e-4) {
            kx /= kMag;
            ky /= kMag;
          } else {
            // Fallback tangent push
            kx = -sin * arm.direction;
            ky = cos * arm.direction;
          }

          p.vx = kx * 245;
          p.vy = ky * 245;
          p.stunTimer = 0.42;
          p.invulnTimer = 0.85;

          this.state.collisions.armHits += 1;
          this.state.collisions.lastHitPoint = { x: hitX, y: hitY };
          this.state.collisions.lastCollisionTime = this.state.elapsedTime;

          this.state.events.push({
            type: 'arm_hit',
            armId: arm.id,
            x: hitX,
            y: hitY,
          });
          break;
        }
      }
    }

    checkExitReached() {
      if (!this.state.exit.unlocked) return;
      const p = this.state.player;
      const d2 = distSq(p.x, p.y, this.state.exit.x, this.state.exit.y);
      if (d2 <= EXIT_RADIUS * EXIT_RADIUS) {
        const levelId = this.state.currentLevelId;
        const cs = this.state.completionStatus;
        if (!cs.completedLevels.includes(levelId)) {
          cs.completedLevels.push(levelId);
        }
        const prevBest = cs.bestTimes[levelId];
        if (prevBest === undefined || this.state.elapsedTime < prevBest) {
          cs.bestTimes[levelId] = Number(this.state.elapsedTime.toFixed(2));
        }
        if (this.state.currentLevelIndex + 1 > cs.unlockedLevelIndex) {
          cs.unlockedLevelIndex = Math.min(this.levels.length - 1, this.state.currentLevelIndex + 1);
        }

        const isFinal = this.state.currentLevelIndex === this.levels.length - 1;
        this.state.status = isFinal ? 'victory' : 'level_complete';
        this.state.events.push({
          type: 'level_complete',
          levelId,
          elapsedTime: this.state.elapsedTime,
          isFinal,
        });
      }
    }

    triggerGameOver(reason) {
      this.state.status = 'game_over';
      this.state.gameOverReason = reason;
      this.state.events.push({
        type: 'game_over',
        reason,
        x: this.state.player.x,
        y: this.state.player.y,
      });
    }
  }

  Orrery.ENGINE_CONSTANTS = {
    PLAYER_RADIUS,
    PLAYER_MAX_SPEED,
    SWITCH_RANGE,
    SWITCH_STEP,
    SWITCH_MIN_TEMP,
    SWITCH_MAX_TEMP,
    EXIT_RADIUS,
  };

  Orrery.GameEngine = GameEngine;
})(typeof window !== 'undefined' ? window : globalThis);
