import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const LEVEL = "warn"; // ubah ke "error" setelah audit bersih

/** `auth` adalah lapisan platform yang dipakai semua fitur, jadi tidak dibatasi. */
const FEATURES = ["attendance", "cbt", "dashboard", "gamification", "learning", "report", "schedule", "users"];

const LEGACY_IMPORT_PATHS = [
  { name: "@/shared/constants", message: "Impor dari file konstanta yang spesifik (mis. @/features/users/constants/users.const)." },
  { name: "@/core/config/db", message: "Gunakan connectToDatabase dari @/core/infrastructure/database/mongodb." },
  { name: "@/features/auth/user.model", message: "Model User ada di @/features/users/models/user.model." },
  { name: "@/features/users/user.model", message: "Model User ada di @/features/users/models/user.model." },
  {
    name: "next/cache",
    importNames: ["unstable_noStore", "unstable_cache"],
    message: "Cache Components aktif: gunakan 'use cache' dengan cacheLife. noStore tidak diperlukan.",
  },
];

const LEGACY_IMPORT_PATTERNS = [
  {
    group: [
      "@/utils/**",
      "@/shared/utils/response.util",
      "@/shared/utils/guard.util",
      "@/shared/utils/error.util",
      "@/shared/utils/logger.util",
      "@/shared/constants/academic.const",
    ],
    message: "Jalur impor lama. Lihat tabel migrasi (core/api, core/errors, core/observability, shared/utils).",
  },
];

function crossFeaturePattern(feature) {
  return {
    group: [
      "@/features/*/**",
      `!@/features/${feature}/**`,
      "!@/features/auth/**",
      "!@/features/*/constants/**",
      "!@/features/*/server",
    ],
    message: "Impor lintas fitur hanya lewat barrel (@/features/<fitur>) atau file constants.",
  };
}

const LEGACY_WORDS = [
  "isAktif", "judul", "mapel", "soal", "jadwalId", "jenisKuis", "kodeCabang", "durasiMenit", "namaPembuat",
  "pembuatId", "jumlahSoal", "adaKuis", "tersimpan", "tipeSoal", "tipeTarget", "pertanyaan", "opsi",
  "kunciJawaban", "bobotExp", "pembahasan", "sumberBankSoalId", "siswa", "guru", "pengajar", "kelas", "jadwal",
];
const LEGACY_PREFIXES = ["siswa", "guru", "pengajar", "kelas", "nama", "waktu", "tanggal", "jadwal", "absen", "konsul"];
const NAMING_HINT = "Gunakan nama Inggris (mis. isActive, bukan isAktif).";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  // Aturan umum di kode aplikasi
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-console": "error",
      "no-restricted-imports": [LEVEL, { paths: LEGACY_IMPORT_PATHS, patterns: LEGACY_IMPORT_PATTERNS }],
    },
  },

  // Batas antar fitur (menimpa aturan di atas untuk berkas fitur, jadi aturan lama diulang di sini)
  ...FEATURES.map((feature) => ({
    files: [`src/features/${feature}/**/*.{ts,tsx}`],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        LEVEL,
        { paths: LEGACY_IMPORT_PATHS, patterns: [...LEGACY_IMPORT_PATTERNS, crossFeaturePattern(feature)] },
      ],
    },
  })),

  // Aturan yang butuh informasi tipe
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    settings: { "import/resolver": { typescript: { project: "./tsconfig.json" } } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports", fixStyle: "inline-type-imports" }],
      "import/no-cycle": [LEVEL, { maxDepth: 10, ignoreExternal: true }],
      eqeqeq: ["error", "always"],
      "no-var": "error",
      "prefer-const": "error",
    },
  },

  // Penamaan Inggris dan larangan komentar riwayat perubahan (migrasi boleh menyebut nama lama)
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    ignores: ["scripts/migrations/**"],
    rules: {
      "no-restricted-syntax": [
        LEVEL,
        { selector: `Identifier[name=/^(${LEGACY_WORDS.join("|")})$/]`, message: NAMING_HINT },
        { selector: `Identifier[name=/^(${LEGACY_PREFIXES.join("|")})[A-Z_0-9]/]`, message: NAMING_HINT },
        { selector: `Property[key.value=/^(${LEGACY_WORDS.join("|")})$/]`, message: NAMING_HINT },
      ],
      "no-warning-comments": [
        LEVEL,
        { terms: ["bug fix", "security fix", "(from a'", "restored from"], location: "anywhere" },
      ],
    },
  },

  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
