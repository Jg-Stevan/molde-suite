---
id: "recibo-pago-catalogo-vs-studio-2026-12-09"
plantilla: "recibo_pago_copia v3.8.3-linea (Studio) / v3.8.4-linea (catálogo)"
tipo_documento: "recibo_pago"
condicion: "preparación del molde para dejarlo en el remoto; barrido de 4 hojas en el Galaxy A56 físico por CDP"
herramientas_usadas: [catalogo_empaquetado, geometriaRef, enrutamiento_por_ratio, ancla_respaldo, patron, limpiar_valor]
version_motor: "8d40beb"
resultado: "fallo_procesos_detectado_antes_de_publicar"
campos_fallidos: ["campo_z4d3sy", "campo_g7zzyc", "campo_pzzwz8", "firma_emisor"]
metrica: { campos_distintos_entre_studio_y_catalogo: 3, filas_de_la_biblioteca: 2, veredictos_del_barrido_valido: 0 }
---

## Problema observado

Orden del dueño: subir el molde recalibrado al remoto. Al diffear **campo por campo** el molde de
Studio contra el `.molde.json` empaquetado del catálogo apareció lo contrario de lo que se
esperaba: el archivo del repo iba **por delante** de Studio en tres campos — `Forma de pago` con
el suelo de 3 caracteres y el corte del leader, y las dos `Identificación de la empresa …` con las
anclas cruzadas «con RUT»/«con CIF» y su respaldo. Studio, en cambio, era el único con
`firma_emisor`. Ninguno de los dos era el molde bueno: **el bueno era el merge**.

Y en el teléfono, el primer barrido no midió nada de lo que se probaba: `elegirCandidato`
(`apps/tamiz/src/lib/documento/molde/enrutamiento.ts`) gana por `ratioAnclas`, no por orden, y una
fila vieja de 15 campos (sin tinta) sacó 0,889 contra 0,857 del molde recién activado. El informe
decía `total: 15` y no listaba la firma.

## Causa raíz

Dos cosas distintas:

1. Las correcciones medidas en el dispositivo se aplicaban **sobre el archivo empaquetado**, sin
   volver a Studio, así que la fuente de autoría quedó desincronizada respecto de su propio catálogo.
2. El catálogo empaquetado llevaba `paginasRef` (forma portable de Studio) y **no** `geometriaRef`.
   `votosRefPorPaginaDe` (`universal-types.ts`) lee solo `geometriaRef`: empaquetado, el molde
   llegaba al teléfono con cero votos de referencia para el arnés geométrico.

## Qué funcionó / qué no

- ✅ Diff estructural (ancla, respaldo, patrón, limpiar, extracción, zona) antes de escribir: sin
  eso se hubiera subido un molde que **revertía** el arreglo de la regla 9 ya publicado.
- ✅ Fusionar hacia Studio (fuente de autoría) y re-exportar con `sinAutoria`: el catálogo quedó en
  `3.9.0-firma-izq` con 18 campos, `geometriaRef` de 7 rótulos y la firma declarada.
- ✅ `CATALOGO_VERSION` 8 → 9, con la causa escrita, para que los dispositivos re-siembren.
- ✅ Alinear las filas de la biblioteca del teléfono antes de medir (volcado previo a `Temp/`), y
  verificar en la propia página qué molde usó el motor (`[molde] candidato del router`).
- ❌ Confiar en «el molde activo es el candidato 0»: el orden solo desempata. Un activar no
  garantiza usar.
- ❌ Dar por bueno un barrido sin comprobar el `total` de campos contra el molde: 15 vs 18 delataba
  que se medía otra cosa.

## Recomendación para próximas plantillas

Antes de publicar un molde, difear el archivo empaquetado contra la fila de Studio campo por campo
y leer el `total` del informe del dispositivo: si el número de campos no coincide con el molde que
se cree activo, la corrida no mide lo que se cree. Y un catálogo que quiere alimentar el arnés
geométrico tiene que traer `geometriaRef` — `paginasRef` es autoría y no viaja.
