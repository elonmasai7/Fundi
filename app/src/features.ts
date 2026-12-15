/** Compile-time switches keep features disabled until their complete verification gates pass. */

export const CUSTODY_ENABLED = import.meta.env.VITE_FUNDI_CUSTODY_ENABLED === "true";
