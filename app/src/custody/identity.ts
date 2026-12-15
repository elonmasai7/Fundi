/** Persist one pseudonymous Ed25519 seed per browser installation in IndexedDB. */

const DATABASE_NAME = "fundi-identity-v1";
const DATABASE_VERSION = 1;
const STORE_NAME = "installation-identity";
const SEED_KEY = "ed25519-seed";
const SEED_BYTES = 32;

/** Load the current installation seed, creating it only inside a successful IndexedDB transaction. */
export async function getOrCreateIdentity(): Promise<Uint8Array> {
  const database = await openIdentityDatabase();
  try {
    return await readOrCreateSeed(database);
  } finally {
    database.close();
  }
}

/** Delete the current pseudonymous identity and persist a newly generated seed atomically. */
export async function resetIdentity(): Promise<void> {
  const seed = createSeed();
  let database: IDBDatabase | null = null;
  try {
    database = await openIdentityDatabase();
    await replaceSeed(database, seed);
  } finally {
    seed.fill(0);
    database?.close();
  }
}

function openIdentityDatabase(): Promise<IDBDatabase> {
  if (!("indexedDB" in globalThis)) {
    return Promise.reject(new Error("Secure identity storage is unavailable in this browser."));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Could not open secure identity storage."));
    request.onblocked = () => reject(new Error("Identity storage is blocked by another browser tab."));
  });
}

function readOrCreateSeed(database: IDBDatabase): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(SEED_KEY);
    let seed: Uint8Array | null = null;
    let failure: Error | null = null;
    request.onsuccess = () => {
      const stored = request.result as ArrayBuffer | undefined;
      if (stored !== undefined) {
        if (!(stored instanceof ArrayBuffer) || stored.byteLength !== SEED_BYTES) {
          failure = new Error("Stored signing identity is invalid. Reset the identity before issuing.");
          transaction.abort();
          return;
        }
        seed = new Uint8Array(stored.slice(0));
        return;
      }
      try {
        seed = createSeed();
        store.put(seed.slice().buffer, SEED_KEY);
      } catch (error) {
        failure = asError(error, "Could not create a secure signing identity.");
        transaction.abort();
      }
    };
    request.onerror = () => {
      failure = new Error("Could not read secure identity storage.");
      transaction.abort();
    };
    transaction.oncomplete = () => {
      if (seed) resolve(seed);
      else reject(failure ?? new Error("Identity storage completed without a seed."));
    };
    transaction.onerror = () => {
      seed?.fill(0);
      reject(failure ?? new Error("Identity storage transaction failed."));
    };
    transaction.onabort = () => {
      seed?.fill(0);
      reject(failure ?? new Error("Identity storage transaction was aborted."));
    };
  });
}

function replaceSeed(database: IDBDatabase, seed: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    store.delete(SEED_KEY);
    store.put(seed.slice().buffer, SEED_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error("Could not replace the signing identity."));
    transaction.onabort = () => reject(new Error("Signing identity reset was aborted."));
  });
}

function createSeed(): Uint8Array {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure random number generation is unavailable. Passport signing is disabled.");
  }
  return globalThis.crypto.getRandomValues(new Uint8Array(SEED_BYTES));
}

function asError(value: unknown, fallback: string): Error {
  return value instanceof Error ? value : new Error(fallback);
}
