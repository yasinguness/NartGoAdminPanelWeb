import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { Box, Button, Skeleton, Stack, Typography } from '@mui/material';

/** Yayından sonra açık kalan sekme eski dosyayı ister ve bulamaz; tek çare yenilemektir. */
const isOldBuild = (e: Error) => /dynamically imported module|Importing a module script failed|Loading chunk/i.test(e.message);

interface Props { children: ReactNode }

/**
 * Bir sayfada hata olursa yalnız o sayfanın yeri değişir; menü ve üst çubuk
 * çalışmaya devam eder. Kabuk bunu adrese göre anahtarlar, başka sayfaya
 * geçince hata kendiliğinden temizlenir.
 */
class Boundary extends Component<Props, { error: Error | null }> {
    state = { error: null as Error | null };

    static getDerivedStateFromError(error: Error) { return { error }; }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('Sayfa hatası', error, info.componentStack);
    }

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        const old = isOldBuild(error);
        return (
            <Stack alignItems="center" justifyContent="center" spacing={1.5} sx={{ minHeight: '60vh', textAlign: 'center', px: 2 }}>
                <Typography variant="h5" component="h1">{old ? 'Panel güncellendi' : 'Bu sayfa açılamadı'}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 440 }}>
                    {old
                        ? 'Açık kalan sekme eski sürümde. Sayfayı yenileyince yeni sürüm açılır.'
                        : 'Beklenmeyen bir hata oldu. Yeniden deneyin; menüdeki diğer sayfalar çalışmaya devam eder.'}
                </Typography>
                <Stack direction="row" spacing={1}>
                    {!old && <Button variant="contained" onClick={() => this.setState({ error: null })}>Tekrar Dene</Button>}
                    <Button variant={old ? 'contained' : 'outlined'} onClick={() => window.location.reload()}>Sayfayı Yenile</Button>
                </Stack>
                {!old && (
                    <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 560, overflowWrap: 'anywhere' }}>
                        Yazılım ekibine iletmek için: {error.message}
                    </Typography>
                )}
            </Stack>
        );
    }
}

function PageSkeleton() {
    return (
        <Box aria-busy aria-label="Sayfa yükleniyor">
            <Skeleton variant="text" width={220} height={38} />
            <Skeleton variant="text" width={360} height={22} sx={{ mb: 3 }} />
            <Skeleton variant="rounded" height={52} sx={{ mb: 2 }} />
            <Skeleton variant="rounded" height={360} />
        </Box>
    );
}

export default function PageBoundary({ children }: Props) {
    return (
        <Boundary>
            <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </Boundary>
    );
}
