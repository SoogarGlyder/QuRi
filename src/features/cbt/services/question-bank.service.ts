import "server-only";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import {
  createBank,
  findBankById,
  findBankHeader,
  findBankList,
  softDeleteBank,
  updateBank,
  type BankListRow,
  type StoredBank,
} from "@/features/cbt/repositories/question-bank.repository";
import type { QuestionBankPayload, QuestionInput } from "@/features/cbt/schemas/question-bank.schema";
import { buildCreatorDisplayName } from "@/features/cbt/services/creator-name.service";
import {
  canEditBank,
  canSetOfficial,
  canViewBank,
  resolveBankListScope,
  type BankActor,
} from "@/features/cbt/services/question-bank-policy.service";
import type { WritableQuestion } from "@/features/cbt/types/cbt.type";
import { findUserNameById } from "@/features/users";

export type LoadBankOutcome =
  | { readonly status: "ok"; readonly bank: StoredBank }
  | { readonly status: "not_found" | "denied" };

export type SaveBankOutcome =
  | { readonly status: "created" | "updated"; readonly bankId: string }
  | { readonly status: "not_found" | "denied" };

export type RemoveBankOutcome = { readonly status: "removed" | "not_found" | "denied" };

const FALLBACK_CREATOR_NAME = "Pengajar";

function toWritableQuestion(input: QuestionInput): WritableQuestion {
  return {
    id: input._id,
    questionType: input.questionType,
    questionText: input.questionText,
    imageUrl: input.imageUrl,
    options: input.options,
    correctAnswers: input.correctAnswers,
    expWeight: input.expWeight,
    explanation: input.explanation,
  };
}

export function listQuestionBanks(actor: BankActor): Promise<readonly BankListRow[]> {
  return findBankList(resolveBankListScope(actor));
}

export async function loadQuestionBank(actor: BankActor, bankId: string): Promise<LoadBankOutcome> {
  const bank = await findBankById(bankId);
  if (bank === null || !bank.isActive) return { status: "not_found" };

  return canViewBank(actor, bank) ? { status: "ok", bank } : { status: "denied" };
}

export async function saveQuestionBank(
  actor: BankActor,
  bankId: string | null,
  input: QuestionBankPayload,
): Promise<SaveBankOutcome> {
  const questions = input.questions.map(toWritableQuestion);
  // Hanya super admin yang boleh menetapkan bank resmi; pelaku lain diabaikan tanpa error.
  const isOfficial = canSetOfficial(actor) ? input.isOfficial : undefined;

  if (bankId === null) {
    const name = (await findUserNameById(actor.userId)) ?? FALLBACK_CREATOR_NAME;
    const created = await createBank({
      title: input.title,
      subjectName: input.subjectName,
      durationMinutes: input.durationMinutes ?? CBT_LIMIT.DEFAULT_DURATION_MINUTES,
      questions,
      isOfficial: isOfficial ?? false,
      branchCode: actor.branchCode,
      creatorId: actor.userId,
      creatorName: buildCreatorDisplayName(actor.role, name),
    });

    return { status: "created", bankId: created.id };
  }

  const header = await findBankHeader(bankId);
  if (header === null || !header.isActive) return { status: "not_found" };
  if (!canEditBank(actor, header)) return { status: "denied" };

  const wasUpdated = await updateBank(bankId, {
    title: input.title,
    subjectName: input.subjectName,
    questions,
    durationMinutes: input.durationMinutes,
    isOfficial,
  });

  return wasUpdated ? { status: "updated", bankId } : { status: "not_found" };
}

export async function removeQuestionBank(
  actor: BankActor,
  bankId: string,
): Promise<RemoveBankOutcome> {
  const header = await findBankHeader(bankId);
  if (header === null || !header.isActive) return { status: "not_found" };
  if (!canEditBank(actor, header)) return { status: "denied" };

  return (await softDeleteBank(bankId)) ? { status: "removed" } : { status: "not_found" };
}