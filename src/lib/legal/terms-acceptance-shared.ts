import { CURRENT_LEGAL_VERSION } from "@/constants/legal";

export function isCurrentLegalVersion(version: string | null | undefined): boolean {
  return version === CURRENT_LEGAL_VERSION;
}

/** True when a signed-in user must see the legal gate. */
export function legalGateRequired(
  signedIn: boolean,
  requiredVersion: string,
  acceptedVersion: string,
): boolean {
  return signedIn && Boolean(requiredVersion) && acceptedVersion !== requiredVersion;
}

export function requiredLegalVersion(): string {
  return CURRENT_LEGAL_VERSION;
}