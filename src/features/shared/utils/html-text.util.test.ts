// shared/utils/html-text.util.test.ts
import { describe, expect, it } from "vitest";

import { getVisibleText } from "@/shared/utils/html-text.util";

describe("getVisibleText", () => {
  it.each([["<p></p>", ""], ["<p> </p>", ""], ["<p>Halo <b>dunia</b></p>", "Halo dunia"], ["tanpa tag", "tanpa tag"]])("%j → %j", (html, expected) => {
    expect(getVisibleText(html)).toBe(expected);
  });
});