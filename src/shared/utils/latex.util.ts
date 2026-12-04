// shared/utils/latex.util.ts (dipindah dari src/utils/latex.util.ts)
"use client";

import DOMPurify from "dompurify";
import katex from "katex";
import "katex/dist/katex.min.css";

import { splitFormulaSegments } from "@/shared/utils/latex-segments.util";

export interface SafeHtml {
  readonly __html: string;
}

const SKIPPED_CONTAINERS = "code, pre";

function renderFormula(formula: string): Node {
  const holder = document.createElement("span");

  try {
    // Keluaran KaTeX dibuat pustaka (trust tetap mati), bukan oleh pengguna.
    holder.innerHTML = katex.renderToString(formula, { throwOnError: false, maxExpand: 100 });
  } catch {
    return document.createTextNode(`$${formula}$`);
  }

  return holder;
}

function toFragment(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();

  for (const segment of splitFormulaSegments(text)) {
    fragment.append(segment.kind === "text" ? document.createTextNode(segment.value) : renderFormula(segment.value));
  }

  return fragment;
}

function collectTextNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    nodes.push(node as Text);
  }

  return nodes;
}

/**
 * Mengubah HTML dari editor (dengan rumus $...$) menjadi HTML aman untuk `dangerouslySetInnerHTML`.
 * Urutan: sanitasi HTML pengguna (hanya profil HTML, tanpa SVG dan MathML), lalu rumus diganti di node teks.
 * Tanpa DOM (SSR) hasilnya kosong: panggil di sisi klien (efek atau handler), bukan saat render server.
 */
export function renderLaTeX(html: string | null | undefined): SafeHtml {
  if (!html || typeof window === "undefined") return { __html: "" };

  const fragment = DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, RETURN_DOM_FRAGMENT: true });

  for (const textNode of collectTextNodes(fragment)) {
    if (!textNode.data.includes("$") || textNode.parentElement?.closest(SKIPPED_CONTAINERS)) continue;
    textNode.replaceWith(toFragment(textNode.data));
  }

  const container = document.createElement("div");
  container.append(fragment);

  return { __html: container.innerHTML };
}