/** ChatGPT'den gelen sözün okunması: `node scripts/check-lyric-answer.ts` */
import assert from 'node:assert/strict';
import { isLyricAnswer, lineRanges, lyricPrompt, parseLyricAnswer } from '../src/pages/NartMusic/work/lyricAnswer.ts';
import { readStampedLyrics, splitLayeredLrc } from '../src/pages/NartMusic/work/lyricTime.ts';

import { conflictingTimes, containsLyricJson, detectScript } from '../src/pages/NartMusic/work/lyricInput.ts';

const timing = { title: 'Şarkı', note: '', segments: [{ line: 1, start: 5.7, end: 9.3, heard: 'Noberey' }] };
for (const text of [JSON.stringify(timing), JSON.stringify(timing, null, 2), '"segments": [', '{', JSON.stringify(timing.segments)]) {
  assert.ok(containsLyricJson(text));
}
assert.ok(!containsLyricJson('[Nakarat]\n[00:05.70] Noberey maxweri heyra\nWek’e soğakwari sa'));
assert.equal(detectScript('[00:05.70] Си гум'), 'orig');
assert.equal(detectScript('Wek’e soğakwari sa'), 'latn');
assert.ok(conflictingTimes([[5700, 9700], [5700, 9800]]));
assert.ok(conflictingTimes([[5700], [5700, 9700]]));
assert.ok(!conflictingTimes([[5700, 9700], [5700, 9700]]));

const wrap = (o: unknown) => `Buldum [1]:\n\`\`\`json\n${JSON.stringify(o, null, 1)}\n\`\`\`\nBitti.`;
const line = (start: number | null, latn: string, rest: object = {}) => ({ start, end: start == null ? null : start + 3, latn, orig: '', tr: '', from: 'web', ...rest });

const a = parseLyricAnswer(wrap({ sources: ['https://ornek.net/a', 'kitap', 'javascript:x'], lines: [
  line(12.5, 'Si  gum\nyilh', { orig: 'Си гум', tr: 'Kalbimde' }), line(5, 'Nadire', { from: 'heard' }), line(12.5, 'Warayda'), line(20, '', { orig: 'Дахэ', from: 'heard' }), line(30, ''),
] }), 60_000);
// Zaman sırası, aynı anın ayrılması, eksik yazıda yer tutucu; boş dize atılır; yalnız web adresi kaynak sayılır.
assert.equal(a.texts.latn, '[00:05.00] Nadire\n[00:12.50] Si gum yilh\n[00:12.60] Warayda\n[00:20.00] -');
assert.equal(a.texts.orig, '-\nСи гум\n-\nДахэ');
assert.equal(a.texts.tr, '-\nKalbimde\n-\n-');
assert.deepEqual([a.lines, a.heard, a.sources, a.timed], [4, [1, 4], ['https://ornek.net/a'], true]);
assert.equal(a.ends.get(12_500), 15_500);
assert.deepEqual(readStampedLyrics(a.texts.latn)!.map((l) => l.ms), [5000, 12_500, 12_600, 20_000]);
assert.equal(splitLayeredLrc(a.texts.latn), null);

// Latin hiç yoksa zaman Kiril kutusunda kalır.
assert.equal(parseLyricAnswer(wrap({ lines: [line(1, '', { orig: 'Дахэ' })] })).texts.orig, '[00:01.00] Дахэ');
// Bir zaman eksikse ya da süre aşılırsa söz alınır, zamanlar alınmaz; satırların sırası korunur.
const b = parseLyricAnswer(wrap({ lines: [line(9, 'bir'), line(null, 'iki'), line(3, 'üç')] }));
assert.deepEqual([b.texts.latn, b.timed, b.tooLong, b.ends.size], ['bir\niki\nüç', false, false, 0]);
const c = parseLyricAnswer(wrap({ lines: [line(9, 'bir'), line(90, 'iki')] }), 60_000);
assert.deepEqual([c.texts.latn, c.timed, c.tooLong], ['bir\niki', false, true]);

([['Sesi dinleyemiyorum.', /söz listesi yok/], ['{"lines":[{"start":1,', /söz listesi yok|eksik/], ['{"lines":[]}', /boş/], ['{"a":1}', /söz listesi yok/],
  ['{"segments":[{"line":1,"start":1}]}', /zamanlama yanıtı/], ['{"lines":[null]}', /boş/]] as const)
  .forEach(([t, e]) => assert.throws(() => parseLyricAnswer(t), e));

assert.ok(isLyricAnswer(wrap({ lines: [] })) && !isLyricAnswer('[00:01.00] söz {x}') && !isLyricAnswer('{"segments":[]}'));
assert.equal(lineRanges([1, 2, 3, 7, 9, 10]), '1-3, 7, 9-10');
const p = lyricPrompt({ title: 'Si Aminat', titleCyrl: null, performers: [], language: 'circassian' });
assert.ok(p.includes('Song: Si Aminat\nLanguage: circassian') && !/null\n|undefined/.test(p.split('1. Search')[0]));
console.log('Söz yanıtı kontrolleri geçti.');
