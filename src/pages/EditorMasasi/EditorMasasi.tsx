/**
 * Editör Masası: içerikle ilgili her işin tek yeri (docs/plan/nartgo-icerik-merkezi.md §3b, nartgo-editor-masasi.md).
 * Sekmeler: Plan (Editor's Desk, Berk'in ayrı uygulaması, iframe) · Projeler (araştırma, paket, onay, yayın sonucu) ·
 * Makaleler · Dış Kaynak · Paylaşım (Desk Instagram kuyruğu) · Performans · Hesap.
 * Sekme adreste tutulur (?tab=). Eski adresler buraya yönlenir: /editors-desk, /instagram-queue, /instagram-analytics,
 * /content, /content/ingest, /icerik-merkezi. Makale düzenleme ekranı tam sayfa kalır, geri dönüşü Makaleler sekmesidir.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, LinearProgress, Tab, Tabs } from '@mui/material';
import EditorsDesk from '../EditorsDesk/EditorsDesk';
import InstagramQueue from '../EditorsDesk/InstagramQueue';
import InstagramAnalytics from '../InstagramAnalytics/InstagramAnalytics';
import PerformanceTab from './PerformanceTab';

const IcerikMerkezi = lazy(() => import('../IcerikMerkezi/IcerikMerkezi'));
const ContentList = lazy(() => import('../Content/ContentList'));
const ContentIngest = lazy(() => import('../Content/ContentIngest'));

const EDITOR_TABS = [
  { key: 'plan', label: 'Plan' },
  { key: 'projeler', label: 'Projeler' },
  { key: 'makaleler', label: 'Makaleler' },
  { key: 'kaynak', label: 'Dış Kaynak' },
  { key: 'paylasim', label: 'Paylaşım' },
  { key: 'performans', label: 'Performans' },
  { key: 'hesap', label: 'Hesap' },
] as const;
type TabKey = (typeof EDITOR_TABS)[number]['key'];

/** Kendi sayfa dolgusu olan sekmeler; geri kalanlar burada dolgu alır. */
const OWN_PADDING: ReadonlySet<TabKey> = new Set(['projeler', 'makaleler', 'kaynak']);

const TAB_BAR = 48;

export default function EditorMasasi() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: TabKey = EDITOR_TABS.some(t => t.key === raw) ? (raw as TabKey) : 'plan';
  // Desk yalnız Plan ilk açıldığında yüklenir; sonra açık kalır (yeniden yüklenip yazılanı kaybetmesin).
  const [deskMounted, setDeskMounted] = useState(tab === 'plan');
  useEffect(() => { if (tab === 'plan') setDeskMounted(true); }, [tab]);

  return (
    <Box>
      <Box sx={{ height: TAB_BAR, borderBottom: 1, borderColor: 'divider', px: 1 }}>
        <Tabs value={tab} onChange={(_, v: TabKey) => setParams({ tab: v }, { replace: true })} variant="scrollable" scrollButtons="auto">
          {EDITOR_TABS.map(t => <Tab key={t.key} value={t.key} label={t.label} sx={{ minHeight: TAB_BAR }} />)}
        </Tabs>
      </Box>
      {deskMounted && (
        <Box sx={{ display: tab === 'plan' ? 'block' : 'none' }}>
          <EditorsDesk height={`calc(100vh - 64px - ${TAB_BAR}px)`} />
        </Box>
      )}
      {tab !== 'plan' && (
        <Box sx={OWN_PADDING.has(tab) ? undefined : { p: { xs: 2, md: 3 } }}>
          <Suspense fallback={<LinearProgress />}>
            {tab === 'projeler' && <IcerikMerkezi />}
            {tab === 'makaleler' && <ContentList />}
            {tab === 'kaynak' && <ContentIngest />}
            {tab === 'paylasim' && <InstagramQueue />}
            {tab === 'performans' && <PerformanceTab />}
            {tab === 'hesap' && <InstagramAnalytics />}
          </Suspense>
        </Box>
      )}
    </Box>
  );
}
