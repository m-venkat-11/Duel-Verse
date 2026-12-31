/**
 * JuiceEngine.ts
 * Arcade game-feel ("juice") management:
 * - Trauma-based decaying screen shake (trauma^2 power falloff)
 * - Hit-stop / impact freeze frames (40-80ms pause on critical hits/goals)
 * - Zero-allocation pooled particle emissions (sparks, directional cones, explosions)
 * - Floating comic/arcade text popups ("BOOM!", "RICOCHET!", "CRIT!", "+3!", "MATCH!")
 * - Expanding shockwave rings & screen impact flash overlays
 */

import { ObjectPool, type Particle, createParticleFactory, resetParticle } from './ObjectPool';
import { soundService } from '../../services/sound';

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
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

export class JuiceEngine {
  // Screen shake variables
  private trauma: number = 0; // 0 to 1
  public offsetX: number = 0;
  public offsetY: number = 0;
  public angle: number = 0;
  private readonly maxOffset: number = 18;
  private readonly maxAngle: number = 0.045;
  private readonly traumaDecay: number = 2.0;

  // Hit-stop variables
  private hitStopRemainingMs: number = 0;

  // Screen flash
  private flashColor: string = '#ffffff';
  private flashAlpha: number = 0;

  // Visual overlays
  private floatingTexts: FloatingText[] = [];
  private shockRings: ShockRing[] = [];

  // Particle System Pool
  private particlePool: ObjectPool<Particle>;

  constructor(maxParticles: number = 280) {
    this.particlePool = new ObjectPool<Particle>(createParticleFactory(), resetParticle, maxParticles);
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1.0, this.trauma + amount);
    soundService.triggerHaptic(Math.min(60, Math.floor(amount * 45)));
  }

  public triggerFlash(color: string = '#ffffff', alpha: number = 0.35): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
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
      vy: -48,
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
    if (this.shockRings.length > 14) this.shockRings.shift();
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
    // 1. Decay flash quickly even during hit-stop
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    }

    // 2. Process hit-stop pause
    if (this.hitStopRemainingMs > 0) {
      this.hitStopRemainingMs = Math.max(0, this.hitStopRemainingMs - dt * 1000);
      return;
    }

    // 3. Decay trauma & compute camera displacement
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

    // 4. Update shockwave rings
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const ring = this.shockRings[i];
      ring.r += (ring.maxR - ring.r) * Math.min(1, 10 * dt) + 28 * dt;
      ring.alpha -= dt * 2.4;
      if (ring.alpha <= 0 || ring.r >= ring.maxR) {
        this.shockRings.splice(i, 1);
      }
    }

    // 5. Update floating comic/arcade popups
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // 6. Update pooled particles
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
    // Shockwave rings
    if (this.shockRings.length > 0) {
      ctx.save();
      for (const ring of this.shockRings) {
        ctx.globalAlpha = Math.max(0, ring.alpha);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lineWidth;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pooled particles with motion-streak lines
    const particles = this.particlePool.getActiveItems();
    const count = this.particlePool.getActiveCount();
    if (count > 0) {
      ctx.save();
      for (let i = 0; i < count; i++) {
        const p = particles[i];
        const renderX = p.prevX + (p.x - p.prevX) * alpha;
        const renderY = p.prevY + (p.y - p.prevY) * alpha;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.glowColor;
        ctx.shadowBlur = p.size * 2;
        ctx.beginPath();
        ctx.arc(renderX, renderY, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating bold comic/arcade text popups
    if (this.floatingTexts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of this.floatingTexts) {
        const progress = ft.life / ft.maxLife;
        const popScale = progress < 0.16 ? 0.65 + (progress / 0.16) * 0.55 : 1.2 - Math.min(0.2, (progress - 0.16) * 0.6);
        const fade = progress > 0.6 ? Math.max(0, 1 - (progress - 0.6) / 0.4) : 1;
        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = fade;
        ctx.font = `900 ${ft.size}px "Outfit", system-ui, sans-serif`;
        ctx.lineWidth = Math.max(3, ft.size * 0.22);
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
    if (this.flashAlpha <= 0.005) return;
    ctx.save();
    ctx.globalAlpha = this.flashAlpha;
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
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
      p.decay = 0.026 + Math.random() * 0.028;
      p.maxLife = 0.8;
      p.gravity = 0.06;
      p.friction = 0.94;
    }
  }

  public emitExplosion(x: number, y: number, count: number = 45): void {
    const colors = ['#facc15', '#fb923c', '#f43f5e', '#38bdf8', '#a855f7', '#ffffff'];
    this.emitRing(x, y, 64, '#fde047', 4.5);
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
    this.flashAlpha = 0;
    this.hitStopRemainingMs = 0;
    this.floatingTexts.length = 0;
    this.shockRings.length = 0;
    this.particlePool.clear();
  }
}
