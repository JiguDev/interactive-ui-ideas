import { getSandSurfaceY } from '../physics/rigidBodies.js';

/**
 * Draws the complete scene (studio backdrop, hero typography, seabed, kelp,
 * 3D digits, wildlife, and bubbles) onto the offscreen sceneCanvas so the WebGL2
 * water shader can refract all submerged & splashed elements in real time.
 */
export function renderSceneSource(ctx, width, height, waterSim, world, eco, time) {
  // 1. Dark studio backdrop gradient
  const bgGrad = ctx.createRadialGradient(width * 0.5, 0, width * 0.08, width * 0.5, height * 0.45, Math.max(width, height) * 0.95);
  bgGrad.addColorStop(0, '#111924');
  bgGrad.addColorStop(0.5, '#080b10');
  bgGrad.addColorStop(1, '#061116');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Hero Typography (drawn into scene so giant splashes physically refract the letters!)
  drawHeroTypography(ctx, width, height);

  // 3. Background kelp stalks
  for (let i = 0; i < eco.kelp.length; i++) {
    if (i % 2 === 0) drawKelpStalk(ctx, eco.kelp[i], width, height, time, true);
  }

  // 4. Layered seabed sand & rocks
  drawSandbed(ctx, width, height, eco.rocks, time);

  // 5. Sunken anchor prop
  const anchorBody = world.bodies.find((b) => b.kind === 'anchor');
  if (anchorBody) {
    drawSunkenAnchor(ctx, anchorBody);
  }

  // 6. Background swimming fish
  for (let i = 0; i < eco.fishes.length; i++) {
    if (i % 2 === 0) drawFish(ctx, eco.fishes[i]);
  }

  // 7. Giant 3D extruded "4", "0", "4" digits
  for (const b of world.bodies) {
    if (b.kind === 'digit') {
      draw3DDigit(ctx, b, waterSim, world.grabbedBodyId === b.id);
    }
  }

  // 8. Foreground fish, crab, kelp, and rising bubbles
  for (let i = 0; i < eco.fishes.length; i++) {
    if (i % 2 === 1) drawFish(ctx, eco.fishes[i]);
  }
  drawCrab(ctx, eco.crab, width, height);

  for (let i = 0; i < eco.kelp.length; i++) {
    if (i % 2 === 1) drawKelpStalk(ctx, eco.kelp[i], width, height, time, false);
  }

  drawBubbles(ctx, eco.bubbles);
}

/**
 * Renders glistening airborne splash droplets & fine mist above the water and glass cards.
 */
export function renderDropletsOverlay(ctx, width, height, eco) {
  ctx.clearRect(0, 0, width, height);

  for (const d of eco.droplets) {
    ctx.save();
    ctx.translate(d.x, d.y);
    const speed = Math.hypot(d.vx, d.vy);
    const angle = Math.atan2(d.vy, d.vx);
    ctx.rotate(angle);
    const stretch = Math.min(2.1, 1 + speed * 0.055);
    ctx.scale(stretch, 1 / Math.sqrt(stretch));

    const grad = ctx.createRadialGradient(-d.r * 0.35, -d.r * 0.35, 0.2, 0, 0, d.r);
    grad.addColorStop(0, 'rgba(242, 253, 255, 0.95)');
    grad.addColorStop(0.55, 'rgba(135, 232, 248, 0.72)');
    grad.addColorStop(1, 'rgba(46, 175, 202, 0.22)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, d.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Fallback 2D water tint overlay when WebGL2 is unavailable.
 */
export function renderFallback2DWater(ctx, width, height, waterSim, eco) {
  const n = waterSim.columnCount;
  const colW = width / (n - 1);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, waterSim.restY + waterSim.heights[0]);
  for (let i = 0; i < n - 1; i++) {
    const x0 = i * colW;
    const y0 = waterSim.restY + waterSim.heights[i];
    const x1 = (i + 1) * colW;
    const y1 = waterSim.restY + waterSim.heights[i + 1];
    ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
  }
  ctx.lineTo(width, waterSim.restY + waterSim.heights[n - 1]);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();

  const veil = ctx.createLinearGradient(0, waterSim.restY - 60, 0, height);
  veil.addColorStop(0, 'rgba(48, 178, 194, 0.24)');
  veil.addColorStop(0.5, 'rgba(14, 86, 102, 0.34)');
  veil.addColorStop(1, 'rgba(6, 36, 48, 0.52)');
  ctx.fillStyle = veil;
  ctx.fill();
  ctx.restore();

  renderDropletsOverlay(ctx, width, height, eco);
}

function drawHeroTypography(ctx, width, height) {
  const titleSize = Math.max(36, Math.min(66, width * 0.048));
  const subSize = Math.max(15, Math.min(18, width * 0.0135));
  const centerX = width * 0.5;
  const titleY = height * 0.205;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `700 ${titleSize}px "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
  ctx.fillStyle = '#f7fafc';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.fillText('This page sank', centerX, titleY);

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.font = `400 ${subSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = 'rgba(235, 243, 248, 0.65)';
  const line1Y = titleY + titleSize * 0.78;
  const line2Y = line1Y + subSize * 1.48;
  ctx.fillText('Give the window a shake to stir the water,', centerX, line1Y);
  ctx.fillText('or fish a digit out and toss it back in.', centerX, line2Y);
  ctx.restore();
}

function drawSandbed(ctx, width, height, rocks, time) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width; x += 24) {
    const sy = getSandSurfaceY(x, width, height) - 10 + Math.sin(x * 0.012 + 1.4) * 5;
    ctx.lineTo(x, sy);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = '#534c3a';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width; x += 16) {
    const sy = getSandSurfaceY(x, width, height);
    ctx.lineTo(x, sy);
  }
  ctx.lineTo(width, height);
  ctx.closePath();

  const sandGrad = ctx.createLinearGradient(0, height * 0.84, 0, height);
  sandGrad.addColorStop(0, '#ab9972');
  sandGrad.addColorStop(0.35, '#7f6e4f');
  sandGrad.addColorStop(1, '#3f3526');
  ctx.fillStyle = sandGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  for (let i = 0; i < 8; i++) {
    const cx = ((i * 0.14 + Math.sin(time * 0.45 + i) * 0.03) % 1.1) * width;
    const cy = getSandSurfaceY(cx, width, height) + 18;
    const rx = 55 + Math.sin(time * 1.2 + i * 2) * 18;
    const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cGrad.addColorStop(0, 'rgba(185, 245, 240, 0.18)');
    cGrad.addColorStop(1, 'rgba(185, 245, 240, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  for (const r of rocks) {
    const x = r.rx * width;
    const y = getSandSurfaceY(x, width, height) + 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = r.tone;
    ctx.beginPath();
    ctx.ellipse(0, 0, r.rw * 0.5, r.rh * 0.5, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(r.rw * 0.5, r.rh * 0.25);
    ctx.lineTo(-r.rw * 0.5, r.rh * 0.25);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(180, 232, 232, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r.rw * 0.48, r.rh * 0.46, 0, Math.PI * 1.1, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawKelpStalk(ctx, stalk, width, height, time, isBackground) {
  const baseX = stalk.rx * width;
  const baseY = getSandSurfaceY(baseX, width, height) + 10;
  const hScale = Math.max(0.55, Math.min(1.15, height / 760));
  const totalH = stalk.height * hScale;
  const segs = stalk.segments;

  ctx.save();
  const colors = ['#1e573e', '#286e50', '#338560'];
  const fill = isBackground ? '#16402e' : colors[stalk.shade % colors.length];

  const leftPts = [];
  const rightPts = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const sway =
      stalk.bend * Math.pow(t, 1.4) +
      Math.sin(time * 2.2 + stalk.phase - t * 3.4) * (10 * t);
    const cx = baseX + sway;
    const cy = baseY - t * totalH;
    const bladeW =
      stalk.width *
      hScale *
      (1 - t * 0.72) *
      (0.75 + 0.32 * Math.sin(t * Math.PI * 5 + stalk.phase));

    leftPts.push({ x: cx - bladeW * 0.5, y: cy });
    rightPts.push({ x: cx + bladeW * 0.5, y: cy });
  }

  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < leftPts.length; i++) {
    ctx.lineTo(leftPts[i].x, leftPts[i].y);
  }
  for (let i = rightPts.length - 1; i >= 0; i--) {
    ctx.lineTo(rightPts[i].x, rightPts[i].y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(baseX, baseY, baseX, baseY - totalH);
  grad.addColorStop(0, '#102e20');
  grad.addColorStop(0.5, fill);
  grad.addColorStop(1, isBackground ? '#225941' : '#3f966e');
  ctx.fillStyle = grad;
  ctx.fill();

  if (!isBackground) {
    ctx.strokeStyle = 'rgba(145, 235, 195, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < leftPts.length; i++) {
      const mx = (leftPts[i].x + rightPts[i].x) * 0.5;
      const my = (leftPts[i].y + rightPts[i].y) * 0.5;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function draw3DDigit(ctx, body, waterSim, isGrabbed) {
  const s = body.height / 150;
  const fontSize = Math.round(182 * s);
  const surfY = waterSim.getSurfaceY(body.x);
  const isPartiallySubmerged = body.submergedRatio > 0.05;

  ctx.save();
  ctx.translate(body.x, body.y + 6 * s);
  ctx.rotate(body.angle);

  ctx.font = `800 ${fontSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.shadowColor = isGrabbed ? 'rgba(140, 235, 255, 0.35)' : 'rgba(4, 24, 34, 0.48)';
  ctx.shadowBlur = isGrabbed ? 22 : 16;
  ctx.shadowOffsetY = 6;

  const depthSteps = 7;
  for (let d = depthSteps; d >= 1; d--) {
    const offX = d * 1.45 * s;
    const offY = d * 1.85 * s;
    const shade = 132 - d * 7;
    ctx.fillStyle = `rgb(${shade}, ${shade + 22}, ${shade + 32})`;
    ctx.strokeStyle = `rgb(${shade}, ${shade + 22}, ${shade + 32})`;
    ctx.lineWidth = 6 * s;
    ctx.strokeText(body.label, offX, offY);
    ctx.fillText(body.label, offX, offY);
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const faceGrad = ctx.createLinearGradient(-40 * s, -90 * s, 45 * s, 90 * s);
  if (isPartiallySubmerged) {
    faceGrad.addColorStop(0, '#f6fbfe');
    faceGrad.addColorStop(0.55, '#dae9f2');
    faceGrad.addColorStop(1, '#a9cbd9');
  } else {
    faceGrad.addColorStop(0, '#ffffff');
    faceGrad.addColorStop(0.6, '#eaf1f6');
    faceGrad.addColorStop(1, '#c8d7e2');
  }

  ctx.lineWidth = 6 * s;
  ctx.strokeStyle = '#ebf5fa';
  ctx.strokeText(body.label, 0, 0);
  ctx.fillStyle = faceGrad;
  ctx.fillText(body.label, 0, 0);

  ctx.lineWidth = 1.8 * s;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.strokeText(body.label, -1 * s, -1.2 * s);

  ctx.restore();

  if (body.submergedRatio > 0.08 && body.submergedRatio < 0.94) {
    ctx.save();
    ctx.strokeStyle = 'rgba(195, 248, 255, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(body.x - body.width * 0.36, surfY);
    ctx.quadraticCurveTo(body.x, surfY + 4, body.x + body.width * 0.36, surfY);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFish(ctx, fish) {
  const s = fish.palette.size;
  ctx.save();
  ctx.translate(fish.x, fish.y);
  ctx.scale(fish.facing * s, s);
  const tilt = Math.max(-0.35, Math.min(0.35, fish.vy * 0.08));
  ctx.rotate(tilt);

  const wag = Math.sin(fish.tailPhase) * 5.5;

  ctx.fillStyle = fish.palette.fin;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.quadraticCurveTo(-18, -8 + wag * 0.6, -23, -8 + wag);
  ctx.quadraticCurveTo(-18, wag * 0.3, -17, wag * 0.2);
  ctx.quadraticCurveTo(-18, wag * 0.3, -23, 8 + wag);
  ctx.quadraticCurveTo(-18, 8 + wag * 0.6, -11, 0);
  ctx.fill();

  ctx.fillStyle = fish.palette.fin;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.quadraticCurveTo(-2, -13, 5, -7);
  ctx.closePath();
  ctx.fill();

  const bodyGrad = ctx.createLinearGradient(-12, -8, 14, 8);
  bodyGrad.addColorStop(0, fish.palette.fin);
  bodyGrad.addColorStop(0.55, fish.palette.body);
  bodyGrad.addColorStop(1, fish.palette.stripe);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fish.palette.stripe;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.ellipse(3, 0, 2.2, 7.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(8.5, -1.6, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#091119';
  ctx.beginPath();
  ctx.arc(9.1, -1.6, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCrab(ctx, crab, width, height) {
  const sandY = getSandSurfaceY(crab.x, width, height) + 2;
  const s = Math.max(0.68, Math.min(1.08, width / 1280));
  const bob = Math.abs(Math.sin(crab.walkPhase)) * 1.8;

  ctx.save();
  ctx.translate(crab.x, sandY - 12 * s - bob);
  ctx.scale(s, s);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 14 + bob, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#c94318';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const legWave = Math.sin(crab.walkPhase + i * 1.4 + (side > 0 ? 0 : Math.PI)) * 3.5;
      const startX = side * (12 + i * 3);
      const midX = side * (22 + i * 3.5);
      const endX = side * (25 + i * 4) + legWave * 0.4;
      const endY = 12 + (i === 1 ? -1 : 1) + Math.max(0, -legWave * 0.5);
      ctx.beginPath();
      ctx.moveTo(startX, 2 + i * 2);
      ctx.lineTo(midX, 4 + i * 2);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
  }

  const clawOpen = 0.25 + Math.abs(Math.sin(crab.clawPhase)) * 0.35;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 16, -4);
    ctx.rotate(side * (-0.4 + Math.sin(crab.clawPhase + side) * 0.14));

    ctx.strokeStyle = '#dc5222';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * 8, -11);
    ctx.stroke();

    ctx.translate(side * 9, -14);
    ctx.fillStyle = '#f26a34';
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, clawOpen, Math.PI * 2 - clawOpen);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const shellGrad = ctx.createRadialGradient(-4, -6, 2, 0, 0, 22);
  shellGrad.addColorStop(0, '#ff8e53');
  shellGrad.addColorStop(0.65, '#e85823');
  shellGrad.addColorStop(1, '#b83912');
  ctx.fillStyle = shellGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#d94d1e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(side * 6, -10);
    ctx.lineTo(side * 8, -16);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(side * 8, -17, 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0c1014';
    ctx.beginPath();
    ctx.arc(side * 8.4, -17, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSunkenAnchor(ctx, body) {
  const s = body.height / 54;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.scale(s, s);

  ctx.strokeStyle = '#9db1bd';
  ctx.fillStyle = '#738996';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.arc(0, -18, 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 17);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-11, -7);
  ctx.lineTo(11, -7);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-17, 7);
  ctx.quadraticCurveTo(0, 24, 17, 7);
  ctx.stroke();

  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 17, 7);
    ctx.lineTo(side * 20, 12);
    ctx.lineTo(side * 13, 13);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawBubbles(ctx, bubbles) {
  for (const b of bubbles) {
    ctx.save();
    ctx.globalAlpha = b.alpha;
    ctx.strokeStyle = 'rgba(215, 250, 255, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.fillStyle = 'rgba(155, 240, 252, 0.14)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, Math.max(0.7, b.r * 0.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
