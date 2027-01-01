import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, LinearProgress, Link, Paper, Skeleton, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, Tabs, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { EmptyState, NumberStrip } from '../../../components/Data';
import LoadError from '../../../components/Feedback/LoadError';
import { PageContainer, PageHeader, PageSection } from '../../../components/Page';
import { useBroadcastAudience, useBroadcastList, useMemberCoverage } from '../../../hooks/useBroadcasts';
import type { AudienceQuery, Broadcast, BroadcastStatus } from '../../../services/notification/broadcastService';
import { apiErrorMessage } from '../../../utils/apiError';
import { formatDateTime } from '../../../utils/dateUtils';
import { STATUS, audienceText, n, notReached } from './labels';
import { useBroadcastActions } from './useBroadcastActions';

const PAGE = 20;
const EVERYONE: AudienceQuery = { audience: 'EVERYONE', platform: 'ALL', urgent: false, emails: [], at: null };
const TABS: { key: string; label: string; status: BroadcastStatus[]; empty: string }[] = [
  { key: 'hepsi', label: 'Hepsi', status: [], empty: 'Henüz bildirim göndermediniz' },
  { key: 'planli', label: 'Planlananlar', status: ['SCHEDULED'], empty: 'Planlanan bildirim yok' },
  { key: 'taslak', label: 'Taslaklar', status: ['DRAFT'], empty: 'Taslak yok' },
  { key: 'gonderilen', label: 'Gönderilenler', status: ['SENDING', 'SENT', 'PARTIAL'], empty: 'Gönderilen bildirim yok' },
  { key: 'sorunlu', label: 'Sorunlu', status: ['PARTIAL', 'FAILED'], empty: 'Sorunlu gönderim yok' },
];

/** Telefon Bildirimleri: şu an kaç telefona ulaşılabildiği ve bütün gönderimler. */
export default function PhoneNotifications() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('sekme')) ?? TABS[0];
  const [page, setPage] = useState(0);
  const list = useBroadcastList(page, PAGE, tab.status);
  const reach = useBroadcastAudience(EVERYONE, true);
  const actions = useBroadcastActions();
  const c = reach.isError ? null : reach.data;
  const value = (pick: (x: NonNullable<typeof c>) => number) => (c ? n(pick(c)) : c);

  const newButton = <Button data-edit variant="contained" startIcon={<AddIcon />} component={RouterLink} to="/notifications/new">Yeni Bildirim</Button>;
  return (
    <PageContainer>
      <PageHeader title="Telefon Bildirimleri" subtitle="Uygulaması olan telefonlara bildirim gönderin, planlayın ve sonucunu görün." actions={newButton} />
      <Stack spacing={2.5}>
        {reach.isError && <LoadError message={apiErrorMessage(reach.error, 'Ulaşılabilen telefon sayısı alınamadı.')} onRetry={() => void reach.refetch()} />}
        <NumberStrip items={[
          { label: 'Ulaşılabilen Telefon', value: value((x) => x.devices), hint: '"Herkes" seçilince gidecek sayı' },
          { label: 'Üye', value: value((x) => x.people), hint: c ? `${n(c.memberDevices)} telefonda` : undefined },
          { label: 'Giriş Yapılmamış Telefon', value: value((x) => x.guestDevices) },
          { label: 'Bildirimi Kapatan Üye', value: value((x) => x.optedOutPeople), hint: 'yalnız acil duyuru gider' },
        ]} />

        <Coverage />

        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          <Tabs value={tab.key} variant="scrollable" allowScrollButtonsMobile sx={{ px: 1, borderBottom: 1, borderColor: 'divider' }}
            onChange={(_, key: string) => { setPage(0); setParams(key === 'hepsi' ? {} : { sekme: key }, { replace: true }); }}>
            {TABS.map((t) => (
              <Tab key={t.key} value={t.key} label={t.key === 'sorunlu' && list.data?.attention ? `${t.label} (${n(list.data.attention)})` : t.label} />
            ))}
          </Tabs>
          {list.isError && list.data && <Alert severity="warning">Liste yenilenemedi; gösterilen bilgi eski olabilir.</Alert>}
          {list.isError && !list.data ? (
            <LoadError sx={{ m: 2 }} message={apiErrorMessage(list.error, 'Bildirimler şu an alınamadı.')} onRetry={() => void list.refetch()} />
          ) : list.data && list.data.items.length === 0 ? (
            <EmptyState compact title={tab.empty} description={tab.key === 'hepsi' ? 'İlk bildirimi hazırlayın; göndermeden önce kendi telefonunuzda deneyebilirsiniz.' : undefined}
              action={tab.key === 'hepsi' ? newButton : undefined} />
          ) : (
            <>
              <TableContainer sx={{ opacity: list.isPlaceholderData ? 0.5 : 1 }} aria-busy={list.isFetching}>
                <Table sx={{ minWidth: 760 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Bildirim</TableCell><TableCell>Kime</TableCell><TableCell>Durum</TableCell>
                      <TableCell align="right">Gönderilen</TableCell><TableCell align="right">Ulaşmayan</TableCell><TableCell align="right">Açan</TableCell><TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {!list.data
                      ? Array.from({ length: 5 }, (_, i) => <TableRow key={i}>{Array.from({ length: 7 }, (__, j) => <TableCell key={j}><Skeleton /></TableCell>)}</TableRow>)
                      : list.data.items.map((b) => <Item key={b.id} b={b} actions={actions} />)}
                  </TableBody>
                </Table>
              </TableContainer>
              {list.data && list.data.total > PAGE && (
                <TablePagination component="div" count={list.data.total} page={page} rowsPerPage={PAGE} rowsPerPageOptions={[PAGE]} onPageChange={(_, p) => setPage(p)}
                  labelDisplayedRows={({ from, to, count }) => `${from}-${to} / ${count}`} />
              )}
            </>
          )}
        </Paper>
      </Stack>
    </PageContainer>
  );
}

/** Üye sayısı ile ulaşılabilen kişi sayısı arasındaki fark, sebebiyle. */
function Coverage() {
  const query = useMemberCoverage();
  const c = query.data;
  if (query.isError) return <LoadError message={apiErrorMessage(query.error, 'Ulaşılamayan üye dökümü alınamadı.')} onRetry={() => void query.refetch()} />;
  const rows: [string, number | undefined, string][] = [
    ['Bildirim gidebilen', c?.reachable, 'Açık telefon kaydı var.'],
    [`Son ${c?.days ?? 90} günde uygulamayı açmış, telefonu kayıtlı değil`, c?.openedNoPhone, 'Uygulamayı yeniden açınca telefonu kaydolur.'],
    [`${c?.days ?? 90} gündür açmamış, telefonu kayıtlı değil`, c?.notOpenedNoPhone, 'Çoğu uygulamayı silmiş ya da hiç kurmamış olabilir. E-posta ile ulaşılabilir.'],
    ['Bildirimi uygulamadan kapatmış', c?.optedOut, 'Yalnız acil duyuru gider.'],
  ];
  return (
    <PageSection title={c ? `${n(c.members)} Üyenin Kaçına Ulaşılıyor` : 'Üyelerin Kaçına Ulaşılıyor'}>
      <Table size="small" aria-busy={query.isLoading}>
        <TableBody>
          {rows.map(([label, count, note]) => (
            <TableRow key={note} sx={{ '&:last-child td': { border: 0 } }}>
              <TableCell sx={{ pl: 0 }}>{label}<Typography variant="caption" color="text.secondary" component="p">{note}</Typography></TableCell>
              <TableCell align="right" sx={{ pr: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {count === undefined ? <Skeleton width={56} sx={{ ml: 'auto' }} /> : `${n(count)} kişi`}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PageSection>
  );
}

function Item({ b, actions }: { b: Broadcast; actions: ReturnType<typeof useBroadcastActions> }) {
  const r = b.results;
  const number = (v: number) => (r.total > 0 ? n(v) : '');
  const when = b.status === 'SCHEDULED' ? b.scheduledAt : b.startedAt ?? b.createdAt;
  return (
    <TableRow hover>
      <TableCell sx={{ maxWidth: 340 }}>
        <Link component={RouterLink} to={`/notifications/${b.id}`} underline="hover" color="text.primary" sx={{ fontWeight: 600, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.title}</Link>
        <Typography variant="body2" color="text.secondary" noWrap>{b.body}</Typography>
      </TableCell>
      <TableCell>{audienceText(b)}{b.urgent && <Typography variant="caption" color="warning.main" component="p">Acil Duyuru</Typography>}</TableCell>
      <TableCell>
        <Chip size="small" label={STATUS[b.status].label} color={STATUS[b.status].color} />
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5, whiteSpace: 'nowrap' }}>{formatDateTime(when)}</Typography>
        {b.status === 'SENDING' && <Box sx={{ mt: 0.5 }}><LinearProgress variant={r.total ? 'determinate' : 'indeterminate'} value={r.total ? (100 * (r.total - r.waiting)) / r.total : undefined} aria-label="Gönderim ilerlemesi" /></Box>}
      </TableCell>
      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{number(r.accepted)}</TableCell>
      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{number(notReached(b) + r.stopped)}</TableCell>
      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{number(r.opened)}</TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        {b.needsAttention && <Button data-edit size="small" disabled={actions.busy} onClick={() => actions.acknowledge(b)}>Gördüm</Button>}
        {(b.status === 'DRAFT' || b.status === 'SCHEDULED') && <Button data-edit size="small" component={RouterLink} to={`/notifications/${b.id}/edit`}>Düzenle</Button>}
        {b.status === 'SCHEDULED' && <Button data-edit size="small" color="error" disabled={actions.busy} onClick={() => void actions.cancel(b)}>İptal Et</Button>}
        {b.status === 'SENDING' && <Button data-edit size="small" color="error" disabled={actions.busy} onClick={() => void actions.cancel(b)}>Durdur</Button>}
        {b.status === 'DRAFT' && <Button data-edit size="small" color="error" disabled={actions.busy} onClick={() => void actions.remove(b)}>Sil</Button>}
      </TableCell>
    </TableRow>
  );
}
