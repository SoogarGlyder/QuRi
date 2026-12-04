export interface BatchRow {
  readonly branchCode: string;
  readonly targetClass: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
}

function isOverlapping(first: BatchRow, second: BatchRow): boolean {
  return (
    first.branchCode === second.branchCode &&
    first.targetClass === second.targetClass &&
    first.date === second.date &&
    first.startTime < second.endTime &&
    second.startTime < first.endTime
  );
}

/** Nomor baris (mulai 1) pertama yang bentrok dengan baris sebelumnya di kelas dan hari yang sama, atau null. */
export function findOverlapInBatch(rows: readonly BatchRow[]): number | null {
  const index = rows.findIndex((row, position) =>
    rows.slice(0, position).some((earlier) => isOverlapping(row, earlier)),
  );

  return index === -1 ? null : index + 1;
}

export function formatBatchRowMessage(rowNumber: number | null, message: string): string {
  return rowNumber === null ? message : `Jadwal #${rowNumber}: ${message}`;
}