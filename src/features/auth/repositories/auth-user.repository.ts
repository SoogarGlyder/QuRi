import "server-only";
import { isValidObjectId } from "mongoose";
import { cache } from "react";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { createLogger } from "@/core/observability/logger";
import {
  authSnapshotSchema,
  type AuthSnapshot,
} from "@/features/auth/schemas/auth-snapshot.schema";
import User from "@/features/auth/user.model";

const logger = createLogger("auth-user.repository");

/** Dedup per request. Di luar render tree, hasil tetap benar, hanya query-nya tidak ter-dedup. */
export const findAuthSnapshotById = cache(
  async (userId: string): Promise<AuthSnapshot | null> => {
    if (!isValidObjectId(userId)) return null;

    await connectToDatabase();

    const userDocument = await User.findById(userId)
      .select("role rank status branchCode assignedClasses passwordChangedAt")
      .lean();

    if (!userDocument) return null;

    const parsedSnapshot = authSnapshotSchema.safeParse(userDocument);

    if (!parsedSnapshot.success) {
      logger.error("User document does not match the auth snapshot schema.", {
        userId,
        invalidFields: parsedSnapshot.error.issues.map((issue) =>
          issue.path.join("."),
        ),
      });
      return null;
    }

    return parsedSnapshot.data;
  },
);