(function (global) {
  "use strict";

  const Orrery = (global.Orrery = global.Orrery || {});

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function drawChamferedRect(ctx, x, y, w, h, cut) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
  }

  function drawGear(ctx, cx, cy, outerR, innerR, teeth, holeR, fillStyle, strokeStyle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.45;
      const a3 = a0 + step * 0.67;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    if (holeR > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, holeR, 0, Math.PI * 2);
      ctx.fillStyle = "#0b0e16";
      ctx.fill();
      if (strokeStyle) ctx.stroke();
    }
    ctx.restore();
  }

  function buildPlayerFrames() {
    const frames = [];
    const size = 48;
    const mid = size / 2;
    for (let f = 0; f < 4; f++) {
      const c = makeCanvas(size, size);
      const ctx = c.getContext("2d");
      const stride = Math.sin((f / 4) * Math.PI * 2) * 3.8;

      ctx.save();
      ctx.translate(mid, mid);

      // Ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.beginPath();
      ctx.ellipse(0, 2, 14, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Alternating brass boots (top-down stride along +X facing)
      ctx.fillStyle = "#8a5f26";
      ctx.strokeStyle = "#e8c374";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(stride, -7, 5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(-stride, 7, 5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Wind-up gear on back (-X)
      drawGear(ctx, -10, 0, 7.5, 5.2, 6, 2, "#b78436", "#f2d28a");

      // Shoulders / Torso plate
      const bodyGrad = ctx.createRadialGradient(-2, -2, 2, 0, 0, 14);
      bodyGrad.addColorStop(0, "#f5d790");
      bodyGrad.addColorStop(0.6, "#b47f32");
      bodyGrad.addColorStop(1, "#5c3e14");
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = "#f9e3a8";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Copper thermal nozzle arms pointing forward (+X)
      ctx.fillStyle = "#c96836";
      ctx.strokeStyle = "#f3a871";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(4, -11, 9, 4.5, 2);
      ctx.roundRect(4, 6.5, 9, 4.5, 2);
      ctx.fill();
      ctx.stroke();

      // Head dome + glowing cyan lens facing +X
      const headGrad = ctx.createRadialGradient(2, -2, 1, 2, 0, 8.5);
      headGrad.addColorStop(0, "#fff0c2");
      headGrad.addColorStop(0.7, "#c99642");
      headGrad.addColorStop(1, "#6c4b1c");
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.arc(1.5, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f6dc9b";
      ctx.stroke();

      // Visor lens
      ctx.fillStyle = "#5df2ff";
      ctx.beginPath();
      ctx.ellipse(6.8, 0, 2.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      frames.push(c);
    }
    return frames;
  }

  function buildTileSprites() {
    const size = 60;
    const pad = 3;
    const face = size - pad * 2;

    function makeTile(variant) {
      const c = makeCanvas(size, size);
      const ctx = c.getContext("2d");

      drawChamferedRect(ctx, pad, pad, face, face, 8);
      if (variant === "anchor") {
        const g = ctx.createLinearGradient(pad, pad, size - pad, size - pad);
        g.addColorStop(0, "#755829");
        g.addColorStop(0.5, "#4d3818");
        g.addColorStop(1, "#35250e");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = "#e8c374";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Inner engraved brass ring
        ctx.strokeStyle = "rgba(242, 210, 138, 0.48)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, 13, 0, Math.PI * 2);
        ctx.stroke();

        // Corner rivets
        const pts = [
          [pad + 9, pad + 9],
          [size - pad - 9, pad + 9],
          [pad + 9, size - pad - 9],
          [size - pad - 9, size - pad - 9]
        ];
        ctx.fillStyle = "#f4d78e";
        for (const [rx, ry] of pts) {
          ctx.beginPath();
          ctx.arc(rx, ry, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (variant === "intact") {
        const g = ctx.createLinearGradient(pad, pad, size - pad, size - pad);
        g.addColorStop(0, "#262f42");
        g.addColorStop(0.5, "#1b2231");
        g.addColorStop(1, "#141925");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = "#9d7637";
        ctx.lineWidth = 1.7;
        ctx.stroke();

        // Inner bevel
        drawChamferedRect(ctx, pad + 5, pad + 5, face - 10, face - 10, 5);
        ctx.strokeStyle = "rgba(232, 195, 116, 0.18)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Subtle stress hairline
        ctx.strokeStyle = "rgba(130, 155, 195, 0.15)";
        ctx.beginPath();
        ctx.moveTo(pad + 12, pad + 16);
        ctx.lineTo(pad + 23, pad + 26);
        ctx.lineTo(pad + 20, pad + 35);
        ctx.stroke();
      } else if (variant === "crumbling") {
        const g = ctx.createLinearGradient(pad, pad, size - pad, size - pad);
        g.addColorStop(0, "#3b2824");
        g.addColorStop(1, "#231719");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = "#f28e4b";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      return c;
    }

    return {
      anchor: makeTile("anchor"),
      intact: makeTile("intact"),
      crumbling: makeTile("crumbling")
    };
  }

  function buildOrbSprites() {
    function makeOrb(primary, rim, glow, hasRing) {
      const size = hasRing ? 68 : 52;
      const c = makeCanvas(size, size);
      const ctx = c.getContext("2d");
      const mid = size / 2;

      ctx.save();
      ctx.translate(mid, mid);

      // Outer corona
      const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, mid - 2);
      aura.addColorStop(0, glow);
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, mid - 2, 0, Math.PI * 2);
      ctx.fill();

      if (hasRing) {
        ctx.save();
        ctx.rotate(-0.42);
        ctx.strokeStyle = "rgba(243, 206, 128, 0.82)";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 27, 9.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const g = ctx.createRadialGradient(-5, -5, 2, 0, 0, 17);
      g.addColorStop(0, "#fff5db");
      g.addColorStop(0.35, primary);
      g.addColorStop(1, "#2a160c");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rim;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Brass meridian band
      ctx.strokeStyle = "rgba(255, 232, 170, 0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15.5, 5.5, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
      return c;
    }

    return {
      mars: makeOrb("#e0553b", "#ff9e78", "rgba(240, 85, 50, 0.45)", false),
      saturn: makeOrb("#d8a448", "#ffe09a", "rgba(232, 180, 80, 0.42)", true),
      mercury: makeOrb("#5cb8e8", "#b3ecff", "rgba(92, 195, 255, 0.45)", false)
    };
  }

  function buildBackdrop(width, height, cx, cy) {
    const c = makeCanvas(width, height);
    const ctx = c.getContext("2d");

    // Deep astral backdrop
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 680);
    bg.addColorStop(0, "#151c2c");
    bg.addColorStop(0.55, "#0d121d");
    bg.addColorStop(1, "#07090f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle stars
    let seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (let i = 0; i < 160; i++) {
      const sx = rand() * width;
      const sy = rand() * height;
      const r = 0.6 + rand() * 1.4;
      ctx.fillStyle = `rgba(220, 230, 255, ${0.15 + rand() * 0.45})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Background decorative brass gearworks under the void
    drawGear(ctx, cx - 290, cy - 150, 120, 102, 24, 28, "rgba(74, 55, 25, 0.14)", "rgba(182, 138, 66, 0.14)");
    drawGear(ctx, cx + 295, cy + 165, 135, 118, 28, 34, "rgba(74, 55, 25, 0.14)", "rgba(182, 138, 66, 0.14)");
    drawGear(ctx, cx + 275, cy - 175, 86, 72, 18, 18, "rgba(74, 55, 25, 0.12)", "rgba(182, 138, 66, 0.12)");
    drawGear(ctx, cx - 280, cy + 175, 92, 78, 18, 22, "rgba(74, 55, 25, 0.12)", "rgba(182, 138, 66, 0.12)");

    // Outer engraved celestial astrolabe ring
    ctx.save();
    ctx.translate(cx, cy);
    for (const r of [308, 326, 336]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = r === 326 ? "rgba(232, 195, 116, 0.38)" : "rgba(180, 135, 62, 0.22)";
      ctx.lineWidth = r === 326 ? 2.5 : 1.2;
      ctx.stroke();
    }

    // Degree tick marks
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const r0 = major ? 308 : 316;
      const r1 = 326;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * r0, Math.sin(rad) * r0);
      ctx.lineTo(Math.cos(rad) * r1, Math.sin(rad) * r1);
      ctx.strokeStyle = major ? "rgba(244, 212, 138, 0.55)" : "rgba(212, 168, 92, 0.25)";
      ctx.lineWidth = major ? 2 : 1;
      ctx.stroke();
    }
    ctx.restore();

    return c;
  }

  Orrery.sprites = {
    init(width, height, cx, cy) {
      this.playerWalk = buildPlayerFrames();
      this.tiles = buildTileSprites();
      this.orbs = buildOrbSprites();
      this.backdrop = buildBackdrop(width, height, cx, cy);
      this.drawGear = drawGear;
    }
  };
})(window);
