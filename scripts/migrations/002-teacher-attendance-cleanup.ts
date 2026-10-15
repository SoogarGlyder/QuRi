/**
 * Pembersihan data absensi guru. Default DRY-RUN.
 *
 *   npm run db:migrate:teacher-attendance                  (dry-run semua langkah)
 *   npm run db:migrate:teacher-attendance -- --apply       (tulis: branch, workdate, names)
 *   npm run db:migrate:teacher-attendance -- --steps=duplicates,open
 *
 * Langkah:
 *   branch      isi branchCode rekaman dari cabang guru (rekaman lama tersimpan sebagai cabang pusat)
 *   workdate    isi workDate (tanggal kerja Jakarta) dari clockIn
 *   names       samakan teacherName dengan nama guru saat ini
 *   duplicates  LAPORAN: guru dengan lebih dari satu rekaman pada hari yang sama (harus nol sebelum indeks unik dibuat)
 *   open        LAPORAN: rekaman sebelum hari ini yang tidak pernah di-clock-out (keputusan honor ada pada Anda)
 *
 * branchCode dan teacherName bersifat immutable di model, jadi ditulis lewat $merge (di sisi server).
 * Membutuhkan MongoDB 5.0+ ($lookup dengan localField + pipeline).
 */

import mongoose from "mongoose";

import TeacherAttendance from "@/features/attendance/teacher-attendance.model";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import User from "@/features/users/models/user.model";
import { JAKARTA_TIME } from "@/shared/constants/time.const";
import { timeUtil } from "@/shared/utils/time.util";

type StepName = "branch" | "workdate" | "names" | "duplicates" | "open";

interface StepReport {
  readonly step: StepName;
  readonly matched: number;
  readonly changed: number;
  readonly notes: readonly string[];
}

interface DuplicateSummary {
  readonly groups: number;
  readonly sample: readonly { teacherId: unknown; day: string; total: number }[];
}

const ALL_STEPS: readonly StepName[] = ["branch", "workdate", "names", "duplicates", "open"];
const SAMPLE_SIZE = 10;
const DATE_KEY_FORMAT = "%Y-%m-%d";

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

const workDateExpression = {
  $dateToString: { format: DATE_KEY_FORMAT, date: "$clockIn", timezone: JAKARTA_TIME.TIMEZONE },
};

async function countPipeline(pipeline: mongoose.PipelineStage[]): Promise<number> {
  const [row] = await TeacherAttendance.collection
    .aggregate<{ total: number }>([...pipeline, { $count: "total" }])
    .toArray();

  return row?.total ?? 0;
}

async function mergeIntoCollection(pipeline: mongoose.PipelineStage[]): Promise<void> {
  await TeacherAttendance.collection
    .aggregate([
      ...pipeline,
      {
        $merge: {
          into: TeacherAttendance.collection.collectionName,
          on: "_id",
          whenMatched: "merge",
          whenNotMatched: "discard",
        },
      },
    ])
    .toArray();
}

function buildBranchPipeline(): mongoose.PipelineStage[] {
  return [
    { $match: { branchCode: BRANCH_ID.CENTER } },
    {
      $lookup: {
        from: User.collection.collectionName,
        localField: "teacherId",
        foreignField: "_id",
        as: "teacher",
        pipeline: [{ $project: { branchCode: 1 } }],
      },
    },
    { $set: { teacherBranch: { $first: "$teacher.branchCode" } } },
    { $match: { teacherBranch: { $exists: true, $nin: [null, BRANCH_ID.CENTER] } } },
    { $project: { _id: 1, branchCode: "$teacherBranch" } },
  ];
}

function buildNamesPipeline(): mongoose.PipelineStage[] {
  return [
    {
      $lookup: {
        from: User.collection.collectionName,
        localField: "teacherId",
        foreignField: "_id",
        as: "teacher",
        pipeline: [{ $project: { name: 1 } }],
      },
    },
    { $set: { currentName: { $first: "$teacher.name" } } },
    { $match: { currentName: { $type: "string" }, $expr: { $ne: ["$currentName", "$teacherName"] } } },
    { $project: { _id: 1, teacherName: "$currentName" } },
  ];
}

async function runBranchStep(isApply: boolean): Promise<StepReport> {
  const total = await countPipeline(buildBranchPipeline());
  if (isApply && total > 0) await mergeIntoCollection(buildBranchPipeline());

  return { step: "branch", matched: total, changed: total, notes: [] };
}

async function runWorkDateStep(isApply: boolean): Promise<StepReport> {
  const filter = { workDate: null }; // cocok untuk field kosong maupun tidak ada
  const matched = await TeacherAttendance.collection.countDocuments(filter);

  if (isApply && matched > 0) {
    await TeacherAttendance.collection.updateMany(filter, [{ $set: { workDate: workDateExpression } }]);
  }

  return { step: "workdate", matched, changed: matched, notes: [] };
}

async function runNamesStep(isApply: boolean): Promise<StepReport> {
  const total = await countPipeline(buildNamesPipeline());
  if (isApply && total > 0) await mergeIntoCollection(buildNamesPipeline());

  return { step: "names", matched: total, changed: total, notes: [] };
}

async function runDuplicatesStep(): Promise<StepReport> {
  const [summary] = await TeacherAttendance.collection
    .aggregate<DuplicateSummary>([
      { $group: { _id: { teacherId: "$teacherId", day: workDateExpression }, total: { $sum: 1 } } },
      { $match: { total: { $gt: 1 } } },
      {
        $group: {
          _id: null,
          groups: { $sum: 1 },
          sample: { $push: { teacherId: "$_id.teacherId", day: "$_id.day", total: "$total" } },
        },
      },
      { $project: { _id: 0, groups: 1, sample: { $slice: ["$sample", SAMPLE_SIZE] } } },
    ])
    .toArray();

  const groups = summary?.groups ?? 0;
  const sampleNotes = (summary?.sample ?? []).map(
    ({ teacherId, day, total }) => `guru ${String(teacherId)} pada ${day}: ${total} rekaman`,
  );

  return {
    step: "duplicates",
    matched: groups,
    changed: 0,
    notes:
      groups === 0
        ? []
        : ["Hapus kelebihannya secara manual (pertahankan yang punya clockOut) sebelum membuat indeks unik.", ...sampleNotes],
  };
}

async function runOpenStep(): Promise<StepReport> {
  const dayStart = timeUtil.getDayRange(new Date()).start;
  const filter = { clockOut: null, clockIn: { $lt: dayStart } };

  const matched = await TeacherAttendance.collection.countDocuments(filter);
  const oldest = await TeacherAttendance.collection
    .find(filter, { projection: { teacherId: 1, clockIn: 1 } })
    .sort({ clockIn: 1 })
    .limit(SAMPLE_SIZE)
    .toArray();

  return {
    step: "open",
    matched,
    changed: 0,
    notes: oldest.map(
      ({ teacherId, clockIn }) => `guru ${String(teacherId)}, clock-in ${new Date(clockIn).toISOString()}`,
    ),
  };
}

const STEP_RUNNERS: Readonly<Record<StepName, (isApply: boolean) => Promise<StepReport>>> = {
  branch: runBranchStep,
  workdate: runWorkDateStep,
  names: runNamesStep,
  duplicates: () => runDuplicatesStep(),
  open: () => runOpenStep(),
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
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();