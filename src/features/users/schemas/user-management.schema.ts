import { z } from "zod";

import { CLASS_OPTIONS } from "@/features/learning/constants/academic.const";
import { isBranchId } from "@/features/users/constants/branch.const";
import {
  USER_FIELD_LIMIT,
  USERNAME_PATTERN,
} from "@/features/users/constants/user-validation.const";
import {
  teacherRankSchema,
  userStatusSchema,
} from "@/features/users/schemas/user-fields.schema";
import {
  optionalPasswordSchema,
  phoneNumberSchema,
  studentClassSchema,
  usernameSchema,
} from "@/features/users/schemas/user-registration.schema";
import { isValidObjectId } from "@/shared/utils/validation.util";
import {
  SAFE_NAME_PATTERN,
  USER_FIELD_LIMIT,
  USERNAME_PATTERN,
} from "@/features/users/constants/user-validation.const";

const VALID_CLASS_OPTIONS: ReadonlySet<string> = new Set<string>(CLASS_OPTIONS);

/** Form sering mengirim "" untuk "tidak diubah". */
function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

export const objectIdSchema = z
  .string()
  .refine((value) => isValidObjectId(value), { message: "ID akun tidak valid." });

const nameSchema = z
  .string()
  .trim()
  .min(1, "Nama wajib diisi.")
  .max(USER_FIELD_LIMIT.NAME_MAX_LENGTH, `Nama maksimal ${USER_FIELD_LIMIT.NAME_MAX_LENGTH} karakter.`)
  .regex(SAFE_NAME_PATTERN, "Nama mengandung karakter yang tidak diizinkan.");

const requiredTeacherCodeSchema = z
  .string()
  .trim()
  .min(1, "Kode Pengajar wajib diisi.")
  .max(USER_FIELD_LIMIT.TEACHER_CODE_MAX_LENGTH, "Kode Pengajar terlalu panjang.")
  .transform((value) => value.toUpperCase());

const branchCodeSchema = z
  .string()
  .trim()
  .refine((value) => isBranchId(value), { message: "Cabang tidak valid." });

const assignedClassesSchema = z
  .array(z.string().refine((value) => VALID_CLASS_OPTIONS.has(value), { message: "Kelas tidak valid." }))
  .max(CLASS_OPTIONS.length);

export const optionalNameSchema = z.preprocess(blankToUndefined, nameSchema.optional());
const optionalStatusSchema = z.preprocess(blankToUndefined, userStatusSchema.optional());
const optionalRankInputSchema = z.preprocess(blankToUndefined, teacherRankSchema.optional());
const optionalBranchCodeSchema = z.preprocess(blankToUndefined, branchCodeSchema.optional());
export const optionalPhoneSchema = z.preprocess(blankToUndefined, phoneNumberSchema.optional());

/** `undefined` berarti tidak diubah; "" atau null mengosongkan kelas. */
const updatableStudentClassSchema = z.union([z.undefined(), studentClassSchema]);

const optionalParticipantIdSchema = z
  .string()
  .trim()
  .max(USER_FIELD_LIMIT.PARTICIPANT_ID_MAX_LENGTH, "Nomor Peserta terlalu panjang.")
  .nullish()
  .transform((value) => (value ? value.toUpperCase() : undefined));

export function hasAnyDefinedField(data: Record<string, unknown>): boolean {
  return Object.values(data).some((value) => value !== undefined);
}

export const NOTHING_TO_UPDATE_ERROR = { message: "Tidak ada data yang diubah." };

// ---- Siswa ----

export const studentCreateSchema = z.object({
  name: nameSchema,
  username: usernameSchema,
  phoneNumber: phoneNumberSchema,
  studentClass: studentClassSchema,
  password: optionalPasswordSchema,
  branchCode: optionalBranchCodeSchema,
});
export type StudentCreateInput = z.infer<typeof studentCreateSchema>;

export const studentUpdateSchema = z.object({
  name: nameSchema,
  phoneNumber: optionalPhoneSchema,
  studentClass: updatableStudentClassSchema,
  password: optionalPasswordSchema,
  status: optionalStatusSchema,
});

export const studentPatchSchema = z
  .object({
    name: optionalNameSchema,
    status: optionalStatusSchema,
    password: optionalPasswordSchema,
  })
  .refine(hasAnyDefinedField, NOTHING_TO_UPDATE_ERROR);

// ---- Pengajar ----

const teacherSharedShape = {
  name: nameSchema,
  teacherCode: requiredTeacherCodeSchema,
  password: optionalPasswordSchema,
  rank: optionalRankInputSchema,
  assignedClasses: assignedClassesSchema.optional(),
};

export const teacherCreateSchema = z.object({
  ...teacherSharedShape,
  username: usernameSchema,
  phoneNumber: phoneNumberSchema,
  branchCode: optionalBranchCodeSchema,
});
export type TeacherCreateInput = z.infer<typeof teacherCreateSchema>;

export const teacherUpdateSchema = z.object({
  ...teacherSharedShape,
  phoneNumber: optionalPhoneSchema,
  status: optionalStatusSchema,
});

function isValidUsernameValue(username: string): boolean {
  return (
    USERNAME_PATTERN.test(username) &&
    username.length <= USER_FIELD_LIMIT.USERNAME_MAX_LENGTH
  );
}

export const teacherBulkRowSchema = z
  .object({
    name: nameSchema,
    teacherCode: requiredTeacherCodeSchema,
    username: z.preprocess(blankToUndefined, usernameSchema.optional()),
    phoneNumber: phoneNumberSchema,
    participantId: optionalParticipantIdSchema,
    password: optionalPasswordSchema,
    branchCode: optionalBranchCodeSchema,
  })
  .transform((row) => ({ ...row, username: row.username ?? row.teacherCode.toLowerCase() }))
  .refine((row) => isValidUsernameValue(row.username), {
    path: ["username"],
    message: "Username otomatis dari Kode Pengajar tidak valid. Isi username secara manual.",
  });
export type TeacherBulkRow = z.infer<typeof teacherBulkRowSchema>;

// ---- Admin ----

export const adminCreateSchema = z.object({
  name: nameSchema,
  username: usernameSchema,
  phoneNumber: phoneNumberSchema,
  branchCode: branchCodeSchema,
  password: optionalPasswordSchema,
});
export type AdminCreateInput = z.infer<typeof adminCreateSchema>;

export const adminUpdateSchema = z.object({
  name: nameSchema,
  phoneNumber: optionalPhoneSchema,
  status: optionalStatusSchema,
  password: optionalPasswordSchema,
});