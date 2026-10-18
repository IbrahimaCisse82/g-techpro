export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

/** An unsealed legacy file may be sealed; a sealed file must match exactly. */
export async function matchesFrozenHash(bytes: Uint8Array, expected: string | null): Promise<boolean> {
  return expected === null || await sha256(bytes) === expected;
}