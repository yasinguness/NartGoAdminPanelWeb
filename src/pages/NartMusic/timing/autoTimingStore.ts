/** Yapıştırılan ChatGPT yanıtı bu tarayıcıda saklanır; stüdyoya aktarılınca silinir. */
export const autoAnswerKey = (recordingId: string) => `nartmusic.autotiming.answer.${recordingId}`;
/** Söz Ekle'ye yapıştırılan ChatGPT yanıtı; kaydedilince silinir. */
export const lyricAnswerKey = (recordingId: string) => `nartmusic.lyrics.answer.${recordingId}`;
