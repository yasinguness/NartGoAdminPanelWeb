import { Link as RouterLink } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import type { NavTab } from '../../config/nav/types';

/** Aynı işin öteki sayfaları (menüde tek satır olanlar). Sekmeler gerçek bağlantıdır. */
export default function SectionTabs({ tabs, active, badges, flush }: {
    tabs: NavTab[]; active: string; badges: Record<string, number>;
    /** Kendi kenar boşluğunu yöneten tam ekran sayfalarda. */
    flush?: boolean;
}) {
    return (
        <Tabs value={active} variant="scrollable" allowScrollButtonsMobile aria-label="Bölüm sayfaları"
            sx={{ mb: flush ? 0 : 2.5, px: flush ? 2 : 0, minHeight: 44, bgcolor: flush ? 'background.paper' : undefined }}>
            {tabs.map((t) => (
                <Tab
                    key={t.path} value={t.path} component={RouterLink} to={t.path}
                    label={(
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                            {t.text}
                            {!!badges[t.path] && (
                                <Box component="span" aria-label={`${badges[t.path]} bekleyen`} sx={{
                                    minWidth: 20, px: 0.75, borderRadius: 1, bgcolor: 'rgba(220,38,38,0.10)', color: '#B91C1C',
                                    fontSize: 12, fontWeight: 700, lineHeight: '20px', textAlign: 'center',
                                }}>
                                    {badges[t.path] > 99 ? '99+' : badges[t.path]}
                                </Box>
                            )}
                        </Box>
                    )}
                />
            ))}
        </Tabs>
    );
}
