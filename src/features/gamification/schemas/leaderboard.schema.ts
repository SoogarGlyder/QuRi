import { z } from "zod";

import { CLASS_OPTIONS } from "@/features/learning/constants/academic.const";
import { SYSTEM_LABEL } from "@/shared/constants/ui.const";

const VALID_CLASSES: ReadonlySet<string> = new Set<string>(CLASS_OPTIONS);

/**
 * Hasil `undefined` berarti semua kelas. UI masih mengirim label "Semua Kelas" untuk itu, jadi
 * label tersebut dikenali di sini saja (satu-satunya tempat teks UI menjadi logika).
 */
export const classFilterSchema = z
  .string()
  .trim()
  .nullish()
  .transform((value) =>
    value === undefined || value === null || value === "" || value === SYSTEM_LABEL.ALL_CLASSES
      ? undefined
      : value,
  )
  .refine((value) => value === undefined || VALID_CLASSES.has(value), {
    message: "Kelas tidak valid.",
  });