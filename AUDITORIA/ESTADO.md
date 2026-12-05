# Estado de la auditoría — Molde Suite

| Fase | Estado | Fecha | Agente/sesión | Entregable | Hallazgos (n) | Notas de handoff |
|---|---|---|---|---|---|---|
| F0 | COMPLETA | 2026-12-05 | sesión-principal | 00-BASELINE.md | 0 | Línea base 100 % verde: 388+20+525 tests pass (0 fail), typecheck/lint limpios en ambas apps, cordura 343/22 y 47/4 idéntica al Anexo A, privacidad V6 exit 0 (653 archivos, 0 infracciones). next@16.4.6, prisma@6.19.3, onnxruntime-web@1.31.1, tesseract.js@7.0.0. Handoff: pdfjs-dist doble versión en bun.lock (→F5/F7); logs crudos en AUDITORIA/repros/f0-*.log. |
| F1 | EN_CURSO | 2026-12-05 | sesión-principal | 01-DOC-VS-REALIDAD.md | — | Leyendo docs de contrato de raíz y docs/INDICE.md. |
| F2 | PENDIENTE | — | — | — | — | — |
| F3 | PENDIENTE | — | — | — | — | — |
| F4 | PENDIENTE | — | — | — | — | — |
| F5 | PENDIENTE | — | — | — | — | — |
| F6 | PENDIENTE | — | — | — | — | — |
| F7 | PENDIENTE | — | — | — | — | — |
| F8 | PENDIENTE | — | — | — | — | — |

# Pendientes abiertos (trabajo declarado a medias)
- (ninguno todavía)

# Decisiones y discrepancias del plan
- Persistencia: la copia de trabajo vive en `/home/z/my-project/molde-suite`; cada fase se commitea en la rama `auditoria` y el estado vive en este archivo. Si el sandbox se recicla, retomar leyendo este archivo y el checklist de la fase en el plan (`upload/plan-auditoria-molde-suite.md`).
- Desviación operativa documentada: F2–F5 se ejecutan en paralelo con agentes distintos (permitido por §0 del plan), pero las actualizaciones de `ESTADO.md` y los commits los centraliza la sesión principal para evitar condiciones de carrera sobre este archivo.
- Verificación previa del plan (Anexo A) era de un `git clone` de 2026-12-05; esta auditoría re-clona el mismo día en HEAD `a1d8c32` y re-mide todo (R11).
