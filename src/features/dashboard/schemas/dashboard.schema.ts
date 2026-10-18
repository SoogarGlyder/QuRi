import { z } from "zod";

import { isDateKey } from "@/shared/utils/date-key.util";

function blankToUndefined(value: unknown): unknown {
  return value === null || (typeof value === "string" && value.trim() === "") ? undefined : value;
}

const dateKeySchema = z
  .string()
  .trim()
  .refine((value) => isDateKey(value), { message: "Tanggal harus berformat YYYY-MM-DD." });

export const dashboardRangeSchema = z
  .object({
    from: z.preprocess(blankToUndefined, dateKeySchema.optional()),
    to: z.preprocess(blankToUndefined, dateKeySchema.optional()),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    path: ["to"],
    message: "Tanggal akhir harus setelah tanggal awal.",
  });