import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import UploadIcon from '@mui/icons-material/UploadFile';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { containsLyricJson, detectScript, JSON_LYRIC_ERROR } from './lyricInput';
import { BLANK_LINE, lrcTime, readStampedLyrics } from './lyricTime';
import LyricAuditPanel from './LyricAuditPanel';
import { draftable, draftLabel, draftMessage, useLyricDraft } from './useLyricDraft';
import { isLyricAnswer, parseLyricAnswer } from './lyricAnswer';
import {
  auditPaste, canConvert, checkPaste, fillFromCyrillic, fixPasteAlphabet, hasPaste, layeredPaste, PASTE_FIELDS, pasteLines, pasteTiming, swapLatinTurkish, type PasteField, type PasteTexts,
} from './lyricPaste';

const labels: Record<PasteField, string> = {
  latn: 'Latin', orig: 'Kiril', tr: 'Türkçe çeviri', pron: 'Türkçe okunuş', en: 'İngilizce çeviri',
};
const hints: Record<PasteField, string> = {
  latn: 'Şarkının söylendiği dilde, Latin harfleriyle yazın.',
  orig: 'Şarkının söylendiği dilde, Kiril harfleriyle yazın.',
  tr: 'Her dizenin Türkçe anlamını aynı satıra yazın.',
  pron: 'Dizelerin nasıl söylendiğini Türkçe harflerle yazın.',
  en: 'Her dizenin İngilizce anlamını aynı satıra yazın.',
};

export default function LyricsPasteFields({ value, onChange, existing = 0, disabled, minRows = 8, stampNote, initialSplit, ethnosCode, dialectCode, boxesOnly }: {
  value: PasteTexts; onChange: (v: PasteTexts) => void; existing?: number; disabled?: boolean; minRows?: number;
  /** Metinde LRC zamanı varsa ne olacağını söyleyen cümle. */
  stampNote?: string;
  /** Kirilden Latin yazı ve okunuş yalnız kuralı olan dilde önerilir. */
  ethnosCode?: string; dialectCode?: string | null;
  /** Kutular dosyadan ayrılmış içerikle açılıyorsa ayırma bilgisi. */
  initialSplit?: { skipped: number } | null;
  /** Kutular dolu açılıyor; tek metinden ayırma alanı gösterilmez. */
  boxesOnly?: boolean;
}) {
  const [selected, select] = useState<PasteField | null>(null);
  const [split, setSplit] = useState<{ skipped: number } | null>(initialSplit ?? null);
  const [inputError, setInputError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const active = selected ?? PASTE_FIELDS.find((f) => value[f].trim()) ?? 'latn';
  const filled = PASTE_FIELDS.filter((f) => value[f].trim());
  const tabs = PASTE_FIELDS.filter((f) => f === 'latn' || f === 'orig' || f === active || filled.includes(f));
  const extras = PASTE_FIELDS.filter((f) => !tabs.includes(f));
  const editor = useRef<HTMLTextAreaElement>(null);
  const times = pasteTiming(value);
  const parsed = pasteLines(value[active]);
  const preview = filled.map((f) => ({ field: f, lines: pasteLines(value[f]).lines }));
  const choose = (field: PasteField) => { select(field); setInputError(''); };

  const load = (text: string) => {
    setInputError('');
    if (!text.trim()) return;
    if (!boxesOnly && isLyricAnswer(text)) {
      if (hasPaste(value)) { setInputError('Söz yanıtını almak için önce mevcut metinleri temizleyin.'); return; }
      try {
        const answer = parseLyricAnswer(text);
        select(null);
        onChange(answer.texts);
      } catch (e) { setInputError((e as Error).message); }
      return;
    }
    if (containsLyricJson(text)) { setInputError(JSON_LYRIC_ERROR); return; }
    const layered = layeredPaste(text);
    if (layered) {
      if (hasPaste(value)) { setInputError('Bu LRC birden fazla yazım içeriyor. Mevcut metinleri korumak için dosya alınmadı.'); return; }
      select(null);
      setSplit({ skipped: layered.skipped });
      onChange(layered.texts);
      return;
    }
    const target = selected ?? (hasPaste(value) ? active : detectScript(text));
    if (value[target].trim()) { setInputError('Bu alan dolu. Dosyadan almak için önce alanı temizleyin.'); return; }
    if (!hasPaste(value)) setSplit(null);
    select(target);
    onChange({ ...value, [target]: text });
  };
  const readFile = async (file?: File) => {
    if (!file) return;
    try { load(await file.text()); }
    catch { setInputError('Dosya okunamadı. Metni doğrudan yapıştırabilirsiniz.'); }
    if (fileRef.current) fileRef.current.value = '';
  };
  const check = checkPaste(value, existing);
  const convertible = !!value.orig.trim() && canConvert(ethnosCode, dialectCode, value.orig);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const fillPron = () => {
    choose('pron');
    setNote({ text: 'Türkçe okunuş kurallarla dolduruldu ve taslaktır; çok düzeltme isteyebilir. Kaydetmeden önce okuyun.', ok: true });
    onChange(fillFromCyrillic(value, 'pron'));
  };
  const draft = useLyricDraft(ethnosCode, dialectCode);
  const origLines = pasteLines(value.orig).lines;
  const want = { latn: !value.latn.trim(), tr: !value.tr.trim() };
  const canDraft = (want.latn || want.tr) && origLines.some(draftable);
  // Yanıt gelene kadar kutular değişmiş olabilir; öneri son hâline uygulanır.
  const live = useRef({ value, onChange, disabled });
  live.current = { value, onChange, disabled };
  const prepare = async () => {
    setNote(null);
    const result = await draft.prepare(origLines, want, convertible);
    if (!result || live.current.disabled) return;
    const now = live.current.value;
    const lines = pasteLines(now.orig).lines;
    const next = { ...now };
    (['latn', 'tr'] as const).forEach((f) => {
      const texts = lines.map((l) => result.drafts.get(l.trim())?.[f] || (draftable(l) ? BLANK_LINE : l));
      // Bu sırada elle yazılan kutuya dokunulmaz.
      if (want[f] && !now[f].trim() && lines.some((l) => result.drafts.get(l.trim())?.[f])) next[f] = texts.join('\n');
    });
    live.current.onChange(next);
    setNote(draftMessage(result, want));
  };
  const late = useDeferredValue(value);
  const findings = useMemo(() => auditPaste(late, ethnosCode === 'circassian' && canConvert(ethnosCode, dialectCode, late.orig)), [late, ethnosCode, dialectCode]);

  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary">
        Her satıra bir dize yazın. Düz metin veya zaman etiketli metin (LRC) yapıştırabilirsiniz.
      </Typography>
      <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap gap={1}>
        <Tabs
          value={active}
          onChange={(_, f: PasteField) => choose(f)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Söz yazımı ve çeviriler"
          sx={{ maxWidth: '100%', flex: '1 1 240px', minHeight: 40, '& .MuiTab-root': { minHeight: 40, py: 0.75, px: 1.5 } }}
        >
          {tabs.map((f) => {
            const hasText = !!value[f].trim();
            return (
              <Tab
                key={f}
                value={f}
                icon={hasText ? <CheckCircleIcon sx={{ fontSize: 15, color: 'success.main' }} /> : undefined}
                iconPosition="end"
                label={labels[f]}
              />
            );
          })}
        </Tabs>
        {extras.length > 0 && (
          <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
            {extras.map((f) => (
              <Chip
                key={f}
                size="small"
                variant="outlined"
                icon={<AddIcon />}
                label={labels[f]}
                disabled={disabled}
                clickable
                onClick={() => choose(f)}
                sx={{ height: 28, borderStyle: 'dashed' }}
              />
            ))}
          </Stack>
        )}
      </Stack>
      <TextField inputRef={editor} multiline fullWidth minRows={minRows} maxRows={18} label={labels[active]} value={value[active]} disabled={disabled}
        placeholder={active === 'latn' ? 'Noberey maxweri heyra\nWek’e soğakwari sa' : hints[active]}
        InputLabelProps={{ shrink: true }} helperText={hints[active]}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text/plain');
          if (value[active].trim() && !containsLyricJson(text)) return;
          e.preventDefault();
          load(text);
        }}
        onChange={(e) => {
          setInputError('');
          const text = e.target.value;
          const field = !selected && !hasPaste(value) ? detectScript(text) : active;
          select(field);
          onChange({ ...value, [field]: text });
        }}
        inputProps={{ spellCheck: false, autoCorrect: 'off', autoCapitalize: 'off', style: { lineHeight: 1.65 } }} />
      {inputError && <Alert severity="error" onClose={() => setInputError('')}>{inputError}</Alert>}
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        {parsed.lines.length > 0 && (
          <Chip
            size="small"
            color={parsed.stamped ? 'info' : 'default'}
            variant="outlined"
            label={`${parsed.lines.length} dize · ${parsed.stamped ? 'Zamanlı (LRC)' : 'Düz metin'}`}
          />
        )}
        <input ref={fileRef} hidden type="file" accept=".lrc,.txt" onChange={(e) => void readFile(e.target.files?.[0])} />
        <Button size="small" variant="outlined" startIcon={<UploadIcon />} disabled={disabled} onClick={() => fileRef.current?.click()}>
          TXT / LRC Aç
        </Button>
        {value[active].trim() ? (
          <Button
            size="small"
            color="inherit"
            startIcon={<DeleteOutlineIcon />}
            disabled={disabled}
            onClick={() => { setInputError(''); onChange({ ...value, [active]: '' }); }}
          >
            Alanı Temizle
          </Button>
        ) : null}
        <Box sx={{ flex: 1 }} />
        {canDraft ? (
          <Button size="small" variant="outlined" startIcon={draft.running ? <CircularProgress size={16} /> : <AutoFixHighIcon />} disabled={disabled || draft.running} onClick={() => void prepare()}>
            {draft.running ? 'Hazırlanıyor…' : draftLabel(want)}
          </Button>
        ) : null}
        {convertible && !value.pron.trim() ? (
          <Button size="small" variant="outlined" startIcon={<AutoFixHighIcon />} disabled={disabled} onClick={fillPron}>
            Kirilden Okunuş Doldur
          </Button>
        ) : null}
      </Stack>
      {(preview.length > 1 || times) && !check.error && (
        <Box>
          <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 0.75 }} flexWrap="wrap" gap={1}>
            <Typography variant="subtitle2" fontWeight={700}>Satır Eşleşmeleri</Typography>
            <Typography variant="caption" color="text.secondary">Boş satırlar atlanır. Eksik karşılık için o satıra - yazın.</Typography>
          </Stack>
          <Box sx={{
            overflow: 'auto', maxHeight: 240, border: 1, borderColor: 'divider', borderRadius: 1.5,
            '& table': { width: '100%', borderCollapse: 'collapse', typography: 'body2' },
            '& th, & td': { textAlign: 'left', verticalAlign: 'top', px: 1.25, py: 0.85, borderBottom: 1, borderColor: 'divider', overflowWrap: 'anywhere' },
            '& thead th': { position: 'sticky', top: 0, bgcolor: 'background.default', fontSize: 12, fontWeight: 700, color: 'text.secondary', zIndex: 1 },
            '& tbody tr:nth-of-type(even)': { bgcolor: 'background.default' },
            '& tbody tr:hover': { bgcolor: 'action.hover' },
            '& tbody th': { width: 38, fontFamily: 'monospace', color: 'text.secondary', fontWeight: 600 },
          }}>
            <table aria-label="Satır eşleşmeleri">
              <thead><tr><th>#</th>{times && <th>Zaman</th>}{preview.map(({ field }) => <th key={field}>{labels[field]}</th>)}</tr></thead>
              <tbody>{Array.from({ length: Math.max(...preview.map((p) => p.lines.length)) }, (_, i) => (
                <tr key={i}><th scope="row">{i + 1}</th>
                  {times && <td>{times[i] ? lrcTime(times[i].ms) : '—'}{times[i]?.words && ' · Kelime zamanlı'}</td>}
                  {preview.map(({ field, lines }) => (
                  <td key={field}>{!lines[i] || lines[i] === BLANK_LINE ? '—' : lines[i]}</td>
                ))}</tr>
              ))}</tbody>
            </table>
          </Box>
        </Box>
      )}
      {split && filled.length > 0 ? (
        <Alert severity="info" action={(
          <Button color="inherit" size="small" disabled={disabled || !!check.error} onClick={() => onChange(swapLatinTurkish(value))}>Latin ile Türkçeyi Değiştir</Button>
        )}>
          Aynı zamandaki dizeler eşleştirildi. Latin yazımı ve Türkçe çeviriyi kontrol edin.
          {split.skipped ? ` ${split.skipped} satır hiçbir kutuya uymadığı için alınmadı.` : ''}
        </Alert>
      ) : null}
      {note && value.orig.trim() ? <Alert severity={note.ok ? 'info' : 'warning'} onClose={() => setNote(null)}>{note.text}</Alert> : null}
      {check.error ? <Alert severity="error">{check.error}</Alert> : null}
      {check.warning ? <Alert severity="warning">{check.warning}</Alert> : null}
      <LyricAuditPanel findings={findings} disabled={disabled} onGo={disabled ? undefined : f => {
        choose(f.field);
        const text = value[f.field];
        const lines = text.split('\n');
        let source = lines.map((l, i) => l.trim() ? i : -1).filter(i => i >= 0)[f.row];
        try { source = readStampedLyrics(text)?.[f.row]?.source ?? source; } catch { /* Hatalı LRC metnini yine aç. */ }
        requestAnimationFrame(() => {
          const el = editor.current;
          if (!el) return;
          const start = source == null ? text.length : lines.slice(0, source).reduce((n, l) => n + l.length + 1, 0);
          el.focus();
          el.setSelectionRange(start, start + (lines[source]?.length ?? 0));
          el.scrollTop = (source ?? lines.length) * parseFloat(getComputedStyle(el).lineHeight) - el.clientHeight / 2;
        });
      }} onFixAlphabet={() => onChange(fixPasteAlphabet(value))} />
      {check.stamped && stampNote ? <Alert severity="info">{stampNote}</Alert> : null}
    </Stack>
  );
}
