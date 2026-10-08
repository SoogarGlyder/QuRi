export const BRANCH_CONFIG = {
  CODE_LENGTH: 6,
} as const;

export const QUANTUM_BRANCHES = {
  CPT: {
    id: "010101",
    name: "Cempaka Putih",
    address: "Jalan Cempaka Putih Tengah XV No.05",
    contact: "021 2169 0016 | 0896 9612 9658",
    coordinates: null as { readonly lat: number; readonly lng: number } | null,
  },
  KBY: {
    id: "010401",
    name: "Kebayoran Lama",
    address: "Jalan Delman Kencana I No.4",
    contact: "0851 8799 9947",
    coordinates: null as { readonly lat: number; readonly lng: number } | null,
  },
  PTK: {
    id: "010402",
    name: "Petukangan Selatan",
    address: "Jalan Kemajuan No.15",
    contact: "021 7376 247 | 0896 0980 2204",
    coordinates: null as { readonly lat: number; readonly lng: number } | null,
  },
  KYP: {
    id: "010501",
    name: "Kayu Putih",
    address: "Jalan Angkur No.18",
    contact: "021 29833002 | 0812 8968 4856",
    coordinates: null as { readonly lat: number; readonly lng: number } | null,
  },
  CENTER: {
    id: "000000",
    name: "Super Admin Pusat",
    address: "Kantor Pusat Quantum Research",
    contact: null,
    coordinates: null as { readonly lat: number; readonly lng: number } | null,
  },
} as const;

export type BranchId = typeof QUANTUM_BRANCHES[keyof typeof QUANTUM_BRANCHES]["id"];
export type Branch = typeof QUANTUM_BRANCHES[keyof typeof QUANTUM_BRANCHES];