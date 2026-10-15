import "server-only";
import { z } from "zod";

import { EnvironmentValidationError } from "@/core/errors/environment-validation-error";

const nodeEnvSchema = z
  .enum(["development", "test", "production"])
  .default("development");
const MIN_JWT_SECRET_LENGTH = 32;

function formatValidationIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
}

const authEnvSchema = z.object({
  NODE_ENV: nodeEnvSchema,
  JWT_SECRET: z.string().min(MIN_JWT_SECRET_LENGTH),
});

const MIN_ATTENDANCE_QR_SECRET_LENGTH = 32;

const attendanceEnvSchema = z.object({
  ATTENDANCE_QR_SECRET: z.string().min(MIN_ATTENDANCE_QR_SECRET_LENGTH),
});

export interface AuthEnvConfig {
  readonly jwtSecret: string;
  readonly isProduction: boolean;
}

export function getAuthEnvConfig(): AuthEnvConfig {
  const result = authEnvSchema.safeParse(process.env);

  if (!result.success) {
    throw new EnvironmentValidationError(
      `Invalid auth environment variables. ${formatValidationIssues(result.error)}`,
    );
  }

  return {
    jwtSecret: result.data.JWT_SECRET,
    isProduction: result.data.NODE_ENV === "production",
  };
}

export interface AttendanceEnvConfig {
  readonly qrSecret: string;
}

export function getAttendanceEnvConfig(): AttendanceEnvConfig {
  const result = attendanceEnvSchema.safeParse(process.env);

  if (!result.success) {
    throw new EnvironmentValidationError(
      `Invalid attendance environment variables. ${formatValidationIssues(result.error)}`,
    );
  }

  return { qrSecret: result.data.ATTENDANCE_QR_SECRET };
}

const mediaEnvSchema = z.object({
  CLOUDINARY_CLOUD_NAME: z
    .string()
    .trim()
    .transform((value) => value || undefined)
    .optional(),
});

export interface MediaEnvConfig {
  readonly cloudName: string | undefined;
}

export function getMediaEnvConfig(): MediaEnvConfig {
  const result = mediaEnvSchema.safeParse(process.env);

  if (!result.success) {
    throw new EnvironmentValidationError(
      `Invalid media environment variables. ${formatValidationIssues(result.error)}`,
    );
  }

  return { cloudName: result.data.CLOUDINARY_CLOUD_NAME };
}