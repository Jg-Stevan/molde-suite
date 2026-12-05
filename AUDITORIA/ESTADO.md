# Estado de la auditoría — Molde Suite

| Fase | Estado | Fecha | Agente/sesión | Entregable | Hallazgos (n) | Notas de handoff |
|---|---|---|---|---|---|---|
| F0 | COMPLETA | 2026-12-05 | sesión-principal | 00-BASELINE.md | 0 | Línea base 100 % verde: 388+20+525 tests pass (0 fail), typecheck/lint limpios en ambas apps, cordura 343/22 y 47/4 idéntica al Anexo A, privacidad V6 exit 0 (653 archivos, 0 infracciones). next@16.4.6, prisma@6.19.3, onnxruntime-web@1.31.1, tesseract.js@7.0.0. Handoff: pdfjs-dist doble versión en bun.lock (→F5/F7); logs crudos en AUDITORIA/repros/f0-*.log. |
| F1 | COMPLETA | 2026-12-05 | sesión-principal | 01-DOC-VS-REALIDAD.md | 10 | Matriz C1–C9 con evidencia. Hallazgos clave: docs citan 3 versiones del motor (código=3.6.0, F1-002); CI no corre tests de las apps (F1-003, 365 tests fuera del gate); OpenCV dual 4.5.5/4.12.0 (F1-010→F6). Handoff detallado al final de 01-DOC-VS-REALIDAD.md. Plantilla §5 validada con F1-001/003/009. |
| F2 | COMPLETA | 2026-12-05 | agente-F2 (subagente) | 02-SCANNER-CORE.md | 11 | 0C/0A/4M/6B/1I. Repros f2-* ejecutados (contrato guarda, statusDeScore, homografía degenerada, dictamen conf null). 31/68 módulos sin test (F2-011). `bun test` paquete: 388/0/27. Handoff: checksum=integridad sin firma (F6); F2-005 propagación throw hasta UI (F4/F6). |
| F3 | COMPLETA | 2026-12-05 | agente-F3 (subagente) | 03-DLA-LAYOUT.md | 16 | 0C/1A/8M/7B. F3-002 (Alto): contrato de decodificación autocontradictorio (clasePorNombre vs índice). Kill-switch OFF verificado; sin modelo = degradación elegante; plusl.ts SÍ verifica sha256; worker NO (F3-001). dla-onnx: 0 tests. 5 repros f3-*. |
| F4 | COMPLETA | 2026-12-05 | agente-F4 (subagente) | 04-TAMIZ.md | 10 | 0C/0A/2M/6B/2I. Contrato offline SE SOSTIENE (inventario 100%: 8 fetch sites, 0 XHR/WS/beacon; hub null por defecto). sw.js cumple claims operativos. Tests tamiz: 317 pass/0 fail/24 files sin preparar. F4-001: fotos en IDB sin ruta de borrado. |
| F5 | COMPLETA | 2026-12-05 | agente-F5 (subagente) | 05-STUDIO.md | 12 | 0C/1A/3M/6B/2I. F5-001 (Alto): sin chequeo Origin/Host ni auth por defecto (CSRF/DNS rebinding). Upload bloquea traversal (repro 13/13) pero tipo solo declarativo. Server bindea 0.0.0.0 (F5-002). `bun test` studio: 125/0/11. |
| F6 | COMPLETA | 2026-12-05 | agente-F6 (subagente) | 06-SEGURIDAD.md | 7 | 0C/0A/3M/2B/2I. Sin secretos reales (14 matches revisados a mano, todos benignos). Guarda V6 evadible por 4 vías (F6-006, repro). CI actions pinned por tag móvil (F6-002). F6-007 CIERRA F1-010: opencv-4.5.5.js es un shim de 2.803 B; el binario real es opencv-js 4.12.0 con SHA-256 verificado. CVEs: NO VERIFICADO. |
| F7 | COMPLETA | 2026-12-05 | agente-F7 (subagente) | 07-CALIDAD.md | 11 | 0C/0A/3M/7B/1I. knip FALLA (RangeError oxc-parser, literal) → muestreo manual 24 símbolos muertos. Deuda: TODO=80, : any=35, 0 ts-ignore/eslint-disable. lessons: P1–P19 reales (README dice P1…P14 → F7-007). falsos-ok NO MEDIDO (BD/arnés ausentes). Cobertura: dla-onnx 0 tests, studio 0/6 rutas API. |
| F8 | COMPLETA | 2026-12-05 | sesión-principal | INFORME-FINAL.md | 77 consolidados | QA 18/77=23.4%: 16 coinciden, 2 correcciones (F2-005 ruta core/, F7-002 alcance grep). Totales: 0C/2A/26M/41B/8I. Las 9 fases F0-F8 COMPLETAS. |

# Pendientes abiertos (trabajo declarado a medias)
- (ninguno al cierre: las 9 fases quedaron COMPLETAS; NO REVISADO consolidado en INFORME-FINAL.md §6)

# Decisiones y discrepancias del plan
- Persistencia: la copia de trabajo vive en `/home/z/my-project/molde-suite`; cada fase se commitea en la rama `auditoria` y el estado vive en este archivo. Si el sandbox se recicla, retomar leyendo este archivo y el checklist de la fase en el plan (`upload/plan-auditoria-molde-suite.md`).
- Desviación operativa documentada: F2–F5 se ejecutan en paralelo con agentes distintos (permitido por §0 del plan), pero las actualizaciones de `ESTADO.md` y los commits los centraliza la sesión principal para evitar condiciones de carrera sobre este archivo.
- Verificación previa del plan (Anexo A) era de un `git clone` de 2026-12-05; esta auditoría re-clona el mismo día en HEAD `a1d8c32` y re-mide todo (R11).
