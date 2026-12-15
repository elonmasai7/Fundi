/** Hold the fail-closed verification state for the signed-passport page. */

import { useCallback, useState } from "react";

import { CustodyVerificationError, verifySignedPassport, type VerifiedPassport } from "./verify";

interface VerificationState {
  result: VerifiedPassport | null;
  errorCode: string | null;
  busy: boolean;
  verifyText: (text: string) => Promise<void>;
}

/** Verify exact user-provided text and retain only explicit Rust success outcomes. */
export function useVerification(): VerificationState {
  const [result, setResult] = useState<VerifiedPassport | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const verifyText = useCallback(async (text: string): Promise<void> => {
    setBusy(true);
    setResult(null);
    setErrorCode(null);
    try {
      setResult(await verifySignedPassport(text));
    } catch (error) {
      setErrorCode(errorCodeFor(error));
    } finally {
      setBusy(false);
    }
  }, []);
  return { result, errorCode, busy, verifyText };
}

function errorCodeFor(error: unknown): string {
  return error instanceof CustodyVerificationError ? error.code : "MalformedEnvelope";
}
