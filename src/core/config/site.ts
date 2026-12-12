// core/config/site.ts
import { z } from "zod";

const DEFAULT_SITE_URL = "https://bimbel-qr.vercel.app";

/** Alamat publik aplikasi. Isi SITE_URL di environment bila domainnya berbeda. */
export const SITE_URL = z.string().url().parse(process.env.SITE_URL ?? DEFAULT_SITE_URL);