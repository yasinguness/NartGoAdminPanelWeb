import { parseSong, type TitlePair } from './musicTitles';
import { titleFromFile, type AudioTags } from './audioTags';

interface Candidate extends TitlePair { key: string; file?: File; url?: string }
interface Local { key: string; file: File; tags: AudioTags }

const sourceTitle = (row: TitlePair) => row.titleCyrl || row.titleLatn;
const normalize = (value: string) => value.normalize('NFC').toLowerCase().replace(/[\s._–—-]+/g, ' ').trim();

/** Eşleşme iki yönde de tekil değilse seçimi editöre bırak. */
export function matchFiles(rows: Candidate[], files: Local[]) {
  const matches = new Map<string, Local>();
  const remote = rows.filter((row) => row.url && !row.file);
  const titles = files.map(({ tags, file }) => normalize(sourceTitle(parseSong(tags.title || titleFromFile(file.name), tags.artist))));
  for (const row of remote) {
    const title = normalize(sourceTitle(row));
    if (!title || remote.filter((r) => normalize(sourceTitle(r)) === title).length !== 1) continue;
    const i = titles.indexOf(title);
    if (i >= 0 && titles.lastIndexOf(title) === i) matches.set(row.key, files[i]);
  }
  return matches;
}
