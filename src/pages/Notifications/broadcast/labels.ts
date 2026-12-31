import type { ChipProps } from '@mui/material';
import type { AudienceCounts, Broadcast, BroadcastAudience, BroadcastPlatform, BroadcastStatus } from '../../../services/notification/broadcastService';

export const STATUS: Record<BroadcastStatus, { label: string; color: ChipProps['color'] }> = {
  DRAFT: { label: 'Taslak', color: 'default' },
  SCHEDULED: { label: 'Planlandı', color: 'info' },
  SENDING: { label: 'Gönderiliyor', color: 'warning' },
  SENT: { label: 'Gönderildi', color: 'success' },
  PARTIAL: { label: 'Kısmen Gönderildi', color: 'warning' },
  FAILED: { label: 'Gönderilemedi', color: 'error' },
  CANCELLED: { label: 'İptal Edildi', color: 'default' },
};

export const AUDIENCE: Record<BroadcastAudience, { label: string; hint: string }> = {
  EVERYONE: { label: 'Herkes', hint: 'Üyeler ve giriş yapılmamış telefonlar' },
  MEMBERS: { label: 'Yalnız Üyeler', hint: 'Giriş yapılmış telefonlar' },
  GUESTS: { label: 'Giriş Yapmamış Olanlar', hint: 'Uygulaması var, hesabı açık değil' },
  SELECTED: { label: 'Seçtiğim Kişiler', hint: 'Adıyla seçtiğiniz üyeler' },
};

export const PLATFORM: Record<BroadcastPlatform, string> = { ALL: 'Tüm Telefonlar', IOS: 'Yalnız iPhone', ANDROID: 'Yalnız Android' };

export const n = (value: number) => value.toLocaleString('tr-TR');

/** "2.710 üyeye ve giriş yapılmamış 1.444 telefona, toplam 4.845 telefona" */
export function reachSentence(c: AudienceCounts): string {
  const parts = [c.people > 0 && `${n(c.people)} üyeye`, c.guestDevices > 0 && `giriş yapılmamış ${n(c.guestDevices)} telefona`].filter(Boolean);
  return `${parts.join(' ve ')}, toplam ${n(c.devices)} telefona`;
}

export const audienceText = (b: Pick<Broadcast, 'audience' | 'platform' | 'emails'>) =>
  [b.audience === 'SELECTED' ? `Seçilen ${n(b.emails.length)} Kişi` : AUDIENCE[b.audience].label, b.platform !== 'ALL' && PLATFORM[b.platform]]
    .filter(Boolean).join(', ');

export const notReached = (b: Broadcast) => b.results.dead + b.results.rejected + b.results.temporary + b.results.unknown;
