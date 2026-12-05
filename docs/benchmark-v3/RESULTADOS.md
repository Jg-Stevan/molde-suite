# RESULTADOS.md — Benchmark OCR V3 sobre dataset real

> **Corrida:** 2026-11-27 · **Ejecución:** Agente 1 (`bench/agente-1-arnes-motores`,
> 262 corridas CDP en navegador) y Agente 2 (`bench/agente-2-salidas-estructura`,
> arnés mínimo en Node + Python).
> **Este archivo reemplaza y consolida** `INFORME-BENCHMARK-V3.md`, `INFORME-MOTORES-MOLDES.md`,
> `INFORME-SALIDAS-ESTRUCTURA.md` y `PLAN-BENCHMARK-V3.md` (ejecutado en su totalidad:
> sus preguntas van en §1 y sus criterios de éxito en §8). Los seis documentos originales
> quedan **congelados íntegros en** `../historial/2026-11-27-benchmark-v3/` (solo les
> cambié los punteros al plan retirado; las copias sin tocar están en el historial de git)
> — ahí están las fichas completas de cada fase si hace falta volver a ellas. Los candidatos
> investigados viven en [`MOTORES.md`](MOTORES.md); las salidas `.md`/`.html` medidas y cómo
> regenerarlas en [`LEEME-RESULTADOS.md`](LEEME-RESULTADOS.md); las correcciones que
> el dataset exige en [`GOBERNANZA-DATASET.md`](GOBERNANZA-DATASET.md).
> **Dataset:** real — 23 imágenes + 1 PDF, 4 tipos de documento (recibo de pago,
> comprobante de entrega, E-26 parcial de 6 págs., E-14 de 2 págs.), en
> `scripts/resultados/fixtures-reales/3-DOCUMENTOS-IMPRESOS - copia/` (gitignored por
> la regla de privacidad; origen `upload/*.part{1,2}.rar`).

**Doctrina que atravesó toda la corrida:** los manuscritos **nunca se transcriben** —
solo se mide presencia de tinta `{ con_tinta, bbox }`. Es contrato de las
especificaciones entregadas, no preferencia del benchmark.

---

## 1. Preguntas del plan, respondidas con datos

| # | Pregunta | Respuesta medida |
|---|---|---|
| **Q1** | ¿Qué motor por situación? | **Rápido:** Tesseract `4.0.0_fast` (p50 1,1 s; core 3,7 MB + traineddata 2,0 MB) — el título cambia de manos frente a V2 en este hardware. **Preciso en recortes:** `4.0.0_best` (mayor tasa patrón-ok en M1). **Coordenadas:** RapidOCR det (polygon por línea) o Tesseract TSV (bbox por palabra). **Plano:** `tess_fast` mejor recall de anclas (0,733 vs 0,481). **Tinta:** el medidor de `scanner-core` separa perfecto donde el molde está calibrado (recibo y E-14 = 100 %). |
| **Q2** | ¿Molde o sin molde? | **El molde se queda — por familia.** M1 con molde calibrado a la variante real (`a_real`) es lo mejor de todo el benchmark: 92 % comprobante, 77 % recibo, y el 47-83 % de anclas resueltas por OCR de la propia imagen. M2 (sin molde) identifica casi siempre (e14/e26 100 %) y extrae campos fuertes por regex, pero **no localiza manuscritos ni firmas**. M3 (molde auto) **no es viable** como única estrategia (6-42 %): sirve como proponente de zonas. |
| **Q3** | ¿Lectura `.md`/`.html` viable offline-first? | **Sí, y casi gratis:** convertidores JS puro sin dependencias, render estructura→MD/HTML **< 1 ms por página** (mediana 0,7-0,8 ms), 0 KB añadidos. **Refuerza al molde, no lo sustituye** (extracción M2-estructural 0,512 vs 0,517 texto plano: los regex leen el mismo texto). Lo que aporta de verdad: trazabilidad `data-bbox`, jerarquía tipográfica, clasificación sin molde **11/11 con 0 falsos rechazos** y el sustrato para tablas. El módulo **chandra-convert** (paridad 100 % char-a-char contra el GT datalab en comprobante y E-26) fue declarado OFICIAL por el dueño e integrado en `packages/scanner-core/conversion/`. |
| **Q4** | ¿Calidad y filtros? | **La resolución es la variable reina:** 800 px degrada −20 pp; 1600 px es el techo práctico (heap 152 MB pico, sin tocar el límite móvil); JPEG Q60→92 aporta +3,8 pp a 1600. **Ningún filtro global supera al original a nivel página** (B/N Otsu −8 pp; CLAHE empata y es el único aceptable si se exige normalizar) → los filtros quedan para RECORTE, no como paso global. |
| **Q5** | ¿Conviene combinar tecnologías? | **Sí — la cascada con datos:** ZXing capa 0 (QR leído sin OCR donde el símbolo está completo: 1/6 en el banco) → OCR de página para identificación (M2 100 % en e14/e26; rapid rescata la toma recortada 0,711 vs 0,237 y las celdas de tablas en fotos; tess domina escaneados 0,789 vs 0,342) → molde por familia + `best` en recortes para campos → respaldos cruzados de la especificación. La mejora sugerida es fusionar por confianza/área, no por orden único. |

## 2. Latencia, calidad y filtros (Agente 1, navegador vía CDP)

Meta del plan: p50 ≤ 15 s por documento. **Cumplida** (1,1-3,3 s calientes en
navegador; 1,3-5,7 s en Node).

| Motor | frío (1.ª corrida) | p50 caliente | p95 caliente | heap pico |
|---|---|---|---|---|
| **Tesseract `4.0.0_fast`** | 1 518 ms | **1 097 ms** | 1 787 ms | 85 MB |
| **RapidOCR PP-OCRv4** | 4 304 ms | **3 271 ms** | 5 618 ms | 128 MB |

24 corridas calientes por motor (23 imágenes + 1 rep). En este entorno (Chrome
headless x64, ORT WASM con 2 hilos por el techo de 4 GB) RapidOCR queda ~3× más
lento: el `det` a 1920 es el costo dominante (el banco B3 del repo ya medía que
bajar a 1280 recorta el det ~56 %). **La hipótesis de la investigación («RapidOCR
mantiene recall ≥ 0,92 con la mitad de latencia») no se sostiene en latencia** —
el ranking de V2 queda revertido para este hardware.

Barrido de calidad (recall de anclas medio, subset de 6 imágenes):

| Combo | ms medio | heap pico | recall total | tess_fast | rapidocr |
|---|---|---|---|---|---|
| nativo original (línea base) | — | — | — | **0,733** | **0,481** |
| w800q60 | 1 836 | 9 MB | 0,403 | 0,581 | 0,224 |
| w800q92 | 1 983 | 12 MB | 0,460 | 0,578 | 0,341 |
| w1200q92 | 2 271 | 76 MB | 0,509 | 0,630 | 0,389 |
| w1600q60 | 2 231 | 152 MB | 0,532 | 0,706 | 0,357 |
| w1600q92 | 2 193 | 139 MB | 0,570 | **0,706** | 0,433 |

Barrido de filtros (nativo, subset de 6): gris 0,552 · **B/N Otsu (pipeline actual)
0,536** · gris+CLAHE 0,593 · original **0,733 tess / 0,481 rapid**. El Otsu global
degrada 8 pp: confirma la lección N-12/Fase 5.2 (la binarización global borra
información en fotos con sombra) y contradice la presunción del pipeline.

En el arnés mínimo de Node (Agente 2), p50 por página: Tesseract 1 258 ms /
RapidOCR 3 483 ms / **render estructura 0,7 ms**. El heap WASM del motor no es
observable en Node: esa medición exige el arnés CDP.

## 3. Prueba M — molde vs. sin molde (Q2)

Agregado por estrategia·molde·motor, todas las tomas del documento. «res» = campos
leídos con texto no vacío; FR = falsos rechazos de obligatorios; hit = % de campos
cuyo ancla se halló por OCR en la propia imagen.

| Estrategia | Molde·motor | resolución | patrón ok | FR | hit ancla | ms/corrida |
|---|---|---|---|---|---|---|
| **M1** | recibo genérico · tess_best | 42/60 (70 %) | 9/42 | 18/54 | 12 % | 4 193 |
| **M1** | recibo genérico · rapid-rec | 26/60 (43 %) | 7/42 | 29/54 | 12 % | 3 408 |
| **M1** | recibo a_real · tess_best | 23/30 (77 %) | 3/21 | 5/27 | 47 % | 2 816 |
| **M1** | comprobante genérico · tess_best | 39/45 (87 %) | 9/20 | 5/25 | 67 % | 4 098 |
| **M1** | comprobante a_real · tess_best | **33/36 (92 %)** | 0/20 | 3/16 | **83 %** | 3 793 |
| **M1** | e26 p1 escaneado · tess_best | 17/24 (71 %) | 4/24 | 4/20 | 38 % | 10 442 |
| **M1** | e14 p1 escaneado · tess_best | 4/17 (24 %) | 2/6 | 5/7 | 71 % | 4 334 |
| **M3** | recibo · tess_best | 4/70 (6 %) | 0/6 | 60/64 | 10 % | 2 469 |
| **M3** | comprobante · tess_best | 19/49 (39 %) | 1/9 | 19/29 | 61 % | 3 727 |
| **M3** | e26 p1 · tess_best | 10/24 (42 %) | 0/11 | 11/20 | 38 % | 9 111 |
| **M3** | e14 p1 · tess_best | 2/21 (10 %) | 1/4 | 7/8 | 57 % | 3 255 |
| **M2** (sin molde, regex sobre página) | identificación | recibo 6/6 · comp 3/5 (tess) y 5/5 (rapid) · **e14 6/6 · e26 6/6** | — | — | — | 0 (reusa base) |

Cuatro conclusiones:

1. **El molde gana en resolución de campos**, y gana **calibrado a la familia**: el
   `a_real` es lo mejor del benchmark. El resto de las anclas se resuelve por el rect
   de referencia del molde (el «cinturón» que el plan pedía medir).
2. **El molde genérico sufre las fotos reales:** recibo 70 % con 18/54 FR — un 33 % de
   rechazos falsos sobre documentos legibles. **La meta de 0 % FR no se cumple con el
   molde genérico en tomas reales.**
3. **M3 (molde auto) no es viable como única estrategia** (6-42 % sin el rect de
   referencia): la auto-calibración propone zonas, M1 sigue leyendo.
4. **M2 refuerza, no sustituye:** identifica y extrae campos fuertes (fechas, REC-XXXX,
   importe, IBAN, DNI/CIF, KIT/XX/Civ) pero no puede con manuscritos ni campos débiles.
   M1 sobre mapa OCR global es literalmente cómo trabaja el motor de producción.

**Limitación que matiza toda la tabla (leer así los números):** el matcher de anclas
del arnés es una **simplificación de 2 pasos** (contención de línea + ventanas de
sub-tokens con Levenshtein y penalización de posición, umbral 0,72) frente al de
producción (`editDistancePonderada` con costo por dígito ×3, desambiguadores radio 0,3,
voto de ≥2 anclas con consenso 0,02, ancla relacional con faro). Los FR y el M3 de esta
sección **subestiman** al motor universal: la comparación relativa entre estrategias y
el ranking de motores por campo son válidos; los valores absolutos de rechazo son cota
superior del error. El re-test con el matcher completo de producción queda pendiente.

## 4. Prueba S — salidas estructuradas (Q3)

Fidelidad vs. GT estructural Chandra (`datalab-convert-*.json`), bloques matcheados
por IoU ≥ 0,2, vía Tesseract→convertidor:

| Página | GT bloques | Míos | Cobertura | CER medio | Tipos OK | Orden |
|---|---|---|---|---|---|---|
| E-26 p1 | 16 | 56 | 0,69 | 0,163 | 0,545 | 1,000 |
| E-26 p2 | 17 | 40 | 0,53 | 0,071 | 0,556 | 0,917 |
| E-26 p3 | 16 | 17 | 0,19 | 0,165 | 0,667 | 1,000 |
| E-26 p4 | 18 | 22 | 0,44 | 0,503 | 0,500 | 0,857 |
| E-26 p5 | 18 | 30 | 0,61 | 0,149 | 0,273 | 0,964 |
| E-26 p6 | 17 | 38 | 0,77 | 0,231 | 0,462 | 0,846 |
| recibo real toma 1 | 11 | 6 | 0,00 | — | — | 1,000 |
| recibo real toma 2 | 11 | 15 | 0,18 | 0,242 | 1,000 | 1,000 |
| recibo real toma 3 | 11 | 15 | 0,09 | 0,648 | 1,000 | 1,000 |

- **El contenido y el orden de lectura se conservan** (orden 0,85-1,00 en todas; CER
  0,071-0,231 donde hay emparejamiento). Lo que falla es la **granularidad**: el
  convertidor agrupa líneas en párrafos y Chandra emite bloques semánticos más finos,
  así que el matching uno-a-uno se penaliza a sí mismo (p6: 38 bloques míos vs 17 GT).
  Alinear por región o usar layout semántico es la mejora nº1 del convertidor.
- En el recibo real el CER 0,24-0,65 y la cobertura ≤0,18 reflejan el **recorte físico**
  (la toma 1 pierde título y cabecera), no un fallo del convertidor.
- `tipo_tasa` ~0,5 en E-26: la heurística tipográfica llama «parrafo» a `SectionHeader`
  cortos del acta; texto intacto (CER 0 en varios de esos pares).

Extracción de campos **sin molde** (M2) desde el `.md` vs. texto plano — tasa =
(exactos + 0,5·parciales) / evaluados:

| Variante | Tesseract→**.md** | Tesseract→texto plano | RapidOCR→.md | Nota |
|---|---|---|---|---|
| Recibo escaneado | **0,789** | 0,789 | 0,342 | 11/8/0 — el .md no pierde nada |
| Recibo real (5 tomas) | 0,637 | 0,658 | 0,468 | toma recortada: rapid 0,711 vs tess 0,237 |
| Comprobante escaneado | **0,792** | 0,792 | 0,542 | 0 fallidos en tess |
| Comprobante real (4 tomas) | 0,216 | 0,205 | **0,239** | las cajas de tablas que tess no leyó, rapid sí |

**Tablas (S5):** el convertidor detecta 35 tablas frente a las 17 del GT
(sobre-fragmentación: filas sueltas como tablas de 1 fila) y el texto de las celdas
existe — los pares Table→párrafo con CER 0 lo prueban — pero la **asociación
fila↔columna se degrada**. Consecuencia directa: **la puerta matemática de la cifra
repartidora (175,5, pág. 5) NO se recupera desde el `.md` actual** (etiqueta y valor
caen en tablas distintas). En E-14 p1 la rejilla de nivelación y candidatos sí se
conservan y el código de barras impreso se lee (`<serial-acta-E14-p1>` p1,
`<serial-acta-E14-p2>` p2). Veredicto: la ruta geométrica pura sirve para tablas sencillas;
para la rejilla de votos hace falta **delimitar la región `Table` con layout semántico
(PP-DocLayout S, 4,9 MB, Apache-2.0, F1 0,914 en E-14 p1) y reconstruir la rejilla
dentro de ella** — viable en navegador vía ONNX WASM.

## 5. Tinta (S6) — el hallazgo más accionable

Agente 1 (medidor port de `medirTinta`, sobre los umbrales de los moldes):

| Documento | zonas vs. GT | resultado |
|---|---|---|
| recibo (escaneado con rúbricas + 3 fotos únicas sin firmas) | 12 | **12/12 (100 %)** |
| comprobante (escaneado con rúbrica + 4 fotos sin firmas) | 5 | 1/5 — 4 falsos «con tinta» |
| e14 (p2: jurados 1-3 firmados, jurado 4 blanco) | 8 comparables | **8/8 (100 %)** |
| e26 (6 folios × 3 zonas en blanco) | 18 | **0/18 — 18 falsos «con tinta»** |
| **Total** | 43 | **21/43 (49 %) — meta ≥95 % no cumplida** |

**La causa no es el medidor sino los umbrales de dos moldes.** Falsos «sin tinta» (el
error peligroso: rechazar un documento válido): **0 en todo el dataset**. Donde el molde
está calibrado, el medidor separa perfecto (recibo: umbral 0,02 vs 0,046-0,054 con tinta
y ≤0,014 sin ella; E-14 igual). Los dos fallos son config:

- **comprobante** umbral **0,0035** — la textura del papel impreso en fotos mide
  0,052-0,089 porque la zona `a_real` (0,46 de ancho) incluye texto impreso.
- **e26** umbral **0,012** sobre escaneado (el caso fácil) — la textura de los nombres
  impresos bajo las líneas de firma mide 0,022-0,031. El GT lo midió aparte con PIL
  (0,0176/0,0222/0,0273).

Agente 2, con su propio método (fondo local gaussiano + contraste agudo >60 + oscuridad
<130 + densidad >0,02): **10/10 pruebas únicas, 0 FP / 0 FN** — cumple la meta ≥95 % sin
transcribir nada. **Margen declarado:** la sombra más fuerte del papel llega a 0,0197 y
la firma más pequeña es 0,0215; el umbral 0,02 no tiene holgura, así que en campo
conviene combinarlo con contraste de borde sobre el recorte.

⚠️ Las «soluciones de una línea» que proponían los informes (subir a ≥0,04 el E-26 o
≥0,10 el comprobante) **NO se aplicaron**: la calibración v1.2.0 del propio molde E-26
registra que la firma REAL mide 0,0238 en esa rendija de 14 px, y el trazo fino real del
comprobante mide 0,0087. Subir el umbral convertiría firmas auténticas en «sin tinta».
El análisis completo, con los cuatro números y las vías correctas, está en
[`GOBERNANZA-DATASET.md`](GOBERNANZA-DATASET.md) §4. Se mantiene 0,012 y 0,0035.

## 6. Coste de mantenimiento (métrica que la prueba M pedía medir)

| Molde | campos | anclas | respaldos | umbrales | patrones | realces |
|---|---|---|---|---|---|---|
| recibo genérico v1.4.0 | 12 | 12 | 1 | 12 | 7 | 9 |
| recibo a_real v1.0.0 | 12 | 12 | 0 | 12 | 7 | 3 |
| comprobante genérico v1.4.0 | 10 | 10 | 0 | 10 | 4 | 7 |
| comprobante a_real v1.0.0 | 10 | 10 | 0 | 10 | 5 | 3 |

Pasar de genérico a `a_real` **no añade zonas ni anclas** (misma topología): solo
recalibra realces y, en el caso pendiente del comprobante, el umbral de firma. La
respuesta al desplazamiento/rotación entre tomas es **una variante por familia**, no un
molde distinto.

## 7. ZXing y matriz documento → pipeline

ZXing como línea base independiente del OCR: **1/6 imágenes** — QR del acta 2
(cónsul/embajador) pág. 1 leído, base64 completo, 157 ms. Los 1D y los demás QR no
decodifican (símbolos parciales/ocluidos en fotos reales y escaneos de referencia de baja
resolución). La capa existe y funciona donde el símbolo está completo; para el resto el
fallback OCR y la paridad `Civ` siguen siendo imprescindibles, igual que en producción.

| Documento | Toma limpia (escaneado) | Foto real |
|---|---|---|
| **Recibo de pago** | Tesseract→estructura→molde por familia (0,789; respaldos de la spec) | RapidOCR-first→estructura→molde; tinta v2 para firmas; recortes duros → revisión humana con evidencia |
| **Comprobante de entrega** | Tesseract→estructura→molde (0,792) | RapidOCR-first (celdas de tablas); teléfono/dirección desde cajas; firma por tinta |
| **E-26 (tablas + aritmética)** | Tesseract texto + **PP-DocLayout S para la rejilla** + validaciones matemáticas sobre la rejilla | sin fotos reales entregadas |
| **E-14 (manuscritos)** | estructura para rejilla + ZXing para códigos | tinta v2 `{con_tinta, bbox}` — jamás transcribir votos |

## 8. Criterios de éxito del plan — estado al cierre

- [x] GT generado (textual + tinta, AUTO en A1 / curado en A2) — **la luz verde del
      dueño sobre `gt-tinta.json` sigue pendiente**; los booleanos de E-14 rozan umbrales.
- [x] Arnés corre con un comando sobre el dataset real y produce JSON crudo (262 corridas).
- [x] Veredicto Q2 con datos (§3) — con la salvedad del matcher simplificado.
- [x] Veredicto Q3 con datos (§4) — viable, refuerza, chandra-convert oficial e integrado.
- [x] Veredictos Q1/Q5 actualizados con dataset real (§1/§2).
- [x] Meta p50 ≤ 15 s por documento: **cumplida**.
- [~] Meta 0 % falsos rechazos: **cumplida por la vía sin molde** (clasificación por
      anclas 11/11, 0 FR). La vía con molde del arnés NO la cumple con el molde genérico
      en fotos reales (18-29/54) — cota superior por el matcher simplificado; el re-test
      con el motor de producción queda pendiente.
- [~] Meta manuscritos ≥ 95 %: **cumplida por el método v2** (10/10, 0 FP / 0 FN). El
      medidor del arnés marcó 21/43 por UMBRALES de 2 moldes, no por el medidor.
- [x] Informes por agente + consolidado (este documento).

## 9. Hallazgos accionables y su estado

| # | Hallazgo | Acción tomada | Estado |
|---|---|---|---|
| 1 | E-26: 18 zonas con umbral 0,012 aceptan la textura impresa → 18/18 falsos «con tinta» | **No se aplicó el 0,04 sugerido** (rechazaría la firma real de 0,0238). Requiere los ratios por zona del crudo A1 y actas firmadas | 📌 `GOBERNANZA-DATASET.md` §4 |
| 2 | Comprobante: no existe umbral estático que separe textura-en-fotos (0,052-0,089) de trazo fino real (0,0087) | **No tocar 0,0035.** Vías: recalibrar `a_real` solo sobre la rúbrica, o portar el método v2 de fondo local al medidor por recorte | 📌 ídem; pendiente con fotos |
| 3 | Dataset con etiquetas mentirosas y duplicados (`firmas-vacias-02/03` llevan firma; `recibo-impreso-01/02` duplicados md5; datalab del comprobante duplicado del recibo; EXIF orientation 6) | Inventario y correcciones documentadas; el dataset físico no se toca desde aquí | 📌 `GOBERNANZA-DATASET.md` §1-§3 |
| 4 | El `.md` no sostiene la puerta matemática de la cifra repartidora | Reglas tipográficas de actas + asociación etiqueta↔valor geométrica implementadas; PP-DocLayout S queda por conectar | 📌 segunda ola |
| 5 | chandra-convert fuera del repo | Integración oficial declarada por el dueño: `packages/scanner-core/conversion/` + exportación en el historial de Tamiz | ✅ integrado |
| 6 | 0 % FR con molde genérico en fotos (matcher simplificado) | Re-test con el matcher completo de producción | 📌 pendiente |
| 7 | Orden de lectura / `tipo_tasa` del convertidor | Extractor v2 por proximidad geométrica (la toma `vac-03` demuestra que el OCR puede invertir etiqueta/valor) | 📌 segunda ola |

## 10. Lecciones que salieron de la corrida

Seis candidatas; las tres primeras ya están en `lessons/` (P12, P3 y la receta de
calibración), el resto vive aquí hasta que otro patrón las repita:

1. **OOM-sandbox en arneses largos:** con cgroup 4 GB la memoria WASM del renderer de
   Chrome NO retorna al OS tras `Page.reload`. El único reciclaje fiable es matar el
   proceso completo y reinyectar estado (plan determinista ⇒ checkpoint cada N corridas,
   `idx = nº resultados`). Sin esto el arnés muere a las ~30 corridas (medido); con él,
   cada 12.
2. **El matcher de anclas sobre texto RapidOCR suelda etiqueta+valor**
   («Fecha:02 defebrero de2026»): un matcher por tokens/espacios falla; hay que cortar
   sub-tokens por frontera no-alfanumérica + contención de línea.
3. **Umbral de tinta por familia:** un umbral calibrado sobre escaneado limpio es
   invisible para la textura del papel impreso en fotos. La regla
   `max(sin) < 0,5×min(con)` debe verificarse SIEMPRE sobre la toma real más sucia y con
   zonas que no incluyan texto impreso vecino.
4. **Nomenclatura confirmada en corrida:** `4.0.0_fast` (2,0 MB gz) vs `4.0.0_best`
   (11,7 MB gz, SHA `724c20ba…`) — el best real pesa 5,9× y solo se justifica en recortes.
5. **Manuscritos:** el método v2 llega a 10/10 pero con margen de 0,0018 (sombra 0,0197
   vs firma 0,0215).
6. **Granularidad de bloques:** el matching uno-a-uno contra un GT de bloques semánticos
   se penaliza a sí mismo cuando el convertidor agrupa párrafos.

## 11. Cómo reproducir

```bash
# Agente 1 — arnés CDP en navegador (262 corridas)
cd scripts/entrega/bench-ocr && bun install
bun preparar.mjs                                 # SHA-256 de los 11 assets + bun build → public/_bench/
bun bench-ocr.mjs                                # → resultados-motores.json + resumen
bun bench-ocr.mjs --reanudar <parcial.json>      # reanuda tras corte
bun bench-ocr.mjs --solo-analisis <crudo.json>   # solo fase análisis (regenera el resumen sin re-OCR)

# Agente 2 — arnés mínimo en Node + Python: ver LEEME-RESULTADOS.md
```

Los `.json` de `salidas/` son datos medidos, no prosa: no se reescriben al consolidar.
El dataset real NUNCA se sube a git; las salidas de texto versionadas aquí tampoco
contienen imágenes. Antes de tocar el dataset, el checklist de regeneración está en
`GOBERNANZA-DATASET.md` §6.
