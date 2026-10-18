import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { matchesFrozenHash, sha256 } from "./integrity.ts";

Deno.test("Une copie figée identique conserve son empreinte", async () => {
  const bytes = new TextEncoder().encode("PDF facture émise");
  assertEquals(await matchesFrozenHash(bytes, await sha256(bytes)), true);
});

Deno.test("Un PDF modifié est refusé même si le document existe", async () => {
  const original = new TextEncoder().encode("PDF facture émise");
  const changed = new TextEncoder().encode("PDF montant modifié");
  assertEquals(await matchesFrozenHash(changed, await sha256(original)), false);
});

Deno.test("Une ancienne copie sans empreinte peut être scellée", async () => {
  assertEquals(await matchesFrozenHash(new TextEncoder().encode("PDF historique"), null), true);
});