/**
 * Tasarımcı düzenini koordinatlı salon planına çevirir (docs/plan/nartgo-koltuk-duzeni-mobil.md).
 *
 * Plan birimi bir koltuk aralığıdır: tasarımcının piksel koordinatları, sıra içindeki komşu koltuklar
 * arasındaki tipik mesafeye (medyan) bölünür. Koltuk `sıra + numara` ile tekil olmalı; iki blok aynı harfli
 * sırada aynı numarayı kullanıyorsa o blokların sıra adı blok adıyla ayrılır ("Sağ A") ve uyarı döner.
 * Kalıcı çözüm blokta "Numaralar soldaki bloktan devam etsin" seçeneğidir.
 */
import { SEAT_SIZE, type Seat, type SeatCategory, type VenueConfig } from './venueEngine';
import type { SeatPlan, SeatPlanSeat } from '../../types/tickets/seatPlan';

export interface VenuePlanResult {
  plan: SeatPlan;
  warnings: string[];
}

const DEFAULT_PITCH = 26;

function median(values: number[]): number {
  if (values.length === 0) return DEFAULT_PITCH;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Sıra içinde her koltuğun en yakın komşusuna uzaklığının medyanı. */
export function seatPitch(seats: Seat[]): number {
  const groups = new Map<string, Seat[]>();
  seats.forEach(s => {
    const k = `${s.sectionId}|${s.rowLabel}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(s);
  });
  const nearest: number[] = [];
  groups.forEach(list => {
    if (list.length < 2) return;
    list.forEach(a => {
      let best = Infinity;
      list.forEach(b => {
        if (a === b) return;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 0 && d < best) best = d;
      });
      if (best < Infinity) nearest.push(best);
    });
  });
  const m = median(nearest);
  // Mobil koltuğu birimin ~%87'si boyunda çizer; tasarımcı koltuğu SEAT_SIZE. Eğri sıralarda komşu mesafesi
  // koltuk boyundan küçük çıkabiliyor; birim koltuk boyundan küçük olursa mobilde koltuklar üst üste biner.
  const floor = SEAT_SIZE / 0.87;
  return m > floor ? m : floor;
}

const round = (v: number) => Math.round(v * 100) / 100;

export function venueToSeatPlan(venue: VenueConfig, seats: Seat[], categories: SeatCategory[]): VenuePlanResult {
  const warnings: string[] = [];
  const usable = seats;
  if (venue.standingZones?.length) {
    warnings.push('Ayakta alanlar koltuk planına girmez; bunlar için ayrı bilet türü kullanın.');
  }

  // 1) Sıra adı: (sıra, numara) çakışan bloklarda blok adı öne eklenir.
  const owners = new Map<string, Set<string>>();
  usable.forEach(s => {
    const k = `${s.rowLabel}#${s.seatNumber}`;
    if (!owners.has(k)) owners.set(k, new Set());
    owners.get(k)!.add(s.sectionId);
  });
  const clashing = new Set<string>(); // "sectionId|row"
  owners.forEach((secs, k) => {
    if (secs.size > 1) {
      const row = k.split('#')[0];
      // en soldaki blok adını korur, diğerleri ayrılır
      const ordered = [...secs].sort((a, b) => minX(usable, a) - minX(usable, b));
      ordered.slice(1).forEach(sec => clashing.add(`${sec}|${row}`));
    }
  });
  const sectionLabel = (id: string) => {
    const sec = venue.sections.find(s => s.id === id);
    return (sec?.blockLabel || sec?.name || 'Blok').trim();
  };
  const rowName = (s: Seat) =>
    clashing.has(`${s.sectionId}|${s.rowLabel}`) ? `${sectionLabel(s.sectionId)} ${s.rowLabel}`.slice(0, 20) : s.rowLabel;
  if (clashing.size > 0) {
    const names = [...new Set([...clashing].map(c => sectionLabel(c.split('|')[0])))];
    warnings.push(
      `${names.join(', ')} bloklarında numaralar soldaki blokla çakışıyor; sıra adlarına blok adı eklendi. ` +
      `Salondaki gibi tek numara dizisi için bu bloklarda "Numaralar soldaki bloktan devam etsin"i açın.`);
  }

  // 2) Koordinatlar: piksel → koltuk aralığı, sol üst köşe 0
  const pitch = seatPitch(usable);
  const st = venue.stage;
  const stageBox = st && st.width > 0 && st.height > 0
    ? { x: st.x - st.width / 2, y: st.y - st.height / 2, w: st.width, h: st.height } : null;
  const xs = usable.map(s => s.x);
  const ys = usable.map(s => s.y);
  if (stageBox) { xs.push(stageBox.x, stageBox.x + stageBox.w); ys.push(stageBox.y, stageBox.y + stageBox.h); }
  const hasAreas = venue.sections.length > 1;
  const ox = Math.min(...xs) - pitch;          // sıra harfine yer
  const oy = Math.min(...ys) - (hasAreas ? pitch * 2.2 : pitch); // blok adına yer
  const ux = (x: number) => round((x - ox) / pitch);
  const uy = (y: number) => round((y - oy) / pitch);

  const catName = (id: string) => categories.find(c => c.id === id)?.name ?? id;
  const planSeats: SeatPlanSeat[] = usable.map(s => ({
    row: rowName(s),
    number: s.seatNumber,
    x: ux(s.x),
    y: uy(s.y),
    category: catName(s.category),
    status: s.status === 'blocked' || s.status === 'disabled' ? 'blocked' : 'available',
  }));

  // 3) Etiketler: her blok-sıranın iki ucunda sıra harfi, blokların üstünde blok adı
  const labels: NonNullable<SeatPlan['labels']> = [];
  const rowGroups = new Map<string, Seat[]>();
  usable.forEach(s => {
    const k = `${s.sectionId}|${s.rowLabel}`;
    if (!rowGroups.has(k)) rowGroups.set(k, []);
    rowGroups.get(k)!.push(s);
  });
  rowGroups.forEach(list => {
    const left = list.reduce((a, b) => (b.x < a.x ? b : a));
    const right = list.reduce((a, b) => (b.x > a.x ? b : a));
    labels.push({ text: list[0].rowLabel, x: round(ux(left.x) - 1), y: uy(left.y), kind: 'row' });
    labels.push({ text: list[0].rowLabel, x: round(ux(right.x) + 1), y: uy(right.y), kind: 'row' });
  });
  if (hasAreas) {
    venue.sections.forEach(sec => {
      const list = usable.filter(s => s.sectionId === sec.id);
      if (list.length === 0) return;
      const cx = (Math.min(...list.map(s => s.x)) + Math.max(...list.map(s => s.x))) / 2;
      const top = Math.min(...list.map(s => s.y));
      labels.push({ text: sectionLabel(sec.id), x: ux(cx), y: round(uy(top) - 1.4), kind: 'area' });
    });
  }
  // Komşu bloklarda üst üste binen aynı harfleri tekilleştir
  const deduped: typeof labels = [];
  labels.forEach(l => {
    if (l.kind === 'row' && deduped.some(d => d.kind === 'row' && d.text === l.text
      && Math.abs(d.y - l.y) < 0.3 && Math.abs(d.x - l.x) < 1.6)) return;
    deduped.push(l);
  });

  const usedCats = [...new Set(planSeats.map(s => s.category))];
  const allX = planSeats.map(s => s.x).concat(deduped.map(l => l.x));
  const allY = planSeats.map(s => s.y);
  const stage = stageBox ? {
    label: st.label || 'Sahne',
    x: ux(stageBox.x), y: uy(stageBox.y),
    w: round(stageBox.w / pitch), h: round(stageBox.h / pitch),
  } : null;
  if (stage) { allX.push(stage.x + stage.w); allY.push(stage.y + stage.h); }

  return {
    warnings,
    plan: {
      version: 2,
      name: venue.name || 'Salon',
      width: round(Math.max(...allX) + 1),
      height: round(Math.max(...allY) + 1),
      stage,
      categories: usedCats.map(name => ({ name, color: categories.find(c => c.name === name)?.color })),
      labels: deduped,
      seats: planSeats,
    },
  };
}

function minX(seats: Seat[], sectionId: string): number {
  return seats.reduce((m, s) => (s.sectionId === sectionId ? Math.min(m, s.x) : m), Infinity);
}
