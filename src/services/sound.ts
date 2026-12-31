/**
 * Procedural WebAudio Arcade Sound Engine
 * Generates layered, punchy SFX (noise bursts, sub-bass envelopes, metallic partials,
 * harmonic victory chords, dice clatter, slap crack, cannon boom, blade thunk)
 * on a single shared AudioContext with safe mute & gesture handling.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.55;

  constructor() {
    if (typeof window !== 'undefined') {
      const savedMute = localStorage.getItem('duelverse_sound_muted');
      if (savedMute !== null) {
        this.isMuted = savedMute === 'true';
      }
    }
  }

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, sampleRate * 0.8, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (typeof window !== 'undefined') {
      localStorage.setItem('duelverse_sound_muted', muted ? 'true' : 'false');
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  // Layered pitch-swept tone helper
  private playTone(
    freq: number,
    endFreq: number,
    type: OscillatorType,
    duration: number,
    gainPeak: number = 0.22,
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

      const pitchFactor = pitchVary ? 0.94 + Math.random() * 0.12 : 1.0;
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq * pitchFactor), now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * pitchFactor), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak * this.volume, now + Math.min(0.008, duration * 0.15));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore AudioContext policy errors
    }
  }

  // Filtered noise burst for cannon booms, slaps, wood thunks, dice clatter, explosions
  private playNoise(
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass',
    gainPeak: number = 0.25,
    delay: number = 0,
    q: number = 1.2
  ) {
    if (this.isMuted) return;
    try {
      this.initCtx();
      if (!this.ctx || !this.noiseBuffer) return;

      const now = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.setValueAtTime(q, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak * this.volume, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // Ignore transient WebAudio errors
    }
  }

  // Crisp tactile UI click
  public playClick() {
    this.playTone(920, 520, 'triangle', 0.045, 0.14, 0, false);
    this.playNoise(0.018, 2800, 'highpass', 0.06, 0, 1.5);
    this.triggerHaptic(10);
  }

  // Weighted physical collision (dice clatter, spinner bump, puck hit, crate impact)
  public playImpact(intensity: number = 1.0) {
    const k = Math.max(0.35, Math.min(1.6, intensity));
    this.playTone(170 + k * 70, 52, 'sine', 0.1, 0.24 * k, 0, true);
    this.playTone(540 + k * 190, 210, 'triangle', 0.06, 0.1 * k, 0, true);
    this.playNoise(0.07, 1400 + k * 800, 'bandpass', 0.16 * k, 0, 1.8);
    this.triggerHaptic(Math.min(35, Math.floor(10 + k * 14)));
  }

  // Cannon / heavy artillery fire
  public playCannon() {
    this.playTone(165, 38, 'sine', 0.26, 0.45, 0, true);
    this.playTone(92, 30, 'sawtooth', 0.2, 0.2, 0, true);
    this.playNoise(0.28, 420, 'lowpass', 0.36, 0, 0.8);
    this.playNoise(0.09, 1800, 'highpass', 0.18, 0, 1.0);
    this.triggerHaptic(32);
  }

  // Realistic crisp palm slap SMACK
  public playSlap() {
    this.playNoise(0.08, 1750, 'bandpass', 0.48, 0, 1.3);
    this.playNoise(0.04, 3800, 'highpass', 0.25, 0, 1.1);
    this.playTone(290, 75, 'triangle', 0.09, 0.34, 0, true);
    this.triggerHaptic([35, 18, 45]);
  }

  // Crisp wood/metal blade thunk + shimmer
  public playBladeHit() {
    this.playTone(220, 68, 'triangle', 0.11, 0.35, 0, true);
    this.playNoise(0.055, 950, 'bandpass', 0.26, 0, 1.6);
    this.playTone(1950, 1420, 'sine', 0.07, 0.09, 0.01, true);
    this.triggerHaptic(22);
  }

  // Dice clatter burst (multi-tap wooden/acrylic bounce)
  public playDiceClatter() {
    [0, 0.048, 0.092].forEach((delay, idx) => {
      const vol = 0.22 * (1 - idx * 0.22);
      this.playNoise(0.032, 2200 + idx * 420, 'bandpass', vol, delay, 3.2);
      this.playTone(760 + Math.random() * 240, 320, 'triangle', 0.035, vol * 0.6, delay, true);
    });
    this.triggerHaptic(14);
  }

  // Explosive Goal / Score Impact Fanfare
  public playGoal() {
    this.playTone(140, 42, 'sine', 0.38, 0.42, 0, false);
    this.playNoise(0.35, 900, 'lowpass', 0.26, 0, 0.9);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, f, 'triangle', 0.28, 0.22, 0.04 + i * 0.055, false);
    });
    this.triggerHaptic([35, 25, 70]);
  }

  // Tactile tile flip / disc drop / swoosh
  public playMove() {
    this.playTone(380, 560, 'sine', 0.075, 0.18, 0, true);
    this.playNoise(0.035, 1600, 'bandpass', 0.07, 0, 2.0);
    this.triggerHaptic(14);
  }

  // Punchy arcade countdown (3, 2, 1, GO!)
  public playCountdown(num: number) {
    if (num > 0) {
      this.playTone(440, 440, 'triangle', 0.16, 0.28, 0, false);
      this.playTone(110, 65, 'sine', 0.14, 0.26, 0, false);
      this.triggerHaptic(20);
    } else {
      // Energetic GO chord!
      this.playTone(196, 98, 'sine', 0.3, 0.32, 0, false);
      this.playTone(523.25, 523.25, 'triangle', 0.34, 0.25, 0, false);
      this.playTone(659.25, 659.25, 'triangle', 0.34, 0.22, 0.02, false);
      this.playTone(1046.5, 1046.5, 'sine', 0.42, 0.24, 0.04, false);
      this.triggerHaptic([28, 30, 55]);
    }
  }

  // Coin / orb / positive point chime
  public playScore() {
    this.playTone(659.25, 659.25, 'sine', 0.11, 0.22, 0, false);
    this.playTone(987.77, 1174.66, 'triangle', 0.22, 0.26, 0.07, false);
    this.triggerHaptic(20);
  }

  // Bright reflex trigger alarm
  public playSignalAlert() {
    this.playTone(1046.5, 1318.5, 'square', 0.18, 0.14, 0, false);
    this.playTone(1567.98, 1567.98, 'sine', 0.25, 0.22, 0.04, false);
    this.triggerHaptic([45, 25, 45]);
  }

  // Error / clash / false start buzz
  public playFalseStart() {
    this.playTone(210, 120, 'sawtooth', 0.22, 0.24, 0, false);
    this.playNoise(0.14, 650, 'lowpass', 0.18, 0, 1.0);
    this.triggerHaptic([50, 40, 50]);
  }

  // Match Victory Arpeggio + Shimmer Chord
  public playVictory() {
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    arp.forEach((freq, idx) => {
      this.playTone(freq, freq, 'triangle', 0.36, 0.22, idx * 0.09, false);
      this.playTone(freq * 1.5, freq * 1.5, 'sine', 0.25, 0.08, idx * 0.09 + 0.03, false);
    });
    this.triggerHaptic([35, 45, 35, 70]);
  }

  // Match Defeat descending brass
  public playDefeat() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      this.playTone(freq, freq * 0.96, 'triangle', 0.28, 0.2, idx * 0.13, false);
    });
  }

  // Draw chord
  public playDraw() {
    this.playTone(440, 440, 'triangle', 0.2, 0.18, 0, false);
    this.playTone(523.25, 523.25, 'triangle', 0.22, 0.18, 0.12, false);
  }

  // Notification ding
  public playNotification() {
    this.playTone(698.46, 698.46, 'sine', 0.12, 0.2, 0, false);
    this.playTone(1046.5, 1046.5, 'sine', 0.26, 0.22, 0.09, false);
  }

  // Shared fast procedural synth SFX for canvas games
  public playSynth(
    type: 'shoot' | 'thud' | 'spark' | 'clack' | 'goal' | 'click' | 'ricochet'
  ) {
    if (this.isMuted) return;
    switch (type) {
      case 'shoot':
        this.playCannon();
        break;
      case 'thud':
        this.playTone(145, 36, 'sine', 0.22, 0.45, 0, true);
        this.playNoise(0.14, 340, 'lowpass', 0.3, 0, 0.9);
        break;
      case 'spark':
        this.playNoise(0.055, 3400, 'highpass', 0.16, 0, 1.5);
        this.playTone(980, 1680, 'triangle', 0.05, 0.12, 0, true);
        break;
      case 'clack':
        this.playDiceClatter();
        break;
      case 'ricochet':
        this.playTone(1450, 420, 'sine', 0.13, 0.22, 0, true);
        this.playTone(2100, 920, 'triangle', 0.08, 0.12, 0.01, true);
        break;
      case 'goal':
        this.playGoal();
        break;
      case 'click':
        this.playClick();
        break;
    }
  }

  // Safe Haptic feedback trigger (never triggers browser violation errors before user gesture)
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
