---
id: "recibo-arnes-votos-2026-12-03"
plantilla: "recibo de pago (molde de Studio, autoría sobre hoja impresa)"
tipo_documento: "recibo_pago"
condicion: "dos fotos reales del MISMO formato con datos distintos (número, importe, nombre, fecha)"
herramientas_usadas: ["votosAnclasRef", "vocabDeRotulos", "ocurrenciasDeFrase", "votosRefDelMolde", "proyectarPorArnes"]
version_motor: "d1986d0 + filtro de anclas (2026-12-03)"
resultado: "fallo_robustez"
campos_fallidos: []
metrica: { votos_empaquetados_antes: 103, votos_del_papel_antes: 84, votos_que_casaban_en_otro_recibo: 26, votos_con_filtro: 7, votos_que_casan_en_foto_real: 3, emparejar_ms_antes: 1.61, emparejar_ms_despues: 0.7 }
---

## Problema observado

El arnés geométrico subió la confianza de proyección de 0,83 a 0,97 al aceptar
los votos empaquetados desde el OCR de la hoja de referencia. La ganancia era
falsa en su mayor parte: la hoja de referencia que usa Studio **es un recibo ya
impreso con sus datos**, así que `votosDesdeOcrRef` metió 103 votos de los
cuales 84 eran contenido de un documento concreto (nombre, importe, número de
documento, IBAN, fecha). Los 43 votos marcados `senalada` —peso doble en
`ajustarAfin`— eran casi todos *valor*, no rótulo. Prueba de generalización:
otro recibo del mismo formato solo hacía casar **26 de 103** votos.

## Causa raíz

`proyectarPorArnes` ajusta el afín por mínimos cuadrados ponderados sobre los
pares que le den (`universal-engine.ts`, `ajustarAfin`). Nadie filtraba el
conjunto de textos: el productor de Studio emitía *todas* las palabras del OCR
de la referencia y el motor las aceptaba tal cual. Es memoria de documento
conduciendo la geometría de todos los papeles del formato — la regla 6 del
criterio de `AGENTS.md`, versión geométrica.

## Qué funcionó / qué no

- ✅ `vocabDeRotulos(molde, pagina)` ya era el vocabulario canónico de texto
  fijo del molde; usarlo como **única** fuente del paquete deja el diseño igual
  y cierra el agujero sin tocar la fórmula del afín.
- ✅ El experimento decisivo, fijado como test
  (`packages/scanner-core/molde/votos-ref-anclas.test.ts`): con dos fotos del
  mismo layout y otros datos, el paquete crudo produce pares **distintos**
  (`expect(a).not.toEqual(b)`); el paquete de anclas produce pares **idénticos**.
- ✅ Posición medida, texto declarado: el `rect` sigue saliendo de `buscarAncla`
  sobre el OCR de la referencia; solo cambia *qué* se vota.
- ❌ Confiar en la métrica de confianza: `confProyeccion` sube igual con votos
  ilegítimos, porque el afín se ajusta a lo que le des. Sin la corrida cruzada
  (otro papel del mismo formato) el número no denuncia nada.
- ❌ El guard nominal del repo (`scripts/verificar-dato-personal.mjs`) dio verde
  con un molde que llevaba datos personales empaquetados: compara rutas, blobs y
  cuatro cédulas listas, no contenido derivado.

## Recomendación para próximas plantillas

Los votos del arnés se **construyen** desde las anclas declaradas
(`votosAnclasRef`) y el motor **readmite** solo cadenas declaradas
(`votosRefDelMolde` + `normTxt`): el JSON del molde no decide qué vota, decide
la autoría. Coste honesto medido: el recibo real pasa de 103 votos a ~7, y la
esquina inferior derecha pierde soporte textual — se recupera declarando allí
una ancla del formato (`ancla.rect`, o el `rotuloHermano` del motor), nunca con
la palabra del papel. Antes de dar por buena una subida de `confProyeccion`,
correr dos papeles del mismo formato con datos distintos y exigir los mismos
pares.

## Medido en escritorio con las fotos reales del dueño

Cuatro corridas en Chrome headless por CDP (puerto y perfil propios, Tamiz
`localhost:3100`; el teléfono quedó fuera del banco, lo lleva otro agente):

| hoja | anclas del arnés | conf | residuo | votos que casan | campos OK |
| --- | --- | --- | --- | --- | --- |
| recibo A · foto 1 | 9 | 0.89 | 0.004 | 3 | 4/9 |
| recibo A · foto 2 | 9 | 0.89 | 0.003 | 3 | 6/9 |
| recibo A · foto 3 | 8 | 0.88 | 0.006 | 3 | 7/9 |
| recibo B (otros datos) | 8 | 0.88 | 0.004 | 2 | 7/9 |

Salió lo que tenía que salir: el recibo B saca **su propio** importe, su fecha y
sus nombres del OCR de su foto — el paquete son 7 rótulos fijos y ni un carácter
de contenido; ningún campo verde apoya su veredicto en una inferencia del motor
(0 falsos `ok`, revisando la letra pequeña campo a campo); y las firmas siguen el
píxel (0,1 % de tinta → `PENDIENTE DE FIRMA`). Coste del emparejador por escaneo:
1,61 ms con los 103 votos del papel → 0,70 ms con los 7 declarados. Frente al
molde sin `votosRef` (6 anclas · conf 0,83), el paquete de anclas sube a
9 anclas · 0,89 sin memoria; el paquete viejo de palabras del papel ya no entra:
la readmisión lo deja en `votos 0`.

Queda abierto, medido y no tapado: de los 7 votos solo casan 3 en foto (las
etiquetas recortadas o giradas no las encuentra la búsqueda exacta), y dos fotos
del mismo papel marcan `DILIGENCIADO` con 7 % de tinta en una caja que el molde
declara vacía — la heurística de tinta confunde un trazo con una firma, que es
otro bug y no memoria.
