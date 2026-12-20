/**
 * Harf çevirisi ve söz denetimi kontrolü.
 *   node scripts/check-lyric-script.ts            kurallar ve denetimler
 *   node scripts/check-lyric-script.ts <bundle>   ayrıca kitapçık paketiyle doğruluk ölçümü (--fark: en sık farklar, --denetim: bulunan satırlar)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditLyrics, moveCyrillic, type AuditRow } from '../src/pages/NartMusic/work/lyricAudit.ts';
import { convertLine, fixPalochka, isWestern, type ScriptTarget } from '../src/pages/NartMusic/work/lyricScript.ts';

const bundle = process.argv[2];
if (bundle) {
  const data = JSON.parse(readFileSync(bundle, 'utf8')) as { songs: { versions: { lines: Record<string, string>[] }[] }[] };
  const split = (t: string) => t.toLocaleLowerCase('tr').replace(/[’‘`´]/g, "'").match(/[\p{L}\p{M}']+/gu) ?? [];
  const distance = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    [...a].forEach((x, i) => { const n = [i + 1]; [...b].forEach((y, j) => n.push(Math.min(row[j + 1] + 1, n[j] + 1, row[j] + (x === y ? 0 : 1)))); row = n; });
    return row[b.length];
  };
  (['latn', 'pron'] as ScriptTarget[]).forEach((target) => {
    let same = 0; let total = 0; let wrong = 0; let chars = 0;
    const diff = new Map<string, number>(); const seen = new Map<string, Map<string, number>>();
    data.songs.forEach((s) => s.versions.forEach((v) => v.lines.forEach((l) => {
      if (!l.orig || !l[target]) return;
      const orig = split(l.orig); const mine = split(convertLine(l.orig, target)); const book = split(l[target]);
      if (mine.length !== book.length || orig.length !== book.length) return;
      mine.forEach((m, i) => {
        total++; chars += book[i].length; wrong += distance(m, book[i]);
        const per = seen.get(orig[i]) ?? new Map<string, number>(); per.set(book[i], (per.get(book[i]) ?? 0) + 1); seen.set(orig[i], per);
        if (m === book[i]) same++; else { const k = `${orig[i]}  kitap ${book[i]}  kural ${m}`; diff.set(k, (diff.get(k) ?? 0) + 1); }
      });
    })));
    const ceiling = [...seen.values()].reduce((n, p) => n + Math.max(...p.values()), 0);
    const pct = (a: number, b: number) => `%${((100 * a) / b).toFixed(1)}`;
    console.log(`${target}: ${total} kelime, birebir aynı ${pct(same, total)} (kitabın kendi tutarlılığı ${pct(ceiling, total)}), harf hatası ${pct(wrong, chars)}`);
    if (process.argv.includes('--fark')) [...diff].sort((a, b) => b[1] - a[1]).slice(0, 45).forEach(([k, n]) => console.log(`  ${n}  ${k}`));
  });
}

// ── denetim ve kural kontrolleri ──
const line = (p: Partial<AuditRow>): AuditRow => ({ latn: '', orig: '', pron: '', tr: '', en: '', ...p });
const kinds = (rows: AuditRow[], compareScripts = true) => auditLyrics(rows, { compareScripts }).map((f) => `${f.row}:${f.kind}`);

const misplaced = Array.from({ length: 32 }, (_, i) => ({ ...line({ latn: 'Нарт ' + i, tr: 'Çeviri' }), id: i }));
assert.equal(kinds(misplaced).filter(k => k.endsWith(':alphabet')).length, 32);
assert.deepEqual(misplaced.map(moveCyrillic), misplaced.map(r => ({ ...r, latn: '', orig: r.latn })));
for (const unchanged of [line({ latn: 'Нарт', orig: 'Си' }), line({ latn: 'Си Nana' })]) {
  assert.equal(moveCyrillic(unchanged), unchanged);
}
assert.equal(convertLine('Надирэ дахэ', 'latn'), 'Nâdira dâxa');
assert.equal(convertLine('Си гум илъ, уей!', 'pron'), 'Si gum yilh, wey!');
assert.equal(convertLine('КъесхьэжьэнутИ', 'latn')[0], 'Q');
assert.equal(convertLine('-', 'latn'), '-');
assert.equal(convertLine('Надирэ (x2)', 'latn'), 'Nâdira (x2)');
assert.equal(fixPalochka('къеIисхынут ц1ыкIу'), 'къеӀисхынут цӀыкӀу');
assert.equal(fixPalochka('мафӏэ'), 'мафӀэ');
assert.equal(isWestern('Шъхьафитэу тышъхьэщыт, чъыгы жъгъэир'), true);
assert.equal(isWestern('Си гум илъ гушӀуагъори, нысэр къыщашэм'), false);

const song = ['Надирэ дахэти сыдихьэхащ', 'Ар и анэм къеӀисхынут', 'Нысэр къыщашэм сыдихьэхащ', 'Си гум илъ гушӀуагъори'];
const clean = song.map((orig) => line({ orig, latn: convertLine(orig, 'latn') }));
assert.deepEqual(kinds(clean), []);
// Latin bir satır yukarı kaymış
assert.ok(kinds(clean.map((r, i) => ({ ...r, latn: clean[i + 1]?.latn ?? '' }))).includes('1:shift'));
assert.ok(kinds(clean.map((r, i) => (i === 1 ? { ...r, latn: 'Bambaşka bir dize burada duruyor' } : r))).includes('1:mismatch'));
assert.ok(!kinds(clean.map((r, i) => (i === 1 ? { ...r, latn: 'Bambaşka bir dize burada duruyor' } : r)), false).includes('1:mismatch'));
// Kiril içinde Latin a ve I
const dirty = auditLyrics([line({ orig: 'Нaдирэ мафIэ' })], { compareScripts: true });
assert.equal(dirty[0].kind, 'alphabet');
assert.equal(dirty[0].fix, 'Надирэ мафӀэ');
assert.deepEqual(kinds([...clean, line({ orig: 'Надирэ дахэти сыдихьэхаш', latn: clean[0].latn })]), ['4:repeat']);
assert.deepEqual(kinds(clean.map((r, i) => ({ ...r, tr: i === 2 ? '' : `Çeviri ${'abcd'[i]}` }))), ['2:missing']);
assert.deepEqual(kinds([line({ latn: 'Si nâna dâxa', tr: 'Si nana daxa' })]), ['0:translation']);
assert.deepEqual(kinds([line({ orig: 'Se we wızerıslhağure' })]), ['0:alphabet']);
console.log('harf çevirisi ve söz denetimi: tamam');

if (bundle) {
  const data = JSON.parse(readFileSync(bundle, 'utf8')) as { songs: { titleCyrl: string; versions: { lines: Partial<AuditRow>[] }[] }[] };
  const counts: Record<string, number> = {}; let rows = 0; const samples: string[] = [];
  data.songs.forEach((s) => s.versions.forEach((v) => {
    const list = v.lines.map((l) => line(Object.fromEntries(Object.entries(l).filter(([k, t]) => t && k in line({})))));
    rows += list.length;
    auditLyrics(list, { compareScripts: true }).forEach((f) => {
      counts[f.kind] = (counts[f.kind] ?? 0) + 1;
      if (process.argv.includes('--denetim') && f.kind !== 'missing') samples.push(`${s.titleCyrl} ${f.row + 1} [${f.kind}] ${f.message}\n     ${list[f.row].orig} | ${list[f.row].latn}`);
    });
  }));
  console.log(`paket denetimi, ${rows} satır:`, counts);
  samples.forEach((t) => console.log(' ', t));
}
