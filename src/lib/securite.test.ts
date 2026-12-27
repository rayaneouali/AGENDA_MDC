import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/** Contrôles statiques : la clé secrète Supabase ne peut pas atteindre le navigateur. */

const RACINE = join(__dirname, "..");

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx|js|mjs)$/.test(nom) && !nom.endsWith(".test.ts") ? [chemin] : [];
  });
}

const sources = fichiers(RACINE).map((chemin) => ({ chemin: relative(RACINE, chemin), code: readFileSync(chemin, "utf8") }));

describe("clé secrète Supabase", () => {
  it("n'est lue que dans src/lib/supabase/admin.ts", () => {
    const lecteurs = sources.filter((f) => f.code.includes("SUPABASE_SECRET_KEY")).map((f) => f.chemin);
    expect(lecteurs).toEqual([join("lib", "supabase", "admin.ts")]);
  });

  it("la clé privée des notifications (VAPID) n'est jamais lue par l'application", () => {
    expect(sources.filter((f) => f.code.includes("VAPID_PRIVATE_KEY")).map((f) => f.chemin)).toEqual([]);
  });

  it("n'est jamais exposée sous un nom NEXT_PUBLIC_", () => {
    expect(sources.filter((f) => /NEXT_PUBLIC_[A-Z_]*(SECRET|SERVICE)/.test(f.code)).map((f) => f.chemin)).toEqual([]);
  });

  it("le client « super-pouvoirs » et le garde sont marqués server-only", () => {
    for (const chemin of [["lib", "supabase", "admin.ts"], ["lib", "admin", "garde.ts"], ["lib", "admin", "equipe.ts"]]) {
      expect(readFileSync(join(RACINE, ...chemin), "utf8")).toMatch(/^import "server-only";/);
    }
  });

  it("la porte de l'assistant n'utilise ni le client « super-pouvoirs », ni les cookies d'une personne", () => {
    const porte = sources.filter((f) => f.chemin.includes(join("api", "assistant")) || f.chemin.startsWith(join("lib", "assistant")));
    expect(porte.length).toBeGreaterThan(3);
    for (const f of porte) expect(f.code).not.toMatch(/supabaseAdmin|supabaseServeur|next\/headers|lib\/admin/);
  });

  it("aucun composant navigateur n'importe le client « super-pouvoirs »", () => {
    const fautifs = sources
      .filter((f) => /^["']use client["']/.test(f.code.trimStart()))
      .filter((f) => /@\/lib\/supabase\/admin|@\/lib\/admin\/(garde|equipe)["']/.test(f.code.replace(/import type[^;]+;/g, "")))
      .map((f) => f.chemin);
    expect(fautifs).toEqual([]);
  });
});
