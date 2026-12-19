import { EQ_BANDS } from '../types/music';

class StudioAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private eqEnabled = true;
  private eqGains: number[] = EQ_BANDS.map(() => 0);
  private preampDb = 0;
  private objectUrl: string | null = null;

  public getAudioElement(): HTMLAudioElement {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'metadata';
      this.audioEl.crossOrigin = 'anonymous';
    }
    return this.audioEl;
  }

  public ensureGraph(): void {
    const el = this.getAudioElement();
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.sourceNode) return;

    this.sourceNode = this.ctx.createMediaElementSource(el);
    this.preampNode = this.ctx.createGain();
    this.preampNode.gain.value = Math.pow(10, this.preampDb / 20);

    this.eqNodes = EQ_BANDS.map((freq, idx) => {
      const filter = this.ctx!.createBiquadFilter();
      filter.type = idx === 0 ? 'lowshelf' : idx === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = this.eqEnabled ? this.eqGains[idx] : 0;
      return filter;
    });

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.82;

    let current: AudioNode = this.sourceNode;
    current.connect(this.preampNode);
    current = this.preampNode;
    for (const node of this.eqNodes) {
      current.connect(node);
      current = node;
    }
    current.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  public loadSource(src: string | Blob): void {
    const el = this.getAudioElement();
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (src instanceof Blob) {
      this.objectUrl = URL.createObjectURL(src);
      el.crossOrigin = null;
      el.src = this.objectUrl;
    } else {
      el.crossOrigin = 'anonymous';
      el.src = src;
    }
    el.load();
  }

  public async play(): Promise<void> {
    this.ensureGraph();
    await this.getAudioElement().play();
  }

  public pause(): void {
    this.audioEl?.pause();
  }

  public seek(seconds: number): void {
    if (!this.audioEl || !Number.isFinite(seconds)) return;
    this.audioEl.currentTime = Math.max(0, seconds);
  }

  public setVolume(value: number): void {
    const el = this.getAudioElement();
    el.volume = Math.max(0, Math.min(1, value));
  }

  public setEqEnabled(enabled: boolean): void {
    this.eqEnabled = enabled;
    this.eqNodes.forEach((node, idx) => {
      node.gain.value = enabled ? this.eqGains[idx] : 0;
    });
  }

  public setEqGains(gains: number[]): void {
    this.eqGains = gains.slice(0, EQ_BANDS.length);
    this.eqNodes.forEach((node, idx) => {
      node.gain.value = this.eqEnabled ? (this.eqGains[idx] ?? 0) : 0;
    });
  }

  public setPreampDb(db: number): void {
    this.preampDb = db;
    if (this.preampNode) {
      this.preampNode.gain.value = Math.pow(10, db / 20);
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }
}

export const audioEngine = new StudioAudioEngine();
