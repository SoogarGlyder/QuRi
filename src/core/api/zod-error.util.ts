import type { ZodError } from "zod";

import type { FieldErrors } from "@/core/api/response.util";

const ROOT_FIELD_NAME = "_root";

export function toFieldErrors(error: ZodError): FieldErrors {
  return error.issues.reduce<Record<string, readonly string[]>>(
    (accumulator, issue) => {
      const fieldName = issue.path.map(String).join(".") || ROOT_FIELD_NAME;

      return {
        ...accumulator,
        [fieldName]: [...(accumulator[fieldName] ?? []), issue.message],
      };
    },
    {},
  );
}

export function formatZodIssues(error: ZodError): string {
  return error.issues.map((issue) => issue.message).join(" ");
}