import { currentAccount, useSession } from './auth';
import { isOwnerAccount } from './ownerAccess';

// Which app this is. ZYX Lab (the test app, app id ending in .zyx.lab — scripts/ci/lab-variant.js) shows things that
// are still being tried; the stable app and ZYX Beta do not.
// 12/12 and 23/12 (Tyson), v1.4.0 and v1.5.0: Lab only = the players Minimal (dev) (code name halo) and Beach
// (player/looks.ts), avatar and profile-card frames, and the Log rows in Settings with the fps hunt.
function isLab(): boolean {
  try {
    const A = require('expo-application') as typeof import('expo-application');
    return (A.applicationId ?? '').endsWith('.zyx.lab');
  } catch {
    return false;
  }
}
export const IS_LAB = isLab();

// Diagnostics are limited to the separate test/Lab packages, including when the owner signs in on production.
export function allowsDiagnostics(applicationId: string | null | undefined): boolean {
  return applicationId === 'com.nataa.zyx.isolatedtest' || (applicationId ?? '').endsWith('.zyx.lab');
}
function isDiagnosticsBuild(): boolean {
  try {
    const A = require('expo-application') as typeof import('expo-application');
    return allowsDiagnostics(A.applicationId);
  } catch {
    return false;
  }
}
export const IS_DIAGNOSTICS_BUILD = isDiagnosticsBuild();


// A Lab build remains available as before; the owner can use the same experimental UI on stable.
export function hasLabAccess(): boolean { return IS_LAB || isOwnerAccount(currentAccount()); }
export function useLabAccess(): boolean {
  const session = useSession();
  return IS_LAB || (session?.mode === 'account' && isOwnerAccount(session));
}
