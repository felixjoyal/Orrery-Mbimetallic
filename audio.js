/**
 * js/audio.js
 * Procedural Web Audio synthesizer for Orrery: Bimetallic.
 * Produces subtle brass clicks, thermal chimes, crumble ticks, impact clangs,
 * and latch/completion chords without external audio assets.
 */
(function (root) {
  'use strict';

  const Orrery = (root.Orrery = root.Orrery || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    /** Lazily creates/resumes AudioContext on user gesture. */
    ensureContext() {
      if (this.muted) return null;
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      return this.muted;
    }

    playTone(freq, duration, type = 'sine', gainPeak = 0.08, delay = 0, slideTo = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    /** Bimetallic switch adjustment chime; pitch scales with temperature. */
    playDialTick(temp, matched) {
      const baseFreq = 260 + temp * 3.4;
      this.playTone(baseFreq, 0.09, 'triangle', 0.075);
      if (matched) {
        this.playTone(523.25, 0.18, 'sine', 0.09, 0.03);
        this.playTone(659.25, 0.24, 'sine', 0.08, 0.09);
      }
    }

    /** Subtle crack warning when stepping onto an unstable floor tile. */
    playTileStep() {
      this.playTone(190, 0.06, 'triangle', 0.04, 0, 140);
    }

    /** Hollow crumble sound when a tile collapses into the void. */
    playTileCollapse() {
      this.playTone(135, 0.19, 'sawtooth', 0.06, 0, 52);
    }

    /** Metallic clang + stun zap on planetary arm collision. */
    playArmHit() {
      this.playTone(220, 0.16, 'sawtooth', 0.09, 0, 95);
      this.playTone(465, 0.12, 'square', 0.045, 0.01, 180);
    }

    /** Triumphant brass-chime arpeggio when all latches unlock the exit. */
    playExitUnlocked() {
      this.playTone(440, 0.16, 'triangle', 0.08, 0.0);
      this.playTone(554.37, 0.16, 'triangle', 0.08, 0.08);
      this.playTone(659.25, 0.24, 'triangle', 0.09, 0.16);
    }

    /** Level completion chord. */
    playLevelComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        this.playTone(f, 0.28, 'sine', 0.085, idx * 0.075);
      });
    }

    /** Craft lost / failure tone. */
    playGameOver() {
      this.playTone(293.66, 0.2, 'sawtooth', 0.07, 0, 220);
      this.playTone(220.0, 0.32, 'sawtooth', 0.07, 0.14, 110);
    }
  }

  Orrery.SoundEngine = SoundEngine;
})(typeof window !== 'undefined' ? window : globalThis);
