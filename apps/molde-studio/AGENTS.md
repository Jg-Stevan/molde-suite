# AGENTS.md — apps/molde-studio

> Visión de producto y **criterio de verificación autónoma** (un documento con
> todos los datos definidos y legibles NUNCA se rechaza) en el `AGENTS.md` de la
> raíz. Studio es donde ese criterio se *demostra*: su trabajo es garantizar que
> un molde válido no se rechaza antes de que Tamiz lo aplique en campo.

## Papel de la app

Molde Studio **autorea y calibra moldes**. Produce el `.molde.json` con sobre +
checksum SHA-256 que Tamiz verifica y ejecuta. Es el laboratorio de estrés: si
aquí un documento completo y legible sale rechazado, el bug es del molde o del
motor, y se corrige antes de publicar.

## Capas (qué vive dónde)

| Capa | Ruta | Contenido |
|---|---|---|
| UI de pestañas | `src/components/studio/` | `MoldesTab` (biblioteca), `EditorTab` (autoría), `VerificacionTab` (corridas contra documentos reales), `LayoutAssistant`, `ResumenCorridaPanel` |
| Estado | `src/lib/studio-store.ts` | Zustand: `Pestana = 'moldes' \| 'editor' \| 'verificacion'` — **3 pestañas**, no 4 |
| Dominio local | `src/lib/molde/` | Auditoría de moldes (`auditoria.ts`), autoría de referencias (`autoría.ts` — el nombre del archivo LLEVA tilde: un import `autoria.ts` rompe la compilación) y los shims de re-export del paquete (`imageproc`, `tabla-detect`, `universal-engine`, `universal-types`) |
| OCR | `src/lib/ocr/` | Cliente OCR de la app (capa host) |
| Persistencia | `prisma/schema.prisma` + `src/app/api/` | **SQLite LOCAL** (Prisma) y rutas `/api/*` servidas en la misma máquina. No es un servicio remoto |

## Cómo se consume scanner-core

Igual que Tamiz: **solo por subpath** del exports map
(`@molde-suite/scanner-core/molde/universal-engine`, `./contract/sobre`, etc.).
`eslint.config.mjs` bloquea `src/**`.

**Los re-exports cortos de `src/lib/molde/` NO están duplicados.** Archivos de
4-22 líneas como `imageproc.ts` o `universal-types.ts` son shims que conservan la
ruta histórica `@/lib/molde/...` mientras el código fuente vivo migraba al paquete.
Son intención, no deuda: no los borres ni los fusiones.

## EditorTab: léelo antes de tocarlo

`src/components/studio/EditorTab.tsx` eran ~4.000 líneas; medido el 2026-11-30 son **2.306**
tras dividirse en hojas y hooks, y ya no es el archivo más grande del repo (ese es
`packages/scanner-core/molde/universal-engine.ts`, 3.541). Sigue un solo componente grande,
y NO se parte más: su JSX cierra sobre ~30 variables de estado, extraerlo renombra el
problema en forma de props. Dos reglas para no romperlo:

1. **Tras cualquier `await`, el estado se lee con `useStudio.getState().molde`,
   nunca con el closure `molde`.** El closure es un snapshot de cuando entró el
   handler; escribir `setMoldeActual({ ...molde, X })` después de esperar borra lo
   que el usuario tocó mientras tanto. Está documentado en el propio archivo
   (`onGuardarLayout`, `onQuitarLayout`, `onCamposNuevos`) y ya causó un bug real
   en `subirImagen` (arreglado 2026-11-29).
2. `URL.createObjectURL` necesita su `revokeObjectURL` **después** de que el
   navegador consuma la URL, no justo tras `a.click()`.

## Formato del valor en campos de texto (regla del dueño, 2026-12-08)

Un campo de texto con `extraccion` relacional (`resto_linea`, `linea_ancla`,
`siguiente_linea`) lee la línea del rótulo completa, así que cualquier relleno
posterior al dato entra al valor (caso medido en campo: «Fecha de pago» leyó
`<valor>, y`). Al crear o calibrar el campo, declarar SU formato:

1. `patron` — regex del formato esperado; el motor la evalúa anclada.
2. `limpiar_valor` — si el dato es una pieza de la línea, regex con **grupo de
   captura** (p. ej. `(\d{1,2}/\d{1,2}/\d{4})`). El motor se queda con el grupo
   1 antes de validar contra `patron` y deja bandera `valor_limpiado`.

Ambos viven en Propiedades → «Umbral & Reglas CV» («Regex de validación» y
«Recorte del valor»). Antes de exportar: «Probar Plantilla» debe cerrar ok y el
valor mostrado tiene que ser EXCLUSIVAMENTE el dato — sin conectores ni
puntuación arrastrada de la línea. `gate-lectura.ts` ya trata la ausencia de
ambos como aviso `sin_contrato`; no lo degrades a silencio.

## Verificación (comandos exactos)

```bash
bun run typecheck   # tsc --noEmit
bun run lint        # eslint .
bun test            # 34 tests (guardas de umbral y clustering) — NO hay script "test" en package.json
cd packages/scanner-core && bun test   # si tocaste el contrato o el motor
```

El gate de CI (`.github/workflows/quality.yml`) corre typecheck y lint de esta
app, pero **no** `bun test` de Studio: si añades guardas, corríelas a mano.

## Restricciones duras (aplican las de la raíz)

- No subir documentos ni moldes a servidores: la BD es SQLite local.
- `bun run db:generate` ANTES de `next build` en un checkout fresco — sin el
  cliente Prisma generado el build falla al recolectar `/api/*`.
- Cambiar el esquema del molde exige actualizar `docs/MOLDE-UNIVERSAL.md`,
  `docs/FORMATO-MOLDE.md` (este app), las guardas del contrato y los fixtures
  golden (invariante 2 de la raíz).
- **Rojo con prueba (ronda #34, regla del dueño)**: una firma cuyo veredicto es
  `ausente` muestra SU RECORTE B/W y las cifras de `ratio_rect` / `negro_rect`
  (`recorteVisible` + `filasMedicionBruta` en `verificacion-veredictos.ts`). El color es
  el veredicto y la imagen es la prueba; NO se borra el recorte por estar en rojo, y
  tampoco se pinta la caja de un campo `fuente:'referencia'` — el filtro de tarjetas sigue
  exigiendo `ubicacionVerificada`.
