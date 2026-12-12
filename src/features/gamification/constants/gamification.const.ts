/**
 * @fileoverview Gamification constants including EXP calculations, badges, and rewards.
 */

export const GAMIFICATION = {
  EXP_PER_LEVEL: 500,
  EXP: {
    CLASS_ATTENDANCE:      50,
    BASE_CONSULTATION:     10,
    CONSULTATION_PER_30M:  20,
    HAPPY_HOUR_ACTIVE:     false,
    HAPPY_HOUR_START:      "13:00",
    HAPPY_HOUR_END:        "15:00",
    HAPPY_HOUR_MULTIPLIER: 2,
  },
  STREAK: {
    MAX_STREAK_DAYS:  366,
    STREAK_FREE_DAY:  0, // 0 = Sunday
  },
  MISSION_RULE: {
    EARLY_ARRIVAL_BEFORE_HOUR:    15,
    NIGHT_CONSULTATION_FROM_HOUR: 18,
  },
  BADGE_DICTIONARY: {
    "first_blood":      { name: "First Blood",         color: "#ef4444" },
    "burung_hantu":     { name: "Burung Hantu",        color: "#8b5cf6" },
    "konsisten_30":     { name: "Konsisten 30 Hari",   color: "#f97316" },
    "weekend_warrior":  { name: "Pejuang Weekend",     color: "#2563eb" },
    "master_mtk":       { name: "Einstein MTK",        color: "#059669" },
    "master_fisika":    { name: "Newton Fisika",       color: "#2563eb" },
    "master_kimia":     { name: "Curie Kimia",         color: "#0891b2" },
    "master_biologi":   { name: "Mendel Biologi",      color: "#16a34a" },
    "master_inggris":   { name: "Shakespeare English", color: "#dc2626" },
    "kutu_buku":        { name: "Kutu Buku",           color: "#ca8a04" },
    "penjaga_pintu":    { name: "Penjaga Pintu",       color: "#475569" },
    "penunggang_badai": { name: "Penunggang Badai",    color: "#334155" },
  },
  MISSION_COUNT_PER_DAY: 2,
  MISSION_POOL: [
    { missionCode: "HADIR_KELAS",   title: "Hadir kelas hari ini",             target: 1,  expBonus: 50  },
    { missionCode: "KONSUL_30",     title: "Konsul minimal 30 menit",          target: 30, expBonus: 40  },
    { missionCode: "KONSUL_60",     title: "Konsul minimal 1 jam",             target: 60, expBonus: 100 },
    { missionCode: "DATANG_AWAL",   title: "Absen sebelum jam 15:00",          target: 1,  expBonus: 60  },
    { missionCode: "KONSUL_MALAM",  title: "Selesai konsul di atas jam 18:00", target: 1,  expBonus: 75  },
    { missionCode: "MARATON_MAPEL", title: "Konsul 2 mapel berbeda hari ini",  target: 2,  expBonus: 120 },
  ],
  RANK_TITLES: [
    { minHours: 60, title: "Legenda Hidup" },
    { minHours: 50, title: "Dewa Ambis" },
    { minHours: 40, title: "Penunggu Quantum"},
    { minHours: 30, title: "Yang Punya Quantum" },
    { minHours: 20, title: "Sepuh Quantum" },
    { minHours: 10, title: "Pejuang Ambis" },
    { minHours:  5, title: "Mulai Panas" },
    { minHours:  0, title: "Masih Pemanasan" },
  ],
  LEVEL_REWARDS: [
    { level: 10, reward: "Snack & Minuman Gratis" },
    { level: 20, reward: "Merchandise Quantum (Pulpen/Note)" },
    { level: 30, reward: "Voucher Diskon SPP / TryOut VIP" },
    { level: 40, reward: "Kaos Eksklusif Quantum" },
    { level: 50, reward: "Tiket Nonton Bioskop Bareng Mentor" },
  ],
} as const;
export type MissionCode = typeof GAMIFICATION.MISSION_POOL[number]["missionCode"];