# Estado de la auditoría — Molde Suite

| Fase | Estado | Fecha | Agente/sesión | Entregable | Hallazgos (n) | Notas de handoff |
|---|---|---|---|---|---|---|
| F0 | COMPLETA | 2026-12-05 | sesión-principal | 00-BASELINE.md | 0 | Línea base 100 % verde: 388+20+525 tests pass (0 fail), typecheck/lint limpios en ambas apps, cordura 343/22 y 47/4 idéntica al Anexo A, privacidad V6 exit 0 (653 archivos, 0 infracciones). next@16.4.6, prisma@6.19.3, onnxruntime-web@1.31.1, tesseract.js@7.0.0. Handoff: pdfjs-dist doble versión en bun.lock (→F5/F7); logs crudos en AUDITORIA/repros/f0-*.log. |
| F1 | COMPLETA | 2026-12-05 | sesión-principal | 01-DOC-VS-REALIDAD.md | 10 | Matriz C1–C9 con evidencia. Hallazgos clave: docs citan 3 versiones del motor (código=3.6.0, F1-002); CI no corre tests de las apps (F1-003, 365 tests fuera del gate); OpenCV dual 4.5.5/4.12.0 (F1-010→F6). Handoff detallado al final de 01-DOC-VS-REALIDAD.md. Plantilla §5 validada con F1-001/003/009. |
| F2 | EN_CURSO | 2026-12-05 | agente-F2 (subagente) | 02-SCANNER-CORE.md | — | Scanner-core: contrato+sobre/checksum, motor universal v3.6.0, homografía/imageproc, 6 estados, repros. |
| F3 | EN_CURSO | 2026-12-05 | agente-F3 (subagente) | 03-DLA-LAYOUT.md | — | layout-core + dla-onnx + integración Tamiz (plusl.ts, flags.ts), modelo ausente, kill-switch. |
| F4 | EN_CURSO | 2026-12-05 | agente-F4 (subagente) | 04-TAMIZ.md | — | Tamiz: inventario de red 100%, sw.js, idb/store, pipeline, umbrales, 6 estados en UI. |
| F5 | EN_CURSO | 2026-12-05 | agente-F5 (subagente) | 05-STUDIO.md | — | Studio: schema.prisma, 6 rutas API, upload traversal, modelo de amenaza local, OCR. |
| F6 | PENDIENTE | — | — | — | — | — |
| F7 | PENDIENTE | — | — | — | — | — |
| F8 | PENDIENTE | — | — | — | — | — |

# Pendientes abiertos (trabajo declarado a medias)
- (ninguno todavía)

# Decisiones y discrepancias del plan
- Persistencia: la copia de trabajo vive en `/home/z/my-project/molde-suite`; cada fase se commitea en la rama `auditoria` y el estado vive en este archivo. Si el sandbox se recicla, retomar leyendo este archivo y el checklist de la fase en el plan (`upload/plan-auditoria-molde-suite.md`).
- Desviación operativa documentada: F2–F5 se ejecutan en paralelo con agentes distintos (permitido por §0 del plan), pero las actualizaciones de `ESTADO.md` y los commits los centraliza la sesión principal para evitar condiciones de carrera sobre este archivo.
- Verificación previa del plan (Anexo A) era de un `git clone` de 2026-12-05; esta auditoría re-clona el mismo día en HEAD `a1d8c32` y re-mide todo (R11).
