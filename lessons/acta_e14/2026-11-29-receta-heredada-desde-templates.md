---
id: "acta_e14-referencia-2026-11-29"
plantilla: "acta_e_14_exterior_consul_embajado"
tipo_documento: "acta_e14"
condicion: "escaneo de referencia 2 páginas (Nairobi 515) + variantes reales de consulado"
herramientas_usadas: ["ancla_relativa", "ancla_respaldo", "ancla.rect", "desambiguadores", "umbral_tinta", "validacion_aritmetica", "layout_pp_doclayout"]
version_motor: "post-FASE 5/6 (arnés geométrico + huella)"
resultado: "exitoso"
campos_fallidos: []
metrica: { veredictos_ok: "21/21 con manuscritos en requiere_revision", zonas_correctas: "15 p1 + 6 p2" }
---

# Receta heredada de `TEMPLATES.md` antes de su retirada (2026-11-29)

Ficha de rescate. `MOLDE-SPEC.md` y `TEMPLATES.md` se retiraron el 2026-11-29
porque los moldes y las plantillas se rehacen desde cero. Aquí queda lo que ya
estaba **medido**, no lo que era opinión. El catálogo de herramientas no se
copió: vive en `docs/MOLDE-UNIVERSAL.md` §5-§6 y en
`apps/molde-studio/docs/FORMATO-MOLDE.md`.

## Regla nueva que sustituye a los dos documentos

**Un molde solo se documenta cuando sirve.** Nada de spec anticipada: se
escribe una entrada cuando el molde pasó Verificación con nota ≥98 **contra
todas sus variantes** y además fue verificado en Tamiz (no solo en Studio).
Mientras eso no ocurra, el molde está en `validando` y no tiene ficha.

## Problema observado

El acta E-14 exterior (21 campos, 4 firmas, 15 en pág. 1 y 6 en pág. 2) tenía
falsos positivos de firma por confusión de etiquetas numeradas, y los
manuscritos necesitaban una política honesta en vez de un umbral optimista.

## Causa raíz

Las etiquetas `FIRMA JURADO 1..4` difieren solo en un dígito. El matcher difuso
(tolerancia 35% + penalización de posición suave) aceptaba la vecina con score
0.72-0.77 y desplazaba la zona en silencio → veredicto `ok` sobre el crop de
otro campo. Ver P1 y P8 en `lessons/INDEX.md`.

## Qué funcionó / qué no

- ✅ **Desambiguadores de columna en las 4 firmas** (`JURADO 3/4/1/2`). La
  etiqueta de la MISMA columna está a ~0.07 normalizado; la de la otra banda a
  ~0.45, fuera del radio 0.3. Con eso el caso cae a referencia/revisión.
- ✅ **Umbral de tinta calibrado en 0.018** con banda de indeterminación
  0.6x-1.4x → `requiere_revision` en el borde. Honestidad por diseño.
- ✅ **Cierre aritmético** `suma_total == votos_*`, degradando a "no evaluable"
  si falta cualquier operando (nunca a `ok`).
- ✅ Rect de referencia (`ancla.rect`) en TODOS los campos, como fallback cuando
  el OCR pierde la etiqueta.
- ❌ Confiar del match difuso solo en bloques numerados.
- ❌ Calibrar el umbral con una corrida donde no hay ninguna casilla **vacía
  medida** (guarda F4-1: `motivo: 'sin_celdas_vacias'`, no se sugiere nada).
- ❌ Pretender leer los manuscritos (votos, suma): Tesseract no los lee y es
  comportamiento correcto, no bug (P4).

## Criterios de aprobación que se conservan de `MOLDE-SPEC.md` §3

Medibles, no de opinión:

- [ ] Ningún campo resuelve el mismo rect que otro (`ancla_colision` = 0).
- [ ] Todo campo obligatorio tiene ancla + respaldo, o ancla + `desambiguadores`.
- [ ] Probado contra ≥3 ejemplos reales, incluido 1 «difícil» (foto de celular,
      escaneo torcido, iluminación variable).
- [ ] Tasa de `requiere_revision` explicable (no >20% sin causa documentada).
- [ ] Sin falsos positivos en campos críticos (firmas, totales).
- [ ] Separación de clases de tinta: `max(sin tinta) < 0.5 × min(con tinta)`.

## Límites conocidos del acta E-14

Los manuscritos (votos y suma) **siempre** requieren revisión humana. La
calibración de umbral exige una corrida con la casilla vacía medida. El layout
`v1` (28 reglas con cajas normalizadas) alimenta el gate estructural de Tamiz:
su orden de declaración es semántico (`ADR-0001`), no se reordena.

## Recomendación para las plantillas nuevas

`recibo_pago` y `comprobante_entrega` están en `validando`. Antes de escribirles
ficha: verificarlas en Tamiz contra las variantes `pag-01..03` de
`apps/molde-studio/public/moldes-genericos/`. Lección de la familia de papeles
(P9): **una sola plantilla sembrada por familia**, y el ratio de anclas responde
«¿es este papel?», no «¿este papel extrae bien?».
