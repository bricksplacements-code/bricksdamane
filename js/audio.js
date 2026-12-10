/* ============================================================
   BRICKS — audio engine
   Synthesizes a short, seamless loop per beat with Web Audio.
   No audio files are bundled: every pattern is generated from
   the beat's BPM, key and genre. Works offline.
   ============================================================ */

(() => {
  "use strict";

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const OfflineContextClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const supported = Boolean(AudioContextClass && OfflineContextClass);

  const SAMPLE_RATE = 44100;
  const SCALES = {
    min: [0, 2, 3, 5, 7, 8, 10],
    maj: [0, 2, 4, 5, 7, 9, 11]
  };
  const NOTE_INDEX = {
    C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
    "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11
  };

  const bufferCache = new Map();
  const pending = new Map();
  const fileCache = new Map();
  const pendingFiles = new Map();

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function parseKey(key) {
    const match = /^([A-G](?:#|b)?)\s*(min|maj|minor|major)/i.exec(String(key || ""));
    if (!match) return { root: 9, scale: SCALES.min };
    const root = NOTE_INDEX[match[1]] ?? 9;
    const scale = /^maj/i.test(match[2]) ? SCALES.maj : SCALES.min;
    return { root, scale };
  }

  const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  function degreeToMidi(scale, degree, baseMidi) {
    const octave = Math.floor(degree / scale.length);
    const index = ((degree % scale.length) + scale.length) % scale.length;
    return baseMidi + scale[index] + octave * 12;
  }

  function makeNoise(context) {
    const length = Math.floor(context.sampleRate);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function envelope(context, destination, time, attack, decay, peak) {
    const gain = context.createGain();
    const start = Math.max(0.0001, time);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    gain.connect(destination);
    return gain;
  }

  function kick(context, destination, time, velocity = 1) {
    const osc = context.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(158, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.13);
    const gain = envelope(context, destination, time, 0.003, 0.4, 0.9 * velocity);
    osc.connect(gain);
    osc.start(time);
    osc.stop(time + 0.5);
  }

  function snare(context, destination, noise, time, velocity = 1) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1300;
    const gain = envelope(context, destination, time, 0.002, 0.16, 0.4 * velocity);
    source.connect(filter).connect(gain);
    source.start(time, Math.random() * 0.4);
    source.stop(time + 0.28);

    const body = context.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(190, time);
    body.frequency.exponentialRampToValueAtTime(118, time + 0.08);
    const bodyGain = envelope(context, destination, time, 0.002, 0.09, 0.2 * velocity);
    body.connect(bodyGain);
    body.start(time);
    body.stop(time + 0.2);
  }

  function hat(context, destination, noise, time, velocity = 1, open = false) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = open ? 6800 : 9000;
    const decay = open ? 0.18 : 0.035;
    const gain = envelope(context, destination, time, 0.001, decay, 0.15 * velocity);
    source.connect(filter).connect(gain);
    source.start(time, Math.random() * 0.5);
    source.stop(time + decay + 0.06);
  }

  function bass(context, destination, time, frequency, duration, velocity = 1) {
    const osc = context.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = frequency;

    const sub = context.createOscillator();
    sub.type = "sine";
    sub.frequency.value = frequency / 2;

    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    filter.Q.value = 0.7;

    const gain = envelope(context, destination, time, 0.008, duration, 0.42 * velocity);
    const subGain = envelope(context, destination, time, 0.01, duration * 0.8, 0.2 * velocity);

    osc.connect(filter).connect(gain);
    sub.connect(subGain);
    osc.start(time);
    osc.stop(time + duration + 0.12);
    sub.start(time);
    sub.stop(time + duration + 0.12);
  }

  function pad(context, destination, time, frequencies, duration, velocity = 1) {
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1500;
    const gain = context.createGain();
    const peak = 0.075 * velocity;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.22);
    gain.gain.setValueAtTime(peak, time + duration * 0.62);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    filter.connect(gain).connect(destination);

    frequencies.forEach((frequency) => {
      const osc = context.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = frequency;
      osc.detune.value = Math.random() * 8 - 4;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    });
  }

  function pluck(context, destination, time, frequency, velocity = 1) {
    const osc = context.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = frequency;
    const gain = envelope(context, destination, time, 0.004, 0.22, 0.12 * velocity);

    const bright = context.createOscillator();
    bright.type = "sine";
    bright.frequency.value = frequency * 2;
    const brightGain = envelope(context, destination, time, 0.004, 0.12, 0.04 * velocity);

    osc.connect(gain);
    bright.connect(brightGain);
    osc.start(time);
    osc.stop(time + 0.34);
    bright.start(time);
    bright.stop(time + 0.2);
  }

  function vinyl(context, destination, noise, time, duration) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    const gain = context.createGain();
    gain.gain.value = 0.018;
    source.connect(filter).connect(gain).connect(destination);
    source.start(time, Math.random() * 0.5);
    source.stop(time + duration);
  }

  function patternFor(genre) {
    const g = String(genre || "").toLowerCase();

    if (g.includes("trap")) {
      return { kick: [0, 6, 10], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [6], bass: [0, 6, 10], pluck: [3, 7, 11, 14] };
    }
    if (g.includes("drill")) {
      return { kick: [0, 3, 6, 10], snare: [8], hat: [0, 2, 5, 8, 10, 13], open: [10], bass: [0, 6, 10], pluck: [2, 7, 11, 15] };
    }
    if (g.includes("afro")) {
      return { kick: [0, 6, 8, 14], snare: [4, 12], hat: [2, 4, 6, 10, 12, 14], open: [14], bass: [0, 3, 8, 11], pluck: [2, 5, 10, 13] };
    }
    if (g.includes("pop")) {
      return { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], open: [6], bass: [0, 4, 8, 12], pluck: [0, 4, 8, 12] };
    }
    if (g.includes("r&b") || g.includes("rnb")) {
      return { kick: [0, 8, 10], snare: [4, 12], hat: [2, 6, 10, 14], open: [], bass: [0, 8], pluck: [2, 6, 10, 14] };
    }
    if (g.includes("lo-fi") || g.includes("lofi")) {
      return { kick: [0, 10], snare: [8], hat: [2, 6, 10, 14], open: [], bass: [0, 8], pluck: [2, 7, 10, 15] };
    }
    return { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], open: [6], bass: [0, 7], pluck: [2, 6, 11, 14] };
  }

  async function renderLoop(beat) {
    const bpm = clamp(Number(beat.bpm) || 120, 60, 200);
    const secondsPerBeat = 60 / bpm;
    const bars = 4;
    const stepsPerBar = 16;
    const stepDuration = secondsPerBeat / 4;
    const totalSteps = bars * stepsPerBar;
    const duration = totalSteps * stepDuration;

    const context = new OfflineContextClass(1, Math.ceil((duration + 0.4) * SAMPLE_RATE), SAMPLE_RATE);
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 24;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;

    const master = context.createGain();
    master.gain.value = 0.82;
    compressor.connect(master);
    master.connect(context.destination);

    const noise = makeNoise(context);
    const { root, scale } = parseKey(beat.key);
    const pattern = patternFor(beat.genre);
    const isLoFi = /lo-?fi/i.test(beat.genre || "");
    const isMellow = /r&b|rnb|lo-?fi/i.test(beat.genre || "");
    const progression = [0, 5, 3, 4];
    const baseMidi = 36 + root;

    if (isLoFi) vinyl(context, compressor, noise, 0, duration);

    const stepIn = (list, local) => list.includes(local);

    for (let step = 0; step < totalSteps; step += 1) {
      const time = step * stepDuration;
      const bar = Math.floor(step / stepsPerBar);
      const local = step % stepsPerBar;
      const chordDegree = progression[bar % progression.length];

      if (stepIn(pattern.kick, local)) {
        kick(context, compressor, time, bar % 2 === 0 ? 1 : 0.82);
      }

      if (stepIn(pattern.snare, local)) {
        snare(context, compressor, noise, time, isMellow ? 0.72 : 1);
      }

      if (stepIn(pattern.hat, local)) {
        hat(context, compressor, noise, time, isMellow ? 0.6 : 0.85, stepIn(pattern.open, local));
      }

      if (stepIn(pattern.bass, local)) {
        const midi = degreeToMidi(scale, chordDegree, baseMidi);
        bass(context, compressor, time, midiToFreq(midi), stepDuration * 2.4, isMellow ? 0.8 : 1);
      }

      if (stepIn(pattern.pluck, local) && bar % 2 === 0) {
        const degree = chordDegree + 2 + ((local + bar) % 3);
        const midi = degreeToMidi(scale, degree, baseMidi + 24);
        pluck(context, compressor, time, midiToFreq(midi), isMellow ? 0.7 : 1);
      }

      if (local === 0) {
        const frequencies = [0, 2, 4].map((interval) =>
          midiToFreq(degreeToMidi(scale, chordDegree + interval, baseMidi + 12))
        );
        pad(context, compressor, time, frequencies, stepDuration * (isMellow ? 14 : 12), isMellow ? 1.15 : 0.9);
      }
    }

    const buffer = await context.startRendering();
    bufferCache.set(beat.id, buffer);
    return buffer;
  }

  function getLoop(beat) {
    if (bufferCache.has(beat.id)) return Promise.resolve(bufferCache.get(beat.id));
    if (!pending.has(beat.id)) {
      const task = renderLoop(beat)
        .then((buffer) => {
          pending.delete(beat.id);
          return buffer;
        })
        .catch((error) => {
          pending.delete(beat.id);
          throw error;
        });
      pending.set(beat.id, task);
    }
    return pending.get(beat.id);
  }

  function encodeWav(buffer) {
    const channels = buffer.numberOfChannels;
    const { sampleRate } = buffer;
    const frames = buffer.length;
    const dataSize = frames * channels * 2;
    const wav = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wav);

    const writeString = (offset, value) => {
      for (let i = 0; i < value.length; i += 1) {
        view.setUint8(offset + i, value.charCodeAt(i));
      }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    const data = [];
    for (let channel = 0; channel < channels; channel += 1) {
      data.push(buffer.getChannelData(channel));
    }

    let offset = 44;
    for (let frame = 0; frame < frames; frame += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        const sample = clamp(data[channel][frame], -1, 1);
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([wav], { type: "audio/wav" });
  }

  async function loadFile(context, url) {
    if (fileCache.has(url)) return fileCache.get(url);
    if (!pendingFiles.has(url)) {
      const task = fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`Unable to load ${url}`);
          return response.arrayBuffer();
        })
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => {
          fileCache.set(url, buffer);
          pendingFiles.delete(url);
          return buffer;
        })
        .catch((error) => {
          pendingFiles.delete(url);
          throw error;
        });
      pendingFiles.set(url, task);
    }
    return pendingFiles.get(url);
  }

  class Engine {
    constructor() {
      this.context = null;
      this.gain = null;
      this.source = null;
      this.beat = null;
      this.volume = 0.72;
      this.token = 0;
      this.running = false;
    }

    ensureContext() {
      if (!supported) return null;
      if (!this.context) {
        this.context = new AudioContextClass();
        this.gain = this.context.createGain();
        this.gain.gain.value = this.volume * 0.85;
        this.gain.connect(this.context.destination);
      }
      if (this.context.state === "suspended") {
        this.context.resume().catch(() => {});
      }
      return this.context;
    }

    setVolume(value) {
      this.volume = clamp(Number(value) || 0, 0, 1);
      if (this.gain && this.context) {
        this.gain.gain.setTargetAtTime(this.volume * 0.85, this.context.currentTime, 0.03);
      }
    }

    stopSource() {
      if (!this.source) return;
      try {
        this.source.stop();
      } catch {
        /* already stopped */
      }
      try {
        this.source.disconnect();
      } catch {
        /* already disconnected */
      }
      this.source = null;
    }

    async play(beat, offsetSeconds = 0) {
      if (!supported || !beat) return false;
      const context = this.ensureContext();
      if (!context) return false;

      const token = ++this.token;
      this.beat = beat;

      let buffer = null;
      let isFile = false;

      if (beat.audio) {
        try {
          buffer = await loadFile(context, beat.audio);
          isFile = true;
        } catch {
          buffer = null;
        }
      }

      if (!buffer) {
        try {
          buffer = await getLoop(beat);
        } catch {
          return false;
        }
      }

      if (token !== this.token) return false;

      this.stopSource();
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = !isFile;
      source.connect(this.gain);
      const offset = buffer.duration > 0 ? offsetSeconds % buffer.duration : 0;
      source.start(0, Math.max(0, offset));
      this.source = source;
      this.running = true;
      return true;
    }

    pause() {
      this.token += 1;
      this.stopSource();
      this.running = false;
    }

    seek(offsetSeconds) {
      if (!this.running || !this.beat) return;
      this.play(this.beat, offsetSeconds);
    }

    async renderPreview(beat) {
      const buffer = await getLoop(beat);
      return encodeWav(buffer);
    }
  }

  window.BRICKS_AUDIO = { Engine, supported };
})();
