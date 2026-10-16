import "server-only";
import mongoose, { type PipelineStage } from "mongoose";
import { z } from "zod";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { createLogger } from "@/core/observability/logger";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import QuestionBank from "@/features/cbt/models/question-bank.model";
import {
  toQuestionWrite,
  toStoredQuestion,
  type QuestionDocument,
} from "@/features/cbt/repositories/question-mapper";
import type { BankListScope } from "@/features/cbt/services/question-bank-policy.service";
import type { StoredQuestion, WritableQuestion } from "@/features/cbt/types/cbt.type";
import { isValidObjectId } from "@/shared/utils/validation.util";

const logger = createLogger("question-bank.repository");

/** Field daftar. WAJIB memuat setiap kunci `bankListRowSchema` (dijaga tes). */
export const BANK_LIST_FIELDS = [
  "title",
  "subjectName",
  "durationMinutes",
  "creatorId",
  "creatorName",
  "isOfficial",
  "branchCode",
  "createdAt",
] as const;

export const bankListRowSchema = z.object({
  _id: z.instanceof(mongoose.Types.ObjectId),
  title: z.string(),
  subjectName: z.string(),
  durationMinutes: z.number(),
  creatorId: z.instanceof(mongoose.Types.ObjectId),
  creatorName: z.string(),
  isOfficial: z.boolean(),
  branchCode: z.string(),
  createdAt: z.date(),
  questionsCount: z.number().int(),
});

export interface BankListRow {
  readonly id: string;
  readonly title: string;
  readonly subjectName: string;
  readonly durationMinutes: number;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly isOfficial: boolean;
  readonly branchCode: string;
  readonly createdAt: Date;
  readonly questionsCount: number;
}

export interface BankHeaderRecord {
  readonly id: string;
  readonly branchCode: string;
  readonly creatorId: string;
  readonly isOfficial: boolean;
  readonly isActive: boolean;
}

export interface StoredBank extends BankHeaderRecord {
  readonly title: string;
  readonly subjectName: string;
  readonly creatorName: string;
  readonly durationMinutes: number;
  readonly questions: readonly StoredQuestion[];
}

export interface NewBankRecord {
  readonly title: string;
  readonly subjectName: string;
  readonly durationMinutes: number;
  readonly questions: readonly WritableQuestion[];
  readonly isOfficial: boolean;
  readonly branchCode: string;
  readonly creatorId: string;
  readonly creatorName: string;
}

export interface BankChanges {
  readonly title: string;
  readonly subjectName: string;
  readonly questions: readonly WritableQuestion[];
  readonly durationMinutes?: number | undefined;
  readonly isOfficial?: boolean | undefined;
}

interface BankDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly title: string;
  readonly subjectName: string;
  readonly branchCode: string;
  readonly creatorId: mongoose.Types.ObjectId;
  readonly creatorName: string;
  readonly isOfficial: boolean;
  readonly isActive: boolean;
  readonly durationMinutes: number;
  readonly questions?: readonly QuestionDocument[];
}

function toHeader(document: BankDocument): BankHeaderRecord {
  return {
    id: document._id.toString(),
    branchCode: document.branchCode,
    creatorId: document.creatorId.toString(),
    isOfficial: document.isOfficial,
    isActive: document.isActive,
  };
}

function buildListMatch(scope: BankListScope): Record<string, unknown> {
  switch (scope.kind) {
    case "all":
      return { isActive: true };
    case "branch_or_official":
      return { isActive: true, $or: [{ branchCode: scope.branchCode }, { isOfficial: true }] };
    case "own_or_official":
      return {
        isActive: true,
        $or: [{ creatorId: new mongoose.Types.ObjectId(scope.userId) }, { isOfficial: true }],
      };
  }
}

export async function findBankList(scope: BankListScope): Promise<readonly BankListRow[]> {
  await connectToDatabase();

  const pipeline: PipelineStage[] = [
    { $match: buildListMatch(scope) },
    { $sort: { isOfficial: -1, createdAt: -1 } },
    { $limit: CBT_LIMIT.BANK_LIST_LIMIT },
    {
      $project: {
        ...Object.fromEntries(BANK_LIST_FIELDS.map((field) => [field, 1])),
        questionsCount: { $size: { $ifNull: ["$questions", []] } },
      },
    },
  ];
  const rows = await QuestionBank.aggregate<unknown>(pipeline);

  return rows.flatMap((row) => {
    const parsedRow = bankListRowSchema.safeParse(row);

    if (!parsedRow.success) {
      logger.error("A question bank row is invalid and was skipped.", {
        invalidFields: parsedRow.error.issues.map((issue) => issue.path.map(String).join(".")),
      });
      return [];
    }

    const { _id, creatorId, ...rest } = parsedRow.data;
    return [{ ...rest, id: _id.toString(), creatorId: creatorId.toString() }];
  });
}

export async function findBankById(bankId: string): Promise<StoredBank | null> {
  if (!isValidObjectId(bankId)) return null;

  await connectToDatabase();

  const bankDocument = await QuestionBank.findById(bankId).lean();
  if (!bankDocument) return null;

  return {
    ...toHeader(bankDocument),
    title: bankDocument.title,
    subjectName: bankDocument.subjectName,
    creatorName: bankDocument.creatorName,
    durationMinutes: bankDocument.durationMinutes,
    questions: (bankDocument.questions ?? []).map(toStoredQuestion),
  };
}

export async function findBankHeader(bankId: string): Promise<BankHeaderRecord | null> {
  if (!isValidObjectId(bankId)) return null;

  await connectToDatabase();

  const bankDocument = await QuestionBank.findById(bankId)
    .select("branchCode creatorId isOfficial isActive")
    .lean();

  return bankDocument ? toHeader(bankDocument) : null;
}

export async function createBank(input: NewBankRecord): Promise<{ readonly id: string }> {
  await connectToDatabase();

  const createdBank = await QuestionBank.create({
    title: input.title,
    subjectName: input.subjectName,
    durationMinutes: input.durationMinutes,
    isOfficial: input.isOfficial,
    branchCode: input.branchCode,
    creatorId: new mongoose.Types.ObjectId(input.creatorId),
    creatorName: input.creatorName,
    questions: input.questions.map(toQuestionWrite),
  });

  return { id: createdBank._id.toString() };
}

export async function updateBank(bankId: string, changes: BankChanges): Promise<boolean> {
  await connectToDatabase();

  const result = await QuestionBank.updateOne(
    { _id: bankId, isActive: true },
    {
      $set: {
        title: changes.title,
        subjectName: changes.subjectName,
        questions: changes.questions.map(toQuestionWrite),
        ...(changes.durationMinutes !== undefined && { durationMinutes: changes.durationMinutes }),
        ...(changes.isOfficial !== undefined && { isOfficial: changes.isOfficial }),
      },
    },
    { runValidators: true },
  );

  return result.matchedCount > 0;
}

export async function softDeleteBank(bankId: string): Promise<boolean> {
  await connectToDatabase();

  const result = await QuestionBank.updateOne({ _id: bankId, isActive: true }, { $set: { isActive: false } });

  return result.modifiedCount > 0;
}