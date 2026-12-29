class SoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.5;

  constructor() {
    // Respect stored mute preference; default to unmuted for arcade excitement, or check storage
    const savedMute = localStorage.getItem('duelverse_sound_muted');
    if (savedMute !== null) {
      this.isMuted = savedMute === 'true';
    }
  }

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    localStorage.setItem('duelverse_sound_muted', muted ? 'true' : 'false');
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  // Play a procedural synthesized tone with organic pitch variation
  private playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    gainPeak: number = 0.2,
    delay: number = 0,
    pitchVary: boolean = true
  ) {
    if (this.isMuted) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      const pitchFactor = pitchVary ? (0.95 + Math.random() * 0.1) : 1.0;
      osc.type = type;
      osc.frequency.setValueAtTime(freq * pitchFactor, now);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(gainPeak * this.volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    } catch {
      // AudioContext policy catch
    }
  }

  // Tactile button click
  public playClick() {
    this.playTone(800, 'sine', 0.04, 0.15, 0, false);
    this.triggerHaptic(12);
  }

  // Physical puck / wall / mallet collision with velocity-scaled frequency and pitch variation
  public playImpact(intensity: number = 1.0) {
    const baseFreq = 220 + Math.min(400, intensity * 150);
    this.playTone(baseFreq, 'triangle', 0.08, Math.min(0.35, 0.15 * intensity), 0, true);
    this.triggerHaptic(Math.min(35, Math.floor(10 + intensity * 15)));
  }

  // Explosive Goal / Win Fanfare Impact
  public playGoal() {
    this.playTone(180, 'sine', 0.4, 0.4, 0, false);
    this.playTone(520, 'triangle', 0.25, 0.35, 0.05, true);
    this.playTone(880, 'sine', 0.35, 0.3, 0.12, true);
    this.triggerHaptic([40, 30, 80]);
  }

  // Card flip / Disc drop move sound
  public playMove() {
    this.playTone(440, 'triangle', 0.1, 0.25, 0, true);
    this.triggerHaptic(18);
  }

  // Synchronized Countdown (3, 2, 1, GO)
  public playCountdown(num: number) {
    if (num > 0) {
      this.playTone(520, 'sine', 0.15, 0.3);
      this.triggerHaptic(20);
    } else {
      // GO! High vibrant double tone
      this.playTone(880, 'triangle', 0.2, 0.35);
      this.playTone(1320, 'sine', 0.35, 0.3, 0.08);
      this.triggerHaptic([30, 40, 50]);
    }
  }

  // Score increment
  public playScore() {
    this.playTone(587.33, 'sine', 0.1, 0.25); // D5
    this.playTone(880, 'sine', 0.22, 0.3, 0.09); // A5
    this.triggerHaptic(25);
  }

  // Reaction Rush signal trigger
  public playSignalAlert() {
    this.playTone(1046.5, 'square', 0.25, 0.2); // C6 bright
    this.triggerHaptic([50, 30, 50]);
  }

  // False start / illegal move buzz
  public playFalseStart() {
    this.playTone(180, 'sawtooth', 0.3, 0.35);
    this.triggerHaptic([60, 60, 60]);
  }

  // Match / Round Victory Fanfare
  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      this.playTone(freq, 'triangle', 0.3, 0.3, idx * 0.12);
    });
    this.triggerHaptic([40, 60, 40, 80]);
  }

  // Defeat / melancholic chime
  public playDefeat() {
    const notes = [440, 415.3, 392, 349.23];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 'sine', 0.25, 0.2, idx * 0.15);
    });
  }

  // Draw round
  public playDraw() {
    this.playTone(440, 'sine', 0.2, 0.2);
    this.playTone(440, 'sine', 0.2, 0.2, 0.15);
  }

  // Opponent joined or alert ping
  public playNotification() {
    this.playTone(659.25, 'sine', 0.12, 0.25);
    this.playTone(987.77, 'sine', 0.25, 0.25, 0.1);
  }

  // Low-latency synthesized SFX shared across canvas games (single AudioContext + mute-safe)
  public playSynth(type: 'shoot' | 'thud' | 'spark' | 'clack' | 'goal' | 'click' | 'ricochet') {
    if (this.isMuted) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      const vol = this.volume;

      switch (type) {
        case 'shoot':
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(420, now);
          osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
          gain.gain.setValueAtTime(0.35 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
          osc.start(now);
          osc.stop(now + 0.12);
          break;
        case 'thud':
          osc.type = 'sine';
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(35, now + 0.18);
          gain.gain.setValueAtTime(0.5 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
          osc.start(now);
          osc.stop(now + 0.18);
          break;
        case 'spark':
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(900 + Math.random() * 300, now);
          osc.frequency.linearRampToValueAtTime(1400, now + 0.05);
          gain.gain.setValueAtTime(0.2 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
          osc.start(now);
          osc.stop(now + 0.05);
          break;
        case 'clack':
          osc.type = 'square';
          osc.frequency.setValueAtTime(580, now);
          osc.frequency.exponentialRampToValueAtTime(180, now + 0.04);
          gain.gain.setValueAtTime(0.25 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
          osc.start(now);
          osc.stop(now + 0.04);
          break;
        case 'ricochet':
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1200 + Math.random() * 400, now);
          osc.frequency.exponentialRampToValueAtTime(400, now + 0.08);
          gain.gain.setValueAtTime(0.22 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
          osc.start(now);
          osc.stop(now + 0.08);
          break;
        case 'goal':
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(220, now);
          osc.frequency.linearRampToValueAtTime(880, now + 0.35);
          gain.gain.setValueAtTime(0.4 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.35);
          break;
        case 'click':
          osc.type = 'sine';
          osc.frequency.setValueAtTime(800, now);
          gain.gain.setValueAtTime(0.15 * vol, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.03);
          osc.start(now);
          osc.stop(now + 0.03);
          break;
      }
    } catch {
      // Ignore transient WebAudio errors
    }
  }

  // Safe Haptic feedback trigger (avoids browser console error before user gesture)
  public triggerHaptic(pattern: number | number[]) {
    try {
      if (typeof window === 'undefined' || !('vibrate' in navigator)) return;
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return;
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors
    }
  }
}

export const soundService = new SoundEngine();
