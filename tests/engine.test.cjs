"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
require("../app/src/main/assets/engine.js");
const engine = globalThis.MelodyEngine;

test("До–Ми–Ре: проверка учитывает высоту и позицию каждой ноты", () => {
  const target = [0, 4, 2];
  assert.deepEqual(engine.compareNotes(target, [0, 4, 2]), [true, true, true]);
  assert.deepEqual(engine.compareNotes(target, [0, 5, 2]), [true, false, true]);
  assert.deepEqual(engine.compareNotes(target, [2, 4, 0]), [false, true, false]);
  assert.deepEqual(engine.compareNotes(target, [12, 4, 2]), [false, true, true]);
});

test("Неполный ответ можно продолжить, а завершённый засчитывается один раз", () => {
  const progress = engine.emptyProgress();
  const task = { target: [0, 4, 2], answer: [], matches: null };
  for (const partial of [[], [0], [0, 5]]) {
    task.answer = partial;
    assert.equal(engine.submitMelody(task, progress), false);
    assert.deepEqual(progress, engine.emptyProgress());
  }
  task.answer.push(2);
  assert.equal(engine.submitMelody(task, progress), true);
  assert.equal(engine.submitMelody(task, progress), false);
  assert.deepEqual(progress, { melodies: 1, perfect: 0, correctNotes: 2, totalNotes: 3, intervals: 0, correctIntervals: 0 });
});

test("Мелодии трёх уровней помещаются на клавиатуре, следующее задание меняется", t => {
  t.mock.method(Math, "random", () => 0.999);
  for (const length of [3, 5, 7]) {
    const first = engine.newMelody(length);
    const next = engine.newMelody(length, first.target);
    for (const task of [first, next]) {
      assert.equal(task.target.length, length);
      assert.ok(task.target.every(pitch => Number.isInteger(pitch) && pitch >= 0 && pitch <= 12));
    }
    assert.notDeepEqual(next.target, first.target);
  }
});

test("Обе терции и квинта доступны от разных нот внутри октавы", t => {
  const values = [];
  t.mock.method(Math, "random", () => values.shift());
  const sizes = new Set();
  for (const kind of [0, 0.5, 0.99]) {
    const roots = new Set();
    for (const start of [0, 0.35, 0.6, 0.99]) {
      values.push(kind, start);
      const { kind: interval, notes: [low, high] } = engine.newInterval();
      assert.ok(Number.isInteger(low) && Number.isInteger(high) && low >= 0 && high <= 12);
      assert.equal(high - low, interval.size);
      roots.add(low);
      sizes.add(interval.size);
    }
    assert.ok(roots.size >= 2);
  }
  assert.deepEqual([...sizes].sort(), [3, 4, 7]);
});

test("Сданные мелодии и интервалы восстанавливаются отдельными счётчиками", () => {
  const progress = engine.emptyProgress();
  engine.submitMelody({ target: [0, 4, 2], answer: [0, 4, 2], matches: null }, progress);
  const pair = { kind: { size: 4 }, notes: [0, 4], selected: null, checked: false };
  assert.equal(engine.submitInterval(pair, progress), false);
  pair.selected = 3;
  assert.equal(engine.submitInterval(pair, progress), true);
  assert.equal(engine.submitInterval(pair, progress), false);
  assert.equal(engine.submitInterval({ ...pair, notes: [5, 9], selected: 4, checked: false }, progress), true);
  const loaded = engine.readProgress(JSON.stringify(progress));
  assert.deepEqual(loaded, { melodies: 1, perfect: 1, correctNotes: 3, totalNotes: 3, intervals: 2, correctIntervals: 1 });
});

test("При отсутствии или повреждении сохранённых данных доступна новая тренировка", () => {
  for (const raw of [null, "{", "{}", JSON.stringify({ ...engine.emptyProgress(), correctIntervals: 1 })]) {
    assert.deepEqual(engine.readProgress(raw), engine.emptyProgress());
  }
});

test("Для каждого из 13 интервалов звучит заданное расстояние от разных корней", t => {
  const names = ["Чистая прима", "Малая секунда", "Большая секунда", "Малая терция", "Большая терция",
    "Чистая кварта", "Тритон", "Чистая квинта", "Малая секста", "Большая секста", "Малая септима",
    "Большая септима", "Чистая октава"];
  t.mock.method(Math, "random", () => 0.999);
  for (const [size, name] of names.entries()) {
    const first = engine.newInterval(null, [size]);
    const next = engine.newInterval(first, [size]);
    assert.notEqual(first.notes[0], next.notes[0]);
    for (const task of [first, next]) {
      assert.equal(task.kind.name, name);
      assert.equal(task.notes[1] - task.notes[0], size);
      for (const pitch of task.notes) {
        assert.ok(Number.isInteger(pitch) && pitch >= 0 && pitch < 24);
        const label = engine.pitchLabel(pitch);
        assert.ok(label && !label.includes("undefined"));
      }
      if (size === 0) assert.equal(engine.pitchLabel(task.notes[0]), engine.pitchLabel(task.notes[1]));
      if (size === 12) assert.equal(engine.pitchLabel(task.notes[1]), engine.pitchLabel(task.notes[0]) + "↑");
    }
  }
});

test("Тритон распознаётся от До, Фа и Си и оценивается как шесть полутонов", t => {
  let sample = 0;
  t.mock.method(Math, "random", () => sample);
  const first = engine.newInterval(null, [6]);
  sample = 0.5;
  const second = engine.newInterval(null, [6]);
  sample = 0.999;
  const third = engine.newInterval(null, [6]);
  const labels = [first, second, third].map(task => task.notes.map(engine.pitchLabel).join("–"));
  assert.deepEqual(labels, ["До–Фа♯", "Фа–Си", "Си–Фа↑"]);
  const progress = engine.emptyProgress();
  first.selected = 5;
  second.selected = 6;
  assert.equal(engine.submitInterval(first, progress), true);
  assert.equal(engine.submitInterval(second, progress), true);
  assert.equal(engine.submitInterval(second, progress), false);
  assert.equal(progress.correctIntervals, 1);
  assert.equal(progress.intervals, 2);
});

test("Фильтр одного или двух интервалов допускает ошибку, все цели доступны в ответах", () => {
  for (const sizes of [[0], [6], [12], [3, 4], [2, 7, 11], engine.presets.full]) {
    const options = engine.answerOptions(sizes).map(item => item.size);
    assert.equal(new Set(options).size, Math.max(3, sizes.length));
    assert.ok(sizes.every(target => options.includes(target)));
    for (let i = 0; i < 32; i++) assert.ok(sizes.includes(engine.newInterval(null, sizes).kind.size));
  }
});

test("Готовые уровни и ручной выбор восстанавливаются, пустой набор заменяется начальным", () => {
  for (const [preset, sizes] of Object.entries(engine.presets)) {
    assert.deepEqual(engine.readSettings(JSON.stringify({ preset })), { preset, sizes });
  }
  assert.deepEqual(engine.readSettings('{"preset":"custom","sizes":[6,1,6,25,-1]}'),
    { preset: "custom", sizes: [1, 6] });
  for (const raw of [null, "{", '{"preset":"custom","sizes":[]}', '{"preset":"custom","sizes":[false]}']) {
    assert.deepEqual(engine.readSettings(raw), { preset: "basic", sizes: [3, 4, 7] });
  }
});
