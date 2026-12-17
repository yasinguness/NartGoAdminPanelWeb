import { useState } from 'react';
import { Box, Button, Chip, Stack, TextField, Tooltip, Typography } from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrow';
import { fmtMs } from '../../../services/musicService';
import type { AutoRow } from './autoTiming';
import { carryWords, type LyricDiff, type LyricEdit } from './lyricDiff';

export type Decisions = Record<string, Omit<LyricEdit, 'rows'>>;
type Texts = { latn: string; orig: string; pron: string };

interface Props {
  rows: readonly AutoRow[]; diffs: readonly LyricDiff[];
  decisions: Decisions; onDecide: (next: Decisions) => void;
  /** "Böyle Kalsın" denmiş dizeler; bu tarayıcıda saklanır. */
  kept: readonly string[]; onKeep: (next: string[]) => void;
  otherRecordings: number; onListen: (ms: number) => void;
}

const textsOf = (r: AutoRow): Texts => ({ latn: r.latn ?? '', orig: r.orig ?? '', pron: r.pron ?? '' });

/** Söz Farkları: yazılı söz ile duyulanı yan yana gösterir. Karar editörün; burada hiçbir şey kaydedilmez. */
export default function LyricDiffPanel({ rows, diffs, decisions, onDecide, kept, onKeep, otherRecordings, onListen }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [showKept, setShowKept] = useState(false);
  const hidden = diffs.filter((d) => kept.includes(d.key)).length;
  const shown = diffs.filter((d) => showKept || !kept.includes(d.key));

  return (
    <Box>
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2} sx={{ mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          {shown.length ? 'İşaretli kelimeler yazılandan farklı duyuldu. Model yanlış da duyabilir; dinleyip karar verin. Küçük ünlü farkları listelenmez.'
            : hidden ? 'Bakılmayı bekleyen fark yok.' : 'Yazılı sözden belirgin biçimde farklı duyulan dize yok.'}
        </Typography>
        {hidden ? <Button size="small" sx={{ flexShrink: 0 }} onClick={() => setShowKept((v) => !v)}>{showKept ? 'Bırakılanları Gizle' : `Bırakılanları Göster (${hidden})`}</Button> : null}
      </Stack>
      <Stack spacing={1}>
        {shown.map((d) => {
          const row = rows[d.rows[0]];
          const decision = decisions[d.key];
          const isKept = kept.includes(d.key);
          const decide = (next: Decisions[string] | null) => {
            const rest = { ...decisions };
            if (next) rest[d.key] = next; else delete rest[d.key];
            onDecide(rest);
            setEditing(null);
          };
          return (
            <Box key={d.key} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, opacity: isKept ? 0.6 : 1 }}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                <Typography variant="caption" color="text.secondary">
                  {d.rows.map((r) => r + 1).join(', ')}. satır{d.rows.length > 1 ? 'lar' : ''}
                </Typography>
                {d.pronAgrees ? (
                  <Tooltip title="Kayıtlı okunuş satırı da duyulan gibi yazılmış; fark büyük olasılıkla gerçek"><Chip size="small" color="warning" variant="outlined" label="Okunuş Da Böyle" /></Tooltip>
                ) : null}
                {decision ? <Chip size="small" color="success" label={decision.target === 'base' ? 'Sözde Düzeltilecek' : 'Özel Sürüme Yazılacak'} /> : null}
              </Stack>
              <Box sx={{ display: 'grid', gridTemplateColumns: '72px 1fr', columnGap: 1, rowGap: 0.5, alignItems: 'baseline', mt: 0.75 }}>
                <Typography variant="body2" color="text.secondary">Yazılı</Typography>
                <Box>
                  <Typography variant="body1">
                    {row.text.trim().split(/\s+/).map((w, i) => (
                      <span key={i}>{i ? ' ' : ''}{d.words.includes(i) ? <Box component="mark" sx={{ bgcolor: 'warning.light', color: 'common.black', px: 0.25, borderRadius: 0.5 }}>{w}</Box> : w}</span>
                    ))}
                  </Typography>
                  {row.orig && row.orig !== row.text ? <Typography variant="body2" color="text.secondary">{row.orig}</Typography> : null}
                </Box>
                <Typography variant="body2" color="text.secondary">Duyulan</Typography>
                <Box>
                  {[...new Set(d.heard.map((h) => h.heard))].map((text) => (
                    <Stack key={text} direction="row" flexWrap="wrap" useFlexGap alignItems="center" columnGap={1}>
                      <Typography variant="body1">{text}</Typography>
                      {d.heard.filter((h) => h.heard === text).map((h) => (
                        <Button key={h.start} size="small" startIcon={<PlayIcon />} aria-label={`${fmtMs(h.start)} anını dinle`} onClick={() => onListen(h.start)}>{fmtMs(h.start)}</Button>
                      ))}
                    </Stack>
                  ))}
                </Box>
              </Box>
              {decision ? (
                <Typography variant="body2" sx={{ mt: 0.5 }}>Yeni: {[decision.latn, decision.orig].filter(Boolean).join(' / ')}</Typography>
              ) : null}
              {editing === d.key ? (
                <EditForm row={row} start={decision ?? null} lines={d.rows.length} otherRecordings={otherRecordings} onCancel={() => setEditing(null)} onDone={decide} />
              ) : (
                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  {isKept ? <Button size="small" onClick={() => onKeep(kept.filter((k) => k !== d.key))}>Yeniden Değerlendir</Button> : (
                    <>
                      <Button size="small" variant="outlined" onClick={() => setEditing(d.key)}>Düzelt</Button>
                      {decision ? <Button size="small" onClick={() => decide(null)}>Düzeltmeyi Kaldır</Button>
                        : <Button size="small" onClick={() => onKeep([...kept, d.key])}>Böyle Kalsın</Button>}
                    </>
                  )}
                </Stack>
              )}
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}

function EditForm({ row, start, lines, otherRecordings, onCancel, onDone }: {
  row: AutoRow; start: Decisions[string] | null; lines: number; otherRecordings: number; onCancel: () => void; onDone: (d: Decisions[string]) => void;
}) {
  const before = textsOf(row);
  const [texts, setTexts] = useState<Texts>(start ? { latn: start.latn ?? '', orig: start.orig ?? '', pron: start.pron ?? '' } : before);
  /** Elle yazılan kutuya Kiril'den taşıma yapılmaz. */
  const [touched, setTouched] = useState<ReadonlySet<'latn' | 'pron'>>(new Set(start ? ['latn', 'pron'] : []));
  const changeOrig = (orig: string) => setTexts((t) => ({
    orig,
    latn: before.latn && !touched.has('latn') ? carryWords(before.orig, orig, before.latn, 'latn') : t.latn,
    pron: before.pron && !touched.has('pron') ? carryWords(before.orig, orig, before.pron, 'pron') : t.pron,
  }));
  const change = (k: 'latn' | 'pron', v: string) => { setTouched((s) => new Set(s).add(k)); setTexts((t) => ({ ...t, [k]: v })); };
  const clean = { latn: texts.latn.trim() || null, orig: texts.orig.trim() || null, pron: texts.pron.trim() || null };
  // Var olan yazı boşaltılamaz: kelime zamanları ana yazıya bağlıdır.
  const emptied = (before.latn && !clean.latn) || (before.orig && !clean.orig);
  const same = clean.latn === (before.latn.trim() || null) && clean.orig === (before.orig.trim() || null) && clean.pron === (before.pron.trim() || null);
  const onlyLatin = !!before.orig && clean.orig === before.orig.trim() && clean.latn !== (before.latn.trim() || null);
  const blocked = !!emptied || same;
  return (
    <Stack spacing={1.25} sx={{ mt: 1 }}>
      {before.orig ? <TextField size="small" fullWidth label="Kiril" value={texts.orig} onChange={(e) => changeOrig(e.target.value)}
        helperText={before.latn || before.pron ? 'Değiştirdiğiniz kelime öbür yazılara da taşınır' : undefined} /> : null}
      {before.latn ? <TextField size="small" fullWidth label="Latin" value={texts.latn} onChange={(e) => change('latn', e.target.value)} /> : null}
      {before.pron ? <TextField size="small" fullWidth label="Okunuş" value={texts.pron} onChange={(e) => change('pron', e.target.value)} /> : null}
      {onlyLatin ? <Typography variant="caption" color="warning.main">Kiril yazı eski hâliyle kalıyor.</Typography> : null}
      <Typography variant="caption" color="text.secondary">
        {lines > 1 ? `Aynı dizenin geçtiği ${lines} satır birlikte düzelir. ` : ''}
        {otherRecordings ? `Bu sözü ${otherRecordings} kayıt daha kullanıyor; "Sözü Düzelt" onları da değiştirir. ` : ''}
        Çeviri değişmez. Aktarınca kaydedilir.
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button size="small" variant="contained" disabled={blocked} onClick={() => onDone({ target: 'base', ...clean })}>Sözü Düzelt</Button>
        <Button size="small" variant="outlined" disabled={blocked} onClick={() => onDone({ target: 'own', ...clean })}>Bu Kayda Özel Sürüm Yap</Button>
        <Button size="small" onClick={onCancel}>Vazgeç</Button>
      </Stack>
    </Stack>
  );
}
