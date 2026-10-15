import { describe, expect, it } from "vitest";

import {
  ADMIN_LIST_FIELDS,
  TEACHER_LIST_FIELDS,
  adminListItemSchema,
  teacherListItemSchema,
} from "@/features/users/schemas/user-record.schema";

describe("list projections", () => {
  it.each([
    ["teachers", teacherListItemSchema, TEACHER_LIST_FIELDS],
    ["admins", adminListItemSchema, ADMIN_LIST_FIELDS],
  ] as const)("fetch every field the %s schema requires", (_label, schema, fields) => {
    const selected = new Set(fields.split(" "));
    // "id" dibentuk dari _id, bukan field database.
    const missing = Object.keys(schema.shape).filter((key) => key !== "id" && !selected.has(key));

    expect(missing).toEqual([]);
  });
});