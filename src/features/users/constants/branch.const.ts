import type { GeoCoordinate } from "@/shared/utils/geo.util";

export const BRANCH_CONFIG = {
  /** Panjang awalan Nomor Peserta yang menandakan cabang. Harus sama dengan panjang semua BRANCH_ID. */
  CODE_LENGTH: 6,
} as const;

/** Sumber tunggal kode cabang. */
export const BRANCH_ID = {
  CPT: "010101",
  KBY: "010401",
  PTK: "010402",
  KYP: "010501",
  CENTER: "000000",
} as const;

export type BranchKey = keyof typeof BRANCH_ID;
export type BranchId = (typeof BRANCH_ID)[BranchKey];

/** REQUIRED: absensi wajib berada di radius cabang. DISABLED: tanpa cek lokasi. */
export const LOCATION_CHECK = {
  REQUIRED: "REQUIRED",
  DISABLED: "DISABLED",
} as const;
export type LocationCheckMode = (typeof LOCATION_CHECK)[keyof typeof LOCATION_CHECK];

/** @deprecated Gunakan GeoCoordinate dari geo.util. */
export type Coordinates = GeoCoordinate;

export interface Branch {
  readonly id: BranchId;
  readonly name: string;
  readonly address: string;
  readonly contact: string | null;
  readonly coordinates: GeoCoordinate | null;
  readonly locationCheck: LocationCheckMode;
}

/** Bertipe `Record<BranchKey, Branch>`: menambah ID tanpa entri di sini menjadi error compile. */
export const QUANTUM_BRANCHES: Readonly<Record<BranchKey, Branch>> = {
  CPT: {
    id: BRANCH_ID.CPT,
    name: "Cempaka Putih",
    address: "Jalan Cempaka Putih Tengah XV No.05",
    contact: "021 2169 0016 | 0896 9612 9658",
    coordinates: null,
    locationCheck: LOCATION_CHECK.DISABLED,
  },
  KBY: {
    id: BRANCH_ID.KBY,
    name: "Kebayoran Lama",
    address: "Jalan Delman Kencana I No.4",
    contact: "0851 8799 9947",
    coordinates: null,
    locationCheck: LOCATION_CHECK.DISABLED,
  },
  PTK: {
    id: BRANCH_ID.PTK,
    name: "Petukangan Selatan",
    address: "Jalan Kemajuan No.15",
    contact: "021 7376 247 | 0896 0980 2204",
    coordinates: null,
    locationCheck: LOCATION_CHECK.DISABLED,
  },
  KYP: {
    id: BRANCH_ID.KYP,
    name: "Kayu Putih",
    address: "Jalan Angkur No.18",
    contact: "021 29833002 | 0812 8968 4856",
    coordinates: null,
    locationCheck: LOCATION_CHECK.DISABLED,
  },
  CENTER: {
    id: BRANCH_ID.CENTER,
    name: "Super Admin Pusat",
    address: "Kantor Pusat Quantum Research",
    contact: null,
    coordinates: null,
    locationCheck: LOCATION_CHECK.DISABLED,
  },
};

const BRANCH_ID_SET: ReadonlySet<string> = new Set<string>(Object.values(BRANCH_ID));

export function isBranchId(value: string): value is BranchId {
  return BRANCH_ID_SET.has(value);
}

export function findBranchById(id: string): Branch | null {
  return Object.values(QUANTUM_BRANCHES).find((branch) => branch.id === id) ?? null;
}
