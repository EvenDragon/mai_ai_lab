(() => {
  "use strict";

  const buffers = new Map();
  // Match the playback level of the selected upright-piano audition.
  const previewGain = 1.57;
  let context;
  let output;
  let timer;
  let generation = 0;
  const sources = new Set();

  function stop() {
    generation++;
    clearTimeout(timer);
    if (!output) return;
    const now = context.currentTime;
    // A short fade damps the previous note when a piano key is struck again.
    output.gain.setValueAtTime(1, now);
    output.gain.linearRampToValueAtTime(0, now + 0.012);
    for (const source of sources) source.stop(now + 0.013);
    sources.clear();
    output = null;
  }

  function pianoBuffer(pitch) {
    if (!buffers.has(pitch)) {
      const pcm = atob(window.PianoSamples[pitch]);
      const buffer = context.createBuffer(2, pcm.length / 4, 48000);
      for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) {
          const offset = 4 * i + 2 * channel;
          const bits = pcm.charCodeAt(offset) | (pcm.charCodeAt(offset + 1) << 8);
          samples[i] = ((bits << 16 >> 16) / 32768) * previewGain;
        }
      }
      buffers.set(pitch, buffer);
    }
    return buffers.get(pitch);
  }

  function strike(pitch, start, hold, release, volume) {
    const source = context.createBufferSource();
    source.buffer = pianoBuffer(pitch);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.003);
    gain.gain.setValueAtTime(volume, start + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + hold + release);
    source.connect(gain);
    gain.connect(output);
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(start);
    source.stop(start + hold + release);
  }

  async function play(pitches, together, onEnd) {
    stop();
    if (!pitches.length) { onEnd(); return; }
    const id = generation;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error("Web Audio недоступен");
    if (!context || context.state === "closed") context = new Audio();
    if (context.state !== "running") await context.resume();
    if (id !== generation || document.hidden) return;

    output = context.createGain();
    output.connect(context.destination);
    const step = together ? 0 : 0.52;
    const hold = together || pitches.length === 1 ? 0.82 : 0.39;
    const start = context.currentTime + 0.025;
    // Two copies of the same sampled note add coherently in a unison.
    const voices = together ? pitches.length : 1;
    const divisor = pitches[0] === pitches[1] ? voices : Math.sqrt(voices);
    const volume = 0.64 / divisor;
    pitches.forEach((pitch, index) => {
      const release = index === pitches.length - 1 || together ? 0.32 : 0.16;
      strike(pitch, start + index * step, hold, release, volume);
    });
    timer = setTimeout(() => {
      if (id !== generation) return;
      output.disconnect();
      output = null;
      onEnd();
    }, (0.045 + step * (pitches.length - 1) + hold + 0.32) * 1000);
  }

  window.MelodyAudio = { play, stop };
})();
