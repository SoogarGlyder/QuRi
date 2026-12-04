/**
- Pembersihan data CBT. Default DRY-RUN.
 *
-   npm run db:migrate:cbt                        (dry-run semua langkah)
-   npm run db:migrate:cbt -- --apply             (tulis: types, branch, counts)
-   npm run db:migrate:cbt -- --steps=values      (hanya periksa nilai enum; WAJIB lulus sebelum deploy)
 *
- Langkah:
-   types       migrasi tipe soal lama ke konstanta baru (ESSAY -> SHORT_ANSWER, BS -> TRUE_FALSE)
-   values      LAPORAN: nilai di database yang tidak dikenal konstanta (exit code 1 bila ada yang kritis)
-   branch      isi branchCode kuis kelas dari JADWALNYA, dan branchCode hasil dari cabang siswa
-               (jalankan migrasi 003 jadwal lebih dulu, karena cabang jadwal menjadi acuan)
-   counts      isi questionCount hasil dari jumlah soal kuisnya saat ini (perkiraan untuk data lama)
-   partial     LAPORAN: pengumpulan parsial (jawaban lebih sedikit dari soal): skor lama mungkin menggelembung
-   duplicates  LAPORAN: kuis kelas ganda per jadwal (harus nol sebelum indeks unik dibuat)
-   nokey       LAPORAN: soal tanpa kunci jawaban
-   weights     LAPORAN: bobot EXP di luar batas
-   shapes      LAPORAN: bentuk struktur soal yang tidak sesuai standar (opsi/kunci)
 *
- branchCode bersifat immutable di model, jadi ditulis lewat $merge (di sisi server).
- Membutuhkan MongoDB 5.0+ ($lookup dengan localField + pipeline).
 */

import mongoose from "mongoose";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import {
  QUESTION_TYPE,
  QUIZ_CATEGORY,
  QUIZ_STATUS,
  QUIZ_TARGET_TYPE,
} from "@/features/cbt/constants/cbt.const";
import QuestionBank from "@/features/cbt/models/question-bank.model";
import QuizResult from "@/features/cbt/models/quiz-result.model";
import Quiz from "@/features/cbt/models/quiz.model";
import { SUBJECT_OPTIONS } from "@/features/learning/constants/academic.const";
import Schedule from "@/features/schedule/schedule.model";
import User from "@/features/users/models/user.model";

// 1. Tipe langkah dan urutan: "types" dijalankan SEBELUM "values"
type StepName = "types" | "values" | "branch" | "counts" | "partial" | "duplicates" | "nokey" | "weights" | "shapes";
type MongoCollection = mongoose.mongo.Collection;

interface StepReport {
  readonly step: StepName;
  readonly matched: number;
  readonly changed: number;
  readonly notes: readonly string[];
  /** `true` membuat skrip berakhir dengan exit code 1. */
  readonly isFailure?: boolean;
}

interface ValueCheck {
  readonly label: string;
  readonly collection: MongoCollection;
  readonly field: string;
  readonly allowed: readonly string[];
  readonly isCritical: boolean;
}

const ALL_STEPS: readonly StepName[] = [
  "types", "values", "branch", "counts", "partial", "duplicates", "nokey", "weights", "shapes",
];
const SAMPLE_SIZE = 10;

// 2. Tambahkan fungsi (dan di STEP_RUNNERS: types: runTypesStep)
const QUESTION_TYPE_RENAMES: readonly (readonly [string, string])[] = [
  ["ESSAY", QUESTION_TYPE.SHORT_ANSWER],
  ["BS", QUESTION_TYPE.TRUE_FALSE],
];

function isStepName(value: string): value is StepName {
  return (ALL_STEPS as readonly string[]).includes(value);
}

function parseSteps(argv: readonly string[]): readonly StepName[] {
  const argument = argv.find((value) => value.startsWith("--steps="));
  if (argument === undefined) return ALL_STEPS;

  const requested = argument.slice("--steps=".length).split(",").map((value) => value.trim());
  const unknown = requested.filter((value) => !isStepName(value));
  if (unknown.length > 0) throw new Error(`Unknown steps: ${unknown.join(", ")}`);

  return requested.filter(isStepName);
}

async function countPipeline(collection: MongoCollection, pipeline: mongoose.PipelineStage[]): Promise<number> {
  const [row] = await collection.aggregate<{ total: number }>([...pipeline, { $count: "total" }]).toArray();

  return row?.total ?? 0;
}

async function mergeInto(collection: MongoCollection, pipeline: mongoose.PipelineStage[]): Promise<void> {
  await collection
    .aggregate([
      ...pipeline,
      { $merge: { into: collection.collectionName, on: "_id", whenMatched: "merge", whenNotMatched: "discard" } },
    ])
    .toArray();
}

async function findUnknownValues(
  collection: MongoCollection,
  field: string,
  allowed: readonly string[],
): Promise<readonly string[]> {
  const values: unknown[] = await collection.distinct(field);

  return values
    .filter((value) => value !== null && value !== undefined && !allowed.includes(String(value)))
    .map(String);
}

function buildQuizBranchPipeline(): mongoose.PipelineStage[] {
  return [
    { $match: { quizCategory: QUIZ_CATEGORY.CLASS, scheduleId: {$type: "objectId" } } },
    {
      $lookup: {
        from: Schedule.collection.collectionName,
        localField: "scheduleId",
        foreignField: "_id",
        as: "schedule",
        pipeline: [{ $project: { branchCode: 1 } }], }, }, {$set: { scheduleBranch: { $first: "$schedule.branchCode" } } },
    { $match: { scheduleBranch: {$type: "string" }, $expr: {$ne: ["$scheduleBranch", "$branchCode"] } } },
    { $project: { _id: 1, branchCode: "$scheduleBranch" } },
  ];
}

function buildResultBranchPipeline(): mongoose.PipelineStage[] {
  return [
    {
      $lookup: {
        from: User.collection.collectionName,
        localField: "studentId",
        foreignField: "_id",
        as: "student",
        pipeline: [{ $project: { branchCode: 1 } }], }, }, {$set: { studentBranch: { $first: "$student.branchCode" } } },
    { $match: { studentBranch: {$type: "string" }, $expr: {$ne: ["$studentBranch", "$branchCode"] } } },
    { $project: { _id: 1, branchCode: "$studentBranch" } },
  ];
}

function buildCountsPipeline(): mongoose.PipelineStage[] {
  return [
    { $match: {$or: [{ questionCount: { $exists: false } }, { questionCount: 0 }] } }, {$lookup: {
        from: Quiz.collection.collectionName,
        localField: "quizId",
        foreignField: "_id",
        as: "quiz",
        pipeline: [{ $project: { total: {$size: { $ifNull: ["$questions", []] } } } }],
      },
    },
    { $set: { total: { $first: "$quiz.total" } } },
    { $match: { total: {$gt: 0 } } },
    { $project: { _id: 1, questionCount: "$total" } },
  ];
}

async function runTypesStep(isApply: boolean): Promise<StepReport> {
  const targets = [
    { label: "quizzes", collection: Quiz.collection },
    { label: "questionbanks", collection: QuestionBank.collection },
  ] as const;

  const counted = await Promise.all(
    targets.flatMap(({ label, collection }) =>
      QUESTION_TYPE_RENAMES.map(async ([from, to]) => ({
        label,
        collection,
        from,
        to,
        total: await countPipeline(collection, [
          { $unwind: "$questions" },
          { $match: { "questions.questionType": from } },
        ]),
      })),
    ),
  );
  const pending = counted.filter(({ total }) => total > 0);

  if (isApply) {
    for (const { collection, from, to } of pending) {
      await collection.updateMany(
        { "questions.questionType": from },
        { $set: { "questions.$[question].questionType": to } },
        { arrayFilters: [{ "question.questionType": from }] },
      );
    }
  }

  const total = pending.reduce((sum, item) => sum + item.total, 0);

  return {
    step: "types",
    matched: total,
    changed: total,
    notes: pending.map(({ label, from, to, total: count }) => `${label}: ${from} → ${to} = ${count} soal`),
  };
}

async function runValuesStep(): Promise<StepReport> {
  const checks: readonly ValueCheck[] = [
    { label: "quizzes.quizCategory", collection: Quiz.collection, field: "quizCategory", allowed: Object.values(QUIZ_CATEGORY), isCritical: true },
    { label: "quizzes.targetType", collection: Quiz.collection, field: "targetType", allowed: Object.values(QUIZ_TARGET_TYPE), isCritical: true },
    { label: "quizzes.questions.questionType", collection: Quiz.collection, field: "questions.questionType", allowed: Object.values(QUESTION_TYPE), isCritical: true },
    { label: "questionbanks.questions.questionType", collection: QuestionBank.collection, field: "questions.questionType", allowed: Object.values(QUESTION_TYPE), isCritical: true },
    { label: "quizresults.status", collection: QuizResult.collection, field: "status", allowed: Object.values(QUIZ_STATUS), isCritical: true },
    // Hanya perhatian: bank dengan mapel di luar opsi (mis. default lama "Umum") tidak bisa disimpan ulang sampai mapelnya diperbaiki.
    { label: "questionbanks.subjectName", collection: QuestionBank.collection, field: "subjectName", allowed: [...SUBJECT_OPTIONS], isCritical: false },
  ];

  const findings = await Promise.all(
    checks.map(async (check) => ({
      check,
      unknown: await findUnknownValues(check.collection, check.field, check.allowed),
    })),
  );
  const problems = findings.filter(({ unknown }) => unknown.length > 0);

  return {
    step: "values",
    matched: problems.length,
    changed: 0,
    isFailure: problems.some(({ check }) => check.isCritical),
    notes: problems.map(
      ({ check, unknown }) =>
        `${check.isCritical ? "KRITIS" : "perhatian"} ${check.label}: ${unknown.slice(0, SAMPLE_SIZE).join(" | ")}`,
    ),
  };
}

async function runBranchStep(isApply: boolean): Promise<StepReport> {
  const [quizTotal, resultTotal] = await Promise.all([
    countPipeline(Quiz.collection, buildQuizBranchPipeline()),
    countPipeline(QuizResult.collection, buildResultBranchPipeline()),
  ]);

  if (isApply) {
    if (quizTotal > 0) await mergeInto(Quiz.collection, buildQuizBranchPipeline());
    if (resultTotal > 0) await mergeInto(QuizResult.collection, buildResultBranchPipeline());
  }

  return {
    step: "branch",
    matched: quizTotal + resultTotal,
    changed: quizTotal + resultTotal,
    notes: [`kuis kelas=${quizTotal} hasil=${resultTotal}`],
  };
}

async function runCountsStep(isApply: boolean): Promise<StepReport> {
  const total = await countPipeline(QuizResult.collection, buildCountsPipeline());
  if (isApply && total > 0) await mergeInto(QuizResult.collection, buildCountsPipeline());

  return {
    step: "counts",
    matched: total,
    changed: total,
    notes: ["Perkiraan dari jumlah soal kuis saat ini; hasil lama tanpa data tetap memakai jumlah jawaban tersimpan."],
  };
}

async function runPartialStep(): Promise<StepReport> {
  const [row] = await QuizResult.collection
    .aggregate<{ total: number; averageScore: number }>([
      {
        $lookup: {
          from: Quiz.collection.collectionName,
          localField: "quizId",
          foreignField: "_id",
          as: "quiz",
          pipeline: [{ $project: { total: {$size: { $ifNull: ["$questions", []] } } } }],
        },
      },
      { $set: { total: { $first: "$quiz.total" } } },
      {
        $match: {$expr: {
            $and: [{$gt: ["$total", 0] }, { $lt: [{ $size: {$ifNull: ["$answers", []] } }, "$total"] }],
          },
        },
      },
      { $group: { _id: null, total: {$sum: 1 }, averageScore: { $avg: "$score" } } },
    ])
    .toArray();

  return {
    step: "partial",
    matched: row?.total ?? 0,
    changed: 0,
    notes:
      row === undefined
        ? []
        : [
            `rata-rata skor pengumpulan parsial: ${Math.round(row.averageScore)}`,
            "Skor lama dihitung hanya dari soal yang dikirim; keputusan koreksi skor dan EXP ada pada Anda.",
          ],
  };
}

async function runDuplicatesStep(): Promise<StepReport> {
  const groups = await Quiz.collection
    .aggregate<{ _id: unknown; total: number }>([
      { $match: { quizCategory: QUIZ_CATEGORY.CLASS, scheduleId: {$type: "objectId" } } },
      { $group: { _id: "$scheduleId", total: { $sum: 1 } } }, {$match: { total: { $gt: 1 } } }, {$limit: SAMPLE_SIZE },
    ])
    .toArray();

  return {
    step: "duplicates",
    matched: groups.length,
    changed: 0,
    notes:
      groups.length === 0
        ? []
        : [
            "Pertahankan satu kuis per jadwal (yang punya hasil) sebelum membuat indeks unik.",
            ...groups.map(({ _id, total }) => `jadwal ${String(_id)}: ${total} kuis`),
          ],
  };
}

async function countQuestionsMatching(
  collection: MongoCollection,
  condition: mongoose.PipelineStage,
): Promise<number> {
  return countPipeline(collection, [{ $unwind: "$questions" }, condition]);
}

async function runNoKeyStep(): Promise<StepReport> {
  const condition: mongoose.PipelineStage = {
    $match: {$expr: { $eq: [{$size: { $ifNull: ["$questions.correctAnswers", []] } }, 0] } },
  };
  const [quizCount, bankCount] = await Promise.all([
    countQuestionsMatching(Quiz.collection, condition),
    countQuestionsMatching(QuestionBank.collection, condition),
  ]);

  return {
    step: "nokey",
    matched: quizCount + bankCount,
    changed: 0,
    notes: [`soal di kuis=${quizCount} soal di bank=${bankCount} (soal tanpa kunci tidak pernah dinilai benar)`],
  };
}

async function runWeightsStep(): Promise<StepReport> {
  const condition: mongoose.PipelineStage = {
    $match: {$or: [
        { "questions.expWeight": { $gt: CBT_LIMIT.MAX_EXP_WEIGHT } },
        { "questions.expWeight": { $lt: 0 } },
      ],
    },
  };
  const [quizCount, bankCount] = await Promise.all([
    countQuestionsMatching(Quiz.collection, condition),
    countQuestionsMatching(QuestionBank.collection, condition),
  ]);

  return {
    step: "weights",
    matched: quizCount + bankCount,
    changed: 0,
    notes: [
      `batas bobot ${CBT_LIMIT.MAX_EXP_WEIGHT}: soal di kuis=${quizCount} soal di bank=${bankCount}`,
      "Bank yang bobotnya melebihi batas tidak bisa disimpan ulang sampai bobotnya diperbaiki.",
    ],
  };
}

async function runShapesStep(): Promise<StepReport> {
  const choiceTypes = [QUESTION_TYPE.MULTIPLE_CHOICE, QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE];
  const checks: readonly { readonly label: string; readonly match: Record<string, unknown> }[] = [
    {
      label: "pilihan ganda dengan jumlah opsi bukan 4 atau 5",
      match: {
        "questions.questionType": { $in: choiceTypes },
        $expr: { $not: [{ $in: [{ $size: { $ifNull: ["$questions.options", []] } }, [4, 5]] }] },
      },
    },
    {
      label: "isian dengan jumlah kunci bukan satu",
      match: {
        "questions.questionType": QUESTION_TYPE.SHORT_ANSWER,
        $expr: { $ne: [{ $size: { $ifNull: ["$questions.correctAnswers", []] } }, 1] },
      },
    },
    {
      label: "benar/salah dengan jumlah opsi bukan dua",
      match: {
        "questions.questionType": QUESTION_TYPE.TRUE_FALSE,
        $expr: { $ne: [{ $size: { $ifNull: ["$questions.options", []] } }, 2] },
      },
    },
  ];

  const counted = await Promise.all(
    checks.map(async ({ label, match }) => ({
      label,
      total: await countQuestionsMatching(QuestionBank.collection, { $match: match } as mongoose.PipelineStage),
    })),
  );

  return {
    step: "shapes",
    matched: counted.reduce((sum, { total }) => sum + total, 0),
    changed: 0,
    notes: counted.filter(({ total }) => total > 0).map(({ label, total }) => `bank soal: ${label} = ${total} soal`),
  };
}

const STEP_RUNNERS: Readonly<Record<StepName, (isApply: boolean) => Promise<StepReport>>> = {
  types: runTypesStep,
  values: () => runValuesStep(),
  branch: runBranchStep,
  counts: runCountsStep,
  partial: () => runPartialStep(),
  duplicates: () => runDuplicatesStep(),
  nokey: () => runNoKeyStep(),
  weights: () => runWeightsStep(),
  shapes: () => runShapesStep(),
};

async function main(): Promise<void> {
  const isApply = process.argv.includes("--apply");

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) throw new Error("MONGODB_URI is not set.");

    const steps = parseSteps(process.argv);
    await mongoose.connect(mongoUri);

    console.log(isApply ? "MODE: APPLY (menulis ke database)" : "MODE: DRY-RUN (tidak ada yang ditulis)");

    for (const step of steps) {
      const report = await STEP_RUNNERS[step](isApply);

      console.log(`[${report.step}] ditemukan=${report.matched} diubah=${report.changed}`);
      report.notes.forEach((note) => console.log(`        ${note}`));

      if (report.isFailure === true) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();