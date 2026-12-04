"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createLogger } from "@/core/observability/logger";
import { authorizeTeacher } from "@/features/auth/services/guard.service";
import { CBT_MESSAGE } from "@/features/cbt/constants/cbt-message.const";
import type { QuestionType } from "@/features/cbt/constants/cbt.const";
import {
  describeFirstIssue,
  objectIdSchema,
  questionBankPayloadSchema,
} from "@/features/cbt/schemas/question-bank.schema";
import {
  listQuestionBanks,
  loadQuestionBank,
  removeQuestionBank,
  saveQuestionBank as persistQuestionBank,
} from "@/features/cbt/services/question-bank.service";
import type { StoredQuestion } from "@/features/cbt/types/cbt.type";
import {
  buildInvalidIdResponse,
  buildValidationResponse,
  denyCbtAccess,
  refreshTeacherCbtViews,
  runCbtTask,
} from "./cbt-action-support";

const logger = createLogger("question-bank.action");

export type { QuestionBankPayload } from "@/features/cbt/schemas/question-bank.schema";

export interface QuestionBankListItem {
  readonly _id: string;
  readonly title: string;
  readonly subjectName: string;
  readonly durationMinutes: number;
  readonly creatorName: string;
  readonly isOfficial: boolean;
  readonly createdAt: Date;
  readonly creatorId: { readonly _id: string; readonly name?: string; readonly branchCode?: string } | null;
  readonly questionsCount: number;
}

export interface QuestionDetailDTO {
  readonly _id: string;
  readonly questionType: QuestionType;
  readonly questionText: string;
  readonly imageUrl: string | null;
  readonly options: readonly { readonly label: string; readonly text: string }[];
  readonly correctAnswers: readonly string[];
  readonly expWeight: number;
  readonly explanation: string | null;
  readonly optionsCount: number;
}

export interface QuestionBankDetail {
  readonly _id: string;
  readonly title: string;
  readonly subjectName: string;
  readonly branchCode: string;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly isOfficial: boolean;
  readonly durationMinutes: number;
  readonly questions: readonly QuestionDetailDTO[];
}

function toQuestionDetail(question: StoredQuestion): QuestionDetailDTO {
  return {
    _id: question.id,
    questionType: question.questionType,
    questionText: question.questionText,
    imageUrl: question.imageUrl,
    options: question.options,
    correctAnswers: question.correctAnswers,
    expWeight: question.expWeight,
    explanation: question.explanation,
    optionsCount: question.options.length,
  };
}

export async function getAllQuestionBanks(): Promise<ApiResponse<QuestionBankListItem[] | null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  return runCbtTask(
    "list question banks",
    actor.userId,
    CBT_MESSAGE.BANKS_LOAD_FAILED,
    async (): Promise<ApiResponse<QuestionBankListItem[] | null>> => {
      const banks = await listQuestionBanks(actor);

      return responseUtil.success(
        CBT_MESSAGE.BANKS_LOADED,
        banks.map((bank) => ({
          _id: bank.id,
          title: bank.title,
          subjectName: bank.subjectName,
          durationMinutes: bank.durationMinutes,
          creatorName: bank.creatorName,
          isOfficial: bank.isOfficial,
          createdAt: bank.createdAt,
          questionsCount: bank.questionsCount,
          creatorId: { _id: bank.creatorId, name: bank.creatorName, branchCode: bank.branchCode },
        })),
      );
    },
  );
}

export async function getQuestionBankDetail(
  bankId: string,
): Promise<ApiResponse<QuestionBankDetail | null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedId = objectIdSchema.safeParse(bankId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "load a question bank",
    actor.userId,
    CBT_MESSAGE.BANK_DETAIL_FAILED,
    async (): Promise<ApiResponse<QuestionBankDetail | null>> => {
      const outcome = await loadQuestionBank(actor, parsedId.data);

      if (outcome.status === "not_found") return responseUtil.error(CBT_MESSAGE.BANK_NOT_FOUND);
      if (outcome.status === "denied") {
        logger.warn("Question bank view denied.", { actorId: actor.userId, bankId: parsedId.data });
        return responseUtil.error(CBT_MESSAGE.BANK_VIEW_DENIED, null, ERROR_CODE.FORBIDDEN);
      }

      const { bank } = outcome;
      return responseUtil.success(CBT_MESSAGE.BANK_DETAIL_LOADED, {
        _id: bank.id,
        title: bank.title,
        subjectName: bank.subjectName,
        branchCode: bank.branchCode,
        creatorId: bank.creatorId,
        creatorName: bank.creatorName,
        isOfficial: bank.isOfficial,
        durationMinutes: bank.durationMinutes,
        questions: bank.questions.map(toQuestionDetail),
      });
    },
  );
}

/** `rawId === null` membuat bank baru, selain itu memperbarui bank dengan id tersebut. */
export async function saveQuestionBank(
  rawId: string | null,
  payload: unknown,
): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedId = rawId === null ? null : objectIdSchema.safeParse(rawId);
  if (parsedId !== null && !parsedId.success) return buildInvalidIdResponse();

  const parsedPayload = questionBankPayloadSchema.safeParse(payload);
  if (!parsedPayload.success) {
    return responseUtil.validationError(
      describeFirstIssue(parsedPayload.error),
      toFieldErrors(parsedPayload.error),
    );
  }

  return runCbtTask(
    "save a question bank",
    actor.userId,
    CBT_MESSAGE.BANK_SAVE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const bankId = parsedId === null ? null : parsedId.data;
      const outcome = await persistQuestionBank(actor, bankId, parsedPayload.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(CBT_MESSAGE.BANK_NOT_FOUND);
        case "denied":
          logger.warn("Question bank edit denied.", { actorId: actor.userId, bankId });
          return responseUtil.error(CBT_MESSAGE.BANK_EDIT_DENIED, null, ERROR_CODE.FORBIDDEN);
        case "created":
        case "updated":
          logger.info("Question bank saved.", {
            actorId: actor.userId,
            bankId: outcome.bankId,
            isNew: outcome.status === "created",
            questionCount: parsedPayload.data.questions.length,
          });
          refreshTeacherCbtViews();
          return responseUtil.success(CBT_MESSAGE.BANK_SAVED);
      }
    },
  );
}

export async function deleteQuestionBank(bankId: string): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedId = objectIdSchema.safeParse(bankId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "delete a question bank",
    actor.userId,
    CBT_MESSAGE.BANK_DELETE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await removeQuestionBank(actor, parsedId.data);

      if (outcome.status === "not_found") return responseUtil.error(CBT_MESSAGE.BANK_NOT_FOUND);
      if (outcome.status === "denied") {
        logger.warn("Question bank deletion denied.", { actorId: actor.userId, bankId: parsedId.data });
        return responseUtil.error(CBT_MESSAGE.BANK_DELETE_DENIED, null, ERROR_CODE.FORBIDDEN);
      }

      logger.info("Question bank deleted.", { actorId: actor.userId, bankId: parsedId.data });
      refreshTeacherCbtViews();

      return responseUtil.success(CBT_MESSAGE.BANK_DELETED);
    },
  );
}