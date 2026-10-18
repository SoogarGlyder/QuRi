import { describe, expect, it } from "vitest";

import {
  EXPORT_REPORT_TYPES,
  formatReportData,
  getReportSheetName,
  neutralizeCell,
  reportFormatterService,
  type ExportReportType,
} from "@/features/report/services/report-formatter.service";
import { timeUtil } from "@/shared/utils/time.util";

const START = new Date("2026-10-05T07:35:00.000Z"); // 14:35 WIB
const END = new Date("2026-10-05T09:05:00.000Z"); // 16:05 WIB

function first(type: ExportReportType, row: Parameters<typeof formatReportData>[1][number]) {
  const [formatted] = formatReportData(type, [row]);
  if (formatted === undefined) throw new Error("No row was produced.");

  return formatted;
}

describe("class report", () => {
  it("fills a normal row, with lateness, notes, and times in Jakarta time", () => {
    expect(first("kelas", {
      status: "selesai", startTime: START, endTime: END, subjectName: "Matematika", lateMinutes: 5,
      studentId: { name: "Budi", studentClass: "10-1" }, extraConsulMinutes: 10, testScore: 80, notes: "demam",
    })).toMatchObject({
      "Tanggal": timeUtil.formatShortDateIndonesian(START),
      "Nama Siswa": "Budi", "Kelas": "10-1", "Jam Masuk": "14:35", "Jam Keluar": "16:05",
      "Status Kehadiran": "Telat 5 mnt", "Extra Konsul (Mnt)": 10, "Nilai Test": 80, "Keterangan": "demam",
    });
  });

  it("shows a system absence without scan times", () => {
    expect(first("kelas", { isVirtual: true, startTime: START, studentName: "Ani" })).toMatchObject({
      "Nama Siswa": "Ani", "Jam Masuk": "-", "Jam Keluar": "-", "Status Kehadiran": "ALPHA (SISTEM)",
    });
  });

  it("shows '-' for missing data instead of the date of the export", () => {
    expect(first("kelas", {})).toMatchObject({ "Tanggal": "-", "Jam Masuk": "-", "Nilai Test": "-", "Keterangan": "-" });
  });

  it("marks a student who has not left yet", () => {
    expect(first("kelas", { status: "berjalan", startTime: START })["Jam Keluar"]).toBe("Belum Pulang");
  });
});

describe("consultation report", () => {
  it("computes the duration of a finished session", () => {
    expect(first("konsul", { startTime: START, endTime: END, status: "selesai", studentId: { name: "Budi", studentClass: "10-1" } })).toMatchObject({
      "Jam Mulai": "14:35", "Jam Selesai": "16:05", "Durasi (Menit)": 90, "Status": "SELESAI",
    });
  });

  it("does not count a running session up to the export time", () => {
    expect(first("konsul", { startTime: START, status: "berjalan" })).toMatchObject({ "Jam Selesai": "Berjalan", "Durasi (Menit)": "-" });
  });
});

describe("staff attendance report", () => {
  it("computes the working time of a closed record", () => {
    expect(first("absen-staf", { clockIn: START, clockOut: END, teacherName: "Bu Sari", teacherCode: "SARI01" })).toMatchObject({
      "Nama Pengajar": "Bu Sari", "Kode Pengajar": "SARI01", "Durasi Kerja (Menit)": 90, "Status": "SELESAI",
    });
  });

  it("does not count a record without clock-out until the export time (a forgotten clock-out)", () => {
    expect(first("absen-staf", { clockIn: START })).toMatchObject({
      "Clock-Out (Keluar)": "Belum Pulang", "Durasi Kerja (Menit)": "-", "Status": "BELUM CLOCK-OUT",
    });
  });
});

describe("spreadsheet formula neutralization", () => {
  it("prefixes text that starts like a formula and leaves safe values alone", () => {
    expect(neutralizeCell('=HYPERLINK("http://x")')).toBe(`'=HYPERLINK("http://x")`);
    expect(neutralizeCell("@SUM(1)")).toBe("'@SUM(1)");
    expect(neutralizeCell("+1")).toBe("'+1");
    ["-", "--:--", "Budi", "Telat 5 mnt"].forEach((safe) => expect(neutralizeCell(safe)).toBe(safe));
    expect(neutralizeCell(42)).toBe(42);
  });

  it("neutralizes every exported cell, including names typed by students", () => {
    expect(first("konsul", { startTime: START, studentName: "=1+1" })["Nama Siswa"]).toBe("'=1+1");
  });
});

describe("report types", () => {
  it("names the sheets and rejects unknown types", () => {
    expect(getReportSheetName(EXPORT_REPORT_TYPES.STAFF)).toBe("Laporan_Staf");
    expect(() => reportFormatterService.format("tidak-ada" as ExportReportType, [])).toThrow();
  });
});