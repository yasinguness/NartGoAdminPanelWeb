/**
 * Yapay zekâ ile zamanlama mantığı kontrolü.
 *   node scripts/check-auto-timing.ts [sarki.json yanit.json]
 * İki dosya verilirse (canlı söz yanıtı + model yanıtı) yerleştirme yazdırılır ve elle zamanla karşılaştırılır.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyFinal, chatPrompt, compareWith, finalRows, heardLines, heardTimes, parseAnswer, placeSegments, scriptOf, wrongLyrics, type AutoRow, type AutoSegment, type Confidence,
} from '../src/pages/NartMusic/timing/autoTiming.ts';
import { carryWords, differingWords, editLines, findDiffs } from '../src/pages/NartMusic/timing/lyricDiff.ts';
import { emptyMarks, validate } from '../src/pages/NartMusic/timing/timingModel.ts';

const [A, B, N1, N2, C] = ['Si gum yilh guşuağori', 'Nadire daheti sıdihahaş', 'Warayda rayda woridada', 'Daxe psori yaxe wo', 'Ar yi anem geishinut'];
const song = (texts: string[], prior?: (number | null)[]): AutoRow[] => texts.map((t, i) => ({ text: t, latn: t, prior: prior?.[i] == null ? null : prior[i]! * 1000 }));
const seg = (line: number, start: number, confidence: Confidence = 'high', heard = ''): AutoSegment => ({ line, start, end: start + 4, confidence, heard });
const view = (rows: AutoRow[], segs: AutoSegment[]) => placeSegments(rows, segs, 300_000).rows.map((r) => [r.row, r.start == null ? null : r.start / 1000, r.how]);

// Duyulmayan satır eski zamanı yoksa boş kalır, tahmin edilmez.
assert.deepEqual(view(song([A, B, C]), [seg(1, 10), seg(3, 30)]), [[0, 10, 'heard'], [1, null, 'empty'], [2, 30, 'heard']]);
// Eski zaman 12 sn erkense duyulanlar yerine oturur, duyulmayan komşularına göre uyarlanır.
assert.deepEqual(view(song([A, B, C], [5, 12, 20]), [seg(1, 17), seg(3, 32)]), [[0, 17, 'heard'], [1, 24, 'shifted'], [2, 32, 'heard']]);
// Sırası bozuk eski zaman araya sığmaz: boş.
assert.deepEqual(view(song([A, B, C], [5, 50, 20]), [seg(1, 17), seg(3, 32)])[1], [1, null, 'empty']);
// Bir kez yazılı nakarat yeniden söylenmiş: tekrar satırı.
assert.deepEqual(view(song([A, N1, N2, B]), [seg(1, 10), seg(2, 15), seg(3, 20), seg(4, 30), seg(2, 40), seg(3, 45)]).slice(-2), [[1, 40, 'repeat'], [2, 45, 'repeat']]);
// İki kez yazılı nakaratta model hep ilkini söylese de ikinci yerine oturur.
assert.deepEqual(view(song([A, N1, B, N1]), [seg(1, 10), seg(2, 15), seg(3, 20), seg(2, 25)]).map((r) => r[0]), [0, 1, 2, 3]);
// Zayıf eşleşme satır açmaz; sözde olmayan ses ayrı bildirilir; kayıt dışı zaman atılır.
const weak = placeSegments(song([A, B]), [seg(1, 10), seg(2, 20), seg(1, 50, 'low'), seg(0, 70), seg(1, 400)], 300_000);
assert.deepEqual([weak.rows.length, weak.loose.map((l) => l.start), weak.dropped], [2, [50_000, 70_000], 1]);
// Duyulan metin başka satıra açıkça daha yakınsa o satır sayılır.
assert.equal(placeSegments(song([A, B]), [seg(1, 10, 'high', 'nadire daxeti sidihahash')]).rows.find((r) => r.row === 1)!.how, 'heard');

// Yazılı söz başka şarkının: duyulanlar hiçbir satıra uymaz, sırayla yeni söz olur.
const other = [seg(0, 24, 'high', 'Uegur sinan'), seg(0, 30, 'high', 'Se si murad'), seg(0, 12, 'high', 'Uegur sinan'), seg(0, 60, 'high', 'Ue uneblheghube'), seg(0, 400, 'high', 'x'), seg(0, 70)];
assert.equal(wrongLyrics(placeSegments(song([A, B]), other, 300_000)), true);
assert.equal(wrongLyrics(placeSegments(song([A, B]), [seg(1, 10), seg(2, 20), seg(0, 70)], 300_000)), false);
const told = heardLines(song([A, B]), other, 300_000);
assert.deepEqual(told.map((l) => [l.start, l.heard]), [[12_000, 'Uegur sinan'], [24_000, 'Uegur sinan'], [30_000, 'Se si murad'], [60_000, 'Ue uneblheghube']]);
assert.deepEqual(heardTimes(told).map((r) => [r.row, r.start, r.end]), [[0, 12_000, 16_000], [1, 24_000, 28_000], [2, 30_000, 34_000], [3, 60_000, 64_000]]);
assert.deepEqual([scriptOf(['a', 'b']), scriptOf(['Си нан']), scriptOf(['a', 'Си'])], ['latn', 'cyrl', null]);

// Yanıt: açıklama ve kod bloğu içinden okunur; bozuk, boş ve başka söze ait yanıt anlaşılır hata verir.
assert.equal(parseAnswer('İşte:\n```json\n{"segments":[{"line":2,"start":1.5,"end":3,"confidence":"high","heard":"x"}]}\n```\nBitti.', 3)[0].line, 2);
assert.equal(parseAnswer('[{"line":1,"start":1}]', 3)[0].confidence, 'medium');
([['Sesi dinleyemiyorum.', /zaman listesi yok/], ['{"segments":[{"line":1,', /eksik ya da bozuk|zaman listesi/], ['{"segments":[]}', /boş/],
  ['{"segments":[{"line":9,"start":1}]}', /9\. satır/], ['{"segments":[{"line":1}]}', /1\. kaydı/], ['{"segments":[null]}', /1\. kaydı/]] as const)
  .forEach(([t, e]) => assert.throws(() => parseAnswer(t, 3), e));

// Kayda gidecek hâl: seçilmeyen tekrar düşer, ara müzikten önce bitiş yazılır, aynı ana düşen satırlar ayrılır, kurallar geçer.
const p = placeSegments(song([A, N1, B]), [seg(1, 10), seg(2, 14), seg(2, 60), seg(3, 60.9)], 300_000).rows;
const all = finalRows(p);
assert.deepEqual(all.map((r) => [r.row, r.repeat, r.start, r.end]), [[0, false, 10_000, null], [1, false, 14_000, 18_000], [2, false, 60_900, 64_900]]);
const q = placeSegments(song([A, N1, B]), [seg(1, 10), seg(2, 14), seg(3, 30), seg(2, 60)], 300_000).rows;
assert.equal(finalRows(q).length, 4);
assert.equal(finalRows(q, () => false).length, 3);
assert.deepEqual(finalRows(placeSegments(song([A, B]), [seg(1, 10), seg(2, 10)]).rows).map((r) => r.start), [10_000, 10_100]);
const ids = ['a', 'b', 'b2', 'c'];
const order = finalRows(q);
const marks = applyFinal(emptyMarks(ids.map((lineId) => ({ lineId, wordCount: 2 }))), ids, order);
assert.deepEqual(marks.map((m) => m.start), order.map((r) => r.start));
assert.equal(validate(marks, 300_000).filter((i) => i.level === 'error').length, 0);
assert.match(chatPrompt([{ text: 'x', latn: 'Si gum', orig: 'Си гум', prior: null }]), /\n1\. Si gum \/ Си гум\n/);

// Söz farkları: yazım tarzı farkı (q/k, ş/sh, a/e, kelime arası, uzatma) fark sayılmaz; değişen ve eklenen ses sayılır.
const line = (latn: string, orig?: string, pron?: string): AutoRow => ({ text: latn, latn, orig, pron, prior: null });
assert.deepEqual(differingWords(line('Mâğıri mâğıri mâğır,'), 'Mağri mağrimaağır'), []);
assert.deepEqual(differingWords(line('Si qaşan dâxari wey'), 'Si kashen daheri weey'), []);
assert.deepEqual(differingWords(line('Nısâşa yi ğuagu'), 'Nısaşer yi ğuagu'), [0]);
assert.deepEqual(differingWords(line('Jhu maqri wâfam'), 'Ju lemine wafem'), [1]);
assert.deepEqual(differingWords(line('Jhu maqri wâfam'), ''), []);
const sung = [line('Nısâşa yi ğuagu', 'Нысашэ и гъуэгу', 'Nısaşer yi ğuagu'), line('Daxe psori'), line('Nısâşa yi ğuagu', 'Нысашэ и гъуэгу', 'Nısaşer yi ğuagu')];
const found = findDiffs(sung, placeSegments(sung, [seg(1, 10, 'high', 'Nısaşer yi ğuagu'), seg(2, 15, 'high', 'Dahe psori'), seg(3, 20, 'high', 'Nısaşer yi ğuagu')]).rows);
assert.deepEqual(found.map((d) => [d.rows, d.words, d.pronAgrees, d.heard.length]), [[[0, 2], [0], true, 2]]);
// Kiril'de değişen kelime öbür yazıya taşınır, elle yazılmış kelimeler korunur.
assert.equal(carryWords('Нысашэ гъуэгу теуващ', 'Нысашэр гъуэгу теуващ', 'Nısâşa ğuagu tewıvaşh', 'latn'), 'Nısâşar ğuagu tewıvaşh');
const edit = { rows: [0], target: 'own' as const, latn: 'x', orig: null, pron: null };
assert.deepEqual([editLines([{ id: 'a', latn: 'y', tr: 'ç' }], [edit], 'own'), editLines([{ id: 'a', latn: 'y' }], [edit], 'base')],
  [[{ id: 'a', latn: 'x', tr: 'ç', orig: null, pron: null }], [{ id: 'a', latn: 'y' }]]);

console.log('otomatik zamanlama: tamam');

const [songFile, answerFile] = process.argv.slice(2);
if (songFile && answerFile) {
  const lines = (JSON.parse(readFileSync(songFile, 'utf8')) as { durationMs: number; lines: { latn?: string; orig?: string; startMs?: number }[] });
  const raw = JSON.parse(readFileSync(answerFile, 'utf8')) as unknown;
  const answer = JSON.stringify(Array.isArray(raw) && raw[0]?.segments ? raw[0] : raw);
  const rows: AutoRow[] = lines.lines.map((l) => ({ text: l.latn ?? l.orig ?? '', latn: l.latn, orig: l.orig, prior: null }));
  const r = placeSegments(rows, parseAnswer(answer, rows.length), lines.durationMs);
  const truth = lines.lines.map((l, i) => ({ lineId: String(i), start: l.startMs ?? null, end: null, words: [] }));
  r.rows.forEach((x) => console.log(x.start == null ? '      -' : (x.start / 1000).toFixed(1).padStart(7), x.how.padEnd(8), x.row + 1, rows[x.row].text));
  findDiffs(rows, r.rows).forEach((d) => console.log('fark', d.rows.map((i) => i + 1).join(','), '|', rows[d.rows[0]].text, '|', d.heard[0].heard));
  console.log(compareWith(truth, r.rows), `eşleşmeyen ${r.loose.length}`);
}
