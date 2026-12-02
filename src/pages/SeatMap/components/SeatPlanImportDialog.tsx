/**
 * Hazır salon planı yükleme (docs/plan/nartgo-koltuk-duzeni-mobil.md).
 *
 * Koordinatlı planı (hazır salon ya da JSON dosyası) etkinliğe uygular: plan kategorileri bilet türlerine
 * bağlanır, koltuklar konumlarıyla yazılır, bilet türü kapasitesi koltuk sayısına çekilir. Satılmış koltuk
 * plana uymazsa sunucu hiçbir şey yazmaz ve hangi koltuk olduğunu söyler.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel,
  MenuItem, Select, Stack, Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { ticketService } from '../../../services/ticket/ticketService';
import type { SeatPlan } from '../../../types/tickets/seatPlan';
import { SEAT_PLAN_PRESETS } from '../../../types/tickets/seatPlan';
import type { TicketTypeResponse } from '../../../types/tickets/ticketTypes';

interface Props {
  open: boolean;
  eventId: string;
  eventName: string;
  onClose: () => void;
  onApplied?: () => void;
  /** Tasarımcıdan gelen plan: pencere bununla açılır. */
  initialPlan?: SeatPlan | null;
  /** Tasarımcının kendi düzeni; planla birlikte saklanır, tasarımcı yeniden açınca buradan yükler. */
  designer?: Record<string, unknown> | null;
  /** Dönüştürme uyarıları. */
  notes?: string[];
}

const SeatPlanImportDialog: React.FC<Props> = ({ open, eventId, eventName, onClose, onApplied, initialPlan, designer, notes }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [plan, setPlan] = useState<SeatPlan | null>(null);
  const [ticketTypes, setTicketTypes] = useState<TicketTypeResponse[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialPlan) setPlan(initialPlan);
    ticketService.getEventTicketTypes(eventId)
      .then(res => setTicketTypes(res.data ?? []))
      .catch(() => setTicketTypes([]));
  }, [open, eventId, initialPlan]);

  const planCategories = useMemo(() => {
    if (!plan) return [] as { name: string; count: number; color?: string }[];
    const counts = new Map<string, number>();
    plan.seats.forEach(s => counts.set(s.category, (counts.get(s.category) ?? 0) + 1));
    return [...counts.entries()].map(([name, count]) => ({
      name, count, color: plan.categories?.find(c => c.name === name)?.color,
    }));
  }, [plan]);

  // Aynı adlı bilet türü varsa kendiliğinden eşle.
  useEffect(() => {
    const next: Record<string, string> = {};
    planCategories.forEach(c => {
      const same = ticketTypes.find(t => t.name.trim().toLocaleLowerCase('tr') === c.name.trim().toLocaleLowerCase('tr'));
      if (same) next[c.name] = same.id;
      else if (ticketTypes.length === 1) next[c.name] = ticketTypes[0].id;
    });
    setMapping(next);
  }, [planCategories, ticketTypes]);

  const loadPreset = async (file: string) => {
    setError(null);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}${file}`);
      setPlan(await res.json());
    } catch {
      setError('Hazır plan okunamadı.');
    }
  };

  const loadFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const parsed = JSON.parse(await f.text()) as SeatPlan;
      if (!Array.isArray(parsed.seats) || parsed.seats.length === 0) throw new Error();
      setPlan(parsed);
    } catch {
      setError('Dosya salon planı değil (seats listesi bulunamadı).');
    }
  };

  const missing = planCategories.filter(c => !mapping[c.name]);

  const apply = async () => {
    if (!plan) return;
    setSaving(true);
    setError(null);
    try {
      // Hazır plan ya da dosya yüklenince tasarımcı düzeni gönderilmez (planla uyuşmaz).
      const res = await ticketService.applySeatPlan(eventId, plan, mapping, plan === initialPlan ? designer ?? null : null);
      const r = res.data;
      enqueueSnackbar(`Salon planı uygulandı: ${r?.seats ?? plan.seats.length} koltuk`, { variant: 'success' });
      r?.warnings?.forEach(w => enqueueSnackbar(w, { variant: 'warning' }));
      onApplied?.();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Plan uygulanamadı.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>{initialPlan ? 'Salon Planını Kaydet' : 'Salon Planı Yükle'} · {eventName}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Plan koltukları gerçek konumlarıyla kaydeder; mobil uygulama salonu bu düzenle gösterir.
            Var olan koltuklar sıra ve numarasıyla eşleşir, satılmış koltuklar korunur.
          </Typography>

          {notes?.map((n, i) => <Alert key={i} severity="warning">{n}</Alert>)}

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {SEAT_PLAN_PRESETS.map(p => (
              <Button key={p.id} variant="outlined" size="small" onClick={() => loadPreset(p.file)}>{p.name}</Button>
            ))}
            <Button variant="text" size="small" component="label">
              JSON Dosyası Seç
              <input hidden type="file" accept="application/json,.json" onChange={e => loadFile(e.target.files?.[0])} />
            </Button>
          </Stack>

          {plan && (
            <>
              <SeatPlanPreview plan={plan} />
              <Typography variant="subtitle2">
                {plan.name}: {plan.seats.length} koltuk
              </Typography>
              {ticketTypes.length === 0 && (
                <Alert severity="warning">Etkinlikte bilet türü yok. Önce bilet türü ekleyin.</Alert>
              )}
              <Stack spacing={1.5}>
                {planCategories.map(c => (
                  <Stack key={c.name} direction="row" spacing={2} alignItems="center">
                    <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: c.color ?? 'grey.500', flexShrink: 0 }} />
                    <Typography sx={{ minWidth: 140 }}>{c.name} · {c.count} koltuk</Typography>
                    <FormControl size="small" sx={{ minWidth: 260 }}>
                      <InputLabel>Bilet Türü</InputLabel>
                      <Select
                        label="Bilet Türü"
                        value={mapping[c.name] ?? ''}
                        onChange={e => setMapping(m => ({ ...m, [c.name]: String(e.target.value) }))}
                      >
                        {ticketTypes.map(t => (
                          <MenuItem key={t.id} value={t.id}>{t.name} · ₺{t.basePrice}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                ))}
              </Stack>
              <Alert severity="info">
                Bilet türlerinin kapasitesi plandaki koltuk sayısına güncellenir.
              </Alert>
            </>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Vazgeç</Button>
        <Button variant="contained" onClick={apply} disabled={!plan || saving || missing.length > 0}>
          {saving ? 'Uygulanıyor' : 'Planı Uygula'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/** Planın küçük önizlemesi (SVG). */
const SeatPlanPreview: React.FC<{ plan: SeatPlan }> = ({ plan }) => {
  const color = (cat: string) => plan.categories?.find(c => c.name === cat)?.color ?? '#607d8b';
  return (
    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1, bgcolor: '#fafafa' }}>
      <svg viewBox={`-1 -1 ${plan.width + 2} ${plan.height + 2}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {plan.stage && (
          <g>
            <rect x={plan.stage.x} y={plan.stage.y} width={plan.stage.w} height={plan.stage.h} rx={0.3} fill="#e0e0e0" />
            <text x={plan.stage.x + plan.stage.w / 2} y={plan.stage.y + plan.stage.h * 0.68} fontSize={0.9} textAnchor="middle" fill="#555">{plan.stage.label}</text>
          </g>
        )}
        {plan.seats.map(s => (
          <rect key={`${s.row}${s.number}`} x={s.x - 0.42} y={s.y - 0.42} width={0.84} height={0.84} rx={0.15}
            fill={s.status === 'blocked' ? '#bdbdbd' : color(s.category)} fillOpacity={0.75} />
        ))}
        {plan.labels?.map((l, i) => (
          <text key={i} x={l.x} y={l.y + 0.3} fontSize={l.kind === 'area' ? 0.9 : 0.65} fontWeight={700} textAnchor="middle" fill="#333">{l.text}</text>
        ))}
      </svg>
    </Box>
  );
};

export default SeatPlanImportDialog;
