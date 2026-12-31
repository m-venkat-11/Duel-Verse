// Shared 3D-shaded Stumble Runner renderer, isometric extrusion helpers, and mobile touch controls

export interface StumbleRunnerDrawOpts {
  cx: number;
  cy: number;
  z: number;
  vx: number;
  vy: number;
  facing: number;
  diving: boolean;
  isLocal: boolean;
  colorScheme: 'gold' | 'cyan';
  label: string;
  time: number;
  invuln?: boolean;
  eliminated?: boolean;
  hasCrown?: boolean;
}

/**
 * Draws an expressive Stumble-Guys style chunky 3D runner with grounded shadow,
 * pumping feet/hands, reflective astronaut visor, and mid-air belly-dive pose.
 */
export function drawStumbleRunner(
  ctx: CanvasRenderingContext2D,
  opts: StumbleRunnerDrawOpts
) {
  const {
    cx,
    cy,
    z,
    vx,
    vy,
    facing,
    diving,
    isLocal,
    colorScheme,
    label,
    time,
    invuln,
    eliminated,
    hasCrown
  } = opts;

  if (eliminated) return;

  const isGold = colorScheme === 'gold';
  const mainLight = isGold ? '#fef08a' : '#bae6fd';
  const mainMid = isGold ? '#f59e0b' : '#06b6d4';
  const mainDark = isGold ? '#b45309' : '#0e7490';
  const speed = Math.hypot(vx, vy);
  const runCycle = speed > 15 ? Math.sin(time * 16) : 0;

  // Flicker gently during respawn invulnerability shield
  const flicker = invuln && Math.floor(time * 14) % 2 === 0;

  // 1. Ground Shadow pinned directly to platform surface
  const shadowScale = Math.max(0.45, 1 - z * 0.008);
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${0.46 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12, 16 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Character Body elevated by vertical jump height z
  const drawY = cy - z;
  ctx.save();
  ctx.translate(cx, drawY);
  if (flicker) ctx.globalAlpha = 0.55;

  // Invulnerable forcefield bubble
  if (invuln) {
    ctx.save();
    ctx.strokeStyle = isGold ? 'rgba(253, 224, 71, 0.85)' : 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -6, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Lean dynamically when belly-diving or running
  const leanAngle = diving ? Math.cos(facing) * 0.55 : Math.max(-0.22, Math.min(0.22, vx * 0.0014));
  ctx.save();
  ctx.rotate(leanAngle);
  if (diving) {
    ctx.scale(1.18, 0.82);
  }

  // Pumping Chunky Feet (Dark Titanium Boots)
  const leftFootY = 10 + runCycle * 4;
  const rightFootY = 10 - runCycle * 4;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(-6, leftFootY, 5.2, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(6, rightFootY, 5.2, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back/Side Swinging Arms
  const armSwing = diving ? -8 : runCycle * 5;
  ctx.fillStyle = mainMid;
  ctx.strokeStyle = mainDark;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-14, -4 + armSwing * 0.6, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(14, -4 - armSwing * 0.6, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Chunky Stumble Bean Body Capsule with Radial 3D Lighting
  const bodyGrad = ctx.createRadialGradient(-5, -14, 3, 0, -6, 21);
  bodyGrad.addColorStop(0, mainLight);
  bodyGrad.addColorStop(0.45, mainMid);
  bodyGrad.addColorStop(1, mainDark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(-13.5, -24, 27, 34, 13.5);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Sporty Stripe Sash on Torso
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-12, -1, 24, 5, 2.5);
  ctx.fill();

  // Expressive Reflective Stumble Goggle / Visor Facing Shift
  const lookShiftX = Math.cos(facing) * 3.5;
  const lookShiftY = diving ? -1 : Math.sin(facing) * 1.5;

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.roundRect(-9.5 + lookShiftX, -18.5 + lookShiftY, 19, 10.5, 5.2);
  ctx.fill();

  const visorGrad = ctx.createLinearGradient(-8 + lookShiftX, -18, 8 + lookShiftX, -8);
  visorGrad.addColorStop(0, '#f8fafc');
  visorGrad.addColorStop(0.5, isGold ? '#fed7aa' : '#bae6fd');
  visorGrad.addColorStop(1, isGold ? '#fb923c' : '#0284c7');
  ctx.fillStyle = visorGrad;
  ctx.beginPath();
  ctx.roundRect(-8 + lookShiftX, -17.2 + lookShiftY, 16, 7.8, 4);
  ctx.fill();

  // Specular Visor Glint
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.ellipse(-3 + lookShiftX, -14.8 + lookShiftY, 4, 1.5, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Leading Player Floating Golden Crown Accessory!
  if (hasCrown) {
    ctx.save();
    ctx.translate(0, -28 + Math.sin(time * 5) * 1.5);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(-8, -4);
    ctx.lineTo(-3, 0);
    ctx.lineTo(0, -7);
    ctx.lineTo(3, 0);
    ctx.lineTo(8, -4);
    ctx.lineTo(7, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // exit lean rotation

  // Crisp Overhead Tag Badge ("YOU" or Rival)
  ctx.font = '900 10px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  const tagW = Math.max(36, ctx.measureText(label).width + 12);
  const tagY = hasCrown ? -44 : -34;
  ctx.fillStyle = isLocal ? 'rgba(245, 158, 11, 0.92)' : 'rgba(6, 182, 212, 0.92)';
  ctx.beginPath();
  ctx.roundRect(-tagW / 2, tagY - 7, tagW, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#090d16';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, tagY);

  ctx.restore();
}
