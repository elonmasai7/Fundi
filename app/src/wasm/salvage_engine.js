/* Build placeholder; make wasm replaces this file with wasm-bindgen output. */
export default async function init() {
  throw new Error("Rust WASM engine is not built. Run `make wasm` before using Fundi.");
}
export function assess_json() {
  throw new Error("Rust WASM engine is not built. Run `make wasm` before using Fundi.");
}
export function public_key_from_seed() {
  throw new Error("Rust WASM custody engine is not built. Run `make wasm` before signing.");
}
export function issue_passport() {
  throw new Error("Rust WASM custody engine is not built. Run `make wasm` before signing.");
}
export function verify_passport() {
  throw new Error("Rust WASM custody engine is not built. Run `make wasm` before verifying.");
}
