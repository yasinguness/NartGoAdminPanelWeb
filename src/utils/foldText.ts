/** Türkçe harfe ve büyük küçük harfe bakmadan karşılaştırma: "koy" yazınca "Köy" bulunur. */
export const foldText = (s: string) =>
    s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
