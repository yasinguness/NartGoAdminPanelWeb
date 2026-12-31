import type { ServiceHealth } from './executiveTypes';

const PART: Record<string, string> = {
  db: 'veritabanı', redis: 'Redis', mail: 'e-posta sunucusu', diskSpace: 'disk alanı', hikari: 'veritabanı bağlantıları',
  discoveryComposite: 'servis kaydı', eureka: 'servis kaydı', kafka: 'Kafka',
};

/** Sunucu sorunlu servisi iki kez ölçer; buraya düşen sorun sürüyor demektir. */
export function serviceIssueText(s: ServiceHealth): string {
  if (s.issue === 'SLOW' || (!s.issue && s.status === 'degraded')) {
    return s.latencyMs == null ? 'Yavaş Yanıt Veriyor' : `Yavaş Yanıt Veriyor (${(s.latencyMs / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sn)`;
  }
  if (s.issue === 'UNHEALTHY') {
    const parts = (s.failedComponents ?? []).map((c) => PART[c] ?? c);
    return parts.length ? `Çalışıyor, Bir Parçası Sorunlu (${parts.join(', ')})` : 'Çalışıyor, Kendini Sorunlu Bildiriyor';
  }
  return 'Yanıt Vermiyor';
}
