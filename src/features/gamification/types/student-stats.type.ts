import type { SessionType } from "@/features/attendance/constants/attendance.const";

export interface CategoryStats {
  /** Nama `_id` dipertahankan agar kontrak dengan UI tidak berubah; isinya jenis sesi. */
  readonly _id: SessionType;
  readonly totalMinutes: number;
  readonly sessionCount: number;
}

export interface StudentStats {
  readonly stats: readonly CategoryStats[];
  readonly streak: number;
}