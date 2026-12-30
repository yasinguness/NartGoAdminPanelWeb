import { useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { GrowthOverview } from '../../services/growthService';
import type { OnboardingFunnel } from '../../services/dashboardStatsService';
import { brand } from '../../theme/palette';
import RecallDialog from './RecallDialog';

/**
 * Kullanım grafikleri: her kart sayının ne söylediğini bir cümleyle yazar ve yapılacak işi düğme olarak verir.
 * Cümleler veriden hesaplanır; ölçülmeyen dönem için yorum yazılmaz.
 */

const NEW = '#c98a1b';
const OLD = '#2f7d43';
const nn = (n: number) => Math.round(n).toLocaleString('tr-TR');
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const PLATFORM: Record<string, string> = { IOS: 'iPhone', ANDROID: 'Android' };
const ACTION: Record<string, string> = {
  EVENT: 'Etkinliğe baktı', PUSH: 'Bildirime dokundu', NARTLIVE: 'NartLive haritasını açtı', STORE: 'Mağazaya geçti', SEARCH: 'Arama yaptı',
  ROOM: 'Odada yazdı', CHAT: 'Özel mesaj yazdı', VILLAGE: 'Köyüne bilgi ekledi', SHARE: 'Bağlantı ya da kart paylaştı', BUSINESS: 'İşletme eklemeye başladı',
};
const SEEN: Record<string, string> = { D7: 'Son 7 gün', D30: '8 ile 30 gün önce', D60: '31 ile 60 gün önce', D90: '61 ile 90 gün önce', OLDER: '90 günden önce' };
const PUSH: Record<string, string> = { DAY1: 'Kayıttan 1 gün sonra', DAY3: 'Kayıttan 3 gün sonra', DAY7: 'Kayıttan 7 gün sonra', INACTIVE: '18 gün açmayana', RECALL: 'Geri çağırma' };

/** "yüzde 12 arttı" / "aynı kaldı"; önceki dönem yoksa null. */
const change = (now: number, before: number | null | undefined): string | null => {
  if (before == null || before === 0) return null;
  const d = Math.round(((now - before) / before) * 100);
  return d === 0 ? 'aynı kaldı' : `yüzde ${Math.abs(d)} ${d > 0 ? 'arttı' : 'azaldı'}`;
};

export default function GrowthSection({ data, failed, funnel, onRetry }: {
  data?: GrowthOverview; failed: boolean; funnel?: OnboardingFunnel | null; onRetry: () => void;
}) {
  const [recall, setRecall] = useState(false);
  if (failed) {
    return (
      <Alert severity="warning" sx={{ mb: 3 }} action={<Button size="small" color="inherit" onClick={onRetry}>Tekrar Dene</Button>}>
        Kullanım sayıları alınamadı.
      </Alert>
    );
  }
  if (!data) return <Grid>{[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={320} />)}</Grid>;
  const openRecall = () => setRecall(true);

  return (
    <Box component="section" sx={{ mb: 3 }}>
      <Typography variant="h6" component="h2">Uygulama kullanımı</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Bir kişi, o gün uygulamada en az bir ekran gördüyse sayılır.
        {data.measuredSince ? ` Ölçüm ${new Date(`${data.measuredSince}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} tarihinden beri var.` : ''}
      </Typography>
      <Grid>
        <Daily data={data} />
        <Returning data={data} onRecall={openRecall} />
        <LastSeen data={data} onRecall={openRecall} />
        {funnel && funnel.cohortSize > 0 && <Funnel data={funnel} />}
        {(data.signupSteps ?? []).some((s) => s.viewed > 0) && <SignupSteps steps={data.signupSteps!} />}
        <Actions data={data} />
        <Platforms data={data} />
        {data.pushes.length > 0 && <Pushes data={data} />}
      </Grid>
      {recall && <RecallDialog open onClose={() => setRecall(false)} {...recallRange(data)} />}
    </Box>
  );
}

/** Son 12 haftanın en kalabalık kayıt ayı: dönmeyenlerin en çok olduğu grup. */
function recallRange(data: GrowthOverview) {
  const months = new Map<string, number>();
  const limit = new Date(`${data.today}T12:00:00`);
  limit.setDate(limit.getDate() - 37);
  data.cohorts.filter((c) => new Date(`${c.week}T12:00:00`) <= limit).forEach((c) => months.set(c.week.slice(0, 7), (months.get(c.week.slice(0, 7)) ?? 0) + c.size));
  const month = [...months].sort((a, b) => b[1] - a[1])[0]?.[0] ?? data.today.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
}

const Grid = ({ children }: { children: ReactNode }) => (
  <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, mb: 3 }}>{children}</Box>
);

/** Başlık soruyu, kalın cümle cevabı söyler; en altta yapılacak iş durur. */
function Card({ title, takeaway, note, action, children }: { title: string; takeaway: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5, display: 'flex', flexDirection: 'column' }}>
      <Typography variant="body2" color="text.secondary">{title}</Typography>
      <Typography component="h3" sx={{ fontSize: 17, fontWeight: 700, lineHeight: 1.35, mb: 2 }}>{takeaway}</Typography>
      <Box sx={{ flex: 1 }}>{children}</Box>
      {note && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>{note}</Typography>}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Paper>
  );
}

const Go = ({ to, children }: { to: string; children: ReactNode }) => <Button size="small" variant="outlined" component={RouterLink} to={to}>{children}</Button>;

function Tip({ title, lines }: { title: string; lines: string[] }) {
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1 }}>
      <Typography variant="body2" fontWeight={700}>{title}</Typography>
      {lines.map((l) => <Typography key={l} variant="body2" color="text.secondary">{l}</Typography>)}
    </Paper>
  );
}

function Key({ color, children }: { color: string; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={0.75} alignItems="center">
      <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: color }} />
      <Typography variant="caption" color="text.secondary">{children}</Typography>
    </Stack>
  );
}

function useAxis() {
  const theme = useTheme();
  return { tick: { fontSize: 12, fill: theme.palette.text.secondary }, grid: theme.palette.divider, hover: theme.palette.action.hover, ink: theme.palette.text.primary };
}

/** Bugün henüz bitmediği için ortalamaya girmez. */
function Daily({ data }: { data: GrowthOverview }) {
  const axis = useAxis();
  const full = data.days.slice(0, -1).slice(-14);
  const avg = full.length ? full.reduce((s, d) => s + d.returning + d.fresh, 0) / full.length : 0;
  const best = [...data.weekdays].sort((a, b) => b.people - a.people)[0];
  const low = [...data.weekdays].sort((a, b) => a.people - b.people)[0];
  const strong = best && low && best.people >= low.people * 1.3;
  return (
    <Card title="Her gün kaç kişi açıyor" takeaway={`Son iki haftada günde ortalama ${nn(avg)} kişi açtı`}
      note={strong ? `En çok ${WEEKDAYS[best.isoDay - 1]} günü açılıyor: ortalama ${nn(best.people)} kişi. En az ${WEEKDAYS[low.isoDay - 1]}: ${nn(low.people)}. Duyurunuzu ${WEEKDAYS[best.isoDay - 1]} gününe koyun.` : undefined}
      action={<Go to="/notifications">Bildirim Gönder</Go>}>
      <Stack direction="row" spacing={2} sx={{ mb: 1 }}><Key color={OLD}>Daha önce kaydolan</Key><Key color={NEW}>O gün kaydolan</Key></Stack>
      <Box sx={{ height: 220 }}>
        <ResponsiveContainer>
          <BarChart data={data.days} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={axis.grid} vertical={false} />
            <XAxis dataKey="day" tickFormatter={day} tick={axis.tick} minTickGap={28} tickLine={false} />
            <YAxis tick={axis.tick} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
            <Tooltip cursor={{ fill: axis.hover }} content={({ active, payload }) => {
              const d = payload?.[0]?.payload as GrowthOverview['days'][number] | undefined;
              if (!active || !d) return null;
              return <Tip title={`${day(d.day)}: ${nn(d.returning + d.fresh)} kişi`} lines={[`${nn(d.returning)} daha önce kaydolan`, `${nn(d.fresh)} o gün kaydolan`, ...(d.day === data.today ? ['Gün henüz bitmedi'] : [])]} />;
            }} />
            <Bar dataKey="returning" stackId="a" fill={OLD} maxBarSize={20} isAnimationActive={false} />
            <Bar dataKey="fresh" stackId="a" fill={NEW} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Card>
  );
}

/** Süresi dolmayan hafta çizilmez. */
function Returning({ data, onRecall }: { data: GrowthOverview; onRecall: () => void }) {
  const axis = useAxis();
  const rows = data.cohorts.filter((c) => c.w1 != null && c.size > 0);
  const f = data.firstWeek;
  const now = pct(f.returned, f.signedUp);
  const before = f.previousSignedUp ? pct(f.previousReturned ?? 0, f.previousSignedUp) : null;
  return (
    <Card title="Kaydolanlar geri geliyor mu"
      takeaway={f.signedUp > 0 ? `Yeni kaydolan 100 kişiden ${now} kişi ilk hafta içinde yeniden açtı` : 'Bu dönemde yeni kayıt yok'}
      note={before == null ? 'Grafik, kayıttan sonraki ikinci haftada dönenlerin oranını gösterir.'
        : `Bir önceki ayda bu sayı ${before} idi. Grafik, kayıttan sonraki ikinci haftada dönenlerin oranını gösterir.`}
      action={<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap><Button size="small" variant="contained" onClick={onRecall}>Dönmeyenleri Geri Çağır</Button><Go to="/growth/cohorts">Haftalık Tablo</Go></Stack>}>
      {rows.length === 0 ? <Typography variant="body2" color="text.secondary">Geri dönüş için yeterli süre geçmedi.</Typography> : (
        <Box sx={{ height: 240 }}>
          <ResponsiveContainer>
            <BarChart data={rows} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={axis.grid} vertical={false} />
              <XAxis dataKey="week" tickFormatter={day} tick={axis.tick} tickLine={false} />
              <YAxis tick={axis.tick} tickLine={false} axisLine={false} width={40} tickFormatter={(v) => `%${v}`} />
              <Tooltip cursor={{ fill: axis.hover }} content={({ active, payload }) => {
                const c = payload?.[0]?.payload as GrowthOverview['cohorts'][number] | undefined;
                if (!active || !c) return null;
                return <Tip title={`${day(c.week)} haftası: ${nn(c.size)} kayıt`} lines={[`2. haftada dönen: %${c.w1}`, ...(c.w4 != null ? [`5. haftada dönen: %${c.w4}`] : []), ...(c.w8 != null ? [`9. haftada dönen: %${c.w8}`] : [])]} />;
              }} />
              <Bar dataKey="w1" fill={OLD} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                <LabelList dataKey="w1" position="top" formatter={(v: number) => `%${Math.round(v)}`} style={{ fontSize: 12, fill: axis.ink }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Box>
      )}
    </Card>
  );
}

interface Row { key: string; label: string; value: number; text: string; mark?: boolean }

function Rows({ rows, max }: { rows: Row[]; max?: number }) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  return (
    <Stack spacing={1.5}>
      {rows.map((r) => (
        <Box key={r.key}>
          <Stack direction="row" justifyContent="space-between" gap={2}>
            <Typography variant="body2">{r.label}</Typography>
            <Typography variant="body2" fontWeight={600} sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{r.text}</Typography>
          </Stack>
          <Box sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', mt: 0.5 }}>
            <Box sx={{ height: 1, borderRadius: 1, bgcolor: r.mark ? NEW : brand.primary, width: `${Math.min(100, (r.value / top) * 100)}%` }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

function LastSeen({ data, onRecall }: { data: GrowthOverview; onRecall: () => void }) {
  const total = data.lastSeen.reduce((s, r) => s + r.people, 0);
  const silent = data.lastSeen.filter((r) => r.bucket !== 'D7' && r.bucket !== 'D30').reduce((s, r) => s + r.people, 0);
  return (
    <Card title="En son ne zaman açtılar" takeaway={`${nn(silent)} kişi bir aydan uzun süredir açmıyor`}
      note="Son görülme kaydı olan kişiler sayılır."
      action={<Button size="small" variant="contained" onClick={onRecall}>Geri Çağırma Bildirimi Hazırla</Button>}>
      <Rows rows={data.lastSeen.map((r) => ({ key: r.bucket, label: SEEN[r.bucket], value: r.people, text: `${nn(r.people)} · %${pct(r.people, total)}`, mark: r.bucket !== 'D7' && r.bucket !== 'D30' }))} />
    </Card>
  );
}

const STEP_ACTION: Record<string, { text: string; to: string; label: string }> = {
  PROFILE_BASICS: { text: 'Kaydı yarıda bırakıyorlar.', to: '/users', label: 'Kullanıcıları Aç' },
  VILLAGE: { text: 'Köyünü bulamamış olabilirler. Bekleyen köy önerilerini onaylamak bu sayıyı artırır.', to: '/heritage/desk', label: 'Köy Masasını Aç' },
  VILLAGE_FAMILY: { text: 'Sülalesini bulamamış olabilirler. Bekleyen sülale önerilerini onaylamak bu sayıyı artırır.', to: '/heritage/families', label: 'Sülaleleri Aç' },
};

/** İlk katkı adımı 7 günlük süreye bağlı: son hafta kaydolanların süresi dolmadığı için "en büyük kayıp" sayılmaz. */
function Funnel({ data }: { data: OnboardingFunnel }) {
  let worst: { key: string; label: string; lost: number } | null = null;
  for (let i = 1; i < data.steps.length; i += 1) {
    const s = data.steps[i];
    const lost = data.steps[i - 1].count - s.count;
    if (s.key !== 'FIRST_ACTION' && lost > 0 && (!worst || lost > worst.lost)) worst = { key: s.key, label: s.label, lost };
  }
  const act = worst ? STEP_ACTION[worst.key] : undefined;
  return (
    <Card title={`Kayıtta nerede kalıyorlar (son ${data.days} gün)`}
      takeaway={worst ? `En büyük kayıp "${worst.label}" adımında: ${nn(worst.lost)} kişi` : 'Kayıt adımlarında kayıp yok'}
      note={act?.text} action={act && <Go to={act.to}>{act.label}</Go>}>
      <Rows max={data.cohortSize} rows={data.steps.map((s) => ({ key: s.key, label: s.label, value: s.count, text: `${nn(s.count)} · %${pct(s.count, data.cohortSize)}`, mark: s.key === worst?.key }))} />
    </Card>
  );
}

const SIGNUP: Record<string, string> = { identity: 'Ad ve telefon', race: 'Köken', family: 'Köy ve sülale' };

/** Kayıt ekranını açıp o adımı bitirmeden bırakanlar. */
function SignupSteps({ steps }: { steps: NonNullable<GrowthOverview['signupSteps']> }) {
  const rows = steps.map((s) => ({ ...s, left: Math.max(0, s.viewed - s.completed - s.skipped) }));
  const worst = [...rows].sort((a, b) => b.left - a.left)[0];
  const missing = steps.find((s) => s.step === 'family')?.noResult ?? 0;
  return (
    <Card title="Kayıt ekranında hangi adımda bırakıyorlar (son 30 gün)"
      takeaway={worst.left > 0 ? `En çok "${SIGNUP[worst.step]}" adımında bırakıldı: ${nn(worst.left)} kişi` : 'Adımı yarıda bırakan yok'}
      note={missing > 0 ? `${nn(missing)} kişi köyünü ya da sülalesini arayıp bulamadı. Öneriler inceleme kuyruğunda.` : undefined}
      action={missing > 0 ? <Go to="/heritage/desk">Önerileri İncele</Go> : undefined}>
      <Rows rows={rows.map((s) => ({ key: s.step, label: SIGNUP[s.step], value: s.viewed, text: `${nn(s.viewed)} gördü · ${nn(s.left)} bıraktı`, mark: s.left > 0 && s.step === worst.step }))} />
    </Card>
  );
}

function Actions({ data }: { data: GrowthOverview }) {
  const rows = data.actions.filter((a) => a.people > 0 && ACTION[a.key]);
  const base = data.weekly.value;
  const top = rows[0];
  return (
    <Card title="Son 7 günde ne yaptılar"
      takeaway={top ? `En çok yapılan: ${ACTION[top.key].toLocaleLowerCase('tr-TR')} (${nn(top.people)} kişi)` : 'Son 7 günde kayıtlı bir işlem yok'}
      note={`Karşılaştırma için: bu sürede ${nn(base)} kişi uygulamayı açtı.`} action={<Go to="/engagement/product-analytics">Ekranları İncele</Go>}>
      <Rows rows={rows.map((a) => {
        const c = change(a.people, a.previousPeople);
        // Küçük sayılarda yüzde yanıltır.
        return { key: a.key, label: ACTION[a.key], value: a.people, text: c && (a.previousPeople ?? 0) >= 20 ? `${nn(a.people)} · ${c}` : nn(a.people) };
      })} />
    </Card>
  );
}

function Platforms({ data }: { data: GrowthOverview }) {
  const rows = data.platforms.filter((p) => p.people30 > 0).map((p) => ({ ...p, share: pct(p.people7, p.people30), name: PLATFORM[p.platform] ?? p.platform }));
  const sorted = [...rows].sort((a, b) => a.share - b.share);
  const gap = rows.length > 1 ? sorted[sorted.length - 1].share - sorted[0].share : 0;
  return (
    <Card title="Telefona göre: son 30 günde açanların kaçı bu hafta da açtı"
      takeaway={rows.length === 0 ? 'Veri yok' : gap >= 10 ? `${sorted[0].name} kullananlar daha az geri geliyor` : 'iPhone ve Android arasında belirgin fark yok'}
      note={gap >= 10 ? `${sorted[0].name} sürümündeki açılışı ve bildirimleri denetleyin.` : undefined}
      action={<Go to="/engagement/product-analytics">Kullanımı İncele</Go>}>
      <Rows max={100} rows={rows.map((p) => ({ key: p.platform, label: p.name, value: p.share, text: `${nn(p.people7)} / ${nn(p.people30)} · %${p.share}`, mark: gap >= 10 && p.name === sorted[0].name }))} />
    </Card>
  );
}

function Pushes({ data }: { data: GrowthOverview }) {
  const sent = data.pushes.reduce((s, p) => s + p.sent, 0), back = data.pushes.reduce((s, p) => s + p.returned, 0);
  return (
    <Card title="Hatırlatma bildirimleri işe yarıyor mu (son 30 gün)" takeaway={`${nn(sent)} bildirimden sonra ${nn(back)} kişi üç gün içinde açtı`}
      note="Bildirim gitmese de açacak olanlar bu sayının içindedir.">
      <Rows max={100} rows={data.pushes.map((p) => ({ key: p.campaign, label: PUSH[p.campaign] ?? p.campaign, value: pct(p.returned, p.sent), text: `${nn(p.returned)} / ${nn(p.sent)} · %${pct(p.returned, p.sent)}` }))} />
    </Card>
  );
}
