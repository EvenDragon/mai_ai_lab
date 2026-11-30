/* Pitch numbers are semitones above middle C; the last white key is C5. */
(() => {
  "use strict";

  const noteNames = ["До", "До♯", "Ре", "Ре♯", "Ми", "Фа", "Фа♯", "Соль", "Соль♯", "Ля", "Ля♯", "Си", "До"];
  const whiteNotes = [0, 2, 4, 5, 7, 9, 11, 12];
  const levels = {
    3: [0, 2, 4, 5, 7],
    5: whiteNotes,
    7: noteNames.map((_, index) => index),
  };
  // Roots are natural notes. Larger intervals may end in the next octave.
  const intervals = [
    { size: 0, name: "Чистая прима", short: "ч.1", distance: "0 полутонов", roots: [0, 2, 4, 5, 7, 9, 11] },
    { size: 1, name: "Малая секунда", short: "м.2", distance: "1 полутон", roots: [4, 11] },
    { size: 2, name: "Большая секунда", short: "б.2", distance: "2 полутона", roots: [0, 2, 5, 7, 9] },
    { size: 3, name: "Малая терция", short: "м.3", distance: "3 полутона", roots: [2, 4, 9] },
    { size: 4, name: "Большая терция", short: "б.3", distance: "4 полутона", roots: [0, 5, 7] },
    { size: 5, name: "Чистая кварта", short: "ч.4", distance: "5 полутонов", roots: [0, 2, 4, 7, 9, 11] },
    { size: 6, name: "Тритон", short: "тр.", distance: "6 полутонов", roots: [0, 5, 11] },
    { size: 7, name: "Чистая квинта", short: "ч.5", distance: "7 полутонов", roots: [0, 2, 4, 5] },
    { size: 8, name: "Малая секста", short: "м.6", distance: "8 полутонов", roots: [4, 9, 11] },
    { size: 9, name: "Большая секста", short: "б.6", distance: "9 полутонов", roots: [0, 2, 5, 7] },
    { size: 10, name: "Малая септима", short: "м.7", distance: "10 полутонов", roots: [2, 4, 7, 9, 11] },
    { size: 11, name: "Большая септима", short: "б.7", distance: "11 полутонов", roots: [0, 5] },
    { size: 12, name: "Чистая октава", short: "ч.8", distance: "12 полутонов", roots: [0, 2, 4, 5, 7, 9, 11] },
  ];
  const presets = {
    basic: [3, 4, 7],
    intermediate: [1, 2, 3, 4, 5, 6, 7, 12],
    full: intervals.map(item => item.size),
  };

  function readSettings(raw) {
    try {
      const data = JSON.parse(raw);
      if (data && Object.prototype.hasOwnProperty.call(presets, data.preset)) {
        return { preset: data.preset, sizes: presets[data.preset] };
      }
      if (data?.preset === "custom" && Array.isArray(data.sizes)) {
        const sizes = presets.full.filter(size => data.sizes.includes(size));
        if (sizes.length) return { preset: "custom", sizes };
      }
    } catch { /* Use the beginner preset for unreadable saved data. */ }
    return { preset: "basic", sizes: presets.basic };
  }

  function answerOptions(sizes) {
    const choices = new Set(sizes);
    // One target is useful for learning its sound. Keep plausible wrong answers available.
    if (choices.size < 3) {
      const distance = size => Math.min(...sizes.map(target => Math.abs(target - size)));
      const alternatives = presets.full.filter(size => !choices.has(size));
      alternatives.sort((a, b) => distance(a) - distance(b));
      for (const alternative of alternatives.slice(0, 3 - choices.size)) choices.add(alternative);
    }
    return intervals.filter(option => choices.has(option.size));
  }

  function pick(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  function newMelody(length, previous = []) {
    const pitches = levels[length];
    const target = Array.from({ length }, () => pick(pitches));
    if (previous.length === length && target.every((pitch, i) => pitch === previous[i])) {
      target[length - 1] = pick(pitches.filter(pitch => pitch !== target[length - 1]));
    }
    return { target, answer: [], matches: null, hinted: false };
  }

  function newInterval(previous, sizes = presets.basic) {
    const kind = intervals[pick(sizes)];
    const root = pick(kind.roots.filter(note => note !== previous?.notes[0]));
    return { kind, notes: [root, root + kind.size], selected: null, checked: false };
  }

  function compareNotes(target, answer) {
    if (!target.length || target.length !== answer.length) return null;
    return target.map((note, index) => note === answer[index]);
  }

  function emptyProgress() {
    return { melodies: 0, perfect: 0, correctNotes: 0, totalNotes: 0, intervals: 0, correctIntervals: 0 };
  }

  function readProgress(raw) {
    const fallback = emptyProgress();
    if (!raw) return fallback;
    try {
      const data = JSON.parse(raw);
      if (!data || Object.keys(fallback).some(key => !Number.isSafeInteger(data[key]) || data[key] < 0)) return fallback;
      if (data.perfect > data.melodies || data.correctNotes > data.totalNotes || data.correctIntervals > data.intervals) return fallback;
      return data;
    } catch {
      return fallback;
    }
  }

  function submitMelody(task, progress) {
    if (task.matches) return false;
    const matches = compareNotes(task.target, task.answer);
    if (!matches) return false;
    task.matches = matches;
    const count = matches.filter(Boolean).length;
    progress.melodies += 1;
    progress.perfect += Number(count === matches.length);
    progress.correctNotes += count;
    progress.totalNotes += matches.length;
    return true;
  }

  function submitInterval(task, progress) {
    if (task.checked || !intervals.some(option => option.size === task.selected)) return false;
    task.checked = true;
    progress.intervals += 1;
    progress.correctIntervals += Number(task.selected === task.kind.size);
    return true;
  }

  function pitchLabel(note) {
    return noteNames[note % 12] + (note >= 12 ? "↑" : "");
  }

  globalThis.MelodyEngine = { noteNames, whiteNotes, levels, intervals, pitchLabel, newMelody, newInterval,
    presets, readSettings, answerOptions, compareNotes, emptyProgress, readProgress, submitMelody, submitInterval };
})();
