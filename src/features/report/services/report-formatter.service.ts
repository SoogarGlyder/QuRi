/**
 * @fileoverview Mengubah data laporan menjadi baris Excel siap cetak. Murni dan aman dipakai di klien.
 * Data yang hilang ditampilkan "-" (bukan tanggal hari ini), durasi hanya dihitung bila jam selesai ada
 * (tidak sampai "saat ekspor"), dan sel teks dinetralkan dari injeksi rumus spreadsheet.
 */

import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import { SYSTEM_LABEL } from "@/shared/constants/ui.const";
import { timeUtil } from "@/shared/utils/time.util";

export const EXPORT_REPORT_TYPES = {
  CLASS:      "kelas",
  COUNSELING: "konsul",
  STAFF:      "absen-staf",
} as const;

export type ExportReportType = (typeof EXPORT_REPORT_TYPES)[keyof typeof EXPORT_REPORT_TYPES];

interface PersonRef {
  readonly name?: string | null;
  readonly studentClass?: string | null;
  readonly teacherCode?: string | null;
}

type DateLike = Date | string | null | undefined;

export interface RawExportData {
  readonly isVirtual?: boolean;
  readonly status?: string | null;
  readonly notes?: string | null;
  readonly startTime?: DateLike;
  readonly endTime?: DateLike;
  readonly clockIn?: DateLike;
  readonly clockOut?: DateLike;
  readonly subjectName?: string | null;
  readonly studentId?: PersonRef | string | null;
  readonly studentName?: string | null;
  readonly teacherId?: PersonRef | string | null;
  readonly teacherName?: string | null;
  readonly teacherCode?: string | null;
  readonly lateMinutes?: number;
  readonly extraConsulMinutes?: number;
  readonly testScore?: number | null;
}

export type FormattedExportData = Record<string, string | number>;

interface FormatterMapEntry {
  readonly format: (data: readonly RawExportData[]) => FormattedExportData[];
  readonly sheetName: string;
}

const EMPTY = SYSTEM_LABEL.EMPTY_DATA;
const SAFE_PLACEHOLDERS: ReadonlySet<string> = new Set([EMPTY, "--:--"]);
const FORMULA_PREFIXES: readonly string[] = ["=", "+", "-", "@", "\t", "\r"];

function readPerson(value: PersonRef | string | null | undefined): PersonRef | null {
  return typeof value === "object" && value !== null ? value : null;
}

function formatDate(value: DateLike): string {
  return value === null || value === undefined ? EMPTY : timeUtil.formatShortDateIndonesian(value);
}

function formatTime(value: DateLike): string {
  return value === null || value === undefined ? EMPTY : timeUtil.formatTimeIndonesian(value);
}

function formatDuration(start: DateLike, end: DateLike): number | string {
  return start === null || start === undefined || end === null || end === undefined
    ? EMPTY
    : timeUtil.calculateDurationMinutes(start, end);
}

/** Awalan apostrof menjadikan sel teks biasa (anjuran OWASP untuk CSV/Excel injection). */
export function neutralizeCell(value: string | number): string | number {
  if (typeof value !== "string" || SAFE_PLACEHOLDERS.has(value)) return value;

  return FORMULA_PREFIXES.some((prefix) => value.startsWith(prefix)) ? `'${value}` : value;
}

function neutralizeRow(row: FormattedExportData): FormattedExportData {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, neutralizeCell(value)]));
}

function formatClassData(data: readonly RawExportData[]): FormattedExportData[] {
  return data.map((session) => {
    const student = readPerson(session.studentId);
    const isVirtual = session.isVirtual === true;
    const hasNoScan = isVirtual || session.status === SESSION_STATUS.ALPA.id;
    const lateMinutes = session.lateMinutes ?? 0;

    return {
      "Tanggal":            formatDate(session.startTime),
      "Mata Pelajaran":     session.subjectName ?? EMPTY,
      "Nama Siswa":         student?.name ?? session.studentName ?? "Siswa Tidak Ditemukan",
      "Kelas":              student?.studentClass ?? EMPTY,
      "Jam Masuk":          hasNoScan ? EMPTY : formatTime(session.startTime),
      "Jam Keluar":         hasNoScan ? EMPTY : session.endTime ? formatTime(session.endTime) : "Belum Pulang",
      "Status Kehadiran":   isVirtual
                              ? "ALPHA (SISTEM)"
                              : lateMinutes > 0
                                ? `Telat ${lateMinutes} mnt`
                                : (session.status?.toUpperCase() ?? EMPTY),
      "Extra Konsul (Mnt)": session.extraConsulMinutes ?? 0,
      "Nilai Test":         session.testScore ?? EMPTY,
      "Keterangan":         isVirtual
                              ? "Siswa tidak melakukan scan hingga jadwal berakhir"
                              : (session.notes ?? EMPTY),
    };
  });
}

function formatCounselingData(data: readonly RawExportData[]): FormattedExportData[] {
  return data.map((session) => {
    const student = readPerson(session.studentId);

    return {
      "Tanggal":        formatDate(session.startTime),
      "Nama Siswa":     student?.name ?? session.studentName ?? "Siswa Tidak Ditemukan",
      "Kelas":          student?.studentClass ?? EMPTY,
      "Mata Pelajaran": session.subjectName ?? "Umum",
      "Jam Mulai":      formatTime(session.startTime),
      "Jam Selesai":    session.endTime ? formatTime(session.endTime) : "Berjalan",
      "Durasi (Menit)": formatDuration(session.startTime, session.endTime),
      "Status":         session.status?.toUpperCase() ?? EMPTY,
    };
  });
}

function formatStaffAttendanceData(data: readonly RawExportData[]): FormattedExportData[] {
  return data.map((attendance) => {
    const teacher = readPerson(attendance.teacherId);

    return {
      "Tanggal":              formatDate(attendance.clockIn),
      "Nama Pengajar":        teacher?.name ?? attendance.teacherName ?? "Pengajar Tidak Ditemukan",
      "Kode Pengajar":        teacher?.teacherCode ?? attendance.teacherCode ?? EMPTY,
      "Clock-In (Masuk)":     formatTime(attendance.clockIn),
      "Clock-Out (Keluar)":   attendance.clockOut ? formatTime(attendance.clockOut) : "Belum Pulang",
      "Durasi Kerja (Menit)": formatDuration(attendance.clockIn, attendance.clockOut),
      "Status":               attendance.clockOut ? "SELESAI" : "BELUM CLOCK-OUT",
    };
  });
}

const FORMATTER_MAP: Readonly<Record<ExportReportType, FormatterMapEntry>> = Object.freeze({
  [EXPORT_REPORT_TYPES.CLASS]:      { format: formatClassData,           sheetName: "Laporan_Kelas"  },
  [EXPORT_REPORT_TYPES.COUNSELING]: { format: formatCounselingData,      sheetName: "Laporan_Konsul" },
  [EXPORT_REPORT_TYPES.STAFF]:      { format: formatStaffAttendanceData, sheetName: "Laporan_Staf"   },
});

function resolveEntry(type: ExportReportType): FormatterMapEntry {
  const entry: FormatterMapEntry | undefined = FORMATTER_MAP[type];
  if (entry === undefined) throw new Error(`Report type "${type}" is not supported.`);

  return entry;
}

export function formatReportData(
  type: ExportReportType,
  data: readonly RawExportData[],
): FormattedExportData[] {
  return resolveEntry(type).format(data).map(neutralizeRow);
}

export function getReportSheetName(type: ExportReportType): string {
  return resolveEntry(type).sheetName;
}

/** @deprecated Gunakan named export di atas. */
export const reportFormatterService = {
  format: formatReportData,
  getSheetName: getReportSheetName,
} as const;