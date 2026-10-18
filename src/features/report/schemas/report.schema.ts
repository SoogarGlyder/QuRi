import { z } from "zod";

import { REPORT_LIMIT } from "@/features/report/constants/report.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

export const reportIdSchema = z.string().refine((value) => isValidObjectId(value), { message: "ID tidak valid." });

const numberLike = (schema: z.ZodNumber) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value), schema);

export const reportPeriodSchema = z.object({
  month: numberLike(z.number().int().min(1).max(12)),
  year: numberLike(z.number().int().min(REPORT_LIMIT.MIN_YEAR).max(REPORT_LIMIT.MAX_YEAR)),
});