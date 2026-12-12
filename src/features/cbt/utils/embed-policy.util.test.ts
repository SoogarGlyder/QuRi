// cbt/utils/embed-policy.util.test.ts
import { describe, expect, it } from "vitest";

import { EMBED_SANDBOX, resolveMaterialDisplay } from "@/features/cbt/utils/embed-policy.util";

describe("resolveMaterialDisplay", () => {
  it("embeds YouTube through the privacy-friendly domain, from any common link shape", () => {
    const expected = { kind: "embed", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", sandbox: EMBED_SANDBOX };

    expect(resolveMaterialDisplay("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual(expected);
    expect(resolveMaterialDisplay("https://youtu.be/dQw4w9WgXcQ")).toEqual(expected);
    expect(resolveMaterialDisplay("https://www.youtube.com/embed/dQw4w9WgXcQ")).toEqual(expected);
  });

  it("opens a YouTube link without a valid id in a new tab instead of embedding it", () => {
    expect(resolveMaterialDisplay("https://www.youtube.com/watch?v=abc")).toMatchObject({ kind: "external" });
    expect(resolveMaterialDisplay("https://www.youtube.com/@channel")).toMatchObject({ kind: "external" });
  });

  it("embeds a Drive file as a preview, and anything else on Google in a new tab", () => {
    expect(resolveMaterialDisplay("https://drive.google.com/file/d/ABC/view?usp=sharing")).toEqual({
      kind: "embed", src: "https://drive.google.com/file/d/ABC/preview", sandbox: EMBED_SANDBOX,
    });
    expect(resolveMaterialDisplay("https://docs.google.com/document/d/ABC/edit")).toMatchObject({ kind: "external" });
  });

  it("never embeds an unknown host, and opens PDF files in a new tab", () => {
    expect(resolveMaterialDisplay("https://example.com/materi")).toEqual({ kind: "external", href: "https://example.com/materi" });
    expect(resolveMaterialDisplay("https://drive.google.com/file.PDF")).toMatchObject({ kind: "external" });
  });

  it.each([
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "javascript:alert(1)",
    "https://user:pass@example.com/a",
    "bukan url",
    "",
  ])("blocks %j", (url) => {
    expect(resolveMaterialDisplay(url)).toEqual({ kind: "blocked" });
  });

  it("does not trust a look-alike host", () => {
    expect(resolveMaterialDisplay("https://youtube.com.evil.example.com/watch?v=dQw4w9WgXcQ")).toMatchObject({ kind: "external" });
  });
});