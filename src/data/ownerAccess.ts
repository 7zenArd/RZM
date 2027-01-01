// Cosmetic and experimental access only. The public profile ID identifies the owner;
// administrative permissions remain server-controlled.
const OWNER_PROFILE_ID = 'bca86153-506e-4b2d-94c4-d4e41515d0a8';
export function isOwnerAccount(account: { id?: string } | null | undefined): boolean {
  return account?.id === OWNER_PROFILE_ID;
}
