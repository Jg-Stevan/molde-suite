# NOTAS — índice de vigencia, archivo por archivo

> Este índice existe porque el inventario de notas del 2026-12-05 midió **103 archivos de nota con
> 1,577 KB de prosa y 102 de ellos con riesgo de mala interpretación**, y concluyó que el problema
> no era de organización sino de ESTADO leído a medias: casi todos los riesgos venían de leer la
> primera mitad de un documento, una serie de numeración equivocada, o un informe histórico como si
> fuera vigente. Aquí el estado se declara por archivo, no solo por carpeta, y lo verifica CI
> (`scripts/verificar-estado-notas.mjs`): una nota nueva que no aparezca en este índice rompe el build.

## Qué se puede hacer con cada clase

| Clase | Peso al leerla |
|---|---|
| `contrato` | Obliga. Es la ley del repo (AGENTS.md y sus fractales, README raíz, ARCHITECTURE, SECURITY, INDICE, el contrato del molde). Si el código y un contrato discrepan, manda el código y se corrige el contrato. |
| `vigente` | Documento vivo de trabajo. Informa decisiones pero no obliga: plan, receta, informe de API. Puede estar a medio refrescar. |
| `leccion` | Memoria medida (lessons/). Se cita por su CAUSA y su REMEDIO, nunca por el número suelto: los números son de ese escaneo y ese lote. |
| `decisión` | ADR. La decisión está cerrada con su evidencia; se reabre con una medición en contra, no con una opinión. |
| `referencia` | Dato de consulta (benchmark, investigación, procedencia, auditoría, README técnico). Útil, no normativo. |
| `histórico` | ARCHIVO (docs/historial/, reportes y planes ejecutados). Evidencia fechada: si contradice a un contrato o a una lección, pierde. Nada ahí es instrucción pendiente. |
| `público` | Material distribuido al usuario final (la guía de chat). Consistente con el motor, pero no es spec ni doctrina interna: no se "ejecuta". |
| `generado` | Salida de script (.agent/*.md). Cero reglas, cero decisiones. Regenerar antes de citar. |
| `plantilla` | Plantilla de proceso (.github/). No describe el producto. |

## Orden de lectura (heredado de `docs/INDICE.md` y la regla del dueño del 2026-11-29)

1. `AGENTS.md` (raíz) — la ley: objetivo, criterio de verificación, invariantes, restricciones duras.
2. `docs/INDICE.md` — el mapa de vigencia por documento.
3. `docs/MOLDE-UNIVERSAL.md` + `apps/molde-studio/docs/FORMATO-MOLDE.md` — el contrato del molde.
4. `docs/RECETA-MOLDE.md` — cómo autorizar un molde nuevo sin tocar coordenadas a mano.
5. `lessons/` — la memoria medida; los patrones repetidos suben a `AGENTS.md`.
6. `docs/CAMBIOS.md` — el log de entregas (léase la leyenda de las DOS series numéricas antes de citar un `#`).
7. `docs/historial/` — archivo: evidencia fechada, nunca backlog.
8. `.agent/*.md` — mapas regenerables de consulta.

## Índice

81 notas rastreadas. La columna **matiz** es el estado fino que declaró el inventario
(por eso dos fichas de `lessons/` no dicen lo mismo); **autoría** separa la doctrina del dueño del
trabajo de los agentes, que es interpretación reversible.

Dos reglas de este cuadro: la **clase** la saca el matiz cuando el archivo se declara a sí mismo
`contrato` —el estado es por archivo, no por carpeta—, y por eso `docs/MOLDE-UNIVERSAL.md`,
`apps/molde-studio/docs/FORMATO-MOLDE.md`, `lessons/TEMPLATE.md` y los dos README de `services/`
valen como contrato aunque su zona sea otra. Los números de versión del matiz están escritos
`NN.NN.NN` a propósito: aquí no se cita una versión, se consulta el código.

| Ruta | Clase | Matiz declarado | Autoría |
|---|---|---|---|
| `AGENTS.md` | `contrato` | contrato | Dueño (texto del dueño citado + reglas acordadas) |
| `apps/molde-studio/AGENTS.md` | `contrato` | contrato | Dueño → agentes de Studio |
| `apps/molde-studio/docs/FORMATO-MOLDE.md` | `contrato` | contrato (doc más fresco: fechas 2026-12-05) | Dueño → autores y validadores de moldes |
| `apps/tamiz/AGENTS.md` | `contrato` | contrato | Dueño → agentes de Tamiz |
| `ARCHITECTURE.md` | `contrato` | contrato | Dueño → agentes |
| `docs/MOLDE-UNIVERSAL.md` | `contrato` | contrato (vNN.NN.NN del doc; motor en NN.NN.NN) | Dueño / equipo |
| `docs/NOTAS.md` | `contrato` | índice de vigencia; lo exige CI | dueño → agentes |
| `docs/OBJETIVO.md` | `contrato` | contrato (misión y arquitectura del dueño, verificada contra el código — fase E 2026-12-06) | Dueño (texto del dueño + verificación de agente) |
| `lessons/TEMPLATE.md` | `contrato` | contrato (norma de proceso) | Norma del repo |
| `packages/scanner-core/AGENTS.md` | `contrato` | contrato | Dueño → agentes del motor |
| `README.md` | `contrato` | contrato | Dueño (público) |
| `SECURITY.md` | `contrato` | contrato | Dueño (público) |
| `services/README.md` | `contrato` | contrato | Dueño |
| `services/sidecar-dla/README.md` | `contrato` | contrato | Dueño → operador de calibración |
| `services/gestor-glpi/README.md` | `vigente` | vivo (proxy GLPI del plan de autonomía; contrato de /buscar y /enviar) | Agente sobre decisión del dueño 2026-12-12 |
| `apps/molde-studio/docs/API.md` | `vigente` | vivo (doc OCR más fresca de Studio) | Dueño → consumidores de la API |
| `apps/molde-studio/docs/FIX-OCR-P1.md` | `vigente` | cerrado (histórico con regla permanente) | Registro del dueño (diagnóstico externo + paquete de fix) |
| `apps/tamiz/PLAN-AJUSTES-VISUALES.md` | `vigente` | cerrado (registro de un port EJECUTADO) | Dueño/agente de sesión; mandato «cámara y footer EXACTOS como están» |
| `docs/CAMBIOS.md` | `vigente` | vivo (log append; rotación D9 2026-12-06: lo ≤2026-11-30 vive en `historial/2026-12-06-cambios-rotados.md` con los mismos números) | Mixta: texto del dueño citado literalmente + ejecución de agentes + auditorías |
| `docs/DECISION-rapidocr-fallback.md` | `vigente` | referencia (decisión del 25-11) | Cierre de entrega de agente |
| `docs/DLA-INTEGRACION.md` | `vigente` | referencia (blueprint implementado) | Informe técnico de agente |
| `docs/ENSAYO-A56.md` | `vigente` | vivo (registro de ensayo en el A56 del 2026-12-13: importación y cola de entregas medidas, cierre de cámara pendiente) | Agente (medición) sobre pedido del dueño |
| `docs/INDICE.md` | `vigente` | vivo (el índice de vigencia) | Dueño / acordado con agentes |
| `docs/INFORME-PERFIL-A13.md` | `vigente` | referencia (medición en hardware real) | Informe técnico de agente («solo lectura») |
| `docs/PENDIENTES.md` | `vigente` | vivo (backlog con corte 2026-12-10; nada de lo que lista bloquea lo subido) | Dueño (pedidos textuales) + agente (medición) |
| `docs/PLAN-AUTONOMIA.md` | `vigente` | vivo (plan de trabajo del envío automático, decisión del dueño 2026-12-12; se cierra con sus filas #107–#113) | Dueño (decisión textual) → agente |
| `docs/PLAN-DESARROLLO.md` | `vigente` | vivo (plan de noviembre, cierres a 2026-11-26) | Agente sobre conversación de mejora |
| `docs/PROBAR-EN-EL-CEL.md` | `vigente` | vivo (guía de prueba) | Dueño (regla citada) / guía de agente |
| `docs/PROMPT-MOLDE-CHAT.md` | `vigente` | vivo (es la copia de la guía pública) | Equipo (para chats de IA externos) |
| `docs/RECETA-MOLDE.md` | `vigente` | vivo (receta operativa) | Dueño / equipo, con fallos medidos |
| `lessons/app_tamiz/2026-11-25-multipagina-tamiz.md` | `leccion` | cerrada (fix e4ef18b) | Fase 3 plan rosy-meadow-swan |
| `lessons/app_tamiz/2026-11-26-overlay-verificacion-documental.md` | `leccion` | cerrada | Petición y RECHAZO explícitos del dueño |
| `lessons/app_tamiz/2026-11-26-perf-f4-f2-a56.md` | `leccion` | vivo (kill-switches OFF por defecto) | Objetivo del dueño: ≤10 s; síntoma reportado por el dueño |
| `lessons/app_tamiz/2026-11-26-ppocr-keys-404.md` | `leccion` | cerrada (fix Agente A) | Agente A (agent-a/infra-motor-perf) |
| `lessons/app_tamiz/2026-11-26-ppocr-keys-faltante-y-offline-dev-sw.md` | `leccion` | cerrada (rama/agentes distintos) | Agente B (agent-b/mvp-captura-pwa) |
| `lessons/app_tamiz/2026-11-26-regla-de-oro-auto-guardado.md` | `leccion` | vivo (REGLA DE ORO §4/§5) | Doctrina del repo (plan del dueño) ejecutada por Agente B |
| `lessons/app_tamiz/2026-11-27-cdp-constante-node-in-page.md` | `leccion` | cerrada (bug del arnés) | Ronda feat/auto-molde (entrega 7) |
| `lessons/comprobante_entrega/2026-12-03-r8-fila-fusionada-r9-marco-de-pagina.md` | `leccion` | vivo (receta vNN.NN.NN, pendientes declarados) | Auditoría externa V6 + «orden del dueño» explícita; la ficha más explícita en autoría |
| `lessons/comprobante_entrega/2026-12-09-r12-ancla-relativa-r13-cero-manuscrito.md` | `leccion` | vivo (receta vNN.NN.NN, R12/R13; pendiente el `patron` de fecha sin día) | Agente (campaña de calibración sobre el banco de fotos del dueño) |
| `lessons/comprobante_entrega/2026-12-09-r14-reticula-medicion.md` | `leccion` | cerrada (medición R14; las columnas se ven pero nada las consume ni las declara) | Agente (medición del reticula con la binarización real del motor) |
| `lessons/comprobante_entrega/2026-12-10-r15-tabla-palabras-comprador.md` | `leccion` | cerrada (medición R15; las divisiones del papel no son estructurales por esta vía) | Agente (θ intra-línea, margen anisotrópico y contención en 4 marcos) |
| `lessons/comprobante_entrega/2026-12-10-r16-guia-renglon.md` | `leccion` | vivo (default ON desde el gate 2026-12-10; kill-switch `{"guiaRenglones": false}`) | Agente (medido on/off en el banco, 5 guiados y 0 falsos ok) |
| `lessons/comprobante_entrega/2026-12-10-r17-tinta-manuscritos.md` | `leccion` | vivo (Studio vNN.NN.NN verificado en 3/3 hojas; pendiente re-sembrado físico) | Pedido del dueño (cita textual: el mínimo de tinta «como el recibo») |
| `lessons/comprobante_entrega/2026-12-10-r18-ancla-local-firmas.md` | `leccion` | vivo (Studio vNN.NN.NN: 0 falsos ok; pendiente re-sembrado físico del A56) | Agente (la guarda cazó un `ok` falso medido en Studio) |
| `lessons/comprobante_entrega/2026-12-10-r19-anclas-fijas-tinta.md` | `leccion` | vivo (Studio vNN.NN.NN: 4 corridas re-ejecutadas, 0 falsos ok) | Agente (medición del bypass dx+dy sobre la hoja recortada) |
| `lessons/comprobante_entrega/2026-12-10-r21-sensibilidad-tinta.md` | `leccion` | vivo (umbral de tinta vNN.NN.NN calibrado con bolígrafo real; pendiente pasada física del A56) | Pedido del dueño (cita textual: «ya parece ser la sensibilidad de la tinta») |
| `lessons/comprobante_entrega/2026-12-10-r22-firma-vacia-roja.md` | `leccion` | vivo (fix de motor en Studio vNN.NN.NN: 02 y recortada rojo FALTA FIRMA con 0 trazos, 0 falsos ok; pendiente físico del A56) | Pedido del dueño (cita textual: «si una firma esta vacia que salga en rojo indicando y avisando que falta la firma») |
| `lessons/comprobante_entrega/2026-12-11-r23-piso-tinta-firma.md` | `leccion` | vivo (motor r23: piso 0,003 en firmas, GEN-CMP-F-05 de revisión a `ok`, vacía 02 a `firma_pendiente`, 0 falsos ok; pendiente físico del A56) | Pedido del dueño (cita textual: «una firma o manuscrito no entra a revision (o hay trazo o no hay trazo)») |
| `lessons/comprobante_entrega/2026-12-10-r20-recorte-con-rotulo.md` | `leccion` | vivo (4 corridas de Studio re-ejecutadas con los ratios de r19 intactos) | Pedido del dueño (cita textual: «que el recorte salga con el texto») |
| `lessons/INDEX.md` | `leccion` | vivo (índice P1-P19 + tabla de fichas condensadas D5) | Dueño + agentes; P16 «orden del dueño», P14 «dueño vía sandbox» |
| `lessons/recibo_pago/2026-11-24-ancla-unica-offset-intralinea.md` | `leccion` | cerrada (molde NN.NN.NN → NN.NN.NN) | Sin autoría personal («solo molde, motor intacto») |
| `lessons/recibo_pago/2026-11-24-tachado-posicion-ancla.md` | `leccion` | cerrada (con re-verificación independiente) | Re-verificación independiente en primera persona |
| `lessons/recibo_pago/2026-11-25-arnes-loo-soporte.md` | `leccion` | cerrada (FASE 5-6) | Ronda feat/arnes-geometrico |
| `lessons/recibo_pago/2026-11-25-firma-ancla-columna.md` | `leccion` | cerrada (motor vNN.NN.NN) | Motor v1.4.1 (sin autoría del pedido) |
| `lessons/recibo_pago/2026-11-25-firma-resaltada-rotulo.md` | `leccion` | cerrada (feature de UI) | Pedido del mantenedor (cita textual) |
| `lessons/recibo_pago/2026-11-25-overlay-campos-escritorio.md` | `leccion` | cerrada (con cambio pedido por el mantenedor) | Pedido del mantenedor |
| `lessons/recibo_pago/2026-11-26-archivado-automatico-captura.md` | `leccion` | vivo (decisión de diseño vigente) | Cadena de decisiones del repo (lección variantes-mismo-papel) |
| `lessons/recibo_pago/2026-11-26-dictamen-htr-por-confianza.md` | `leccion` | vivo (flag default null = OFF) | Sin autoría personal («la puerta es el BANCO, no el deseo») |
| `lessons/recibo_pago/2026-11-26-variantes-mismo-papel-tinta.md` | `leccion` | cerrada (motor vNN.NN.NN) | Doctrina de la familia (sin autoría personal) |
| `lessons/recibo_pago/2026-11-27-catalogo-dos-plantillas-mismo-papel.md` | `leccion` | vivo (regla nueva: una plantilla por familia) | Incumplimiento documentado de la recomendación de la lección del 26 |
| `lessons/recibo_pago/2026-11-27-filter-repo-invert-paths.md` | `leccion` | cerrada (purga ejecutada con orden del dueño) | Orden explícita del dueño («dueño vía sandbox» en INDEX) |
| `lessons/recibo_pago/2026-11-27-gitignore-no-desrastrea.md` | `leccion` | cerrada (fix Agente C) | Agente C (auditoría V6 de privacidad) |
| `lessons/recibo_pago/2026-12-03-votos-arnes-memoria-papel.md` | `leccion` | cerrada (con auditoría independiente) | Orden del dueño 2026-12-03 + agente verificador por encargo |
| `lessons/recibo_pago/2026-12-04-cotejo-caza-un-ok-de-la-fila-vecina.md` | `leccion` | cerrada (receta vNN.NN.NN, 10/10) | Doctrina del repo (regla 7 del criterio) |
| `lessons/recibo_pago/2026-12-04-tinta-fuera-de-papel-niega-ok.md` | `leccion` | cerrada (guarda en producto desde NN.NN.NN) | Doctrina del repo (regla 7 + regla V6) |
| `lessons/recibo_pago/2026-12-04-valor-debajo-medicion-neta-cero.md` | `leccion` | cerrada (decisión de NO implementar) | Doctrina del repo (regla 7 + R14) |
| `lessons/recibo_pago/2026-12-09-patron-suelo-corta-leader.md` | `leccion` | vivo (arreglado en el molde, medido en el A56) | Agente (medición por CDP en dispositivo) |
| `lessons/recibo_pago/2026-12-09-papel-confirma-la-caja-y-el-campo-se-mide.md` | `leccion` | vivo (remedio en el motor, medido en hoja impresa del dueño) | Agente (arnés `_banco/` + CDP en el A56) |
| `lessons/recibo_pago/2026-12-09-catalogo-iba-por-delante-de-studio.md` | `leccion` | vivo (proceso corregido: fusión + `geometriaRef` + catálogo 9) | Agente (diff Studio↔empaquetado antes de publicar) |
| `lessons/recibo_pago/2026-12-09-dos-firmas-en-una-sola-raya.md` | `leccion` | vivo (`firma_receptor` declarada y medida con el motor de campo, catálogo 10; falta reencuadrar la hoja sin firmas del dueño) | Agente (`buscarRubrica` + `anclaLocal` + runner con geometría) |
| `docs/adr/0003-clasificador-titulos-tarjeta.md` | `decisión` | cerrado (decisión de no implementar) | Agente A con autorización del cierre §9 |
| `docs/adr/0001-reglas-layout-aditivas.md` | `decisión` | aceptado (pendiente revisión del dueño) | Decisión de agente sobre PLAN-AGENTE-LAYOUT |
| `docs/adr/0002-fase7-alineacion-visual.md` | `decisión` | cerrado (decisión de no implementar) | Decisión de agente bajo restricciones del dueño |
| `docs/adr/0004-modelo-layout-y-decodificacion-onnx.md` | `decisión` | decisión numerada de arquitectura | dueño → agentes |
| `apps/molde-studio/README.md` | `referencia` | vivo (parcialmente desalineado) | Dueño (público) |
| `apps/tamiz/README.md` | `referencia` | vivo (con registro histórico) | Dueño (público) |
| `docs/auditoria/03-informe-final.md` | `referencia` | cerrado (2026-11-20) | Auditoría externa (previa al trabajo de agentes) |
| `docs/auditoria/2026-12-02-informe-tamiz-a56.md` | `referencia` | vivo (diagnóstico abierto) | Auditoría de agente, orden del dueño «solo reportar» |
| `docs/auditoria/2026-12-03-paridad-studio-tamiz.md` | `referencia` | vivo (cierre parcial: 3 de 6 requisitos NO) | Auditoría de agente (pregunta literal del dueño) |
| `docs/auditoria/2026-12-05-ancla-local-a56.md` | `referencia` | vivo (mediciones del día, pendientes del dueño) | Informe técnico de agente |
| `docs/benchmark-v3/GOBERNANZA-DATASET.md` | `referencia` | vivo (reglas del dataset) | Informe de benchmark (agentes) |
| `docs/benchmark-v3/LEEME-RESULTADOS.md` | `referencia` | referencia (regenerable) | Nota de agente (subida por pedido del dueño) |
| `docs/benchmark-v3/MOTORES.md` | `referencia` | referencia (estado del 27-11) | Investigación documental de agentes |
| `docs/benchmark-v3/RESULTADOS.md` | `referencia` | referencia consolidada | Informe de dos agentes bajo doctrina del dueño |
| `packages/scanner-core/conversion/README.md` | `referencia` | vivo (con fases pendientes) | Dueño → quienes toquen el módulo |
| `packages/scanner-core/PROVENANCE.md` | `referencia` | histórico-vigente (SHAs congelados + nota 2026-11-30) | Dueño → auditoría y agentes que duden de la procedencia |
| `docs/historial/2026-12-05-recreacion-repo-purga-v6.md` | `histórico` | cerrado (acta de purga, pendientes declarados) | Orden explícita del dueño (recreación y borrado del remoto viejo) |
| `docs/historial/README.md` | `histórico` | cerrado (meta-documento del archivo) | Decisión del dueño |
| `apps/tamiz/public/guia/molde-universal-chat.md` | `público` | vivo (material distribuido) | Dueño → usuarios finales con IA externa |
| `.github/PULL_REQUEST_TEMPLATE.md` | `plantilla` | plantilla | Dueño |
| `docs/auditoria/2026-12-06-revision-codigo.md` | `referencia` | referencia (auditoría fechada, análisis archivo por archivo) | Auditoría 2026-12-06 (agente sobre pedido del dueño) |
| `docs/auditoria/2026-12-06-inventario-documentacion.md` | `referencia` | referencia (auditoría fechada de docs y comentarios) | Auditoría 2026-12-06 |
| `docs/auditoria/2026-12-06-plan-reduccion.md` | `vigente` | vivo (plan aprobado por el dueño y ejecutado — decisiones D1-D9 registradas; ver CAMBIOS #72) | Auditoría 2026-12-06 → ejecución |
| `docs/investigacion/LEEME.md` | `referencia` | referencia (condensación D7 de los 3 dossier de prosa; los JSON de pp-doclayout son evidencia no regenerable) | Auditoría 2026-12-06 sobre dossieres de agentes |
| `docs/historial/2026-12-06-cambios-rotados.md` | `histórico` | cerrado (rotación D9: filas y secciones ≤2026-11-30 del log, mismos números) | Auditoría 2026-12-06 |
| `packages/layout-core/AGENTS.md` | `contrato` | contrato | Dueño → agentes del paquete |
| `packages/dla-onnx/AGENTS.md` | `contrato` | contrato | Dueño → agentes del paquete |
| `docs/auditoria/2026-12-06-plan-correcciones.md` | `vigente` | vivo (plan de correcciones de la revisión externa; respeta los vetos «con medición en contra» de la fila #72 — se cierra con su fila en CAMBIOS) | Revisión externa 2026-12-06 → ejecución |
| `docs/auditoria/2026-12-11-precision-moldes-corridas.md` | `referencia` | histórico (campaña de precisión 2026-12-11 de solo lectura: 12 corridas A56/A13, falso ok en firmas vacías confirmado, 2 de 12 corridas se auto-enviarían con auto-guardado; sin valores de documento) | Campaña medida 2026-12-11 → fila #106 |
| `docs/PLANTILLA-PROGRESO-SESION.md` | `plantilla` | plantilla (protocolo «Continuidad de sesión» del AGENTS.md raíz; el PROGRESO-SESION.md de la raíz NO se versiona) | Revisión externa 2026-12-06 → agentes |

## Las cuatro trampas que este índice intenta cerrar

| # | Trampa medida | Qué hacer |
|---|---|---|
| 1 | `docs/CAMBIOS.md` tiene DOS series de números y 18 filas comparten número (38–52, 22–23). | Citar «fila #NN de la tabla principal», «fila #NN de la serie stoic-lake-swan» o «Ronda #NN». Nunca `#40` a secas. |
| 2 | Informes históricos leídos como vigentes: planes ya ejecutados parecen tareas abiertas. | Verificar en `docs/CAMBIOS.md` si ya se hizo antes de tratar algo como pendiente. |
| 3 | Reportes de agentes citados como decisión del dueño. | Buscar la marca de autoría en el propio documento: «orden del dueño» / «texto del dueño» es doctrina; «default aplicado» no. |
| 4 | La prosa va un paso detrás del motor (versiones y motores obsoletos en docs). | Tomar la versión de `packages/scanner-core/molde/universal-types.ts` o de `.agent/repo-map.md` regenerado, nunca de la prosa. |

