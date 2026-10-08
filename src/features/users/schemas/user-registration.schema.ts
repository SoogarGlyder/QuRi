import { z } from "zod";

import { passwordSchema } from "@/features/auth/schemas/password.schema";
import { CLASS_OPTIONS } from "@/features/learning/constants/academic.const";
import {
  PHONE_NUMBER_PATTERN,
  USER_FIELD_LIMIT,
  USERNAME_PATTERN,
} from "@/features/users/constants/user-validation.const";

const VALID_CLASS_OPTIONS: ReadonlySet<string> = new Set<string>(CLASS_OPTIONS);

function buildRequiredTextSchema(label: string, maxLength: number) {
  return z
    .string()
    .trim()
    .min(1, `${label} wajib diisi.`)
    .max(maxLength, `${label} maksimal ${maxLength} karakter.`);
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Username wajib diisi.")
  .max(USER_FIELD_LIMIT.USERNAME_MAX_LENGTH, "Username terlalu panjang.")
  .regex(
    USERNAME_PATTERN,
    "Username hanya boleh huruf kecil, angka, titik, garis bawah, dan strip.",
  );

const participantIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, "Nomor Peserta wajib diisi.")
  .max(USER_FIELD_LIMIT.PARTICIPANT_ID_MAX_LENGTH, "Nomor Peserta terlalu panjang.");

export const phoneNumberSchema = z
  .string()
  .trim()
  .max(USER_FIELD_LIMIT.PHONE_NUMBER_MAX_LENGTH, "Nomor HP terlalu panjang.")
  .regex(PHONE_NUMBER_PATTERN, "Format nomor HP harus diawali 08 atau 628.");

export const studentClassSchema = z
  .string()
  .trim()
  .max(USER_FIELD_LIMIT.STUDENT_CLASS_MAX_LENGTH, "Kelas terlalu panjang.")
  .nullish()
  .transform((value) => value || null)
  .refine((value) => value === null || VALID_CLASS_OPTIONS.has(value), {
    message: "Kelas tidak valid.",
  });

const teacherCodeSchema = z
  .string()
  .trim()
  .max(USER_FIELD_LIMIT.TEACHER_CODE_MAX_LENGTH, "Kode Pengajar terlalu panjang.")
  .nullish()
  .transform((value) => (value ? value.toUpperCase() : null));

/** Password kosong berarti "buatkan otomatis"; yang diisi harus lolos kebijakan password. */
export const optionalPasswordSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .pipe(passwordSchema.optional());

const baseRegistrationShape = {
  name: buildRequiredTextSchema("Nama", USER_FIELD_LIMIT.NAME_MAX_LENGTH),
  participantId: participantIdSchema,
  username: usernameSchema.optional(),
  phoneNumber: phoneNumberSchema,
  password: optionalPasswordSchema,
};

function applyUsernameFallback<
  T extends { username?: string | undefined; participantId: string },
>(data: T) {
  return { ...data, username: data.username ?? data.participantId.toLowerCase() };
}

function hasValidUsername({ username }: { username: string }): boolean {
  return (
    USERNAME_PATTERN.test(username) &&
    username.length <= USER_FIELD_LIMIT.USERNAME_MAX_LENGTH
  );
}

const USERNAME_FALLBACK_ERROR = {
  path: ["username"],
  message: "Username otomatis dari Nomor Peserta tidak valid. Isi username secara manual.",
};

export const studentRegistrationSchema = z
  .object({ ...baseRegistrationShape, studentClass: studentClassSchema })
  .transform(applyUsernameFallback)
  .refine(hasValidUsername, USERNAME_FALLBACK_ERROR);
export type StudentRegistrationInput = z.infer<typeof studentRegistrationSchema>;

export const teacherRegistrationSchema = z
  .object({ ...baseRegistrationShape, teacherCode: teacherCodeSchema })
  .transform(applyUsernameFallback)
  .refine(hasValidUsername, USERNAME_FALLBACK_ERROR);
export type TeacherRegistrationInput = z.infer<typeof teacherRegistrationSchema>;