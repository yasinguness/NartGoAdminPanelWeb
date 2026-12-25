/**
 * Finans, güvenlik, büyüme ve rapor sayfalarının ortak çerçevesi:
 * başlık, sağda sayfanın seçicileri ve yenileme, veri gelmezse uyarı.
 */
import { ReactNode } from 'react';
import { CircularProgress, IconButton, Tooltip } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import PageContainer from './Page/PageContainer';
import PageHeader from './Page/PageHeader';
import LoadError from './Feedback/LoadError';

interface AdminShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Sağdaki seçiciler ve düğmeler; yenileme düğmesi bunların sonuna gelir. */
  actions?: ReactNode;
  isFetching?: boolean;
  lastUpdatedAt?: number | null;
  onRefresh?: () => void;
  showEmptyDataAlert?: boolean;
  emptyDataMessage?: string;
  onEmptyDataRetry?: () => void;
}

export default function AdminShell({
  title, subtitle, children, actions, isFetching, lastUpdatedAt, onRefresh,
  showEmptyDataAlert, emptyDataMessage, onEmptyDataRetry,
}: AdminShellProps) {
  const updated = lastUpdatedAt
    ? `Yenile (son: ${new Date(lastUpdatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`
    : 'Yenile';

  return (
    <PageContainer>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {actions}
            {onRefresh && (
              <Tooltip title={updated}>
                <span>
                  <IconButton onClick={onRefresh} disabled={isFetching} size="small" aria-label="Yenile"
                    sx={{ width: 36, height: 36, border: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
                    {isFetching ? <CircularProgress size={16} /> : <RefreshIcon sx={{ fontSize: 18 }} />}
                  </IconButton>
                </span>
              </Tooltip>
            )}
          </>
        }
      />
      {showEmptyDataAlert && (
        <LoadError message={emptyDataMessage} onRetry={onEmptyDataRetry} sx={{ mb: 3 }} />
      )}
      {children}
    </PageContainer>
  );
}
