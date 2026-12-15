/** Type declarations for the wasm-pack generated Rust decision-engine bridge. */
declare function init(input?: RequestInfo | URL | WebAssembly.Module): Promise<unknown>;
export default init;
export function assess_json(input_json: string): string;
