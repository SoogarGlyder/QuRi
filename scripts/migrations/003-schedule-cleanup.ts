/**
 * Pembersihan data jadwal. Default DRY-RUN.
 *
 *   npm run db:migrate:schedule                       (dry-run semua langkah)
 *   npm run db:migrate:schedule -- --apply            (tulis: branch, names)
 *   npm run db:migrate:schedule -- --steps=duplicates,overlaps,invalid,orphans
 *
 * Langkah:
 *   branch      samakan branchCode jadwal dengan cabang GURU (jadwal buatan super admin tersimpan sebagai cabang pusat)
 *   names       samakan teacherName dan teacherCode dengan data guru saat ini
 *   duplicates  LAPORAN: jadwal identik (cabang, kelas, hari, jam mulai)
 *   overlaps    LAPORAN: jadwal tumpang tindih pada kelas yang sama di hari yang sama
 *   invalid     LAPORAN: jam salah format atau jam selesai tidak setelah jam mulai
 *   orphans     LAPORAN: sesi absensi yang merujuk jadwal yang sudah tidak ada
 *
 * branchCode bersifat immutable di model, jadi ditulis lewat $merge (di sisi server).
 * Jalankan SEBELUM deploy kode baru: akses jadwal kini memakai schedule.branchCode.
 * Membutuhkan MongoDB 5.0+ ($lookup dengan localField + pipeline).
 */

import mongoose from "mongoose";

import Schedule from "@/features/schedule/schedule.model";
import StudySession from "@/features/attendance/study-session.model";
import User from "@/features/users/models/user.model";
import { JAKARTA_TIME, TIME_PATTERN } from "@/shared/constants/time.const";
import { timeUtil } from "@/shared/utils/time.util";

type StepName = "branch" | "names" | "duplicates" | "overlaps" | "invalid" | "orphans";

interface StepReport {
  readonly step: StepName;
  readonly matched: number;
  readonly changed: number;
  readonly notes: readonly string[];
}

interface ScheduleRow {
  readonly id: string;
  readonly branchCode: string;
  readonly targetClass: string;
  readonly dateKey: string;
  readonly startTime: string;
  readonly endTime: string;
}

const ALL_STEPS: readonly StepName[] = ["branch", "names", "duplicates", "overlaps", "invalid", "orphans"];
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

async function countPipeline(pipeline: mongoose.PipelineStage[]): Promise<number> {
  const [row] = await Schedule.collection
    .aggregate<{ total: number }>([...pipeline, { $count: "total" }])
    .toArray();

  return row?.total ?? 0;
}

async function mergeIntoCollection(pipeline: mongoose.PipelineStage[]): Promise<void> {
  await Schedule.collection
    .aggregate([
      ...pipeline,
      {
        $merge: {
          into: Schedule.collection.collectionName,
          on: "_id",
          whenMatched: "merge",
          whenNotMatched: "discard",
        },
      },
    ])
    .toArray();
}

const teacherLookupStages = (projection: Record<string, 1>): mongoose.PipelineStage[] => [
  {
    $lookup: {
      from: User.collection.collectionName,
      localField: "teacherId",
      foreignField: "_id",
      as: "teacher",
      pipeline: [{ $project: projection }],
    },
  },
];

function buildBranchPipeline(): mongoose.PipelineStage[] {
  return [
    ...teacherLookupStages({ branchCode: 1 }),
    { $set: { teacherBranch: { $first: "$teacher.branchCode" } } },
    { $match: { teacherBranch: {$type: "string" }, $expr: {$ne: ["$teacherBranch", "$branchCode"] } } },
    { $project: { _id: 1, branchCode: "$teacherBranch" } },
  ];
}

function buildNamesPipeline(): mongoose.PipelineStage[] {
  return [
    ...teacherLookupStages({ name: 1, teacherCode: 1 }),
    {
      $set: {
        currentName: { $first: "$teacher.name" },
        currentCode: { $first: "$teacher.teacherCode" },
      },
    },
    {
      $match: {
        currentName: { $type: "string" },
        $expr: {$or: [
            { $ne: ["$currentName", "$teacherName"] },
            {
              $and: [
                { $eq: [{ $type: "$currentCode" }, "string"] },
                { $ne: ["$currentCode", "$teacherCode"] },
              ],
            },
          ],
        },
      },
    },
    {
      $project: {
        _id: 1,
        teacherName: "$currentName",
        teacherCode: {
          $cond: [{$eq: [{ $type: "$currentCode" }, "string"] }, "$currentCode", "$teacherCode"],
        },
      },
    },
  ];
}

async function loadScheduleRows(): Promise<readonly ScheduleRow[]> {
  const documents = await Schedule.collection
    .find({}, { projection: { branchCode: 1, targetClass: 1, date: 1, startTime: 1, endTime: 1 } })
    .toArray();

  return documents.map((document) => ({
    id: String(document._id),
    branchCode: String(document.branchCode),
    targetClass: String(document.targetClass),
    dateKey: timeUtil.getJakartaDateString(document.date as Date),
    startTime: String(document.startTime),
    endTime: String(document.endTime),
  }));
}

function groupByClassDay(rows: readonly ScheduleRow[]): ReadonlyMap<string, readonly ScheduleRow[]> {
  const groups = new Map<string, ScheduleRow[]>();
  for (const row of rows) {
    const key = `${row.branchCode}|${row.targetClass}|${row.dateKey}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

async function runBranchStep(isApply: boolean): Promise<StepReport> {
  const total = await countPipeline(buildBranchPipeline());
  if (isApply && total > 0) await mergeIntoCollection(buildBranchPipeline());

  return { step: "branch", matched: total, changed: total, notes: [] };
}

async function runNamesStep(isApply: boolean): Promise<StepReport> {
  const total = await countPipeline(buildNamesPipeline());
  if (isApply && total > 0) await mergeIntoCollection(buildNamesPipeline());

  return { step: "names", matched: total, changed: total, notes: [] };
}

async function runDuplicatesStep(): Promise<StepReport> {
  const rows = await loadScheduleRows();
  const duplicateGroups = [...groupByClassDay(rows).entries()]
    .map(([key, group]) => ({
      key,
      repeated: group.filter(
        (row, index) => group.findIndex((other) => other.startTime === row.startTime) !== index,
      ),
    }))
    .filter(({ repeated }) => repeated.length > 0);

  return {
    step: "duplicates",
    matched: duplicateGroups.length,
    changed: 0,
    notes: duplicateGroups
      .slice(0, SAMPLE_SIZE)
      .map(({ key, repeated }) => `${key}: ${repeated.map(({ id }) => id).join(", ")}`),
  };
}

async function runOverlapsStep(): Promise<StepReport> {
  const rows = await loadScheduleRows();
  const overlapping = [...groupByClassDay(rows).values()].flatMap((group) => {
    const sorted = [...group].sort((first, second) => first.startTime.localeCompare(second.startTime));

    return sorted.filter((row, index) =>
      sorted.slice(0, index).some((earlier) => row.startTime < earlier.endTime),
    );
  });

  return {
    step: "overlaps",
    matched: overlapping.length,
    changed: 0,
    notes: overlapping
      .slice(0, SAMPLE_SIZE)
      .map((row) => `${row.id}: ${row.targetClass} ${row.dateKey} ${row.startTime}-${row.endTime}`),
  };
}

async function runInvalidStep(): Promise<StepReport> {
  const rows = await loadScheduleRows();
  const invalid = rows.filter(
    (row) =>
      !TIME_PATTERN.test(row.startTime) ||
      !TIME_PATTERN.test(row.endTime) ||
      row.endTime <= row.startTime,
  );

  return {
    step: "invalid",
    matched: invalid.length,
    changed: 0,
    notes: invalid
      .slice(0, SAMPLE_SIZE)
      .map((row) => `${row.id}: "${row.startTime}"-"${row.endTime}"`),
  };
}

async function runOrphansStep(): Promise<StepReport> {
  const [row] = await StudySession.collection
    .aggregate<{ total: number }>([
      { $match: { scheduleId: {$type: "objectId" } } },
      {
        $lookup: {
          from: Schedule.collection.collectionName,
          localField: "scheduleId",
          foreignField: "_id",
          as: "schedule",
          pipeline: [{ $project: { _id: 1 } }], }, }, {$match: { schedule: { $size: 0 } } }, {$count: "total" },
    ])
    .toArray();

  return {
    step: "orphans",
    matched: row?.total ?? 0,
    changed: 0,
    notes: ["Sesi tanpa jadwal tetap dicocokkan lewat mapel dan hari oleh kalkulator absensi."],
  };
}

const STEP_RUNNERS: Readonly<Record<StepName, (isApply: boolean) => Promise<StepReport>>> = {
  branch: runBranchStep,
  names: runNamesStep,
  duplicates: () => runDuplicatesStep(),
  overlaps: () => runOverlapsStep(),
  invalid: () => runInvalidStep(),
  orphans: () => runOrphansStep(),
};

async function main(): Promise<void> {
  const isApply = process.argv.includes("--apply");

  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) throw new Error("MONGODB_URI is not set.");

    const steps = parseSteps(process.argv);
    await mongoose.connect(mongoUri);

    console.log(`Zona waktu: ${JAKARTA_TIME.TIMEZONE}`);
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