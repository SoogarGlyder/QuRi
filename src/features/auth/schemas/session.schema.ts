import { z } from "zod";

import {
  optionalRankSchema,
  userRoleSchema,
} from "@/features/users/schemas/user-fields.schema";

/**
 * Klaim di dalam JWT. Hanya untuk keputusan murah (redirect di proxy, identitas userId).
 * Keputusan otorisasi Server Action memakai data terbaru dari DB lewat guard.service.
 * Claim lama di token (mis. assignedClasses) diabaikan.
 */
export const sessionPayloadSchema = z.object({
  userId: z.string().min(1),
  role: userRoleSchema,
  rank: optionalRankSchema,
  branchCode: z.string().min(1),
});

export type SessionPayload = z.infer<typeof sessionPayloadSchema>;