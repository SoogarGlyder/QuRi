// shared/utils/html-text.util.ts (dipindah dari question-bank.schema agar aman dipakai klien)
/** Teks yang terlihat dari HTML editor ("<p></p>" dianggap kosong). */
export function getVisibleText(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}