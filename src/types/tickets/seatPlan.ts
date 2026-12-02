/** Koordinatlı salon planı (docs/plan/nartgo-koltuk-duzeni-mobil.md). 1 birim = bir koltuk aralığı. */
export interface SeatPlanSeat {
  row: string;
  number: number;
  x: number;
  y: number;
  category: string;
  status?: 'available' | 'blocked';
}

export interface SeatPlan {
  version: number;
  name: string;
  width: number;
  height: number;
  stage?: { label: string; x: number; y: number; w: number; h: number } | null;
  categories?: { name: string; color?: string }[];
  labels?: { text: string; x: number; y: number; kind: 'row' | 'area' }[];
  seats: SeatPlanSeat[];
}

export interface SeatPlanApplyResult {
  seats: number;
  created: number;
  updated: number;
  removed: number;
  seatsByCategory: Record<string, number>;
  warnings: string[];
}

/** Hazır salonlar: public/seat-plans altında. */
export const SEAT_PLAN_PRESETS: { id: string; name: string; file: string }[] = [
  { id: 'konferans-salonu', name: 'Konferans Salonu (704 koltuk, 2 balkon)', file: 'seat-plans/konferans-salonu.json' },
];
