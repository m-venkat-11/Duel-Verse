/**
 * JuiceEngine.ts
 * Pro-grade game-feel & procedural VFX engine for HTML5 Canvas:
 * - Trauma-based camera shake (trauma^2) + dynamic camera zoom punch
 * - Hit-stop / impact freeze frames (40-85ms dramatic pause)
 * - Additive light bloom ('lighter' blend mode)
 * - Multi-stage Volumetric Fireball & Billowing Smoke Plumes
 * - Rotating Polygonal Debris Shards (wood splinters, metal chunks, ice shards)
 * - Procedural Jagged Electric Lightning Arcs (midpoint displacement)
 * - Anime/Arcade Radial Edge Speedlines
 * - Tilted Outlined Comic Popups ("BOOM!", "CLASH!", "SHINK!", "GOAL!!", "SMACK!!")
 */

import { ObjectPool, type Particle, createParticleFactory, resetParticle } from './ObjectPool';
import { soundService } from '../../services/sound';

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  rot: number;
  text: string;
  color: string;
  stroke: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  lineWidth: number;
  alpha: number;
}

export interface DebrisShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  w: number;
  h: number;
  color: string;
  stroke: string;
  gravity: number;
  life: number;
  maxLife: number;
}

export interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  grow: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  color: string;
  coreColor: string;
  width: number;
  life: number;
  maxLife: number;
}

export class JuiceEngine {
  private trauma: number = 0;
  public offsetX: number = 0;
  public offsetY: number = 0;
  public angle: number = 0;
  public zoom: number = 1.0;
  private targetZoom: number = 1.0;
  private readonly maxOffset: number = 18;
  private readonly maxAngle: number = 0.045;
  private readonly traumaDecay: number = 2.1;

  private hitStopRemainingMs: number = 0;
  private flashColor: string = '#ffffff';
  private flashAlpha: number = 0;
  private speedLinesAlpha: number = 0;
  private speedLinesColor: string = '#fef08a';

  private floatingTexts: FloatingText[] = [];
  private shockRings: ShockRing[] = [];
  private debris: DebrisShard[] = [];
  private smokePuffs: SmokePuff[] = [];
  private lightningBolts: LightningBolt[] = [];

  private particlePool: ObjectPool<Particle>;

  constructor(maxParticles: number = 320) {
    this.particlePool = new ObjectPool<Particle>(createParticleFactory(), resetParticle, maxParticles);
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1.0, this.trauma + amount);
    soundService.triggerHaptic(Math.min(60, Math.floor(amount * 45)));
  }

  public pulseZoom(scale: number = 1.05): void {
    this.zoom = Math.max(this.zoom, scale);
  }

  public triggerFlash(color: string = '#ffffff', alpha: number = 0.35): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  public triggerSpeedLines(color: string = '#fef08a', alpha: number = 0.85): void {
    this.speedLinesColor = color;
    this.speedLinesAlpha = Math.max(this.speedLinesAlpha, alpha);
  }

  public emitFloatingText(
    x: number,
    y: number,
    text: string,
    color: string = '#fef08a',
    size: number = 18,
    stroke: string = '#090d16',
    maxLife: number = 0.85
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -52,
      rot: (Math.random() - 0.5) * 0.18,
      text,
      color,
      stroke,
      size,
      life: 0,
      maxLife
    });
    if (this.floatingTexts.length > 18) this.floatingTexts.shift();
  }

  public emitRing(
    x: number,
    y: number,
    maxR: number = 56,
    color: string = '#fde047',
    lineWidth: number = 4
  ): void {
    this.shockRings.push({ x, y, r: 8, maxR, color, lineWidth, alpha: 0.95 });
    if (this.shockRings.length > 16) this.shockRings.shift();
  }

  /**
   * Volumetric smoke puff (used for exhaust, cannon muzzle smoke, fireball trailing plumes)
   */
  public emitSmoke(
    x: number,
    y: number,
    count: number = 5,
    color: string = 'rgba(226, 232, 240, 0.55)',
    spread: number = 1.6,
    startR: number = 6
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = Math.random() * spread * 30;
      this.smokePuffs.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 18,
        r: startR * (0.7 + Math.random() * 0.6),
        grow: 18 + Math.random() * 14,
        color,
        alpha: 0.72,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35
      });
    }
    if (this.smokePuffs.length > 90) {
      this.smokePuffs.splice(0, this.smokePuffs.length - 90);
    }
  }

  /**
   * Rotating polygonal debris shards (wood splinters, armor plates, ice crystals, brass casings)
   */
  public emitDebris(
    x: number,
    y: number,
    count: number = 10,
    color: string = '#d97706',
    stroke: string = '#451a03',
    speed: number = 220,
    gravity: number = 420
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (0.4 + Math.random() * 0.9) * speed;
      this.debris.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - gravity * 0.18,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 14),
        w: 5 + Math.random() * 7,
        h: 2.5 + Math.random() * 4,
        color,
        stroke,
        gravity,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.4
      });
    }
    if (this.debris.length > 100) {
      this.debris.splice(0, this.debris.length - 100);
    }
  }

  /**
   * Multi-stage Volumetric Fireball Explosion (White core -> fireball -> billowing smoke -> embers)
   */
  public emitFireball(x: number, y: number, scale: number = 1.0): void {
    this.emitRing(x, y, 72 * scale, '#fde047', 5);
    this.emitRing(x, y, 48 * scale, '#f97316', 3.5);
    this.emitSmoke(x, y, Math.round(7 * scale), 'rgba(71, 85, 105, 0.7)', 2.4 * scale, 10 * scale);
    this.emitSmoke(x, y, Math.round(5 * scale), 'rgba(249, 115, 22, 0.75)', 1.8 * scale, 8 * scale);
    this.emitSparks(x, y, Math.round(24 * scale), '#fef08a', '#f97316', 5.5 * scale);
  }

  /**
   * Procedural Jagged Lightning Arc connecting two arena points
   */
  public emitLightning(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string = '#38bdf8',
    segments: number = 7,
    jitter: number = 16
  ): void {
    const points: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;

    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const offset = (Math.random() - 0.5) * 2 * jitter;
      points.push({
        x: x1 + dx * t + px * offset,
        y: y1 + dy * t + py * offset
      });
    }
    points.push({ x: x2, y: y2 });

    this.lightningBolts.push({
      points,
      color,
      coreColor: '#ffffff',
      width: 3,
      life: 0,
      maxLife: 0.18
    });
    if (this.lightningBolts.length > 16) this.lightningBolts.shift();
  }

  public playSound(type: 'shoot' | 'thud' | 'spark' | 'clack' | 'goal' | 'click' | 'ricochet'): void {
    soundService.playSynth(type);
  }

  public triggerHitStop(durationMs: number = 50): void {
    this.hitStopRemainingMs = durationMs;
  }

  public isHitStopped(): boolean {
    return this.hitStopRemainingMs > 0;
  }

  public update(dt: number): void {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.0);
    }
    if (this.speedLinesAlpha > 0) {
      this.speedLinesAlpha = Math.max(0, this.speedLinesAlpha - dt * 2.6);
    }
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, 14 * dt);

    if (this.hitStopRemainingMs > 0) {
      this.hitStopRemainingMs = Math.max(0, this.hitStopRemainingMs - dt * 1000);
      return;
    }

    if (this.trauma > 0) {
      const shakePower = this.trauma * this.trauma;
      this.offsetX = (Math.random() * 2 - 1) * this.maxOffset * shakePower;
      this.offsetY = (Math.random() * 2 - 1) * this.maxOffset * shakePower;
      this.angle = (Math.random() * 2 - 1) * this.maxAngle * shakePower;
      this.trauma = Math.max(0, this.trauma - this.traumaDecay * dt);
    } else {
      this.offsetX = 0;
      this.offsetY = 0;
      this.angle = 0;
    }

    // Smoke puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      s.r += s.grow * dt;
      if (s.life >= s.maxLife) this.smokePuffs.splice(i, 1);
    }

    // Rotating polygonal debris shards
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += d.gravity * dt;
      d.angle += d.vAngle * dt;
      if (d.life >= d.maxLife) this.debris.splice(i, 1);
    }

    // Lightning bolts
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life += dt;
      if (this.lightningBolts[i].life >= this.lightningBolts[i].maxLife) {
        this.lightningBolts.splice(i, 1);
      }
    }

    // Shockwave rings
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const ring = this.shockRings[i];
      ring.r += (ring.maxR - ring.r) * Math.min(1, 11 * dt) + 32 * dt;
      ring.alpha -= dt * 2.5;
      if (ring.alpha <= 0 || ring.r >= ring.maxR) {
        this.shockRings.splice(i, 1);
      }
    }

    // Floating popups
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.93;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // Pooled additive sparks
    const particles = this.particlePool.getActiveItems();
    const count = this.particlePool.getActiveCount();
    for (let i = count - 1; i >= 0; i--) {
      const p = particles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      p.vx *= p.friction;
      p.vy *= p.friction;
      p.vy += p.gravity * dt * 60;
      p.alpha = Math.max(0, p.alpha - p.decay);
      p.life += dt;
      if (p.alpha <= 0 || p.life >= p.maxLife) {
        this.particlePool.releaseAt(i);
      }
    }
  }

  public renderParticles(ctx: CanvasRenderingContext2D, alpha: number = 1): void {
    // 1. Volumetric smoke clouds (alpha blend)
    if (this.smokePuffs.length > 0) {
      ctx.save();
      for (const s of this.smokePuffs) {
        const fade = Math.max(0, 1 - s.life / s.maxLife);
        ctx.globalAlpha = s.alpha * fade;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Rotating polygonal debris shards
    if (this.debris.length > 0) {
      ctx.save();
      for (const d of this.debris) {
        const fade = d.life > d.maxLife * 0.65 ? Math.max(0, 1 - (d.life - d.maxLife * 0.65) / (d.maxLife * 0.35)) : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.fillStyle = d.color;
        ctx.strokeStyle = d.stroke;
        ctx.lineWidth = 1;
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
        ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. Additive light-bloom pass for Shockwaves, Sparks, and Lightning!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const ring of this.shockRings) {
      ctx.globalAlpha = Math.max(0, ring.alpha);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineWidth;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const bolt of this.lightningBolts) {
      const fade = Math.max(0, 1 - bolt.life / bolt.maxLife);
      ctx.globalAlpha = fade;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = bolt.color;
      ctx.lineWidth = bolt.width * 2.4;
      ctx.beginPath();
      bolt.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      ctx.strokeStyle = bolt.coreColor;
      ctx.lineWidth = bolt.width * 0.9;
      ctx.stroke();
    }

    const particles = this.particlePool.getActiveItems();
    const count = this.particlePool.getActiveCount();
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const renderX = p.prevX + (p.x - p.prevX) * alpha;
      const renderY = p.prevY + (p.y - p.prevY) * alpha;
      ctx.globalAlpha = p.alpha;
      ctx.strokeStyle = p.glowColor;
      ctx.lineWidth = p.size * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(renderX + 0.5, renderY + 0.5);
      ctx.stroke();

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(renderX, renderY, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Outlined tilted Comic / Arcade Popups
    if (this.floatingTexts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of this.floatingTexts) {
        const progress = ft.life / ft.maxLife;
        const popScale =
          progress < 0.14
            ? 0.55 + (progress / 0.14) * 0.65
            : 1.2 - Math.min(0.22, (progress - 0.14) * 0.65);
        const fade = progress > 0.6 ? Math.max(0, 1 - (progress - 0.6) / 0.4) : 1;
        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.rotate(ft.rot);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = fade;
        ctx.font = `900 ${ft.size}px "Outfit", system-ui, sans-serif`;
        ctx.lineWidth = Math.max(3.5, ft.size * 0.24);
        ctx.lineJoin = 'round';
        ctx.strokeStyle = ft.stroke;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  public renderFlash(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    // Anime / Arcade Edge Speedlines on critical strikes
    if (this.speedLinesAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = this.speedLinesAlpha * 0.55;
      ctx.strokeStyle = this.speedLinesColor;
      const cx = width / 2;
      const cy = height / 2;
      const outerR = Math.hypot(width, height) * 0.6;
      const innerR = Math.min(width, height) * 0.36;
      const rays = 22;
      for (let i = 0; i < rays; i++) {
        const ang = (i * Math.PI * 2) / rays + (i % 2) * 0.07;
        ctx.lineWidth = 2 + (i % 3) * 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
        ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  public emitSparks(
    x: number,
    y: number,
    count: number,
    baseColor: string = '#06b6d4',
    glowColor: string = '#22d3ee',
    spreadSpeed: number = 4
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      p.active = true;
      p.x = x;
      p.y = y;
      p.prevX = x;
      p.prevY = y;

      const angle = Math.random() * Math.PI * 2;
      const speed = (0.5 + Math.random() * 1.5) * spreadSpeed;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;

      p.size = 1.6 + Math.random() * 2.8;
      p.color = baseColor;
      p.glowColor = glowColor;
      p.alpha = 1.0;
      p.decay = 0.025 + Math.random() * 0.028;
      p.maxLife = 0.8;
      p.gravity = 0.06;
      p.friction = 0.94;
    }
  }

  public emitExplosion(x: number, y: number, count: number = 45): void {
    const colors = ['#facc15', '#fb923c', '#f43f5e', '#38bdf8', '#a855f7', '#ffffff'];
    this.emitFireball(x, y, Math.max(0.7, count / 45));
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      p.active = true;
      p.x = x;
      p.y = y;
      p.prevX = x;
      p.prevY = y;

      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6.5;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;

      const col = colors[Math.floor(Math.random() * colors.length)];
      p.size = 2 + Math.random() * 3.5;
      p.color = col;
      p.glowColor = col;
      p.alpha = 1.0;
      p.decay = 0.015 + Math.random() * 0.02;
      p.maxLife = 1.1;
      p.gravity = 0.14;
      p.friction = 0.95;
    }
  }

  public reset(): void {
    this.trauma = 0;
    this.offsetX = 0;
    this.offsetY = 0;
    this.angle = 0;
    this.zoom = 1.0;
    this.flashAlpha = 0;
    this.speedLinesAlpha = 0;
    this.hitStopRemainingMs = 0;
    this.floatingTexts.length = 0;
    this.shockRings.length = 0;
    this.debris.length = 0;
    this.smokePuffs.length = 0;
    this.lightningBolts.length = 0;
    this.particlePool.clear();
  }
}
