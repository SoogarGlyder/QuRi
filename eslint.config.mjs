const LEGACY_WORDS = [
  "isAktif", "judul", "mapel", "soal", "jadwalId", "jenisKuis", "kodeCabang", "durasiMenit", "namaPembuat",
  "pembuatId", "jumlahSoal", "adaKuis", "tersimpan", "tipeSoal", "tipeTarget", "pertanyaan", "opsi",
  "kunciJawaban", "bobotExp", "pembahasan", "sumberBankSoalId", "siswa", "guru", "pengajar", "kelas", "jadwal",
];
const LEGACY_PREFIXES = ["siswa", "guru", "pengajar", "kelas", "nama", "waktu", "tanggal", "jadwal", "absen", "konsul"];
const NAMING_HINT = "Gunakan nama Inggris (mis. isActive, bukan isAktif).";

export const englishNamingConfig = {
  files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
  ignores: ["scripts/migrations/**"], // migrasi boleh menyebut nama lama (mis. $rename)
  rules: {
    "no-restricted-syntax": [
      "error",
      { selector: `Identifier[name=/^(${LEGACY_WORDS.join("|")})$/]`, message: NAMING_HINT },
      { selector: `Identifier[name=/^(${LEGACY_PREFIXES.join("|")})[A-Z_0-9]/]`, message: NAMING_HINT },
      { selector: `Property[key.value=/^(${LEGACY_WORDS.join("|")})$/]`, message: NAMING_HINT },
    ],
    "@typescript-eslint/no-explicit-any": "error",
    "no-warning-comments": [
      "error",
      { terms: ["bug fix", "security fix", "(from a'", "restored from"], location: "anywhere" },
    ],
  },
};