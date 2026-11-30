(() => {
  "use strict";

  const engine = window.MelodyEngine;
  const byId = id => document.getElementById(id);
  const onClick = (id, handler) => byId(id).addEventListener("click", handler);
  const storageKey = "bez-falshi.progress.v1";
  const settingsKey = "bez-falshi.intervals.v1";
  let progress;
  let intervalSettings;
  try {
    progress = engine.readProgress(localStorage.getItem(storageKey));
    intervalSettings = engine.readSettings(localStorage.getItem(settingsKey));
  } catch {
    progress ??= engine.emptyProgress();
    intervalSettings = engine.readSettings(null);
  }

  let mode = "tonal";
  let screen = mode;
  let melody = engine.newMelody(Number(byId("level").value));
  let interval = engine.newInterval(null, intervalSettings.sizes);
  let playing = null;
  let audioRequest = 0;

  function stopAudio() {
    audioRequest++;
    window.MelodyAudio.stop();
    if (playing) playing.classList.remove("playing");
    playing = null;
  }

  function sound(notes, control, together = false) {
    stopAudio();
    const request = audioRequest;
    byId("status").textContent = "";
    playing = control;
    control.classList.add("playing");
    const finish = () => {
      if (audioRequest !== request) return;
      control.classList.remove("playing");
      playing = null;
    };
    window.MelodyAudio.play(notes, together, finish).catch(() => {
      if (audioRequest !== request) return;
      stopAudio();
      byId("status").textContent = "Не удалось воспроизвести звук. Нажми кнопку ещё раз.";
    });
  }

  function saveProgress() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      byId("status").textContent = "Результат учтён до закрытия приложения. Хранилище недоступно.";
    }
  }

  function make(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }

  function makePiano() {
    const piano = byId("piano");
    let whiteCount = 0;
    engine.noteNames.forEach((label, pitch) => {
      const natural = engine.whiteNotes.includes(pitch);
      const key = make("button", natural ? "white-key" : "black-key", "");
      key.type = "button";
      key.dataset.note = String(pitch);
      key.setAttribute("aria-label", pitch === 12 ? "До второй октавы" : label.replace("♯", " диез"));
      key.append(make("span", "key-label", engine.pitchLabel(pitch)));
      if (natural) whiteCount++;
      else key.style.left = (whiteCount * 100 / engine.whiteNotes.length) + "%";
      key.addEventListener("click", () => {
        if (melody.matches || melody.answer.length >= melody.target.length) return;
        melody.answer.push(pitch);
        sound([pitch], key);
        renderMelody();
      });
      piano.append(key);
    });
  }

  function makeChoices() {
    byId("interval-options").replaceChildren();
    for (const item of engine.answerOptions(intervalSettings.sizes)) {
      const btn = make("button", "option", "");
      btn.type = "button";
      btn.dataset.size = String(item.size);
      btn.append(make("span", "option-symbol", item.short), make("span", "option-name", item.name));
      btn.addEventListener("click", () => {
        if (interval.checked) return;
        interval.selected = item.size;
        renderInterval();
      });
      byId("interval-options").append(btn);
    }
  }

  function renderSettings() {
    byId("interval-preset").value = intervalSettings.preset;
    for (const box of byId("interval-filters").querySelectorAll("input")) {
      box.checked = intervalSettings.sizes.includes(Number(box.value));
      box.disabled = box.checked && intervalSettings.sizes.length === 1;
    }
    const count = intervalSettings.sizes.length;
    byId("interval-filter-count").textContent = count + " из " + engine.intervals.length;
  }

  function changeSettings(preset, sizes) {
    const previous = intervalSettings.sizes;
    intervalSettings = { preset, sizes };
    const changed = previous.length !== sizes.length || sizes.some((size, i) => size !== previous[i]);
    if (changed) {
      stopAudio();
      interval = engine.newInterval(interval, sizes);
      makeChoices();
      renderInterval();
    }
    renderSettings();
    try {
      localStorage.setItem(settingsKey, JSON.stringify(intervalSettings));
    } catch {
      byId("status").textContent = "Набор применён до закрытия приложения. Хранилище недоступно.";
    }
  }

  function makeSettings() {
    const filters = byId("interval-filters");
    for (const item of engine.intervals) {
      const label = make("label", "interval-filter", "");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = String(item.size);
      label.append(box, make("span", "", item.name));
      filters.append(label);
      const row = make("div", "", "");
      row.append(make("dt", "", item.short), make("dd", "", item.name + " · " + item.distance));
      byId("interval-glossary").append(row);
    }
    filters.addEventListener("change", () => {
      const sizes = Array.from(filters.querySelectorAll("input:checked"), box => Number(box.value));
      if (!sizes.length) { renderSettings(); return; }
      changeSettings("custom", sizes);
    });
    byId("interval-preset").addEventListener("change", event => {
      const preset = event.target.value;
      byId("interval-settings-details").open = preset === "custom";
      changeSettings(preset, preset === "custom" ? intervalSettings.sizes : engine.presets[preset]);
    });
    renderSettings();
  }

  function renderMelody() {
    const { target, answer, matches } = melody;
    const locked = Boolean(matches);
    const full = answer.length === target.length;
    const cells = target.map((_, index) => {
      const hasAnswer = index < answer.length;
      const symbol = hasAnswer ? engine.pitchLabel(answer[index]) : "·";
      const result = locked ? (matches[index] ? "✓ " : "× ") : "";
      const slot = make("span", "answer-slot", result + symbol);
      slot.classList.toggle("filled", hasAnswer);
      slot.classList.toggle("empty", !hasAnswer);
      if (locked) slot.classList.add(matches[index] ? "correct" : "wrong");
      slot.setAttribute("aria-label", "Нота " + (index + 1) + ", " + (hasAnswer ? symbol : "пусто") +
        (locked ? (matches[index] ? ", верно" : ", ошибка") : ""));
      return slot;
    });
    byId("answer-slots").replaceChildren(...cells);
    byId("answer-count").textContent = answer.length + " / " + target.length;
    for (const key of byId("piano").children) key.disabled = locked || full;
    byId("delete-note").disabled = byId("clear-answer").disabled = locked || !answer.length;
    byId("play-answer").disabled = !answer.length;
    byId("hint-note").disabled = locked;
    byId("hint-text").hidden = !melody.hinted;
    byId("hint-text").textContent = melody.hinted ? "Первая нота — " + engine.pitchLabel(target[0]) : "";
    byId("check-melody").disabled = !full || locked;
    byId("check-melody").hidden = locked;
    byId("next-melody").hidden = !locked;
    const feedback = byId("melody-result");
    feedback.hidden = !locked;
    if (!locked) { feedback.replaceChildren(); return; }
    const count = matches.filter(Boolean).length;
    feedback.classList.toggle("success", count === target.length);
    feedback.replaceChildren(make("strong", "result-title", "Верно " + count + " из " + matches.length));
    if (count < target.length) {
      const details = make("ul", "result-details", "");
      matches.forEach((correct, index) => {
        if (!correct) details.append(make("li", "", "Нота " + (index + 1) + " — сыграна " +
          engine.pitchLabel(answer[index]) + ", ожидалась " + engine.pitchLabel(target[index]) + "."));
      });
      feedback.append(details);
    }
  }

  function renderInterval() {
    const { kind, selected, checked } = interval;
    for (const button of byId("interval-options").children) {
      const size = Number(button.dataset.size);
      const chosen = selected === size;
      button.setAttribute("aria-pressed", String(chosen));
      button.classList.toggle("selected", chosen);
      button.classList.toggle("correct", checked && size === kind.size);
      button.classList.toggle("wrong", checked && chosen && size !== kind.size);
      button.disabled = checked;
    }
    byId("check-interval").disabled = selected === null || checked;
    byId("check-interval").hidden = checked;
    byId("next-interval").hidden = !checked;
    const feedback = byId("interval-result");
    feedback.hidden = !checked;
    if (!checked) { feedback.replaceChildren(); return; }
    const chosen = engine.intervals.find(item => item.size === selected);
    const correct = kind.size === selected;
    feedback.classList.toggle("success", correct);
    feedback.replaceChildren(make("strong", "result-title", correct ? "Верно!" : "Есть ошибка"),
      make("p", "", interval.notes.map(engine.pitchLabel).join("–") + " — " + kind.name.toLowerCase() + " (" + kind.distance + ")."));
    if (!correct) feedback.append(make("p", "", "Твой ответ — " + chosen.name.toLowerCase() + " (" + chosen.distance + ")."));
  }

  function percent(value, total) {
    return total ? Math.round(100 * value / total) + " %" : "—";
  }

  function renderStats() {
    const p = progress;
    const metrics = {
      "tonal-total": p.melodies, "tonal-perfect": p.perfect, "tonal-wrong": p.melodies - p.perfect,
      "tonal-accuracy": percent(p.correctNotes, p.totalNotes),
      "interval-total": p.intervals, "interval-correct": p.correctIntervals, "interval-wrong": p.intervals - p.correctIntervals,
      "interval-accuracy": percent(p.correctIntervals, p.intervals),
    };
    for (const [id, value] of Object.entries(metrics)) byId(id).textContent = value;
  }

  function show(name) {
    stopAudio();
    byId("status").textContent = "";
    const workout = name === "tonal" || name === "interval";
    if (workout) mode = name;
    screen = name;
    for (const page of ["tonal", "interval", "stats", "help"]) byId(page + "-screen").hidden = page !== name;
    byId("mode-tabs").hidden = !workout;
    for (const tab of ["tonal", "interval"]) {
      byId("tab-" + tab).classList.toggle("active", tab === mode);
      byId("tab-" + tab).setAttribute("aria-pressed", String(tab === mode));
    }
    if (name === "stats") renderStats();
    window.scrollTo(0, 0);
  }

  function back() {
    if (screen === mode) return false;
    const old = screen;
    show(mode);
    byId("open-" + old).focus();
    return true;
  }

  function resetMelody() {
    stopAudio();
    melody = engine.newMelody(Number(byId("level").value), melody.target);
    renderMelody();
  }

  makePiano();
  makeSettings();
  makeChoices();
  byId("level").addEventListener("change", resetMelody);
  onClick("play-melody", () => sound(melody.target, byId("play-melody")));
  onClick("reference-note", () => sound([0], byId("reference-note")));
  onClick("hint-note", () => {
    melody.hinted = true;
    sound([melody.target[0]], byId("hint-note"));
    renderMelody();
  });
  onClick("delete-note", () => { stopAudio(); melody.answer.pop(); renderMelody(); });
  onClick("clear-answer", () => { stopAudio(); melody.answer = []; renderMelody(); });
  onClick("play-answer", () => sound(melody.answer, byId("play-answer")));
  onClick("check-melody", () => {
    if (!engine.submitMelody(melody, progress)) return;
    stopAudio(); saveProgress(); renderMelody();
  });
  onClick("next-melody", resetMelody);
  onClick("play-interval", () => sound(interval.notes, byId("play-interval")));
  onClick("play-harmonic", () => sound(interval.notes, byId("play-harmonic"), true));
  onClick("check-interval", () => {
    if (!engine.submitInterval(interval, progress)) return;
    stopAudio(); saveProgress(); renderInterval();
  });
  onClick("next-interval", () => {
    stopAudio(); interval = engine.newInterval(interval, intervalSettings.sizes); renderInterval();
  });
  for (const tab of ["tonal", "interval"]) onClick("tab-" + tab, () => show(tab));
  for (const page of ["stats", "help"]) {
    onClick("open-" + page, () => { show(page); byId("close-" + page).focus(); });
    onClick("close-" + page, back);
  }
  window.addEventListener("keydown", event => { if (event.key === "Escape" && back()) event.preventDefault(); });
  window.addEventListener("pagehide", stopAudio);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopAudio(); });
  window.BezFalshi = { stopAudio, back };
  renderMelody();
  renderInterval();
  show(mode);
})();
