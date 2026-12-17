import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, TextField } from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadFile';
import { LAYER_LABEL } from '../../../services/musicService';
import LyricAuditPanel from './LyricAuditPanel';
import { isLyricAnswer, parseLyricAnswer } from './lyricAnswer';
import {
  auditPaste, canConvert, checkPaste, fillFromCyrillic, fixPasteAlphabet, hasPaste, layeredPaste, pasteLines, swapLatinTurkish, type PasteField, type PasteTexts,
} from './lyricPaste';

const MAIN: PasteField[] = ['latn', 'orig', 'tr'];
const EXTRA: PasteField[] = ['pron', 'en'];

/** Latin, Kiril ve çeviri kutuları yan yana; satır sayıları anında karşılaştırılır. */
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
  const [more, setMore] = useState(() => EXTRA.some((f) => value[f].trim()));
  const [split, setSplit] = useState<{ skipped: number } | null>(initialSplit ?? null);
  const [quick, setQuick] = useState('');
  const [full, setFull] = useState(false);
  const [answerError, setAnswerError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  // Aynı zamanı paylaşan satırlar varsa (tek dosyada Latin, Kiril, Türkçe) metin kendi kutularına dağıtılır.
  const put = (f: PasteField, text: string) => {
    const layered = layeredPaste(text, { ...value, [f]: '' });
    if (!layered) { onChange({ ...value, [f]: text }); return; }
    if (layered.texts.en) setMore(true);
    setSplit({ skipped: layered.skipped });
    onChange(layered.texts);
  };
  // Tek alan: çok yazılı LRC kutulara ayrılır; tek yazılı metin harfine göre ilk boş kutuya gider, dolu kutu ezilmez.
  const distribute = (text: string) => {
    if (!text.trim()) return;
    // ChatGPT'nin "Söz Ekle" yanıtı burada da kutulara ayrılır.
    if (isLyricAnswer(text)) {
      try {
        if (hasPaste(value)) { setQuick(text); setFull(true); return; }
        onChange(parseLyricAnswer(text).texts);
        setQuick('');
        setAnswerError('');
      } catch (e) { setQuick(text); setAnswerError((e as Error).message); }
      return;
    }
    const targets: PasteField[] = /[\u0400-\u04FF]/.test(text) ? ['orig'] : ['latn', 'tr'];
    const target = layeredPaste(text) ? 'latn' : targets.find((f) => !value[f].trim());
    if (!target) { setQuick(text); setFull(true); return; }
    setQuick('');
    setFull(false);
    put(target, text);
  };
  const readFile = async (file?: File) => {
    if (!file) return;
    distribute(await file.text());
    if (fileRef.current) fileRef.current.value = '';
  };
  const fields = more ? [...MAIN, ...EXTRA] : MAIN;
  const check = checkPaste(value, existing);
  const convertible = !!value.orig.trim() && canConvert(ethnosCode, dialectCode, value.orig);
  const western = !!value.orig.trim() && ethnosCode === 'circassian' && !convertible;
  const [drafted, setDrafted] = useState(false);
  const fill = (target: 'latn' | 'pron') => {
    if (target === 'pron') setMore(true);
    setDrafted(true);
    onChange(fillFromCyrillic(value, target));
  };
  const late = useDeferredValue(value);
  const findings = useMemo(() => auditPaste(late, ethnosCode === 'circassian' && canConvert(ethnosCode, dialectCode, late.orig)), [late, ethnosCode, dialectCode]);

  return (
    <Stack spacing={1.5}>
      {boxesOnly ? null : (
        <TextField multiline minRows={2} maxRows={4} fullWidth disabled={disabled} value={quick} error={full || !!answerError}
          label="LRC'yi ya da sözü buraya yapıştırın"
          placeholder="Latin, Kiril ve Türkçe tek metinde olabilir; aşağıdaki kutulara kendiliğinden ayrılır."
          helperText={full ? 'Aşağıdaki kutu dolu. Önce onu boşaltın ya da metni doğrudan istediğiniz kutuya yapıştırın.' : answerError || undefined}
          InputLabelProps={{ shrink: true }}
          onPaste={(e) => { e.preventDefault(); distribute(e.clipboardData.getData('text/plain')); }}
          onChange={(e) => { setFull(false); setAnswerError(''); if (e.target.value.includes('\n')) distribute(e.target.value); else setQuick(e.target.value); }}
          inputProps={{ spellCheck: false, autoCorrect: 'off', autoCapitalize: 'off' }} />
      )}
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' } }}>
        {fields.map((f) => {
          const count = pasteLines(value[f]).lines.length;
          return (
            <TextField key={f} multiline minRows={minRows} maxRows={18} label={LAYER_LABEL[f]} value={value[f]} disabled={disabled}
              onChange={(e) => put(f, e.target.value)}
              helperText={count ? `${count} satır` : f === 'latn' || f === 'orig' ? 'İkisinden biri yeter' : 'İsteğe bağlı'}
              inputProps={{ spellCheck: false, autoCorrect: 'off', autoCapitalize: 'off' }} />
          );
        })}
      </Box>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <input ref={fileRef} hidden type="file" accept=".lrc,.txt" onChange={(e) => void readFile(e.target.files?.[0])} />
        <Button size="small" startIcon={<UploadIcon />} disabled={disabled} onClick={() => fileRef.current?.click()}>Bilgisayardan Dosya Seç</Button>
        {convertible && !value.latn.trim() ? (
          <Button size="small" variant="outlined" disabled={disabled} onClick={() => fill('latn')}>Latin Yazıyı Kirilden Doldur</Button>
        ) : null}
        {convertible && !value.pron.trim() ? (
          <Button size="small" variant="outlined" disabled={disabled} onClick={() => fill('pron')}>Türkçe Okunuşu Kirilden Doldur</Button>
        ) : null}
        {!more ? (
          <Button size="small" disabled={disabled} onClick={() => setMore(true)}>Türkçe Okunuş ve İngilizce Çeviri Ekle</Button>
        ) : null}
      </Stack>
      {split ? (
        <Alert severity="info" action={(
          <Button color="inherit" size="small" disabled={disabled} onClick={() => onChange(swapLatinTurkish(value))}>Latin ile Türkçeyi Değiştir</Button>
        )}>
          Yazılar kutulara ayrıldı. Latin ve Türkçe doğru kutuda mı, bakın; karşılığı olmayan satırda “-” durur.
          {split.skipped ? ` ${split.skipped} satır hiçbir kutuya uymadığı için alınmadı.` : ''}
        </Alert>
      ) : null}
      {drafted && (value.latn.trim() || value.pron.trim()) ? (
        <Alert severity="info" onClose={() => setDrafted(false)}>
          Kirilden doldurulan yazı taslaktır; kaydetmeden önce okuyup düzeltin. Türkçe okunuş Latin yazıdan daha çok düzeltme ister.
        </Alert>
      ) : null}
      {western ? <Alert severity="info">Batı Çerkesçesi için Kirilden otomatik doldurma henüz yok; Latin yazıyı elle ekleyin.</Alert> : null}
      {check.error ? <Alert severity="error">{check.error}</Alert> : null}
      {check.warning ? <Alert severity="warning">{check.warning}</Alert> : null}
      <LyricAuditPanel findings={findings} disabled={disabled} onFixAlphabet={() => onChange(fixPasteAlphabet(value))} />
      {check.stamped && stampNote ? <Alert severity="info">{stampNote}</Alert> : null}
    </Stack>
  );
}
