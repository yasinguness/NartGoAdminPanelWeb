/**
 * NartMusic zamanlama mantığı kontrolü (panelde test koşucusu yok; Node tür ayıklamasıyla çalışır).
 *   node scripts/check-music-timing.ts
 * 1) Altın dosya: satır bulucu ve kelime dolgusu (uygulamadaki oynatıcı da aynı dosyadan geçmeli).
 * 2) Geri al / yinele, ok tuşu birleştirme, 500 adım sınırı, toplu kaydırma, işaretleme, doğrulama, kayıt biçimi.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  clearFrom, emptyMarks, findLine, historyOf, HISTORY_LIMIT, lineAtClick, markLineEnd, markLineStart, marksFrom, markWord, nudge, push, redo, shift,
  toSaveLines, undo, validate, wordFills, type FinderLine,
} from '../src/pages/NartMusic/timing/timingModel.ts';
import {
  buildTimes, lrcTime, needsTimingSync, parseTime, readStampedLyrics, splitLayeredLrc,
} from '../src/pages/NartMusic/work/lyricTime.ts';
import type { Timing } from '../src/services/musicService.ts';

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

check('R seçili satırı ve sonrasını sıfırlar, öncekine dokunmaz, tek adımda geri alınır', () => {
  let m = markLineStart(emptyMarks(lines), 0, 1000);
  m = markLineEnd(markWord(markLineStart(m, 1, 5000), 1, 0, 5000), 1, 7000);
  m = markLineStart(m, 2, 9000);
  const h = push(historyOf(m), clearFrom(m, 1));
  assert.deepEqual(h.present[0], m[0]);
  assert.deepEqual(h.present.slice(1), emptyMarks(lines).slice(1));
  assert.deepEqual(undo(h).present, m);
});

check('dalga formuna tıklama o andaki satırı seçer; zamansız satır seçiliyken seçim değişmez', () => {
  const m = markLineStart(markLineStart(emptyMarks(lines), 0, 1000), 1, 5000);
  assert.equal(lineAtClick(m, 0, 6000), 1);
  assert.equal(lineAtClick(m, 1, 1200), 0);
  assert.equal(lineAtClick(m, 1, 200), 1);
  assert.equal(lineAtClick(m, 2, 1200), 2);
});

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

// ── 3) söz editörü zaman yardımcıları (lyricTime) ──
check('lrcTime ve parseTime dönüşümü', () => {
  assert.equal(lrcTime(0), '[00:00.00]');
  assert.equal(lrcTime(75420), '[01:15.42]');
  assert.equal(lrcTime(75425), '[01:15.425]');
  assert.equal(parseTime('[01:15.42]'), 75420);
  assert.equal(parseTime('01:15,4'), 75400);
  assert.ok(Number.isNaN(parseTime('01:75.00')));
});

check('readStampedLyrics düz LRC başlıkları atlar, çoklu etiketi ayırır ve sıralar', () => {
  assert.equal(readStampedLyrics('Sadece düz satır\nİkinci satır'), null);
  const parsed = readStampedLyrics('[ti:Şarkı]\n[ar:Sanatçı]\n[00:20.00][00:05.50]Nakarat\n[00:12.00]İlk kıta');
  assert.deepEqual(parsed?.map(({ ms, text }) => ({ ms, text })), [
    { ms: 5500, text: 'Nakarat' },
    { ms: 12000, text: 'İlk kıta' },
    { ms: 20000, text: 'Nakarat' },
  ]);
  assert.throws(() => readStampedLyrics('[00:10.00]Bir\n[00:88]İki'), /2\. satır/);
  assert.throws(() => readStampedLyrics('[00:10.00]<00:09.50>Kelime'), /Kelime zamanlarını/);
});

check('splitLayeredLrc aynı zamanlı satırları Latin, Kiril ve Türkçe sütunlarına ayırır, hizayı korur', () => {
  assert.equal(splitLayeredLrc('Düz satır\nİkinci'), null);
  assert.equal(splitLayeredLrc('[00:01.00]Bir\n[00:02.00]İki'), null);
  const split = splitLayeredLrc([
    '[ti:Şarkı]', '[00:12.00]Duneyka', '[00:12.00]Дунейкӏэ', '[00:12.00]Dünyada',
    '[00:24.00][00:40.00]Wored', '[00:24.00][00:40.00]Уэрэд', '[00:40.00]Şarkı',
  ].join('\n'));
  assert.deepEqual(split, {
    latn: '[00:12.00] Duneyka\n[00:24.00] Wored\n[00:40.00] Wored', orig: 'Дунейкӏэ\nУэрэд\nУэрэд',
    tr: 'Dünyada\n-\nŞarkı', en: '', skipped: 0,
  });
});

const sampleTiming: Timing = {
  recordingId: 'rec-1',
  lyricVersionId: 'ver-1',
  durationMs: 30000,
  sync: 'word',
  status: 'previewed',
  lockVersion: 2,
  baseScript: 'latn',
  warnings: [],
  lines: [
    {
      lineId: 'l1', seq: 0, section: 'verse', text: 'Bir iki', latn: 'Bir iki', orig: 'Бир ики',
      words: ['Bir', 'iki'], pronWords: [], startMs: 1000, endMs: 4000,
      wordTimes: [{ i: 0, s: 1000, e: 2500 }, { i: 1, s: 2500, e: 4000 }],
    },
    {
      lineId: 'l2', seq: 1, section: 'chorus', text: 'Üç dört', latn: 'Üç dört', orig: 'Уч дёрт',
      words: ['Üç', 'dört'], pronWords: [], startMs: 5000, endMs: 9000,
      wordTimes: [{ i: 0, s: 5000, e: 7000 }, { i: 1, s: 7000, e: 9000 }],
    },
  ],
};

check('kelime zamanlı LRC: etiketler metne girmez, zamanlar kayda geçer', () => {
  const timed = readStampedLyrics('[offset:+100]\n[lang:tr]\n[00:01:00]<00:01,10>Bir <00:02.30>iki<00:03.20>\n[00:04]Üç dört\n[00:07]')!;
  assert.deepEqual(timed.map(l => l.text), ['Bir iki', 'Üç dört']);
  const rows = timed.map((l, i) => ({ key: String(i), orig: '', latn: l.text }));
  assert.deepEqual(buildTimes(sampleTiming, rows, { 0: '[00:01.10]', 1: '[00:04.10]' }, { 0: timed[0], 1: timed[1] }), [
    { row: 0, startMs: 1100, endMs: 3300, words: [{ i: 0, s: 1200, e: 2400 }, { i: 1, s: 2400, e: 3300 }] },
    { row: 1, startMs: 4100, endMs: 7100, words: [] },
  ]);
});

check('buildTimes kelime zamanlarını metin aynıysa kaydırır, değiştiyse sıfırlar', () => {
  const rows = [
    { key: 'l1', id: 'l1', latn: 'Bir iki', orig: 'Бир ики' },
    { key: 'l2', id: 'l2', latn: 'Üç dört beş', orig: 'Уч дёрт беш' },
  ];
  const saved = buildTimes(sampleTiming, rows, { l1: '[00:02.00]' });
  assert.equal(saved.length, 2);
  assert.deepEqual(saved[0], {
    row: 0, startMs: 2000, endMs: 5000,
    words: [{ i: 0, s: 2000, e: 3500 }, { i: 1, s: 3500, e: 5000 }],
  });
  // l2 metni değiştiği için eski kelime zamanları düşer, satır zamanı korunur
  assert.deepEqual(saved[1], { row: 1, startMs: 5000, endMs: 9000, words: [] });
});

check('buildTimes sıralama hatasını yakalar ve needsTimingSync sıra/metin değişimini algılar', () => {
  const unchanged = [
    { key: 'l1', id: 'l1', latn: 'Bir iki', orig: 'Бир ики' },
    { key: 'l2', id: 'l2', latn: 'Üç dört', orig: 'Уч дёрт' },
  ];
  assert.equal(needsTimingSync(sampleTiming, unchanged, {}), false);
  const reordered = [unchanged[1], unchanged[0]];
  assert.equal(needsTimingSync(sampleTiming, reordered, {}), true);
  assert.throws(() => buildTimes(sampleTiming, reordered, {}), /önce başlıyor/);
  const editedWords = [unchanged[0], { ...unchanged[1], latn: 'Yeni söz' }];
  assert.equal(needsTimingSync(sampleTiming, editedWords, {}), true);
});

console.log(`NartMusic zamanlama: ${passed} kontrol geçti`);
