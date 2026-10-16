import {
  canEditAdminData,
  canViewAdminArea,
  isSuperAdmin,
} from "@/features/auth/services/access-policy.service";
import type { TeacherRank, UserRole } from "@/features/users/constants/users.const";

/**
 * Aturan akses bank soal:
 *
 * | Peran                          | Lihat (dengan kunci)     | Ubah / hapus             | Pakai (pasang/sebar)         |
 * |--------------------------------|--------------------------|--------------------------|------------------------------|
 * | Super admin                    | semua                    | semua (termasuk resmi)   | semua                        |
 * | Admin / Academic Staff         | cabang bank itu          | cabang bank itu          | cabang bank itu + resmi      |
 * | Homeroom                       | cabang bank itu          | milik sendiri            | cabang bank itu + resmi      |
 * | Pengajar lain                  | milik sendiri            | milik sendiri            | milik sendiri + resmi        |
 *
 * Bank RESMI hanya diubah super admin. Bank yang sudah dihapus (soft delete) tidak bisa dipakai.
 */
export interface BankActor {
  readonly userId: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | undefined;
  readonly branchCode: string;
}

export interface BankHeader {
  readonly branchCode: string;
  readonly creatorId: string;
  readonly isOfficial: boolean;
  readonly isActive: boolean;
}

export type BankListScope =
  | { readonly kind: "all" }
  | { readonly kind: "branch_or_official"; readonly branchCode: string }
  | { readonly kind: "own_or_official"; readonly userId: string };

function isOwner(actor: BankActor, bank: BankHeader): boolean {
  return bank.creatorId === actor.userId;
}

function isSameBranch(actor: BankActor, bank: BankHeader): boolean {
  return bank.branchCode === actor.branchCode;
}

export function canViewBank(actor: BankActor, bank: BankHeader): boolean {
  return (
    isSuperAdmin(actor) ||
    isOwner(actor, bank) ||
    (canViewAdminArea(actor) && isSameBranch(actor, bank))
  );
}

export function canEditBank(actor: BankActor, bank: BankHeader): boolean {
  if (isSuperAdmin(actor)) return true;
  if (bank.isOfficial) return false;

  return isOwner(actor, bank) || (canEditAdminData(actor) && isSameBranch(actor, bank));
}

export function canUseBank(actor: BankActor, bank: BankHeader): boolean {
  if (!bank.isActive) return false;

  return bank.isOfficial || canViewBank(actor, bank);
}

export function canSetOfficial(actor: BankActor): boolean {
  return isSuperAdmin(actor);
}

export function resolveBankListScope(actor: BankActor): BankListScope {
  if (isSuperAdmin(actor)) return { kind: "all" };
  if (canViewAdminArea(actor)) return { kind: "branch_or_official", branchCode: actor.branchCode };

  return { kind: "own_or_official", userId: actor.userId };
}