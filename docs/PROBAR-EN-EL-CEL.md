# Probar en el celular: guía → chat con 2 fotos → molde → Tamiz → escanear

Ciclo completo que se quiere validar:

1. La persona **descarga la guía** desde Tamiz (celular).
2. En su chat de IA adjunta **la guía + 2 fotos del mismo documento con datos
   distintos**; la IA analiza fijo vs variable y **recomienda qué campos son
   obligatorios**; la persona confirma.
3. La IA entrega el **`.molde.json` descargable**.
4. El molde se **carga en Tamiz** (archivo o pegado) y queda activo en el
   dispositivo.
5. Se escanea un papel real: Tamiz **identifica** el documento y **muestra los
   datos extraídos** por campo.

## Antes de salir (en el PC)

1. Servidor de Tamiz corriendo (escucha en todas las interfaces):

   ```bash
   cd apps/tamiz && bun run dev     # http://0.0.0.0:3100
   ```

   Comprobación rápida: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3100/` → `200`.

2. IP del PC en la LAN (celular y PC en el MISMO Wi-Fi):

   ```bash
   ipconfig | grep IPv4      # Windows: buscar "Dirección IPv4"
   ```

   El 28-11-2026 el equipo reportaba `192.168.1.8` y `192.168.1.7` (usar el de
   la interfaz Wi-Fi, no `192.168.56.1` que es virtual).

3. La guía se sirve para descarga en `http://<IP>:3100/guia/molde-universal-chat.md`
   (y hay copia idéntica en `docs/PROMPT-MOLDE-CHAT.md`, verificada por test).

4. Moldes de ejemplo servidos (para probar sin chat):

   - `http://<IP>:3100/ejemplos/recibo-chat.molde.json`
   - `http://<IP>:3100/ejemplos/recibo-agente-v4.molde.json` ← el que salió del
     ciclo real con el chat: 5/5 papeles identificados y 5-7/8 campos `ok` en
     las fotos del corpus, con 0 falsos `ok`. Es el punto de partida más
     rápido para ver la segunda ronda funcionando.
   - `http://<IP>:3100/ejemplos/minimo-chat.molde.json`

   Junto con `public/moldes/recibo_pago.molde.json` de control, los tres pasan
   `esMoldeUniversal` del contrato v3.4.0.

## Con qué imágenes se prueba

Dueño, 2026-12-05: **«vamos a trabajar con imágenes reales importadas, para no
crear más demos»**. Regla permanente: una verificación en el A56 se hace con
fotos de papel real que existan en disco. **No** generar recortes ni variantes
sintéticas (ni con `sharp`, ni con `ImageGen`): un `PASS` sacado de un collage
fabricado por nosotros mismos no prueba nada del mundo real.

Las seis reales servidas por el dev server, todas verificadas `200` en
`http://localhost:3120/dev-fixtures/<nombre>` desde el PC (el teléfono llega por
`adb reverse tcp:3100 tcp:3120`):

| Archivo | Qué es |
|---|---|
| `recibo-limpia3.jpg` | recibo de pago, plano y legible |
| `recibo-orig3.jpg` | el mismo papel, foto original (peor) |
| `recibo-en-mesa.png` | recibo sobre mesa, perspectiva |
| `imp-recibo-a-impreso-firmas-vacias-01.jpg` | impreso, firmas en blanco |
| `comprobante-limpia4.jpg` | comprobante de entrega |
| `acta-e14-pag1.png` | acta E-14, página 1 |

Están en `apps/tamiz/public/dev-fixtures/`, carpeta **gitignoreada**
(`.gitignore:104`): son locales, nunca versionadas, y por eso hay que
comprobarlas en disco antes de un lote — el banco no debe pedir JPGs que no
existen (así nació el `404` fantasma de `reales-variantes/`, ya eliminado).
Las listas vivas son `FIXTURES` en `scripts/entrega/ancla-local-a56.mjs`,
`FOTOS_DEFAULT` en `scripts/entrega/medir-fases-a56.mjs` y `PildoraEstados.tsx:32-37`.

## Pasos en el celular

1. Abrir `http://<IP>:3100` en Chrome (Android) o Safari (iPhone). Sin HTTPS:
   la cámara nativa del escáner funciona igual (ver límites abajo).
2. Tamiz → RESUMEN → tarjeta «Cargar Molde .JSON» → **«Descargar guía para el
   chat (.md)»**. El archivo queda en Descargas del teléfono.
3. En Gemini/Copilot/Claude:
   - Adjuntar la guía descargada (o pegar su contenido completo).
   - Adjuntar **2 fotos del mismo documento con datos distintos** (misma cara,
     otra fecha/número/importe). Si el chat solo acepta una foto por mensaje,
     envíalas en dos mensajes seguidos.
   - Responder la **FASE A**: la IA debe mostrar la tabla fijo vs variable, los
     campos propuestos y su recomendación de obligatorios; decidan juntos.
   - Con la confirmación, la IA entrega la **FASE B**: bloque `json` único y,
     si el chat lo permite, el archivo `<documento>.molde.json` descargable.
4. Cargar el molde en Tamiz:
   - Con archivo: guardar/descargar el `.molde.json` del chat →
     «Seleccionar archivo local».
   - Rápido: copiar el bloque JSON → desplegar **«o pega el JSON (generado por
     un chat de IA)»** → pegar → **Usar JSON pegado**.
   - Esperado: `MOLDE ACTIVO: <nombre> (⟨N⟩ KB)` en verde y la tarjeta «Molde
     vinculado al dispositivo» con el nombre y el conteo de campos.
5. Tarjeta del molde → **Probar** → fotografiar el papel con la cámara nativa
   (`input capture="environment"`). Leer el veredicto y **los datos extraídos
   campo por campo**.
6. Si quedaron campos sin leer: en el panel de verificación pulsa
   **«COPIAR DIAGNÓSTICO PARA EL CHAT»** y pega el portapapeles en el chat tal
   cual (pide que corrija **solo** lo listado). Ese texto ya trae el valor que
   Tamiz mostró y sus banderas por cada campo fallido, que es exactamente lo
   que la IA necesita para mover el faro o el `patron`. En `http://<IP>` el
   portapapeles suele estar cerrado por no ser contexto seguro: en ese caso
   Tamiz muestra el texto en una caja seleccionable y lo copias a mano (o usas
   `adb reverse tcp:3100 tcp:3100` y `http://localhost:3100`).

## Qué significa éxito (y qué no)

- Éxito mínimo: el papel **se identifica** (anclas encontradas), cada campo
  **muestra el dato leído** o queda con su bandera («no encontrado» / «requiere
  revisión»); NUNCA un `ok` sin lectura real.
- Veredictos posibles: ÓPTIMA / ADVERTENCIA / EN_REVISION_HUMANA («NO SE PUDO
  VERIFICAR») / RECHAZADA. Un `requiere_revision` honesto cuenta como correcto
  si el papel de verdad era dudoso.
- Fallo real = **falso ok** (valor inventado o campo «ok» sin trazo/texto),
  o identificación imposible con bandera equivocada. Anotar: teléfono, papel,
  anclas ausentes reportadas y `zona_busqueda` del campo fallido → volver al
  chat pegándole la lista de errores/banderas para corregir el molde.

## Si el molde es rechazado al cargarlo

Tamiz devuelve la lista exacta de errores del contrato (p. ej. «ancla.texto es
obligatorio», «zona_busqueda fuera de página», «respaldos: id inexistente»).
Pegarla en el chat y pedir la corrección: es el bucle barato esperado, no un
fallo de la app.

## Límites honestos de esta prueba por LAN

| Función | `http://192.168.x.x` (LAN) | Por qué |
| --- | --- | --- |
| Descargar la guía `.md` | ✅ | archivo estático |
| Pegar/importar molde **plano** (JSON del chat) | ✅ | no usa `crypto.subtle` |
| Importar sobre **con checksum** (`{molde, checksum}`) | ❌ «requiere HTTPS o localhost» | `crypto.subtle` solo existe en contexto seguro |
| Escanear con cámara nativa | ✅ | `<input capture>` no requiere contexto seguro |
| QR de Panel DEV (BarcodeDetector/getUserMedia) | ❌ | `getUserMedia` exige contexto seguro |
| Guardado (localStorage/IndexedDB) | ✅ | disponible en http |

Si se necesita contexto seguro completo (checksum, QR), con el celular
conectado por USB:

```bash
adb reverse tcp:3100 tcp:3100
# y abrir http://localhost:3100 en el navegador del celular
```

`localhost` cuenta como seguro: checksum y cámara web funcionan.

## Para el reporte de la prueba

Anotar por cada papel: modelo del teléfono, veredicto, campos con valor leído /
`requiere_revision` / `no_encontrado`, banderas mostradas, y si hubo algún falso
ok con la evidencia (foto + valor leído). Con eso se decide si se corrige el
prompt, el molde o el motor — nunca al revés.

## Apagar / reiniciar

`Ctrl+C` en la terminal del `bun run dev`. Si el puerto quedó ocupado:
`netstat -ano | grep 3100` y terminar el PID correspondiente.