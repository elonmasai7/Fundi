/** Create signed-passport text using the Rust WASM custody implementation. */

import { issuePassportWithWasm, publicKeyFromWasm } from "../engine";
import type { AssessRequest } from "../types";
import { getOrCreateIdentity } from "./identity";
import { CUSTODY_ENABLED } from "../features";

const MILLISECONDS_PER_DAY = 86_400_000;

export interface IssuedSignedPassport {
  text: string;
  signerPublicKey: Uint8Array;
  issuedDay: number;
}

/** Persist/reuse this installation's seed and ask Rust WASM to create a canonical signed passport. */
export async function issueSignedPassport(
  request: AssessRequest,
  packBytes: Uint8Array,
): Promise<IssuedSignedPassport> {
  if (!CUSTODY_ENABLED) throw new Error("Signed passports are disabled until Rust and frontend custody checks pass.");
  const seed = await getOrCreateIdentity();
  try {
    const issuedDay = Math.floor(Date.now() / MILLISECONDS_PER_DAY);
    const signerPublicKey = await publicKeyFromWasm(seed);
    const text = await issuePassportWithWasm(request, packBytes, seed, issuedDay);
    return { text, signerPublicKey, issuedDay };
  } finally {
    seed.fill(0);
  }
}
