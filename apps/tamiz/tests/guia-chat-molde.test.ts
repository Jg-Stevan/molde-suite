/**
 * La GUÍA para chats de IA se sirve desde `public/guia/` (botón de descarga en
 * RESUMEN) y existe una copia de lectura en `docs/`. Este test evita que las
 * dos versiones diverjan en silencio: el usuario descarga la servida y el
 * equipo revisa la del repo.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SERVIDA = join(import.meta.dir, "..", "public", "guia", "molde-universal-chat.md");
const DOC = join(import.meta.dir, "..", "..", "..", "docs", "PROMPT-MOLDE-CHAT.md");

describe("guía del molde universal para chats", () => {
  test("la copia de docs existe y es idéntica a la servida en la app", () => {
    expect(existsSync(SERVIDA)).toBe(true);
    expect(existsSync(DOC)).toBe(true);
    expect(readFileSync(DOC, "utf8")).toBe(readFileSync(SERVIDA, "utf8"));
  });

  test("conserva el flujo de 2 fotos y la confirmación de obligatorios", () => {
    const guia = readFileSync(SERVIDA, "utf8");
    for (const marca of ["DOS fotos", "FASE A", "FASE B", "obligatorios", ".molde.json"]) {
      expect(guia).toContain(marca);
    }
    // La marca de procedencia es lo que impide que el catálogo pise el molde.
    expect(guia).toContain('"origen": "operador"');
  });
});