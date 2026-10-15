import { z } from "zod";

import {
  hasAnyDefinedField,
  NOTHING_TO_UPDATE_ERROR,
  optionalNameSchema,
  optionalPhoneSchema,
} from "@/features/users/schemas/user-management.schema";

/**
 * Hanya nama dan nomor HP. Field lain (username, role, status, password, branchCode)
 * dibuang oleh Zod karena bukan bagian dari schema.
 */
export const ownProfileUpdateSchema = z
  .object({
    name: optionalNameSchema,
    phoneNumber: optionalPhoneSchema,
  })
  .refine(hasAnyDefinedField, NOTHING_TO_UPDATE_ERROR);

export type OwnProfileUpdateInput = z.infer<typeof ownProfileUpdateSchema>;