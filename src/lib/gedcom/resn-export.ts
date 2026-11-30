// RESN export delegation to the pure function in privacy/resn (v128-ii-a).
import { privacyStatusToResn } from '../privacy/resn';

export function resnTagForStatus(status: string | null | undefined): 'PRIVACY' | null {
  return privacyStatusToResn(status);
}
