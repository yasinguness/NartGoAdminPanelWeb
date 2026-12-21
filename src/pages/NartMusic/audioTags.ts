import type { Person } from '../../services/musicService';
import { musicService } from '../../services/musicService';

export const MAX_AUDIO = 200 * 1024 * 1024;
export const isAudioFile = (f: File) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|ogg|opus|aac)$/i.test(f.name);

/** Dosya adından başlık önerisi: uzantı, baştaki sıra numarası ve alt çizgiler atılır. */
export const titleFromFile = (name: string) =>
  name.replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]+/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

export const hasCyrillic = (s: string) => /\p{Script=Cyrillic}/u.test(s);

/** Tarayıcı bazı dosyaların türünü boş ya da farklı adla verir; sunucunun tanıdığı ada çevrilir. */
const AUDIO_TYPE: Record<string, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/opus',
};
export const withAudioType = (f: File) => {
  const type = AUDIO_TYPE[f.name.split('.').pop()?.toLowerCase() ?? ''];
  return type && type !== f.type ? new File([f], f.name, { type }) : f;
};

export interface AudioTags {
  title?: string; artist?: string; album?: string; albumArtist?: string; year?: number; track?: number; disk?: number;
  durationMs?: number; cover?: File;
}

const PLACEHOLDER = /^(unknown|bilinmeyen|untitled)\b|^track\s*\d*$/i;
const real = (s?: string) => (s && s.trim() && !PLACEHOLDER.test(s.trim()) ? s.trim() : undefined);

/** Dosyanın içine yazılmış ad, sanatçı, albüm, sıra ve kapak. Okunamazsa boş döner; ekran dosya adını kullanır. */
export async function readAudioTags(file: File): Promise<AudioTags> {
  try {
    const { parseBlob } = await import('music-metadata');
    const { common, format } = await parseBlob(file);
    const pic = common.picture?.find((p) => /^image\/(jpe?g|png|webp)$/i.test(p.format));
    const type = pic?.format.toLowerCase().replace('jpg', 'jpeg');
    return {
      title: real(common.title), artist: real(common.artist), album: real(common.album), albumArtist: real(common.albumartist),
      year: common.year && common.year >= 1800 && common.year <= 2100 ? common.year : undefined,
      track: common.track.no ?? undefined, disk: common.disk.no ?? undefined,
      durationMs: format.duration ? Math.round(format.duration * 1000) : undefined,
      cover: pic && type ? new File([new Uint8Array(pic.data)], `kapak.${type.split('/')[1]}`, { type }) : undefined,
    };
  } catch {
    return {};
  }
}

/** Adı aynı olan kişi varsa onu, yoksa yeni açılanı döner. `cache` aynı adı iki kez açmamak için. */
export async function resolvePerson(value: Person | string | null, cache: Map<string, string>): Promise<string | null> {
  if (value && typeof value === 'object') return value.id;
  const name = value?.trim();
  if (!name) return null;
  const key = name.toLocaleLowerCase('tr');
  const known = cache.get(key);
  if (known) return known;
  const { items } = await musicService.persons(name, 0, 50);
  const same = items.find((p) => p.displayName.trim().toLocaleLowerCase('tr') === key);
  const id = same?.id ?? (await musicService.createPerson({ displayName: name })).id;
  cache.set(key, id);
  return id;
}
