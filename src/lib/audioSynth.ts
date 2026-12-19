// Synthesizes genuine stereo 16-bit PCM WAV studio instrumental tracks locally
// using the Web Audio API (no external URLs, fully playable & downloadable).

const SAMPLE_RATE = 44100;
const wavCache = new Map<string, Blob>();

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function encodeWavStereo(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export type StarterPreset = 'midnight-cassette' | 'rain-vinyl' | 'modular-dawn';

export async function renderStarterTrackWav(preset: StarterPreset): Promise<Blob> {
  const cached = wavCache.get(preset);
  if (cached) return cached;

  const duration = preset === 'midnight-cassette' ? 32 : preset === 'rain-vinyl' ? 28 : 30;
  const ctx = new OfflineAudioContext(2, Math.floor(SAMPLE_RATE * duration), SAMPLE_RATE);

  const master = ctx.createGain();
  master.gain.value = 0.72;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = preset === 'rain-vinyl' ? 2800 : preset === 'midnight-cassette' ? 3600 : 5200;
  lowpass.Q.value = 0.7;

  // Simple stereo delay send for warmth & width
  const delayL = ctx.createDelay(1.0);
  const delayR = ctx.createDelay(1.0);
  delayL.delayTime.value = preset === 'modular-dawn' ? 0.375 : 0.42;
  delayR.delayTime.value = preset === 'modular-dawn' ? 0.5 : 0.56;
  const delayGain = ctx.createGain();
  delayGain.gain.value = 0.24;
  const merger = ctx.createChannelMerger(2);

  lowpass.connect(master);
  lowpass.connect(delayL);
  lowpass.connect(delayR);
  delayL.connect(merger, 0, 0);
  delayR.connect(merger, 0, 1);
  merger.connect(delayGain);
  delayGain.connect(master);
  master.connect(ctx.destination);

  // Subtle tape/vinyl room hiss
  const noiseBuffer = ctx.createBuffer(2, SAMPLE_RATE * 4, SAMPLE_RATE);
  for (let ch = 0; ch < 2; ch++) {
    const data = noiseBuffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (preset === 'rain-vinyl' ? 0.015 : 0.004);
      if (preset === 'rain-vinyl' && Math.random() < 0.00018) {
        data[i] += (Math.random() * 2 - 1) * 0.22; // gentle vinyl crackle
      }
    }
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  noise.connect(lowpass);
  noise.start(0);
  noise.stop(duration);

  // Musical progressions per preset
  const configs: Record<
    StarterPreset,
    { bpm: number; chords: number[][]; bass: number[]; lead: number[]; wave: OscillatorType }
  > = {
    'midnight-cassette': {
      bpm: 78,
      chords: [
        [57, 60, 64, 67], // Am7
        [53, 57, 60, 64], // Fmaj7
        [55, 59, 62, 65], // G7
        [52, 55, 59, 62], // Em7
      ],
      bass: [45, 41, 43, 40],
      lead: [72, 71, 69, 64, 67, 69, 74, 72],
      wave: 'triangle',
    },
    'rain-vinyl': {
      bpm: 72,
      chords: [
        [50, 53, 57, 60], // Dm7
        [55, 59, 62, 65], // G7
        [48, 52, 55, 59], // Cmaj7
        [57, 60, 64, 67], // Am7
      ],
      bass: [38, 43, 36, 45],
      lead: [69, 67, 64, 62, 64, 67, 71, 69],
      wave: 'sine',
    },
    'modular-dawn': {
      bpm: 96,
      chords: [
        [52, 56, 59, 63], // Emaj7
        [49, 52, 56, 59], // C#m7
        [57, 61, 64, 68], // Amaj7
        [59, 63, 66, 69], // B7
      ],
      bass: [40, 37, 45, 47],
      lead: [71, 75, 76, 73, 71, 68, 73, 75],
      wave: 'triangle',
    },
  };

  const cfg = configs[preset];
  const beatDur = 60 / cfg.bpm;
  const barDur = beatDur * 4;
  const numBars = Math.ceil(duration / barDur);

  for (let bar = 0; bar < numBars; bar++) {
    const start = bar * barDur;
    if (start >= duration - 0.1) break;
    const chord = cfg.chords[bar % cfg.chords.length];
    const bassNote = cfg.bass[bar % cfg.bass.length];

    // Warm electric piano / pad chord
    chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner();
      osc.type = cfg.wave;
      osc.frequency.value = midiToHz(midi);
      osc.detune.value = (idx - 1.5) * 4;
      pan.pan.value = (idx - 1.5) * 0.25;

      const peak = preset === 'rain-vinyl' ? 0.08 : 0.065;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(peak, start + 0.14);
      g.gain.exponentialRampToValueAtTime(peak * 0.45, start + barDur * 0.72);
      g.gain.linearRampToValueAtTime(0.0001, Math.min(duration, start + barDur));

      osc.connect(g);
      g.connect(pan);
      pan.connect(lowpass);
      osc.start(start);
      osc.stop(Math.min(duration, start + barDur + 0.05));
    });

    // Sub bass
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.value = midiToHz(bassNote);
    bassGain.gain.setValueAtTime(0.0001, start);
    bassGain.gain.linearRampToValueAtTime(0.2, start + 0.06);
    bassGain.gain.exponentialRampToValueAtTime(0.08, start + barDur * 0.8);
    bassGain.gain.linearRampToValueAtTime(0.0001, Math.min(duration, start + barDur));
    bassOsc.connect(bassGain);
    bassGain.connect(lowpass);
    bassOsc.start(start);
    bassOsc.stop(Math.min(duration, start + barDur + 0.05));

    // Soft kick pulse on beats 1 & 3
    [0, 2].forEach((b) => {
      const kt = start + b * beatDur;
      if (kt >= duration) return;
      const kOsc = ctx.createOscillator();
      const kGain = ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(115, kt);
      kOsc.frequency.exponentialRampToValueAtTime(42, kt + 0.16);
      kGain.gain.setValueAtTime(0.22, kt);
      kGain.gain.exponentialRampToValueAtTime(0.0001, kt + 0.24);
      kOsc.connect(kGain);
      kGain.connect(master);
      kOsc.start(kt);
      kOsc.stop(kt + 0.26);
    });

    // Melodic Rhodes-like pluck / arpeggio
    const stepCount = preset === 'modular-dawn' ? 8 : 4;
    const stepDur = barDur / stepCount;
    for (let s = 0; s < stepCount; s++) {
      const nt = start + s * stepDur + (preset === 'rain-vinyl' && s % 2 === 1 ? 0.025 : 0);
      if (nt >= duration) break;
      const midi = cfg.lead[(bar * stepCount + s) % cfg.lead.length];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner();
      osc.type = preset === 'modular-dawn' ? 'sine' : 'triangle';
      osc.frequency.value = midiToHz(midi);
      pan.pan.value = Math.sin((bar * stepCount + s) * 0.9) * 0.35;
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.085, nt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, Math.min(duration, nt + stepDur * 1.4));
      osc.connect(g);
      g.connect(pan);
      pan.connect(lowpass);
      osc.start(nt);
      osc.stop(Math.min(duration, nt + stepDur * 1.45));
    }
  }

  // Gentle master fade in/out
  const rendered = await ctx.startRendering();
  const left = rendered.getChannelData(0);
  const right = rendered.getChannelData(1);
  const fadeSamples = Math.floor(SAMPLE_RATE * 1.2);
  for (let i = 0; i < Math.min(fadeSamples, left.length); i++) {
    const fi = i / fadeSamples;
    left[i] *= fi;
    right[i] *= fi;
    const tail = left.length - 1 - i;
    left[tail] *= fi;
    right[tail] *= fi;
  }

  const blob = encodeWavStereo(left, right, SAMPLE_RATE);
  wavCache.set(preset, blob);
  return blob;
}
