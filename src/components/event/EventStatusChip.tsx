import { Chip, ChipProps } from '@mui/material';
import { EventResponseDTO } from '../../types/events/eventModel';
import { EVENT_PHASE, eventPhase } from '../../utils/eventStatus';

interface Props {
  event: Pick<EventResponseDTO, 'status' | 'eventTime' | 'endTime'>;
  size?: ChipProps['size'];
}

export default function EventStatusChip({ event, size = 'small' }: Props) {
  const phase = EVENT_PHASE[eventPhase(event)];
  return <Chip size={size} label={phase.label} color={phase.color} variant="outlined" sx={{ fontWeight: 600 }} />;
}
