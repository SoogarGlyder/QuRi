// attendance/utils/describe-scan-outcome.util.ts
export type ScanVisualTone = "success" | "finished" | "cancelled" | "error";

export interface ScanVisual {
  readonly tone: ScanVisualTone;
  readonly title: string;
}

/** Tampilan hasil ditentukan oleh `status` dari server, bukan tebakan dari teks pesan. */
export function describeScanVisual(input: { readonly isError: boolean; readonly status: string | null }): ScanVisual {
  if (input.isError) return { tone: "error", title: "Oops!" };

  switch (input.status) {
    case "class_checked_out":
    case "consultation_finished":
      return { tone: "finished", title: "Sesi Selesai!" };
    case "consultation_cancelled":
      return { tone: "cancelled", title: "Konsul Dibatalkan" };
    default:
      return { tone: "success", title: "Berhasil!" };
  }
}