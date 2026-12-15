/** Alt üye işyerinin sahibini adıyla aratıp seçtirir. Kayıt numarası hiç gösterilmez. */
import { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Avatar, Box, CircularProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { subMerchantOwnerService } from '../../services/subMerchant/subMerchantOwnerService';
import { SubMerchantOwner, SubMerchantOwnerType } from '../../types/subMerchant';
import { OWNER_TYPE_LABELS } from './subMerchantUtils';

const MIN_CHARS = 2;

const SEARCH_LABELS: Record<SubMerchantOwnerType, string> = {
  ASSOCIATION: 'Dernek adı',
  BUSINESS: 'İşletme adı',
  INDIVIDUAL: 'Kişinin adı veya e-postası',
};

interface OwnerPickerProps {
  ownerType: SubMerchantOwnerType;
  onOwnerTypeChange: (ownerType: SubMerchantOwnerType) => void;
  onSelect: (owner: SubMerchantOwner) => void;
  error?: string;
}

export default function OwnerPicker({ ownerType, onOwnerTypeChange, onSelect, error }: OwnerPickerProps) {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<SubMerchantOwner[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const term = input.trim();

  useEffect(() => {
    setOptions([]);
    setFailed(false);
    if (term.length < MIN_CHARS) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const found = await subMerchantOwnerService.search(ownerType, term);
        if (!cancelled) setOptions(found);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ownerType, term]);

  return (
    <Stack spacing={2}>
      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        value={ownerType}
        onChange={(_, next: SubMerchantOwnerType | null) => {
          if (next) {
            setInput('');
            onOwnerTypeChange(next);
          }
        }}
        aria-label="Sahip türü"
      >
        {(Object.keys(OWNER_TYPE_LABELS) as SubMerchantOwnerType[]).map((type) => (
          <ToggleButton key={type} value={type} sx={{ px: 3, textTransform: 'none' }}>
            {OWNER_TYPE_LABELS[type]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Autocomplete
        key={ownerType}
        value={null}
        options={options}
        loading={loading}
        inputValue={input}
        onInputChange={(_, next, reason) => {
          if (reason !== 'reset') setInput(next);
        }}
        onChange={(_, owner) => owner && onSelect(owner)}
        filterOptions={(all) => all}
        getOptionLabel={(owner) => owner.displayName}
        isOptionEqualToValue={(a, b) => a.ownerId === b.ownerId}
        noOptionsText={term.length < MIN_CHARS ? 'En az 2 harf yazın' : 'Kayıt bulunamadı'}
        loadingText="Aranıyor"
        sx={{ maxWidth: 560 }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={SEARCH_LABELS[ownerType]}
            error={Boolean(error)}
            helperText={error}
            InputProps={{
              ...params.InputProps,
              endAdornment: (
                <>
                  {loading && <CircularProgress size={18} />}
                  {params.InputProps.endAdornment}
                </>
              ),
            }}
          />
        )}
        renderOption={(props, owner) => (
          <Box component="li" {...props} key={owner.ownerId}>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
              <Avatar src={owner.imageUrl} sx={{ width: 36, height: 36 }}>{owner.displayName[0]}</Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} noWrap>{owner.displayName}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap component="div">{owner.subtitle}</Typography>
              </Box>
            </Stack>
          </Box>
        )}
      />
      {failed && <Alert severity="error">Arama yapılamadı. Biraz sonra yeniden deneyin.</Alert>}
    </Stack>
  );
}
