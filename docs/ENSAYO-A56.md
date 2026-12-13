# Ensayo con cámara del A56

## Importación previa en el A56 · 13 de diciembre de 2026

**PASÓ la importación.** Chrome del SM-A566E recibió las dos fotos 03 mediante el control de archivo de Tamiz por depuración inalámbrica. El recibo 2.7.19 y la entrega 1.4.8 dieron 100 % en la interfaz, con clasificación automática entre fotos. Se cotejaron los identificadores y la fecha manuscrita. El porcentaje indica el veredicto de Tamiz. Hubo diferencias de espaciado y puntuación en el concepto del recibo.

Se retiró el puente al servidor web tras importar, con el proxy desconectado. Al cerrar la pestaña y abrir otra en el mismo origen 3112 reaparecieron los dos pendientes. Al conectar solo el proxy del lote A56IMP, Tamiz confirmó ambas entregas y vació la cola. GLPI pasó de estado 4 sin documentos a estado 6 con un adjunto por ticket. Se descargaron y decodificaron en memoria el documento 17 del [recibo 34](http://localhost:8080/front/ticket.form.php?id=34) de 1352 × 1798 y el 18 de la [entrega 35](http://localhost:8080/front/ticket.form.php?id=35) de 1358 × 1744.

**Pendiente de cámara.** En 3112 puede haber dos confirmaciones previas. Comprueba los números nuevos y el cambio de pendientes. Falta probar el cierre completo de Chrome con ambas fotos de cámara en cola.

## Conexión inalámbrica

Con la depuración inalámbrica ya autorizada, ejecuta `C:\platform-tools\adb.exe devices -l`. Copia la primera columna de la fila del A56 en `$env:TAMIZ_ADB_SERIE` en cada terminal. También puedes añadir `-Serie 'identificador'` a cada comando. Comprobar verifica el modelo y muestra los puentes. Sin serie se mantiene la selección USB para preparar y reconectar.

Para probar sin red, detén el servidor y ejecuta Retirar antes de apagar el wifi. Al restaurar el wifi comprueba la serie de nuevo antes de Reconectar. Si cambia, actualízala. Con el wifi activo y los puentes retirados solo se simula la pérdida de acceso a los servicios locales.

## Antes de fotografiar

Usa las dos hojas ficticias firmadas que corresponden a las fotos 03 de las carpetas `real`. El nombre del JPG dice «firmas vacías» aunque las fotos muestran trazos. Comprueba las hojas físicas antes de empezar. Reserva el segundo par de tickets para tu propia repetición.

| Pasada | Dirección en Chrome del A56 | Recibo | Entrega |
| --- | --- | --- | --- |
| A56CAM | http://127.0.0.1:3112/ | [30](http://localhost:8080/front/ticket.form.php?id=30) | [31](http://localhost:8080/front/ticket.form.php?id=31) |
| REPETIR | http://127.0.0.1:3113/ | [32](http://localhost:8080/front/ticket.form.php?id=32) | [33](http://localhost:8080/front/ticket.form.php?id=33) |

Los enlaces GLPI se abren en el computador. Los cuatro tickets estaban en espera y sin adjuntos al prepararlos. Antes de cada pasada comprueba otra vez el estado y toma nota del número. Si alguno ya fue usado, detén esa pasada. Cada origen mantiene una cola independiente. El lote del proxy limita la búsqueda a la pasada. La clave del documento debe ser única en ese lote y el cliente debe coincidir.

## Qué revisar en las hojas y en Tamiz

Genera los moldes con `bun scripts/gestor/preparar-moldes-demo.ts --destino`. Los ensayos anteriores de importación usaron versiones más amplias. Repite las pruebas con estas versiones antes de aprobar la grabación.

- **Recibo 2.8.0 · 4 campos.** Número de recibo, documento del pagador y las dos firmas. Comprueba que el identificador corresponde al pagador y que se ven las dos firmas por separado.
- **Entrega 1.5.3 · 3 campos.** Número de operación, documento completo del comprador y firma del comprador o autorizado. La fecha manuscrita queda fuera de la validación. Los rótulos de firma y fecha, «Al firmar el comprobante», «IMPORTANTE», «Nombre y apellido» y «Teléfono» sirven de referencias para ubicar la firma. El nombre y el teléfono impresos no se usan como identificadores. La compilación 782996bd564e8aa9 ajusta la escala de ambos ejes con cuatro o más referencias concordantes.
- Los rótulos de otros campos ayudan a ubicar las firmas. El envío exige que el número identifique un solo ticket autorizado y que coincida el documento del cliente. El cliente por sí solo puede tener varias operaciones.
- Tapa una firma con papel blanco y repite con el número de operación tapado. En ambos casos la cola debe conservar su conteo inicial. Si aumenta, deja el proxy apagado y detén la prueba.
- La presencia de trazos no acredita la identidad del firmante. Compara el resultado con cada hoja. Una lectura incorrecta marcada OK impide dar luz verde.

## Dos fotos del mismo número

Desde la compilación `8b0e5ac0a0758edd`, dos fotos distintas con el mismo número quedan en pausa. Abre la cola, pulsa «Ver foto» en cada fila y compara la legibilidad de los datos y las firmas. Cancela únicamente la toma que quieras descartar. La última toma se enviará al recuperar la conexión si cumple los controles. Si no puedes distinguirlas, conserva ambas. Una foto idéntica del mismo cliente y operación se agrupa automáticamente. Los demás números continúan su entrega.

Si GLPI ya tiene una captura de Tamiz diferente, el proxy retiene la nueva para revisión. No canceles la primera cuando GLPI aún esté confirmando su adjunto.

## Pasos reproducibles

1. En el PC, inicia Apache y MySQL de XAMPP. Usa PowerShell desde la raíz del proyecto. Conecta por USB un solo A56 desbloqueado y acepta la depuración en el teléfono. El script usa `C:\platform-tools\adb.exe` o `TAMIZ_ADB`. Los comandos de preparación y reconexión se ejecutan en terminales dedicadas.
2. Ejecuta el bloque siguiente. En la segunda pasada cambia A56CAM por REPETIR en **todos** los comandos. El script comprueba la versión e instala únicamente los dos JSON de reglas en Descargas. Mantén el servicio de entrega apagado.

```powershell
./scripts/gestor/ensayo-a56.ps1 -Lote A56CAM -Accion Comprobar
./scripts/gestor/ensayo-a56.ps1 -Lote A56CAM -Accion Preparar
```

3. Abre la dirección de la pasada en Chrome normal, permite la cámara y entra en Plantillas. Carga los dos archivos del lote desde Descargas. Revisa las versiones, espera «Motor disponible sin conexión» y confirma que la cola empieza vacía. Si aparece el aviso de nueva versión en la primera instalación, recarga antes de fotografiar.
4. Detén el servidor de preparación con Ctrl+C. Desconecta el cable para que ADB tampoco transporte tráfico. Activa modo avión y comprueba que el wifi esté apagado. Recarga Tamiz, comprueba que abre y toma las dos fotos físicas desde la cámara. Mantén toda la hoja visible y evita reflejos. No selecciones destino ni pulses Enviar. Abre el diagnóstico para cotejar campos y recortes antes de salir de cada documento.
5. Abre la cola. Debe mostrar un recibo y una entrega. Cierra Chrome completamente con los datos de la aplicación intactos. Vuelve a abrir la misma dirección sin conexión. Deben seguir los dos pendientes. En el PC ambos tickets todavía deben estar en espera y sin adjuntos.
6. Con Tamiz abierto, vuelve a conectar USB y autoriza el A56 si lo solicita. Desactiva el modo avión y recupera la red. Ejecuta el siguiente comando en una terminal dedicada. La contraseña se pide de forma oculta y se pasa al proxy solo por el entorno. No se introduce en Tamiz.

```powershell
./scripts/gestor/ensayo-a56.ps1 -Lote A56CAM -Accion Reconectar
```

7. Espera la entrega automática. Si tarda, no vuelvas a fotografiar. Expande la cola y verifica cero pendientes, dos confirmaciones y los mismos números de la tabla. En GLPI abre el único adjunto de cada ticket, comprueba que corresponde a la fotografía recién tomada y que ambos están cerrados. Si hay discrepancias, conserva la cola para revisar y detén el ensayo.
8. Detén el proxy con Ctrl+C. Retira los puentes de la pasada antes de cambiar de lote.

```powershell
./scripts/gestor/ensayo-a56.ps1 -Lote A56CAM -Accion Retirar
```

La grabación solo se aprueba después de que el dueño repita el recorrido con la cámara y el segundo par de tickets. Anota en la evidencia los números de tickets y adjuntos, versiones, estados y conteos. No guardes en el repositorio imágenes, recortes ni transcripciones del OCR.
