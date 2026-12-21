import { Box, ButtonBase, CircularProgress, Tooltip } from '@mui/material';
import { alpha } from '@mui/material/styles';

interface Props {
  live: boolean;
  label: string;
  onToggle: () => void;
  busy?: boolean;
  disabled?: boolean;
  opensDialog?: boolean;
}

/** Sunucunun onayladığı durumu gösterir. Hızlı erişim yalnız yayın penceresini açar. */
export default function PublishSwitch({ live, label, onToggle, busy, disabled, opensDialog }: Props) {
  const action = opensDialog ? 'Yayın kontrolünü aç' : live ? 'Yayından kaldır' : 'Yayına al';
  return (
    <Tooltip title={disabled || busy ? '' : action}>
      <span>
        <ButtonBase
          role={opensDialog ? 'button' : 'switch'}
          aria-haspopup={opensDialog ? 'dialog' : undefined}
          aria-checked={opensDialog ? undefined : live}
          aria-label={opensDialog ? `${label}, ${live ? 'yayında' : 'yayında değil'}, ${action}` : label}
          aria-busy={busy}
          disabled={disabled || busy}
          onClick={onToggle}
          sx={(theme) => {
            const accent = live ? theme.palette.success.main : theme.palette.text.secondary;
            return {
              display: 'inline-flex', gap: 1, alignItems: 'center', whiteSpace: 'nowrap',
              px: 1.25, minHeight: 36, borderRadius: 5, border: '1px solid',
              fontSize: 13, fontWeight: 600, color: live ? 'success.dark' : 'text.secondary',
              borderColor: alpha(accent, 0.32), bgcolor: alpha(accent, 0.065),
              '&:hover': { bgcolor: alpha(accent, 0.13) },
              '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
              '&.Mui-disabled': { opacity: 0.55 },
            };
          }}
        >
          <Box component="span" aria-hidden sx={{
            width: 32, height: 18, borderRadius: 5, p: '2px', boxSizing: 'border-box',
            bgcolor: live ? 'success.main' : 'action.disabled', transition: 'background-color 150ms',
          }}>
            <Box component="span" sx={{
              display: 'grid', placeItems: 'center', width: 14, height: 14, bgcolor: 'common.white', borderRadius: '50%',
              boxShadow: 1, transform: live ? 'translateX(14px)' : 'none', transition: 'transform 150ms',
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}>
              {busy && <CircularProgress size={10} />}
            </Box>
          </Box>
          {live ? 'Yayında' : 'Yayına Al'}
        </ButtonBase>
      </span>
    </Tooltip>
  );
}
