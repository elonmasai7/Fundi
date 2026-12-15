/** Handle explicit reset of the installation's pseudonymous signing identity. */

import { useCallback, useState } from "react";

import { resetIdentity } from "./identity";

type Translate = (key: string) => string;

interface IdentityResetState {
  message: string | null;
  reset: () => Promise<void>;
}

/** Confirm the user's choice and report IndexedDB reset success or failure. */
export function useIdentityReset(translate: Translate): IdentityResetState {
  const [message, setMessage] = useState<string | null>(null);
  const reset = useCallback(async () => {
    if (!window.confirm(translate("identityResetConfirm"))) return;
    setMessage(null);
    try {
      await resetIdentity();
      setMessage(translate("resetIdentityDone"));
    } catch {
      setMessage(translate("resetIdentityFailed"));
    }
  }, [translate]);
  return { message, reset };
}
