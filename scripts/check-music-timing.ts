/**
 * NartMusic zamanlama mantığı kontrolü (panelde test koşucusu yok; Node tür ayıklamasıyla çalışır).
 *   node scripts/check-music-timing.ts
 * 1) Altın dosya: satır bulucu ve kelime dolgusu (uygulamadaki oynatıcı da aynı dosyadan geçmeli).
 * 2) Geri al / yinele, ok tuşu birleştirme, 500 adım sınırı, toplu kaydırma, işaretleme, doğrulama, kayıt biçimi.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  emptyMarks, findLine, historyOf, HISTORY_LIMIT, markLineEnd, markLineStart, marksFrom, markWord, nudge, push, redo, shift,
  toSaveLines, undo, validate, wordFills, type FinderLine,
} from '../src/pages/NartMusic/timing/timingModel.ts';

let passed = 0;
const check = (name: string, fn: () => void) => {
  try { fn(); passed++; } catch (e) { console.error(`HATA: ${name}`); throw e; }
};

// ── 1) altın dosya ──
const golden = JSON.parse(readFileSync(new URL('../src/pages/NartMusic/timing/golden/lyrics-finder.golden.json', import.meta.url), 'utf8')) as {
  lines: FinderLine[]; cases: { t: number; line: number; active: boolean; nextInMs: number | null; fills: number[] }[];
};
golden.cases.forEach((c) => check(`altın t=${c.t}`, () => {
  const f = findLine(golden.lines, c.t);
  assert.equal(f.line, c.line, `satır t=${c.t}`);
  assert.equal(f.active, c.active, `etkin t=${c.t}`);
  assert.equal(f.nextInMs, c.nextInMs, `sonraki t=${c.t}`);
  const fills = f.line >= 0 ? wordFills(golden.lines[f.line], c.t) : [];
  assert.equal(fills.length, c.fills.length, `dolgu sayısı t=${c.t}`);
  fills.forEach((v, k) => assert.ok(Math.abs(v - c.fills[k]) < 0.01, `dolgu t=${c.t} k=${k}: ${v} != ${c.fills[k]}`));
}));

// ── 2) düzenleme ──
const lines = [{ lineId: 'a', wordCount: 2 }, { lineId: 'b', wordCount: 3 }, { lineId: 'c', wordCount: 1 }];

check('Enter akışı önceki satırın bitişini açık bırakır', () => {
  let m = emptyMarks(lines);
  m = markLineStart(m, 0, 1000);
  m = markLineEnd(m, 0, 5000);
  m = markLineStart(m, 1, 3000); // önceki bitiş (5000) bu başlangıçtan sonra → boşalır
  assert.equal(m[0].end, null);
  const save = toSaveLines(m, 20000);
  assert.deepEqual(save.map((l) => [l.startMs, l.endMs]), [[1000, 3000], [3000, 7000]]);
});

check('son satır kayıt süresinde kesilir', () => {
  let m = emptyMarks(lines);
  m = markLineStart(m, 2, 9000);
  assert.equal(toSaveLines(m, 10000)[0].endMs, 10000);
});

check('kelime zamanı yalnız bütün kelimeler işaretliyse gider', () => {
  let m = emptyMarks(lines);
  m = markLineStart(m, 0, 1000);
  m = markLineStart(m, 1, 3000);
  m = markWord(m, 0, 0, 1000);
  assert.deepEqual(toSaveLines(m, 20000)[0].words, []);
  assert.ok(validate(m, 20000).some((i) => i.rule === 'word_partial'));
  m = markWord(m, 0, 1, 2000);
  assert.deepEqual(toSaveLines(m, 20000)[0].words, [{ i: 0, s: 1000, e: 2000 }, { i: 1, s: 2000, e: 3000 }]);
});

check('sunucudan gelen zaman geri aynı biçimde gider', () => {
  const server = [
    { lineId: 'a', wordCount: 2, startMs: 1000, endMs: 3000, wordTimes: [{ i: 0, s: 1000, e: 1800 }, { i: 1, s: 2000, e: 3000 }] },
    { lineId: 'b', wordCount: 3, startMs: 3500, endMs: 6000, wordTimes: [] },
    { lineId: 'c', wordCount: 1, startMs: null, endMs: null, wordTimes: null },
  ];
  const m = marksFrom(server);
  assert.equal(m[0].words[0].e, 1800); // kelime arası boşluk korunur
  assert.equal(m[0].words[1].e, null); // satır sonuyla aynı → türetilir
  assert.deepEqual(toSaveLines(m, 10000), [
    { lineId: 'a', startMs: 1000, endMs: 3000, words: [{ i: 0, s: 1000, e: 1800 }, { i: 1, s: 2000, e: 3000 }] },
    { lineId: 'b', startMs: 3500, endMs: 6000, words: [] },
  ]);
});

check('geri al / yinele', () => {
  let h = historyOf(emptyMarks(lines));
  h = push(h, markLineStart(h.present, 0, 1000));
  h = push(h, markLineStart(h.present, 1, 3000));
  assert.equal(h.past.length, 2);
  h = undo(h);
  assert.equal(h.present[1].start, null);
  h = redo(h);
  assert.equal(h.present[1].start, 3000);
  h = undo(h);
  h = push(h, markLineStart(h.present, 2, 5000));
  assert.equal(h.future.length, 0, 'yeni adım yineleme yığınını boşaltır');
});

check('art arda ok kaydırmaları tek adım', () => {
  let h = historyOf(markLineStart(emptyMarks(lines), 0, 1000));
  const target = { line: 0, word: null, edge: 'start' as const };
  let now = 10_000;
  for (let k = 0; k < 5; k++) { now += 200; h = push(h, nudge(h.present, target, 100), 'nudge:0:start', now); }
  assert.equal(h.present[0].start, 1500);
  assert.equal(h.past.length, 1);
  h = undo(h);
  assert.equal(h.present[0].start, 1000);
  // süre geçince yeni adım
  h = historyOf(markLineStart(emptyMarks(lines), 0, 1000));
  h = push(h, nudge(h.present, target, 100), 'nudge:0:start', 1000);
  h = push(h, nudge(h.present, target, 100), 'nudge:0:start', 5000);
  assert.equal(h.past.length, 2);
});

check('geçmiş 500 adımla sınırlı', () => {
  let h = historyOf(emptyMarks(lines));
  for (let k = 1; k <= HISTORY_LIMIT + 20; k++) h = push(h, markLineStart(h.present, 0, k));
  assert.equal(h.past.length, HISTORY_LIMIT);
});

check('toplu kaydırma tek komut, sıfırın altına inmez', () => {
  let m = emptyMarks(lines);
  m = markLineStart(m, 0, 300);
  m = markWord(m, 0, 0, 300);
  m = markWord(m, 0, 1, 900);
  m = markLineStart(m, 1, 2000);
  const all = shift(m, -500);
  assert.deepEqual([all[0].start, all[0].words[0].s, all[0].words[1].s, all[1].start], [0, 0, 400, 1500]);
  const one = shift(m, 250, [1]);
  assert.deepEqual([one[0].start, one[1].start], [300, 2250]);
  let h = historyOf(m);
  h = push(h, all);
  assert.equal(undo(h).present, m);
});

check('doğrulama: sıra ve kelime dışı', () => {
  let m = emptyMarks(lines);
  m = markLineStart(m, 0, 5000);
  m = markLineStart(m, 1, 2000);
  assert.ok(validate(m, 20000).some((i) => i.rule === 'order' && i.level === 'error'));
  let w = emptyMarks(lines);
  w = markLineStart(w, 0, 1000);
  w = markLineEnd(w, 0, 3000);
  w = markWord(w, 0, 0, 1000);
  w = markWord(w, 0, 1, 3500);
  assert.ok(validate(w, 20000).some((i) => i.rule === 'word_duration' || i.rule === 'word_outside'));
});

console.log(`NartMusic zamanlama: ${passed} kontrol geçti`);
