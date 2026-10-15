/**
 * Pembersihan data absensi lama. Default DRY-RUN.
 *
 *   npm run db:migrate:attendance                               (dry-run: status, branch, stale)
 *   npm run db:migrate:attendance -- --apply                    (tulis: status, branch, stale)
 *   npm run db:migrate:attendance -- --steps=users              (dry-run langkah akun)
 *   npm run db:migrate:attendance -- --steps=users --apply
 *
 * Langkah:
 *   status  pecah status "sakit (demam)" menjadi status + notes
 *   branch  isi branchCode sesi dari cabang siswanya (sesi lama tersimpan sebagai cabang pusat)
 *   stale   tutup sesi berjalan yang dimulai sebelum hari ini sebagai PENALTY
 *   users   (pengganti action migrasi lama) sinkronkan branchCode akun dari awalan participantId
 *           dan beri rank bawaan pada pengajar yang belum punya. branchCode bersifat immutable di model,
 *           jadi ditulis lewat driver langsung. Periksa laporan dry-run dengan teliti.
 *
 * Membutuhkan MongoDB 5.0+ ($lookup dengan localField + pipeline).
 */

import mongoose from "mongoose";

import { SESSION_NOTE } from "@/features/attendance/constants/attendance-message.const";
import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import { LEGACY_SESSION_BRANCH_CODE } from "@/features/attendance/constants/legacy-data.const";
import { splitLegacyStatus } from "@/features/attendance/services/legacy-status.service";
import StudySession from "@/features/attendance/study-session.model";
import { BRANCH_CONFIG, isBranchId } from "@/features/users/constants/branch.const";
import User from "@/features/users/models/user.model";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";
import { timeUtil } from "@/shared/utils/time.util";

type StepName = "status" | "branch" | "stale" | "users";
type BulkOperation = mongoose.mongo.AnyBulkWriteOperation;

interface StepReport {
  readonly step: StepName;
  readonly matched: number;
  readonly changed: number;
  readonly notes: readonly string[];
}

const ALL_STEPS: readonly StepName[] = ["status", "branch", "stale", "users"];
const DEFAULT_STEPS: readonly StepName[] = ["status", "branch", "stale"];
const BULK_CHUNK_SIZE = 500;
const SAMPLE_SIZE = 10;

function isStepName(value: string): value is StepName {
  return (ALL_STEPS as readonly string[]).includes(value);
}

function parseSteps(argv: readonly string[]): readonly StepName[] {
  const argument = argv.find((value) => value.startsWith("--steps="));
  if (argument === undefined) return DEFAULT_STEPS;

  const requested = argument.slice("--steps=".length).split(",").map((value) => value.trim());
  const unknown = requested.filter((value) => !isStepName(value));
  if (unknown.length > 0) throw new Error(`Unknown steps: ${unknown.join(", ")}`);

  return requested.filter(isStepName);
}

async function writeInChunks(
  collection: mongoose.mongo.Collection,
  operations: readonly BulkOperation[],
): Promise<void> {
  for (let start = 0; start < operations.length; start += BULK_CHUNK_SIZE) {
    await collection.bulkWrite(operations.slice(start, start + BULK_CHUNK_SIZE));
  }
}

async function runStatusStep(isApply: boolean): Promise<StepReport> {
  const documents = await StudySession.collection
    .find({ status: { $regex: "\\(" } }, { projection: { status: 1 } })
    .toArray();

  const resolved = documents.map((document) => ({
    id: document._id,
    raw: String(document.status),
    split: splitLegacyStatus(String(document.status)),
  }));

  const operations: BulkOperation[] = resolved.flatMap(({ id, split }) =>
    split === null
      ? []
      : [{ updateOne: { filter: { _id: id }, update: { $set: { status: split.status, notes: split.notes } } } }],
  );
  const unresolved = [...new Set(resolved.filter(({ split }) => split === null).map(({ raw }) => raw))];

  if (isApply) await writeInChunks(StudySession.collection, operations);

  return {
    step: "status",
    matched: documents.length,
    changed: operations.length,
    notes: unresolved.length === 0 ? [] : [`Left unchanged (unknown status): ${unresolved.slice(0, SAMPLE_SIZE).join(" | ")}`],
  };
}

function buildBranchPipeline(): mongoose.PipelineStage[] {
  return [
    { $match: { branchCode: LEGACY_SESSION_BRANCH_CODE } },
    {
      $lookup: {
        from: User.collection.collectionName,
        localField: "studentId",
        foreignField: "_id",
        as: "student",
        pipeline: [{ $project: { branchCode: 1 } }],
      },
    },
    { $set: { studentBranch: { $first: "$student.branchCode" } } },
    { $match: { studentBranch: { $exists: true, $nin: [null, LEGACY_SESSION_BRANCH_CODE] } } },
    { $project: { _id: 1, branchCode: "$studentBranch" } },
  ];
}

async function runBranchStep(isApply: boolean): Promise<StepReport> {
  const [countRow] = await StudySession.collection
    .aggregate<{ total: number }>([...buildBranchPipeline(), { $count: "total" }])
    .toArray();
  const total = countRow?.total ?? 0;

  if (isApply && total > 0) {
    // $merge menulis lewat server dan melewati proteksi `immutable` Mongoose.
    await StudySession.collection
      .aggregate([
        ...buildBranchPipeline(),
        {
          $merge: {
            into: StudySession.collection.collectionName,
            on: "_id",
            whenMatched: "merge",
            whenNotMatched: "discard",
          },
        },
      ])
      .toArray();
  }

  return { step: "branch", matched: total, changed: total, notes: [] };
}

async function runStaleStep(isApply: boolean): Promise<StepReport> {
  const before = timeUtil.getDayRange(new Date()).start;
  const filter = { status: SESSION_STATUS.ONGOING.id, startTime: { $lt: before } };
  const matched = await StudySession.collection.countDocuments(filter);

  if (isApply && matched > 0) {
    await StudySession.collection.updateMany(filter, [
      {
        $set: {
          status: SESSION_STATUS.PENALTY.id,
          endTime: "$startTime",
          notes: SESSION_NOTE.STALE_AUTO_CLOSED,
          earnedExp: 0,
        },
      },
    ]);
  }

  return { step: "stale", matched, changed: matched, notes: [] };
}

async function runUsersStep(isApply: boolean): Promise<StepReport> {
  const documents = await User.collection
    .find({}, { projection: { participantId: 1, branchCode: 1, role: 1, rank: 1 } })
    .toArray();

  const operations: BulkOperation[] = documents.flatMap((document) => {
    const participantId = typeof document.participantId === "string" ? document.participantId : "";
    const prefix = participantId.slice(0, BRANCH_CONFIG.CODE_LENGTH);
    const changes = {
      ...(isBranchId(prefix) && prefix !== document.branchCode && { branchCode: prefix }),
      ...(document.role === USER_ROLE.TEACHER.id &&
        !document.rank && { rank: TEACHER_RANK.FREELANCE, assignedClasses: [] }),
    };

    return Object.keys(changes).length === 0
      ? []
      : [{ updateOne: { filter: { _id: document._id }, update: { $set: changes } } }];
  });

  if (isApply) await writeInChunks(User.collection, operations);

  return {
    step: "users",
    matched: documents.length,
    changed: operations.length,
    notes: ["Akun yang berubah cabang tidak ikut memindahkan data turunannya (sesi, jadwal)."],
  };
}

const STEP_RUNNERS: Readonly<Record<StepName, (isApply: boolean) => Promise<StepReport>>> = {
  status: runStatusStep,
  branch: runBranchStep,
  stale: runStaleStep,
  users: runUsersStep,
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