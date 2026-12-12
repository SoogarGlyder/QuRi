// core/config/routes.const.ts
/** Rute yang dipakai server dan klien. Tanpa server-only, jadi aman diimpor komponen klien. */
export const ROUTE = { LOGIN: "/login", HOME: "/" } as const;

/** Parameter yang dipasang ke halaman login bila cookie sesi sudah tidak berlaku. */
export const SESSION_CLEARED_PARAM = { KEY: "clear", VALUE: "true" } as const;
export const SESSION_CLEARED_PATH = `${ROUTE.LOGIN}?${SESSION_CLEARED_PARAM.KEY}=${SESSION_CLEARED_PARAM.VALUE}`;