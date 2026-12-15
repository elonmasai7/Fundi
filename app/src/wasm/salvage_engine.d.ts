/** Type declarations for wasm-pack generated decision and custody functions. */
declare function init(input?: RequestInfo | URL | WebAssembly.Module): Promise<unknown>;
export default init;
export function assess_json(input_json: string): string;
export function public_key_from_seed(seed: Uint8Array): Uint8Array;
export function issue_passport(
  request_json: unknown,
  pack_bytes: Uint8Array,
  seed: Uint8Array,
  issued_day: number,
): string;
export function verify_passport(
  text: string,
  pack_bytes: Uint8Array | undefined,
  engine_version: string,
): unknown;
