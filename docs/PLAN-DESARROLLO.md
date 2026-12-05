# PLAN DE DESARROLLO — molde-suite (de la conversación de mejora)

**Origen:** análisis de la conversación DeepSeek (sesión 2026-11-21) sobre la auditoría técnica de `Jg-Stevan/molde-suite`.
**Estado de este documento:** FASES 1-2 IMPLEMENTADAS y verificadas E2E (ver `docs/historial/2026-11-21-envio-auditoria-y-6-fases.md`, fuera del índice: `git show 8ef337a:…`). RONDA POST-VERIFICACIÓN aplicada (D1, F4-1, O1-O3 — ver docs/historial/2026-11-21-correcciones-post-verificacion.md). FASE 8 IMPLEMENTADA (clustering para el umbral — ver su sección). **FASES 3, 4, 5, 6 y 9 IMPLEMENTADAS en v3.3.0 (2026-11-25, esta entrega — motor + editor + validadores + 37 pruebas unitarias; ver docs/CAMBIOS.md). FASE 7 resuelta por DECISIÓN (ADR-0002: sin ORB/SIFT sin corpus/dependencia; deskew+homografía+anclas difusas quedan como camino oficial).**
**Regla de subida:** ningún cambio se sube al repo sin autorización explícita del dueño.

---

## Fase 1 — P0/P1 de la tabla de priorización (IMPLEMENTADO ✅)

La conversación priorizó 8 ítems de corrección inmediata. Todos implementados:

| # | Problema | Variante | Estado | Evidencia |
|---|---|---|---|---|
| 1 | **N1** no-op silencioso de "Probar Plantilla" | Toast cuando no hay re-ejecutable | ✅ | E2E: toast "No hay ninguna corrida con archivo fuente guardado" + navegación |
| 2 | **F2** ruta `/api/upload` ausente | 2.1 Route Handler (formData → disco) | ✅ | E2E: POST→201+URL, GET→200 bytes idénticos, 400/415/404 según contrato |
| 3 | **F1** colisión de anclas | 1.1 dedupe de rects (IoU > 0.8 → `ancla_colision`) | ✅ | Motor: `marcarColisiones()` por página; unitario del mecanismo en RESUMEN |
| 4 | **N4** re-ejecución incondicional | comparar `updatedAt` antes de disparar | ✅ | E2E: toast "La corrida ya está al día" + corrida sin re-correr |
| 5 | **N3** bandera consumida al abortar | consumir SOLO cuando el disparo ocurre | ✅ | `reejecutarCorrida(corrida, { consumirBandera })`; guardas no consumen |
| 6 | **F1** causa raíz | 1.2/1.3 Levenshtein ponderado con dígitos | ✅ | Unitario: caso auditoría 0.765→0.651 (< 0.72 RECHAZADO); vivo: J4→referencia |
| 7 | **N2** `erroresMolde` en guardado implícito | unificar rutas de guardado | ✅ | `guardarMoldeActual` valida antes del PUT; "Probar" aborta si falla |
| 8 | **F3/F4** telemetría y calibración | 3.1 propagación render_ms / 4.1 separación de clases | ✅ | E2E: `render_ms: 24/7` en corridas reales; `sugerirUmbral` exige `maxSinTinta < 0.5·minConTinta` |

Extra incluido (F5 cosmético de la auditoría): placeholder de regex `\d{3}` con escape correcto.

## Fase 2 — Sistema de conocimiento para agentes (IMPLEMENTADO ✅)

Estructura §10 de la conversación, en la raíz del repo:

```
AGENTS.md          # ~8 líneas: reglas de entrada para cualquier agente
MOLDE-SPEC.md      # [RETIRADO 2026-11-29] → docs/MOLDE-UNIVERSAL.md §5-§6
TEMPLATES.md       # [RETIRADO 2026-11-29] → sin índice hasta que un molde se verifique en Tamiz
lessons/
  INDEX.md         # patrones de fallo recurrentes (P1-P4)
  TEMPLATE.md      # ficha de lección (frontmatter + causa raíz + evidencia)
  acta_e14/        # 2 lecciones reales de la auditoría (Cairo FP J4, Frankfurt colisión)
```

## Fase 3 — Opción 1.1 de la conversación: múltiples anclas con voto (IMPLEMENTADO ✅ v3.3.0)

`Ancla[]` con prioridad por campo; el motor resuelve por consenso (2 anclas coinciden → acepta; discrepan → `requiere_revision`). Requiere: extensión de tipo `ancla` → `anclas[]` (backward-compatible), editor multi-ancla, motor con votación.

## Fase 4 — Grupos de campos con restricciones espaciales (IMPLEMENTADO ✅ v3.3.0)

Modelo §7 de la conversación:
```ts
Grupo { id, tipo: 'fila'|'columna'|'repetidor'|'seccion', miembros: string[],
        restricciones: { alineacion?, orden?, espaciado?: 'uniforme'|'libre' } }
```
Hace imposible por construcción que J1 y J3 resuelvan el mismo rect (columna vertical uniforme). Requiere: `Molde.grupos` opcional, resolución en dos pasadas (bandas primero — TWIX), editor de grupos. ~1 semana según la conversación.

## Fase 5 — UX-1: auto-propuesta de anclas al dibujar (IMPLEMENTADO ✅ v3.3.0)

El editor propone las 3 mejores candidatas de ancla con score; si dos difieren en un dígito, lo marca en rojo y pide desambiguador. El molde no puede nacer ambiguo. Los `desambiguadores` (ya soportados por el motor en esta entrega) se configuran aquí. 3-4 días.

## Fase 6 — "Cartero en cascada": identificación de documentos (IMPLEMENTADO ✅ v3.3.0 — capas frases+esqueleto en el motor, QR capa 0 ya existente en Tamiz; enrutado de cascada completo queda a la integración de cada app)

§8 de la conversación. Huella por plantilla (3-5 señales: frases clave siempre presentes, nº páginas, imagen de encabezado) + cascada de identificación barata antes del análisis completo:
1. ¿Código QR/barras? (0.1 s) → 2. ¿frases clave del encabezado? (1 s, OCR de franja) → 3. ¿imagen del encabezado? (0.5 s) → 4. ¿esqueleto (nº páginas, forma)? → 5. duda → preguntar al usuario con miniaturas.
Costo típico 1-2 s vs 10-40 s de análisis completo. Editor: proponer la huella automáticamente.

## Fase 7 — Alineación previa ORB/SIFT (CERRADO POR DECISIÓN — ADR-0002)

Opción 3.2 de la conversación: alinear la foto entrante contra la referencia antes de resolver zonas (fotos de cámara en ángulo). ORB en celular; SIFT en masivo. Complemento cuando el OCR falla por borrosidad: template matching del encabezado (3.1).

## Fase 8 — Umbral adaptativo por clustering (IMPLEMENTADO ✅ — 2026-11-21)

Opción 4.1 completa: acumular ratios de TODAS las corridas y calibrar con
clustering 1D en vez del corte fijo 0.002. La validación de separación (F4)
ya quedó sembrada en `sugerirUmbral`; esta fase es su solución de fondo.

**Implementación:**

- **Motor:** `sugerirUmbralClustering(corridas, campoId)` en
  `universal-engine.ts`. Dos candidatos de corte — k-means k=2 determinista
  en log10 (el que prescribe el PLAN) y brecha máxima log — pasan por LAS
  MISMAS guardas (`TECHO_RUIDO = 0.02` exportado, separación 0.5×, sugerido
  > ruido máximo): el defecto conocido de cada candidato lo atrapa una
  guarda distinta y el rechazo total es el camino seguro.
- **Compatibilidad:** con < 3 corridas (`MIN_CORRIDAS_CLUSTERING`) el
  comportamiento es EXACTAMENTE el anterior (primera corrida que sugiere
  gana; guardas F4/F4-1 intactas) — regresión probada unitariamente.
- **Matiz residual de F4-1 RESUELTO:** `[0.002, 0.0139, 0.079]` con 3
  corridas → corte entre distribuciones (0.0553), flash por debajo del
  umbral; y el caso de la auditoría `[0.0139, 0.079, 0.138]` que F4-1
  bloqueaba ahora calibra con evidencia de 3 corridas (0.0539).
- **Límite documentado:** campos con TODAS las mediciones por debajo del
  techo (2%) no calibran por clustering (`sin_tinta`) — quedan para el
  camino de pocas corridas o umbral manual; `TECHO_RUIDO` es recalibrable
  con corpus propio.
- **UI:** el botón «Sugerir umbral» reúne TODAS las corridas del molde y el
  toast indica el método usado (clustering con N corridas / corte fijo con
  las que hay, avisando cuántas faltan).
- **Pruebas:** `tests/fase8-clustering.test.ts` — 17 casos (caso residual,
  auditoría, ratio 0, ruido sobre el corte fijo, entrelazadas, guardas del
  techo, determinismo, regresiones de compatibilidad).
- **Lección:** `lessons/acta_e14/2026-11-21-fase8-clustering-umbral.md`.

**knip (pendiente 6.4 — CERRADO como bloqueo de toolchain):** tres corridas
(heap 4/6 GB, `--production`, sin lockfile) reproducen el mismo crash de
`oxc-parser` (`new ArrayBuffer` en raw-transfer) con Node 24: NO es memoria
del heap sino una asignación del parser. Pendiente upstream de knip/oxc o
cambio de herramienta; se retira del backlog de este repo.

## Ronda post-verificación (APLICADA — 2026-11-21)

Correcciones sobre el informe de verificación del zip de mejoras (detalles y evidencia en `docs/historial/2026-11-21-correcciones-post-verificacion.md`, fuera del índice: `git show 8ef337a:…`):

| Ítem | Severidad | Estado |
|---|---|---|
| D1 re-ejecución multi-página (todas las páginas en `fuenteUrls`) | P0 | ✅ |
| F4-1 guarda `sin_celdas_vacias` + UI con motivo real | Media | ✅ |
| O1 `/uploads/` anclado en `.gitignore` | Menor | ✅ |
| O2 desambiguadores en `firma_jurado_*` del molde E-14 | Opcional | ✅ |
| O3 `next-env.d.ts` fuera del árbol | Inofensivo | ✅ |
| E2E contra los 3 PDFs de la auditoría | Pendiente externa | ⏳ sin PDFs disponibles |

## Fase 9 — Extras del modelo (§7 completo) (IMPLEMENTADO ✅ v3.3.0 — herencia, schemaVersion, repetidor y fixtures; UX-3 multi-referencia queda como propuesta en ADR-0002)

`schemaVersion` + herencia por tipo (`herencia: { [tipo]: { umbral, patron } }`), `grupos.tipo='repetidor'` para tablas/facturas, fixtures embebidos ("Probar Plantilla" con verdad de terreno), UX-3 alineación multi-referencia.

---

## Criterios de aceptación (conservados en `lessons/acta_e14/2026-11-29-receta-heredada-desde-templates.md`)

- [ ] Ningún campo resuelve el mismo rect que otro (colisión = 0)
- [ ] Cada campo obligatorio tiene ancla + respaldo, o ancla + desambiguadores
- [ ] Probado contra ≥3 ejemplos, incluido 1 difícil
- [ ] `requiere_revision` explicable (no >20% sin causa)
- [ ] Sin falsos positivos en campos críticos
- [ ] Umbral con separación clara de clases

## Criterios verificables — cierre 2 agentes (Agente B, 2026-11-26)

Marcados como verificables (estado medido + evidencia — plan
`PLAN-CIERRE-2-AGENTES-2026-11-26.md` §6-B/§7; reporte completo en
`historial/2026-11-27-reporte-agente-b.md`):

- [x] **REGLA DE ORO §4** — documento legible con obligatorios completos SE GUARDA SOLO. MEDIDO: SIM óptima → OPTIMA 8.9 → «ENVIADO AUTOMÁTICAMENTE» sin toque (PC y móvil; capturas 02/11).
- [x] **§4 excepciones** — legible con UN obligatorio faltante NO se guarda solo (RECHAZADA · «FALTA SALDO PENDIENTE», captura 04); EN_REVISION_HUMANA fuera de todo archivado automático (test 3 del plan); `relacion_ambigua`/sin tinta/flag apagado (tests `auto-guardado.test.ts`).
- [x] **§5 verificación/actualización** — cada campo muestra valor + conf + estado; el operador corrige desde el panel; el veredicto recalcula; persiste EDITADO en IndexedDB; UNA fila de historial (capturas 05-07, 12-13; tests `edicion-campos.test.ts`).
- [x] **§5↔§4** — la corrección que completa los obligatorios dispara auto-guardado INMEDIATO (8.0 RECHAZADA → 10.0 OPTIMA → ENVIADA, captura 05).
- [x] **F5 PWA** — manifest/standalone + SW offline-first + COOP/COEP (aislamiento top-level verificado) + cuota visible + plus-L opcional con checksum; modo avión tras primera carga → escaneo OK **en build estático** (capturas 19-21); fotos de documentos jamás cacheadas (diseño del SW).
- [x] **F6 import** — archivo con validación + vista previa + activación (captura 03); QR lector listo (JSON crudo/MOLDE1:/LAN); límite documentado: Studio aún no genera QR.
- [x] **Multipágina §7.6** — lote 2/2 válido → UNA fila de envío (capturas 16-18); decisión del lote por la MISMA regla §4.
- [ ] **Fase A56 (dispositivo real)** — mutex OCR en el teléfono, reproducción del lote, piso ≤10 s, demo de auto-envío en campo: PENDIENTE (fuera de alcance del Agente B; sin celular real en esta entrega).

## Reglas de gobierno

- Cada cambio se registra como lección en `lessons/` tras probar.
- 3 lecciones con el mismo patrón → restricción dura en `AGENTS.md` (antes era
  en `MOLDE-SPEC.md`, retirado).
- Subida al repo: SOLO con autorización del dueño (este .zip es para análisis).
