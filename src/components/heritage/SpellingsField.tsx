import { useRef, useState } from 'react';
import { Box, Button, Chip, Stack, TextField, Typography } from '@mui/material';

/**
 * Sülalenin yazılış çeşitleri. Yazılışa tıklanınca kutuya gelir: yerinde düzeltilir ya da ana ad yapılır.
 * Kaydetmez; değişiklik formun geri kalanıyla birlikte kaydedilir.
 */
export default function SpellingsField({ value, onChange, onMakeMain, disabled = false, canMakeMain = true }: {
  value: string[];
  onChange: (next: string[]) => void;
  onMakeMain: (spelling: string) => void;
  disabled?: boolean;
  /** Ana adı değiştirme ayrı yetkidir. */
  canMakeMain?: boolean;
}) {
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const stop = () => { setEditing(null); setInput(''); };

  const same = (a: string, b: string) => a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr');
  const apply = () => {
    // Birden çok yazılış virgülle tek seferde eklenir; düzeltmede ilki eskinin yerine geçer.
    const parts = input.split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (!parts.length) return;
    const base = editing ? value.flatMap((s) => (s === editing ? parts : [s])) : [...value, ...parts];
    onChange(base.filter((s, i) => base.findIndex((x) => same(x, s)) === i));
    stop();
  };

  // Kutuda yazılı kalan yazılış, başka yere geçilince (ör. Kaydet'e basınca) kaybolmaz.
  return (
    <Box onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) apply(); }}>
      <Typography variant="body2" fontWeight={700} sx={{ mb: 0.75 }}>Latin Yazılışlar</Typography>
      {value.length > 0 ? (
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mb: 1.25 }}>
          {value.map((s) => (
            <Chip key={s} label={s} variant={editing === s ? 'filled' : 'outlined'} color={editing === s ? 'primary' : 'default'}
              disabled={disabled} title="Düzeltmek için tıklayın" onClick={disabled ? undefined : () => { setEditing(s); setInput(s); box.current?.focus(); }}
              onDelete={disabled ? undefined : () => { onChange(value.filter((x) => x !== s)); if (editing === s) stop(); }} />
          ))}
        </Stack>
      ) : <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>Başka yazılış yok.</Typography>}
      {!disabled && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'flex-start' }}>
        <TextField size="small" fullWidth inputRef={box} label={editing ? `"${editing}" yazılışını düzeltin` : 'Yazılış ekleyin'} value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } if (e.key === 'Escape' && editing) { e.stopPropagation(); stop(); } }}
          helperText={editing ? undefined : 'Düzeltmek için yazılışa tıklayın. Birden çok yazılışı virgülle ayırabilirsiniz.'} />
        <Button variant="outlined" onClick={apply} disabled={!input.trim() || input.trim() === editing} sx={{ flexShrink: 0, height: 40 }}>{editing ? 'Düzelt' : 'Ekle'}</Button>
        {editing && canMakeMain && <Button onClick={() => { onMakeMain(editing); stop(); }} sx={{ flexShrink: 0, height: 40 }}>Ana Ad Yap</Button>}
        {editing && <Button color="inherit" onClick={stop} sx={{ flexShrink: 0, height: 40 }}>Vazgeç</Button>}
      </Stack>}
    </Box>
  );
}
