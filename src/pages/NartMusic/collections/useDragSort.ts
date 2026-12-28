import { useState, type DragEvent } from 'react';

/**
 * Satırları tutamaçtan sürükleyerek sıralama. `row` satıra, `handle` tutamaca verilir;
 * bırakılacak yer satırın üstünde ya da altında çizgiyle görünür.
 */
export function useDragSort(onMove: (from: number, to: number) => void, disabled = false) {
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const end = () => { setFrom(null); setOver(null); };

  return {
    row: (i: number) => ({
      onDragOver: (e: DragEvent) => {
        if (from === null) return;
        e.preventDefault();
        if (over !== i) setOver(i);
      },
      onDrop: (e: DragEvent) => {
        if (from === null) return;
        e.preventDefault();
        if (from !== i) onMove(from, i);
        end();
      },
    }),
    handle: (i: number) => ({
      draggable: !disabled,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        const row = e.currentTarget.closest('[data-sort-row]');
        if (row) e.dataTransfer.setDragImage(row, 16, 16);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(i));
        setFrom(i);
      },
      onDragEnd: end,
    }),
    rowSx: (i: number) => ({
      opacity: from === i ? 0.4 : 1,
      boxShadow: (t: { palette: { primary: { main: string } } }) => {
        if (from === null || over !== i || from === i) return 'none';
        return `inset 0 ${from < i ? -2 : 2}px 0 ${t.palette.primary.main}`;
      },
    }),
  };
}
