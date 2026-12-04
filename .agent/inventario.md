# Inventario del proyecto (scripts/inventario.ts)

> Determinista: sin timestamps, rutas relativas al repo, orden alfabético.
> Regenerar con `bun run scripts/inventario.ts`.
> Alcance: apps/tamiz/src, apps/molde-studio/src, packages, services. Solo destinos dentro del proyecto.

## 1. Qué llama cada función

Total: 5104 aristas.

- **apps/molde-studio/src/app/api/moldes/[id]/route.ts :: DELETE** → `protegerEscritura`
- **apps/molde-studio/src/app/api/moldes/[id]/route.ts :: PUT** → `esMoldeUniversal`, `protegerEscritura`
- **apps/molde-studio/src/app/api/moldes/route.ts :: POST** → `esMoldeUniversal`, `protegerEscritura`
- **apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts :: esLineaValida** → `esBbox`, `esNumero`
- **apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts :: GET** → `rutaSidecar`
- **apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts :: leerSidecar** → `rutaSidecar`
- **apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts :: PUT** → `dirUploads`, `esNumero`, `leerSidecar`, `normalizaExcluidas`, `normalizaSeñaladas`, `protegerEscritura`, `rutaSidecar`
- **apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts :: rutaSidecar** → `dirUploads`
- **apps/molde-studio/src/app/api/pruebas/[id]/route.ts :: DELETE** → `protegerEscritura`
- **apps/molde-studio/src/app/api/pruebas/[id]/route.ts :: PUT** → `protegerEscritura`
- **apps/molde-studio/src/app/api/pruebas/route.ts :: GET** → `parseFuenteUrls`
- **apps/molde-studio/src/app/api/pruebas/route.ts :: POST** → `protegerEscritura`
- **apps/molde-studio/src/app/api/upload/[[...file]]/route.ts :: GET** → `dirUploads`
- **apps/molde-studio/src/app/api/upload/[[...file]]/route.ts :: POST** → `dirUploads`, `extDeTipo`, `from`, `protegerEscritura`
- **apps/molde-studio/src/app/page.tsx :: Home** → `cargarMoldes`, `setPestana`, `setTheme`, `useStudio`
- **apps/molde-studio/src/components/studio/DeclararDatoResumen.tsx :: DeclararDatoResumen** → `onCerrar`, `onConfirmar`, `setModo`, `setRotulo`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: abrirMenuOcr** → `setOcrDestacada`, `setOcrMenu`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: actualizarCampo** → `setMoldeActual`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: ajustarZonaActivaAOcr** → `actualizarCampo`, `cerrarMenuOcr`, `rectDeLineaOcr`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: alternarModoTabla** → `setArrastreTabla`, `setModoTabla`, `setOcrDestacada`, `setOcrMenu`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: alternarOculto** → `setOcultos`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: alternarResumen** → `setResumenAbiertoPara`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: aplicarSugerenciaAncla** → `actualizarCampo`, `rectDeLineaOcr`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: cerrarMenuOcr** → `setOcrMenu`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: coordTabla** → `CLAMP`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: crearCampoDesdeOcr** → `cerrarMenuOcr`, `nuevoIdCampo`, `rectDeLineaOcr`, `setCampoSeleccionado`, `setMoldeActual`, `setPestanaDerecha`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: declararDatoDelResumen** → `agregarDeclaracion`, `campoDeclaradoDesdePalabras`, `setCampoSeleccionado`, `setDialogoDeclarar`, `setMoldeActual`, `setPestanaDerecha`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: duplicarCampo** → `nuevoIdCampo`, `setCampoSeleccionado`, `setMoldeActual`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: EditorTab** → `abrirMenuOcr`, `ajustarZonaActivaAOcr`, `alternarOculto`, `alternarPalabra`, `cambiarZoom`, `cerrarMenuOcr`, `CLAMP`, `crearCampoDesdeOcr`, `duplicarCampo`, `editDistancePonderada`, `eliminarCampo`, `eliminarLineaOcr`, `hexTipo`, `leerResumen`, `lineasEnFaro`, `normTxt`, `nuevoCampo`, `probarPlantilla`, `rectEditor`, `seleccionarCampo`, `setBusqueda`, `setCampoSeleccionado`, `setCoordenadas`, `setDialogoDeclarar`, `setFiltroTipo`, `setMapearOcr`, `setMoldeActual`, `setOcrDestacada`, `setOcrMenu`, `setPagina`, `setPalabrasMarcadas`, `setPestana`, `setPestanaDerecha`, `setResumenAbiertoPara`, `setSenalarTexto`, `setTablaDetectada`, `setTablaDialog`, `setTablaOpts`, `setVerAnclas`, `setVerEtiquetas`, `setVerGrid`, `setVerOcr`, `setZoom`, `textoMarcado`, `toast`, `usarLineaComoAncla`, `useArrastreZonas`, `useCapaOcr`, `useDiagnostico`, `useRecorteCampo`, `useRectRelacional`, `useReferenciaImagen`, `useStudio`, `useToast`, `useUmbralSugerido`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: eliminarCampo** → `setCampoSeleccionado`, `setMoldeActual`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: eliminarLineaOcr** → `setOcrDestacada`, `setOcrExcluidas`, `setOcrMenu`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: eliminarVaciasOcr** → `setOcrExcluidas`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: fortalecerCampo** → `actualizarCampo`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: fortalecerTodo** → `setMoldeActual`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: generarCamposTabla** → `nuevoIdCampo`, `setModoTabla`, `setMoldeActual`, `setTablaDetectada`, `setTablaDialog`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: guardar** → `erroresMolde`, `guardarMoldeActual`, `setGuardando`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: leerResumen** → `resumirImagenEditor`, `setResumenEditor`, `setResumenError`, `setResumenEstado`, `setResumenLeyendo`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: nuevoCampo** → `nuevoIdCampo`, `setCampoSeleccionado`, `setMoldeActual`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: onKey** → `setArrastreTabla`, `setModoTabla`, `setOcrMenu`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: onPointerDownTabla** → `coordTabla`, `setArrastreTabla`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: onPointerMoveTabla** → `coordTabla`, `setArrastreTabla`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: onPointerUpTabla** → `canvasMotorDe`, `detectarTablaCompleta`, `setArrastreTabla`, `setTablaDetectada`, `setTablaDialog`, `setTablaOpts`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: probarPlantilla** → `cargarPruebas`, `guardarMoldeActual`, `setPestana`, `setProbando`, `setPruebaId`, `solicitarReejecucion`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: restaurarLineasOcr** → `setOcrExcluidas`, `toast`
- **apps/molde-studio/src/components/studio/EditorTab.tsx :: usarLineaComoAncla** → `actualizarCampo`, `cerrarMenuOcr`, `rectDeLineaOcr`, `setPestanaDerecha`, `toast`
- **apps/molde-studio/src/components/studio/hooks/useArrastreZonas.ts :: onPointerMoveZona** → `CLAMP`, `clampZona`, `setMoldeActual`
- **apps/molde-studio/src/components/studio/hooks/useArrastreZonas.ts :: useArrastreZonas** → `seleccionarCampo`
- **apps/molde-studio/src/components/studio/hooks/useCapaOcr.ts :: alternarPalabra** → `setPalabrasMarcadas`
- **apps/molde-studio/src/components/studio/hooks/useCapaOcr.ts :: reconocerTexto** → `setMapearOcr`, `setOcrIntento`, `setSenalarTexto`, `setVerOcr`, `toast`
- **apps/molde-studio/src/components/studio/hooks/useCapaOcr.ts :: useCapaOcr** → `anotarOcrEnMolde`, `canvasMotorDe`, `cargarOcr`, `guardarAnotaciones`, `guardarOcr`, `ocrLines`, `ocrRefDe`, `setMoldeActual`, `setOcrCapa`, `setOcrError`, `setOcrEstado`, `setOcrExcluidas`, `setOcrProgreso`, `setOcrProgress`, `setPalabrasMarcadas`, `toast`, `useToast`, `uuidDeImagen`
- **apps/molde-studio/src/components/studio/hooks/useDiagnostico.ts :: useDiagnostico** → `auditarCamposPagina`
- **apps/molde-studio/src/components/studio/hooks/useRecorteCampo.ts :: useRecorteCampo** → `canvasDe`, `rectEditor`, `setCropDims`, `setCropPreview`
- **apps/molde-studio/src/components/studio/hooks/useRectRelacional.ts :: probarFaroRelacional** → `canvasMotorDe`, `resolverRectRelacional`, `setPruebaRelacional`, `toast`
- **apps/molde-studio/src/components/studio/hooks/useRectRelacional.ts :: useRectRelacional** → `setPruebaRelacional`, `useToast`
- **apps/molde-studio/src/components/studio/hooks/useReferenciaImagen.ts :: subirImagen** → `renderDocumento`, `setMoldeActual`, `setSubiendo`, `subirArchivo`, `toast`
- **apps/molde-studio/src/components/studio/hooks/useReferenciaImagen.ts :: useReferenciaImagen** → `useToast`, `useUrlResuelta`
- **apps/molde-studio/src/components/studio/hooks/useUmbralSugerido.ts :: sugerirUmbralClick** → `medicion`, `obtenerPrueba`, `onUpdate`, `sugerirUmbralClustering`, `toast`
- **apps/molde-studio/src/components/studio/hooks/useUmbralSugerido.ts :: useUmbralSugerido** → `useToast`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: (módulo)** → `configurarModelo`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: abrirRegla** → `setAbierto`, `setDivCortes`, `setDivEtiquetas`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: anadirReglaManual** → `abrirRegla`, `nuevoIdRegla`, `setBorrador`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: aplicarDividir** → `cortesValidos`, `mutarRegla`, `parseDecimales`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: BloqueOverlay** → `cn`, `onClick`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: BotonIcono** → `cn`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: confirmarNuevoCampo** → `mutarRegla`, `nuevoIdCampo`, `setCamposNuevos`, `setNuevoCampoEtiqueta`, `setNuevoCampoPara`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: correrDeteccion** → `clamp01`, `crearDetectorLayout`, `detectar`, `esCanonica`, `normalizarClase`, `toast`, `urlACanvas`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: crearDesdeCampos** → `setBorrador`, `toast`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: descartar** → `setAbierto`, `setBorrador`, `setFusionFuente`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: detectarEstructura** → `clamp01`, `comoXYXY`, `contenidoEn`, `correrDeteccion`, `esCanonica`, `iou`, `normalizarClase`, `nuevoIdRegla`, `setBorrador`, `setDet`, `setDetectando`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: estadoChip** → `cn`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: fusionar** → `nuevoIdRegla`, `setAbierto`, `setBorrador`, `setFusionFuente`, `unirRect`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: guardar** → `onCamposNuevos`, `onGuardarLayout`, `setCamposNuevos`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: LayoutAssistant** → `aplicarDividir`, `clonarLayout`, `cn`, `configuracionLista`, `confirmarNuevoCampo`, `cortesValidos`, `descartar`, `estadoChip`, `f3`, `fusionar`, `mutarRegla`, `normalizarClase`, `onCampoChange`, `parseDecimales`, `setBorrador`, `setDivCortes`, `setDivEtiquetas`, `setFusionFuente`, `setImgErrorPara`, `setNuevoCampoEtiqueta`, `setNuevoCampoPara`, `toggleAbrir`, `toggleDividir`, `useToast`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: mutarRegla** → `setBorrador`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: onCampoChange** → `mutarRegla`, `setNuevoCampoPara`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: probarMolde** → `conModelo`, `correrDeteccion`, `evaluarEstructura`, `setDet`, `setDetectando`, `setResultado`, `toast`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: toggleAbrir** → `abrirRegla`, `setAbierto`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: toggleDividir** → `abrirRegla`, `setAbierto`
- **apps/molde-studio/src/components/studio/LayoutAssistant.tsx :: urlACanvas** → `canvasDesdeDataUrl`, `resolverUrl`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: abrirDialogoImportar** → `setChandraPagina`, `setChandraParse`, `setDialogImportar`, `setModoImport`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: abrirEditor** → `abrirMolde`, `setPestana`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: abrirPruebas** → `abrirMolde`, `setPestana`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: analizarImport** → `importarChandra`, `pareceChandra`, `setChandraIncluir`, `setChandraNombre`, `setChandraOblig`, `setChandraParse`, `setChandraTotalPaginas`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: crearDesdeChandra** → `cargarMoldes`, `crearMolde`, `setChandraNombre`, `setChandraParse`, `setDialogImportar`, `setImportando`, `setJsonImport`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: crearNuevo** → `cargarMoldes`, `crearMolde`, `setCreando`, `setDialogNuevo`, `setDocumentoNuevo`, `setJsonMoldeNuevo`, `setNombreNuevo`, `setRefNuevo`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: descargarJson** → `descargarArchivo`, `slugMolde`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: duplicar** → `cargarMoldes`, `crearMolde`, `nuevoIdCampo`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: importar** → `analizarImport`, `cargarMoldes`, `crearMolde`, `esMoldeUniversal`, `importarMoldeE14`, `pareceMoldeE14`, `setDialogImportar`, `setImportando`, `setJsonImport`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: leerArchivoJson** → `setJsonImport`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: leerMoldeJsonNuevo** → `esMoldeUniversal`, `importarMoldeE14`, `pareceMoldeE14`, `setDocumentoNuevo`, `setJsonMoldeNuevo`, `setNombreNuevo`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: MoldesTab** → `abrirDialogoImportar`, `abrirEditor`, `abrirPruebas`, `crearDesdeChandra`, `descargarJson`, `duplicar`, `eliminarMolde`, `formatFechaRelativa`, `importar`, `reparsearChandra`, `setBusqueda`, `setChandraIncluir`, `setChandraNombre`, `setChandraOblig`, `setChandraParse`, `setDialogImportar`, `setDialogNuevo`, `setDialogRenombrar`, `setDocumentoNuevo`, `setFiltro`, `setJsonImport`, `setJsonMoldeNuevo`, `setModoImport`, `setNombreNuevo`, `setProcesandoRef`, `setRefNuevo`, `slugMolde`, `statsDe`, `useStudio`, `useToast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: procesarReferenciaNueva** → `renderDocumento`, `setProcesandoRef`, `setRefNuevo`, `subirArchivo`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: renombrar** → `actualizarMolde`, `cargarMoldes`, `setDialogRenombrar`, `toast`
- **apps/molde-studio/src/components/studio/MoldesTab.tsx :: reparsearChandra** → `importarChandra`, `pareceChandra`, `setChandraIncluir`, `setChandraOblig`, `setChandraPagina`, `setChandraParse`, `toast`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: abrirEdicion** → `setBorrador`, `setEditando`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: FilaEditable** → `onEtiqueta`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: guardarEdicion** → `onGuardarConfig`, `setEditando`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: quitarDelResumen** → `setBorrador`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: ResumenCorridaPanel** → `aplicarConfigResumen`, `etiquetaDe`, `ocultoDe`, `quitarDelResumen`, `setEditando`, `setEtiqueta`, `toggleOculto`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: setEtiqueta** → `setBorrador`
- **apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx :: toggleOculto** → `setBorrador`
- **apps/molde-studio/src/components/studio/TabDiag.tsx :: TabDiag** → `onFortalecerRespaldo`
- **apps/molde-studio/src/components/studio/TabJson.tsx :: aplicarJson** → `erroresMolde`, `esMoldeUniversal`, `setJsonAplicar`, `setMoldeActual`, `toast`
- **apps/molde-studio/src/components/studio/TabJson.tsx :: descargarJson** → `descargarArchivo`
- **apps/molde-studio/src/components/studio/TabJson.tsx :: descargarJsonConChecksum** → `crearSobreMolde`, `descargarArchivo`, `toast`
- **apps/molde-studio/src/components/studio/TabJson.tsx :: TabJson** → `setJsonAplicar`, `toast`, `useStudio`, `useToast`
- **apps/molde-studio/src/components/studio/TabLayout.tsx :: TabLayout** → `setMoldeActual`, `toast`, `useStudio`, `useToast`
- **apps/molde-studio/src/components/studio/TabOcr.tsx :: TabOcr** → `onAjustarZona`, `onBusqueda`, `onCrearCampo`, `onDestacar`, `onUsarComoAncla`
- **apps/molde-studio/src/components/studio/TabPropiedades.tsx :: TabPropiedades** → `faroDesdeRect`, `onAplicarSugerencia`, `onEliminar`, `onProbarFaro`, `onSugerirUmbral`, `onUpdate`, `toast`, `umbralEfectivo`, `useStudio`, `useToast`
- **apps/molde-studio/src/components/studio/verificacion-veredictos.ts :: detalleObligatorio** → `filasMedicionBruta`, `veredictoDe`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: cerrar** → `setModalReporte`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: copiarReporte** → `toast`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: correrArchivos** → `anotarNormalizacion`, `cargarPruebas`, `crearPrueba`, `evaluarDocumentoUniversal`, `normalizarCorrida`, `renderArchivos`, `renderDocumento`, `setOcrProgress`, `setProcesando`, `setProgresoMsg`, `setPruebaId`, `setVerResumen`, `subirFuente`, `toast`, `votosDeReferencia`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: eliminarCorrida** → `cargarPruebas`, `eliminarPrueba`, `setPruebaId`, `toast`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: esCorridaDesactualizada** → `corridaDesactualizada`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: guardarDesdeBanner** → `guardarMoldeActual`, `setGuardandoBanner`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: onArchivosInput** → `correrArchivos`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: onDragLeaveArchivos** → `setArrastrandoArchivos`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: onDragOverArchivos** → `setArrastrandoArchivos`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: onDropArchivos** → `correrArchivos`, `setArrastrandoArchivos`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: OverlayCampos** → `cajaPintada`, `veredictoDe`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: seleccionarCorrida** → `corridaDesactualizada`, `reejecutarCorrida`, `setPruebaId`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: subirFuente** → `setProgresoMsg`, `subirArchivo`
- **apps/molde-studio/src/components/studio/VerificacionTab.tsx :: VerificacionTab** → `actualizarPrueba`, `anotarNormalizacion`, `aplicarConfigResumen`, `canvasDesdeDataUrl`, `cargar`, `cargarPruebas`, `chipVeredicto`, `consumirBandera`, `consumirReejecucion`, `crearPrueba`, `detalleObligatorio`, `eliminarCorrida`, `esCorridaDesactualizada`, `evaluarDocumentoUniversal`, `filtroCls`, `idx`, `insigniaUbicacion`, `normalizarCanvases`, `normalizarCorrida`, `normalizarPagina`, `obtenerPrueba`, `reejecutarCorrida`, `renderArchivos`, `renderDocumento`, `resolverUrl`, `resumenDeCorrida`, `rotarCanvas90`, `rotuloDocumentoNoIdentificado`, `rotuloRecorte`, `seleccionarCorrida`, `serializarQuad`, `setBwGirada`, `setBwPorPagina`, `setCargando`, `setDeskewPorPagina`, `setDetalleCargado`, `setForensePorPagina`, `setHayBwPorPagina`, `setHojaAmpliada`, `setModalReporte`, `setNormalizarActivo`, `setOcrProgress`, `setPaginacion`, `setPaginaIdx`, `setPestana`, `setProcesando`, `setProgresoMsg`, `setPruebaId`, `setTintaBw`, `setVerBw`, `setVerResumen`, `setVista`, `terminarOcrTesseract`, `toast`, `ubicacionVerificada`, `useStudio`, `useToast`, `veredictoDe`, `votosDeReferencia`
- **apps/molde-studio/src/components/studio/VerificacionTarjetas.tsx :: TarjetaRecorte** → `chipEncuadre`, `filasMedicionBruta`, `recorteVisible`, `veredictoDe`
- **apps/molde-studio/src/components/studio/ZonaCampo.tsx :: ZonaCampo** → `onArrastreZona`, `onSeleccion`
- **apps/molde-studio/src/components/ui/accordion.tsx :: AccordionContent** → `cn`
- **apps/molde-studio/src/components/ui/accordion.tsx :: AccordionItem** → `cn`
- **apps/molde-studio/src/components/ui/accordion.tsx :: AccordionTrigger** → `cn`
- **apps/molde-studio/src/components/ui/badge.tsx :: Badge** → `badgeVariants`, `cn`
- **apps/molde-studio/src/components/ui/button.tsx :: Button** → `buttonVariants`, `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: Card** → `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: CardAction** → `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: CardContent** → `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: CardDescription** → `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: CardFooter** → `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: CardHeader** → `cn`
- **apps/molde-studio/src/components/ui/card.tsx :: CardTitle** → `cn`
- **apps/molde-studio/src/components/ui/checkbox.tsx :: Checkbox** → `cn`
- **apps/molde-studio/src/components/ui/dialog.tsx :: DialogContent** → `cn`
- **apps/molde-studio/src/components/ui/dialog.tsx :: DialogDescription** → `cn`
- **apps/molde-studio/src/components/ui/dialog.tsx :: DialogFooter** → `cn`
- **apps/molde-studio/src/components/ui/dialog.tsx :: DialogHeader** → `cn`
- **apps/molde-studio/src/components/ui/dialog.tsx :: DialogOverlay** → `cn`
- **apps/molde-studio/src/components/ui/dialog.tsx :: DialogTitle** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuCheckboxItem** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuContent** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuItem** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuLabel** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuRadioItem** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuSeparator** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuShortcut** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuSubContent** → `cn`
- **apps/molde-studio/src/components/ui/dropdown-menu.tsx :: DropdownMenuSubTrigger** → `cn`
- **apps/molde-studio/src/components/ui/input.tsx :: Input** → `cn`
- **apps/molde-studio/src/components/ui/label.tsx :: Label** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectContent** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectItem** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectLabel** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectScrollDownButton** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectScrollUpButton** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectSeparator** → `cn`
- **apps/molde-studio/src/components/ui/select.tsx :: SelectTrigger** → `cn`
- **apps/molde-studio/src/components/ui/slider.tsx :: Slider** → `cn`
- **apps/molde-studio/src/components/ui/switch.tsx :: Switch** → `cn`
- **apps/molde-studio/src/components/ui/tabs.tsx :: Tabs** → `cn`
- **apps/molde-studio/src/components/ui/tabs.tsx :: TabsContent** → `cn`
- **apps/molde-studio/src/components/ui/tabs.tsx :: TabsList** → `cn`
- **apps/molde-studio/src/components/ui/tabs.tsx :: TabsTrigger** → `cn`
- **apps/molde-studio/src/components/ui/textarea.tsx :: Textarea** → `cn`
- **apps/molde-studio/src/components/ui/toast.tsx :: (módulo)** → `cn`, `toastVariants`
- **apps/molde-studio/src/components/ui/toaster.tsx :: Toaster** → `useToast`
- **apps/molde-studio/src/hooks/use-toast.ts :: addToRemoveQueue** → `dispatch`
- **apps/molde-studio/src/hooks/use-toast.ts :: dismiss** → `dispatch`
- **apps/molde-studio/src/hooks/use-toast.ts :: dispatch** → `listener`, `reducer`
- **apps/molde-studio/src/hooks/use-toast.ts :: reducer** → `addToRemoveQueue`
- **apps/molde-studio/src/hooks/use-toast.ts :: toast** → `dismiss`, `dispatch`, `genId`
- **apps/molde-studio/src/hooks/use-toast.ts :: update** → `dispatch`
- **apps/molde-studio/src/hooks/use-toast.ts :: useToast** → `dispatch`
- **apps/molde-studio/src/lib/api-guard.ts :: protegerEscritura** → `ipDe`, `sobreLimite`
- **apps/molde-studio/src/lib/descarga.ts :: descargarArchivo** → `descargarBlob`
- **apps/molde-studio/src/lib/molde/auditoria.ts :: auditarCamposPagina** → `confEnRect`, `lineasQueMatchean`, `mejorDe`, `quitarLineasDe`, `resolverRectCampo`, `sugerirRespaldo`
- **apps/molde-studio/src/lib/molde/auditoria.ts :: lineasQueMatchean** → `clampZona`, `editDistancePonderada`, `normTxt`
- **apps/molde-studio/src/lib/molde/auditoria.ts :: quitarLineasDe** → `lineasQueMatchean`
- **apps/molde-studio/src/lib/molde/auditoria.ts :: sugerirRespaldo** → `lineasQueMatchean`, `normTxt`, `resolverRectCampo`
- **apps/molde-studio/src/lib/molde/canvas-url.ts :: canvasDe** → `imagenACanvas`
- **apps/molde-studio/src/lib/molde/canvas-url.ts :: canvasMotorDe** → `imagenACanvasMotor`
- **apps/molde-studio/src/lib/molde/canvas-url.ts :: imagenACanvas** → `escalarCanvas`, `resolverUrl`
- **apps/molde-studio/src/lib/molde/canvas-url.ts :: imagenACanvasMotor** → `canvasMotor1600`, `resolverUrl`
- **apps/molde-studio/src/lib/molde/declaracion-resumen.ts :: campoDeclaradoDesdePalabras** → `clamp01`, `faroDeDeclaracion`, `nuevoIdCampo`
- **apps/molde-studio/src/lib/molde/declaracion-resumen.ts :: faroDeDeclaracion** → `clamp01`, `faroDesdeRect`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: areaDeQuad** → `tri`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: conTimeout** → `resolve`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: cuenta** → `esPapel`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: detectarQuadDeFoto** → `areaDeQuad`, `conTimeout`, `defaultQuad`, `detect`, `detectDocumentEdgesDetail`, `getScannerWorker`, `ladosDe`, `loadImageMemo`, `perimetroEsPapel`, `punto`, `waitReady`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: ladosDe** → `papelPorLado`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: papelPorLado** → `cuenta`, `esPapel`
- **apps/molde-studio/src/lib/molde/deteccion-quad.ts :: perimetroEsPapel** → `papelPorLado`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: anclaDesdePrefijo** → `limpiarEtiqueta`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: camposDeParrafoMultiValor** → `anclaDesdePrefijo`, `campoBase`, `limpiarEtiqueta`, `nombreCampoDesdePrefijo`, `nuevoIdChandra`, `sugerirObligatorio`, `textoPlano`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: campoSobreEtiqueta** → `campoBase`, `nuevoIdChandra`, `sugerirObligatorio`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: campoTextoLinea** → `campoBase`, `nuevoIdChandra`, `sugerirObligatorio`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: expandirRect** → `clampHasta`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: importarChandra** → `campoBase`, `camposDeParrafoMultiValor`, `campoSobreEtiqueta`, `campoTextoLinea`, `detectarTipoDoc`, `expandirRect`, `limpiarEtiqueta`, `nuevoIdChandra`, `parsearTablaHtml`, `rectDeCelda`, `rectDesdeBbox`, `reiniciarIdsChandra`, `sugerirObligatorio`, `textoPlano`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: nombreCampoDesdePrefijo** → `anclaDesdePrefijo`, `sinAcentos`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: parsearTablaHtml** → `textoPlano`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: rectDeCelda** → `clampHasta`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: rectDesdeBbox** → `clampHasta`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: sinAcentos** → `plegarDiacriticos`
- **apps/molde-studio/src/lib/molde/importar-chandra.ts :: sugerirObligatorio** → `sinAcentos`
- **apps/molde-studio/src/lib/molde/importar-e14.ts :: anclaDePatron** → `limpiarRegex`
- **apps/molde-studio/src/lib/molde/importar-e14.ts :: importarMoldeE14** → `anclaDePatron`, `nuevoIdCampo`, `tipoUniversal`, `zonaARelativa`, `zonaFijaARect`
- **apps/molde-studio/src/lib/molde/importar-e14.ts :: zonaARelativa** → `num`
- **apps/molde-studio/src/lib/molde/normalizar.ts :: normalizarPagina** → `anguloDeskew`, `canvasDesdeDataUrl`, `canvasJpeg`, `corregirDeskew`, `defaultQuad`, `detectarQuadDeFoto`, `escalarCanvas`, `esquinasDeActa`, `gradosDeEje`, `processImageDual`, `quadSesgado`, `rotarCanvas90`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: aplicarConfigResumen** → `aplica`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esFecha** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esFormaPago** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esImporte** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esNumeroRecibo** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esPagador** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esReceptor** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: esTipoDocumento** → `esFirma`, `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: etiquetaFecha** → `txt`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: filaDeCampo** → `estadoDe`, `valorTexto`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: filaParte** → `estadoDe`, `nombreDe`, `valorTexto`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: nombreDe** → `limpiarRuido`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: resumenDeCorrida** → `dniDe`, `esFecha`, `esFormaPago`, `esImporte`, `esNumeroRecibo`, `etiquetaFecha`, `filaDeCampo`, `filaParte`, `txt`, `valorFecha`, `valorFormaPago`, `valorImporte`, `valorNumero`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: valorFecha** → `fechaLegible`, `limpiarRuido`, `valorTexto`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: valorFormaPago** → `limpiarRuido`, `valorTexto`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: valorImporte** → `limpiarRuido`, `valorTexto`
- **apps/molde-studio/src/lib/molde/resumen-corrida.ts :: valorNumero** → `limpiarRuido`, `valorTexto`
- **apps/molde-studio/src/lib/molde/resumen-editor.ts :: canvasEnDims** → `resolverUrl`
- **apps/molde-studio/src/lib/molde/resumen-editor.ts :: resumirImagenEditor** → `canvasEnDims`, `canvasMotorDe`, `cargarOcr`, `configurarProveedorOcr`, `evaluarDocumentoUniversal`, `guardarOcr`, `ocrLines`, `onEstado`, `proveedorOcr`, `resumenDeCorrida`
- **apps/molde-studio/src/lib/molde/universal-engine.ts :: (módulo)** → `configurarProveedorOcr`
- **apps/molde-studio/src/lib/molde/votos-referencia.ts :: votosDeReferencia** → `cargarOcr`, `votosDesdeOcrRef`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: conRecuperacion** → `getWorker`, `op`, `resetOcrWorker`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: crearWorker** → `createWorker`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: getWorker** → `crearWorker`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: loggerOcr** → `emitirProgresoOcr`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: ocrLines** → `conRecuperacion`, `lineasDesdeBlocksTesseract`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: ocrLinesMotor** → `canvasMotor`, `escala`, `ocrLines`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: ocrTextoUnico** → `conRecuperacion`
- **apps/molde-studio/src/lib/ocr/ocr-client.ts :: relecturaId** → `canvasGrayscale`, `conRecuperacion`, `otsuThreshold`
- **apps/molde-studio/src/lib/ocr/ocr-geometria.ts :: reescalar** → `escala`
- **apps/molde-studio/src/lib/ocr/ocr-persistencia.ts :: cargarOcr** → `uuidDeImagen`
- **apps/molde-studio/src/lib/ocr/ocr-persistencia.ts :: guardarAnotaciones** → `putOcr`
- **apps/molde-studio/src/lib/ocr/ocr-persistencia.ts :: guardarOcr** → `putOcr`
- **apps/molde-studio/src/lib/ocr/ocr-persistencia.ts :: ocrRefDe** → `uuidDeImagen`
- **apps/molde-studio/src/lib/ocr/ocr-persistencia.ts :: putOcr** → `uuidDeImagen`
- **apps/molde-studio/src/lib/ocr/ocr-progreso.ts :: emitirProgresoOcr** → `progressCb`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: ASSET** → `urlAbsoluta`, `urlAssetPublico`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: binarizarConMargen** → `aplicarFiltroBw`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: conParametrosRecorte** → `op`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: conRecuperacion** → `getWorker`, `op`, `reiniciarWorker`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: crearWorker** → `ASSET`, `createWorker`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: getWorker** → `crearWorker`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: loggerTess** → `emitirProgresoOcr`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: ocrLinesPsmTesseract** → `conParametrosRecorte`, `conRecuperacion`, `enCola`, `reconocerBloques`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: ocrLinesTesseract** → `binarizarConMargen`, `canvasMotor1600`, `conParametrosRecorte`, `conRecuperacion`, `enCola`, `margenPagina`, `reconocerBloques`, `reescalar`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: ocrTextoUnicoTesseract** → `conParametrosRecorte`, `conRecuperacion`, `enCola`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: reconocerBloques** → `lineasDesdeBlocksTesseract`
- **apps/molde-studio/src/lib/ocr/ocr-tesseract.ts :: terminarOcrTesseract** → `reiniciarWorker`
- **apps/molde-studio/src/lib/ocr/pdf-client.ts :: escalarCanvas** → `drawScaled`
- **apps/molde-studio/src/lib/ocr/pdf-client.ts :: reducirALado** → `dibujarEn`, `dimsSinAgrandar`
- **apps/molde-studio/src/lib/ocr/pdf-client.ts :: renderArchivos** → `renderDocumento`
- **apps/molde-studio/src/lib/ocr/pdf-client.ts :: renderDocumento** → `drawScaled`, `loadPdfjs`, `reducirALado`
- **apps/molde-studio/src/lib/repo-idb.ts :: (módulo)** → `ahora`, `pedir`, `revocarArchivo`, `seguro`
- **apps/molde-studio/src/lib/repo-idb.ts :: abrir** → `reject`, `resolve`
- **apps/molde-studio/src/lib/repo-idb.ts :: pedir** → `abrir`, `fn`, `reject`, `resolve`
- **apps/molde-studio/src/lib/repo-idb.ts :: revocarArchivo** → `pedir`
- **apps/molde-studio/src/lib/repo-idb.ts :: seguro** → `fallo`, `fn`
- **apps/molde-studio/src/lib/repo.ts :: actualizarMolde** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: actualizarPrueba** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: crearMolde** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: crearPrueba** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: eliminarMolde** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: listarMoldes** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: listarPruebas** → `toast`
- **apps/molde-studio/src/lib/repo.ts :: subirArchivo** → `leerError`
- **apps/molde-studio/src/lib/repo.ts :: useUrlResuelta** → `resolverUrl`, `setResuelta`
- **apps/molde-studio/src/lib/studio-store.ts :: (módulo)** → `actualizarMolde`, `cargarMoldes`, `cargarPruebas`, `eliminarMolde`, `erroresMolde`, `get`, `listarMoldes`, `listarPruebas`, `set`, `toast`
- **apps/tamiz/src/app/layout.tsx :: (módulo)** → `rutaPublica`
- **apps/tamiz/src/app/page.tsx :: onKey** → `abrirAyuda`, `navegar`
- **apps/tamiz/src/app/page.tsx :: Page** → `arrancarJornada`, `iniciarBreadcrumbs`, `iniciarDetectorHang`, `iniciarMuestreoSalud`, `iniciarPuenteSupervision`, `iniciarRastreo`, `iniciarSensorHangEnCurso`, `iniciarTransporte`, `iniciarUso`, `instalarCaptura`, `instalarObserverLcpCls`, `refrescarFlags`, `useE14Store`
- **apps/tamiz/src/components/documento/AyudaOverlay.tsx :: (módulo)** → `set`
- **apps/tamiz/src/components/documento/AyudaOverlay.tsx :: abrirAyuda** → `abrir`
- **apps/tamiz/src/components/documento/AyudaOverlay.tsx :: AyudaOverlay** → `abrir`, `useAyudaStore`, `useDialogFocus`
- **apps/tamiz/src/components/documento/AyudaOverlay.tsx :: cerrarYRecordar** → `cerrar`
- **apps/tamiz/src/components/documento/AyudaOverlay.tsx :: onKey** → `cerrar`
- **apps/tamiz/src/components/documento/BottomNav.tsx :: BottomNav** → `itemLateral`, `navegar`, `useE14Store`
- **apps/tamiz/src/components/documento/BottomNav.tsx :: itemLateral** → `navegar`
- **apps/tamiz/src/components/documento/dev/BotonConversionDev.tsx :: BotonConversionDev** → `fotosAConvertir`, `pulsar`, `useE14Store`
- **apps/tamiz/src/components/documento/dev/BotonConversionDev.tsx :: pulsar** → `abrirUrlVisor`, `claveRevisionVisor`, `error`, `info`, `prepararVisorConversionDev`, `setError`, `setEstado`
- **apps/tamiz/src/components/documento/dev/PanelDev.tsx :: PanelDev** → `desactivarMolde`, `estadoPuente`, `hubEnUso`, `leerFlags`, `moldeActivo`, `sesionActual`, `setMolde`, `setPuente`, `useE14Store`, `useModoDev`
- **apps/tamiz/src/components/documento/dev/PanelDev.tsx :: refrescarMolde** → `moldeActivo`, `setMolde`
- **apps/tamiz/src/components/documento/dev/PanelEvidencia.tsx :: PanelEvidencia** → `blobADataUrl`, `borrarEvidencia`, `lineasGeometria`, `listarCorridasEvidencia`, `refrescar`, `setAbierto`, `setCargando`, `setCorridas`, `setFoto`, `textoDiagnosticoChat`
- **apps/tamiz/src/components/documento/dev/puente.ts :: leer** → `setModo`
- **apps/tamiz/src/components/documento/dev/puente.ts :: useModoDev** → `leer`
- **apps/tamiz/src/components/documento/fit-scale.tsx :: compute** → `setScale`
- **apps/tamiz/src/components/documento/fit-scale.tsx :: FitScale** → `compute`
- **apps/tamiz/src/components/documento/GaleriaSimulacion.tsx :: GaleriaSimulacion** → `onCerrar`, `onElegir`
- **apps/tamiz/src/components/documento/hooks/useAnilloBestShot.ts :: useAnilloBestShot** → `capturar`, `ladoProporcional`, `liberarCanvas`, `medirLap`, `mejor`, `varianzaLaplaciano`
- **apps/tamiz/src/components/documento/hooks/useDestello.ts :: downscaleImage** → `reject`, `resolve`
- **apps/tamiz/src/components/documento/hooks/useDestello.ts :: reescalarFueraDelHilo** → `dentroDelTope`
- **apps/tamiz/src/components/documento/hooks/useDestello.ts :: useDestello** → `archivoDentroDeTope`, `blobToDataUrl`, `dentroDelTope`, `despacharCaptura`, `destellar`, `dispararEscaneo`, `downscaleImage`, `fileToCaptureDataUrl`, `getSensorSafeCap`, `jpegDimensionsFromBlob`, `leerFlags`, `loadImage`, `mejorarFotoActa`, `mostrarAviso`, `opcionesRescateHeic`, `reescalarFueraDelHilo`, `reject`, `resolve`, `setArchivoPendiente`, `setProcesando`, `useE14Store`, `vibrarSeguro`, `warn`
- **apps/tamiz/src/components/documento/hooks/useDialogFocus.ts :: alTeclar** → `cerrar`
- **apps/tamiz/src/components/documento/hooks/useLinterna.ts :: useLinterna** → `aplicar`, `mostrarAviso`, `setTorchDisponible`, `setTorchOn`
- **apps/tamiz/src/components/documento/hooks/useSelectorFuente.ts :: useSelectorFuente** → `alElegir`, `archivoDentroDeTope`, `despacharArchivo`, `dispararEscaneo`, `mostrarAviso`, `setArchivoPendiente`, `setFuente`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: abrir** → `abrirCamaraTrasera`, `aplicarLinternaGuardada`, `mostrarAviso`, `profileActiveSensor`, `setAvisoCamara`, `setCamEstado`, `setTorchDisponible`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: attempt** → `reject`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: caerARafPropio** → `iniciarRafPropio`, `stop`, `warn`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: capturarAlRefuerzo** → `alcanzaMinimo`, `dibujarFrame`, `esperarLadoMinimo`, `planRefuerzo`, `r`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: loop** → `alimentarAnillo`, `scoreDeFrame`, `setAutoArmado`, `setLive`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: scoreDeFrame** → `ladoProporcional`, `varianzaLaplaciano`
- **apps/tamiz/src/components/documento/hooks/useSesionCamara.ts :: useSesionCamara** → `abrir`, `alimentarAnillo`, `attempt`, `caerARafPropio`, `clampBlobToSafeCap`, `esCalidadPrimero`, `getSensorSafeCap`, `iniciarRafPropio`, `leerFlags`, `liberarAnillo`, `mostrarAviso`, `onUpgrade`, `setAutoArmado`, `setLive`, `start`, `stop`
- **apps/tamiz/src/components/documento/PanelClasificacion.tsx :: guardar** → `guardarUbicacion`
- **apps/tamiz/src/components/documento/PanelClasificacion.tsx :: PanelClasificacion** → `cargarDivipol`, `departamentosDe`, `estadoDivipol`, `municipiosDe`, `puestosDe`, `setBase`, `setDep`, `setMesa`, `setMun`, `setPag`, `setStd`, `setTipo`, `setZon`, `useE14Store`, `zonasDe`
- **apps/tamiz/src/components/documento/PanelClasificacion.tsx :: Segmento** → `onCambiar`
- **apps/tamiz/src/components/documento/PanelModelos.tsx :: onBorrar** → `borrarPlusL`, `refrescar`, `setMensaje`
- **apps/tamiz/src/components/documento/PanelModelos.tsx :: onDescargar** → `descargarPlusL`, `formatearMB`, `refrescar`, `setDescargando`, `setMensaje`, `setProgreso`
- **apps/tamiz/src/components/documento/PanelModelos.tsx :: onPersistir** → `pedirPersistencia`, `setMensaje`, `setPersistida`
- **apps/tamiz/src/components/documento/PanelModelos.tsx :: PanelModelos** → `configuracionLista`, `estadoPlusL`, `formatearMB`, `persistenciaActiva`, `refrescar`, `setAlmacenamiento`, `setPersistida`, `setPlusLEnCache`, `usoAlmacenamiento`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onActivarGuardado** → `activarGuardado`, `onCambio`, `setErrores`, `setEstado`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onActivarPrevia** → `activarMolde`, `onCambio`, `setErrores`, `setEstado`, `setPrevia`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onAplicarPegado** → `procesarTexto`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onArchivo** → `procesarTexto`, `setErrores`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onBorrarGuardado** → `borrarMolde`, `refrescarGuardados`, `setErrores`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onEscanearQr** → `ctorBarcode`, `detect`, `procesarPayloadQr`, `setErrores`, `setEscaneando`, `setEstadoQr`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: onGuardarPrevia** → `guardarMolde`, `refrescarGuardados`, `setErrores`, `setEstado`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: PanelMoldes** → `ctorBarcode`, `listarMoldes`, `migrarDesdeLocalStorage`, `onActivarGuardado`, `onBorrarGuardado`, `setGuardados`, `setTextoPegado`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: procesarPayloadQr** → `descomprimirMolde1`, `procesarTexto`, `setErrores`, `setEstadoQr`
- **apps/tamiz/src/components/documento/PanelMoldes.tsx :: procesarTexto** → `importarMoldeDesdeTexto`, `setAvisos`, `setErrores`, `setEstado`, `setPrevia`
- **apps/tamiz/src/components/documento/PwaRegister.tsx :: PwaRegister** → `registrarSw`, `setActualizacion`
- **apps/tamiz/src/components/documento/PwaRegister.tsx :: registrarSw** → `rutaPublica`
- **apps/tamiz/src/components/documento/QuadEditor.tsx :: alTeclaAsa** → `moverAsa`
- **apps/tamiz/src/components/documento/QuadEditor.tsx :: onKey** → `onCancelar`
- **apps/tamiz/src/components/documento/QuadEditor.tsx :: QuadEditor** → `alTeclaAsa`, `animarQuadHacia`, `clampN`, `defaultQuad`, `detectar`, `detectDocumentEdges`, `loadImage`, `loupeCenterAt`, `onAplicar`, `onCancelar`, `onHandleDown`, `pointerToNormalized`, `quadsClose`, `setDetectando`, `setDisplayQuad`, `setFalloDecode`, `setHandleActivo`, `setLoupe`, `setMensajeReadout`, `setNatural`, `setRotLocal`, `update`, `updateLoupe`, `useDialogFocus`
- **apps/tamiz/src/components/documento/QuadEditor.tsx :: tick** → `setDisplayQuad`
- **apps/tamiz/src/components/documento/QuadEditor.tsx :: update** → `setBox`
- **apps/tamiz/src/components/documento/screens/ActasView.tsx :: ActasView** → `docDeFila`, `fechaLarga`, `navegar`, `setBuscadorAbierto`, `setBusqueda`, `setDetalleAbierto`, `setFiltro`, `useE14Store`
- **apps/tamiz/src/components/documento/screens/ActasView.tsx :: exportarPdf** → `downloadBlob`, `nombrePdf`, `pdfConsolidadoDeActas`, `setPdfEnVuelo`
- **apps/tamiz/src/components/documento/screens/ActasView.tsx :: onKey** → `setBuscadorAbierto`, `setBusqueda`
- **apps/tamiz/src/components/documento/screens/AnalyzingView.tsx :: alCambio** → `interrumpirAnalisis`, `setPestanaOculta`
- **apps/tamiz/src/components/documento/screens/AnalyzingView.tsx :: AnalyzingView** → `leerFlags`, `progresoPonderado`, `setEstancado`, `setLatencia`, `useE14Store`, `useWakeLock`
- **apps/tamiz/src/components/documento/screens/AnalyzingView.tsx :: tick** → `analisisCompletado`, `setAnuncioPct`, `setProgreso`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: apuntarHubLocal** → `fijarHubLocal`, `setHubUsado`, `setPuenteFeedback`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: eliminarMolde** → `desactivarMolde`, `setFeedbackMolde`, `setMoldeLocal`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: exportarPdf** → `downloadBlob`, `nombrePdf`, `pdfConsolidadoDeActas`, `setPdfEnVuelo`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: registrarArchivo** → `registrarMolde`, `setFeedbackMolde`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: registrarMolde** → `activarMolde`, `guardarMolde`, `importarMoldeDesdeTexto`, `setFeedbackMolde`, `setMoldeLocal`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: registrarPegado** → `registrarMolde`, `setTextoPegadoMold`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: ResumenView** → `construirChecklist`, `contarPendientes`, `esOrigenLocal`, `estadoPuente`, `hubEnUso`, `leerMoldeLocal`, `moldeActivo`, `navegar`, `registrarArchivo`, `registrarPegado`, `reiniciarJornada`, `rutaPublica`, `setAjustesAbiertos`, `setEnRedLocal`, `setHubUsado`, `setMoldeLocal`, `setPanelAbierto`, `setPuenteEstado`, `setPuentePendientes`, `setReiniciarArmado`, `setTextoPegadoMold`, `sincronizarPuente`, `useE14Store`
- **apps/tamiz/src/components/documento/screens/ResumenView.tsx :: sincronizarPuente** → `contarPendientes`, `estadoPuente`, `setPuenteEstado`, `setPuenteFeedback`, `setPuentePendientes`, `setPuenteSincronizando`, `sincronizarAhora`
- **apps/tamiz/src/components/documento/screens/ReviewView.tsx :: BtnGuardarCruda** → `guardarCruda`, `setEnVuelo`, `useE14Store`
- **apps/tamiz/src/components/documento/screens/ReviewView.tsx :: descargarImagen** → `dataUrlToBlob`, `downloadBlob`, `nombreExportacion`, `setImagenDesc`
- **apps/tamiz/src/components/documento/screens/ReviewView.tsx :: onKey** → `setVisorAbierto`
- **apps/tamiz/src/components/documento/screens/ReviewView.tsx :: ReviewCtas** → `navegar`, `useE14Store`
- **apps/tamiz/src/components/documento/screens/ReviewView.tsx :: ReviewView** → `aplicarRecorte`, `cajaPintada`, `defaultQuad`, `descargarImagen`, `estaClasificado`, `estaIdentificado`, `insigniaUbicacion`, `mismoRect`, `notaDelBanner`, `razonDeAdvertencia`, `recorte`, `rotarFoto`, `setCamposVisibles`, `setEditando`, `setVisorAbierto`, `setZonasVisibles`, `textoDelBanner`, `tituloDelAviso`, `useE14Store`
- **apps/tamiz/src/components/documento/screens/ScanView.tsx :: abrirGaleriaSim** → `setFuente`, `setGaleriaSim`
- **apps/tamiz/src/components/documento/screens/ScanView.tsx :: elegirSimulada** → `setFuente`, `setGaleriaSim`, `simularImagen`
- **apps/tamiz/src/components/documento/screens/ScanView.tsx :: ScanView** → `abrirGaleriaSim`, `alternarLinterna`, `canvasABlob`, `capturarAlRefuerzo`, `capturarInteligente`, `descartarAvisoVisor`, `despacharArchivo`, `destellar`, `dispararEscaneo`, `esIOS`, `instantanea`, `leerFlags`, `liberarCanvas`, `mapearPunto`, `mejorarSilenciosa`, `mostrarAviso`, `navegar`, `notifyCaptured`, `setArchivoPendiente`, `setAutoArmado`, `setAutoCapturaDesarmada`, `setAvisoCamara`, `setAvisoVisor`, `setBoxSize`, `setCamEstado`, `setFramePendiente`, `setFuente`, `setGaleriaSim`, `setGridOn`, `setProcesando`, `setReintentoCamara`, `setVideoDims`, `tessPrecalentar`, `tomarFoto`, `tomarZsl`, `useAnilloBestShot`, `useDestello`, `useE14Store`, `useLinterna`, `useSelectorFuente`, `useSesionCamara`, `useWakeLock`, `warmUpScannerWorker`
- **apps/tamiz/src/components/documento/SideNav.tsx :: SideNav** → `navegar`, `useE14Store`
- **apps/tamiz/src/components/documento/TopBar.tsx :: PillEstado** → `estiloTopBar`
- **apps/tamiz/src/components/documento/TopBar.tsx :: TopBar** → `navegar`, `nubeTransmision`, `useE14Store`, `useModoDev`
- **apps/tamiz/src/components/documento/VerificacionDocumental.tsx :: copiarDiagnostico** → `setDiagnostico`, `setDiagnosticoCopiado`, `textoDiagnosticoChat`
- **apps/tamiz/src/components/documento/VerificacionDocumental.tsx :: itemDeFilaMolde** → `detalleForense`
- **apps/tamiz/src/components/documento/VerificacionDocumental.tsx :: VerificacionDocumental** → `construirChecklist`, `copiarDiagnostico`, `fusionarGrupos`, `itemDeFilaMolde`, `lineasGeometria`, `mandaElMolde`, `rotuloDesdeMotivo`, `setAutoAbierta`, `setDiagnostico`, `setDiagnosticoCopiado`, `setMostrarTodos`, `setOverrideAbierta`, `setOverrideOpcionales`, `setVisor`, `tonoDeStatus`
- **apps/tamiz/src/lib/documento/adaptacion/plan.ts :: presupuestoEscaneoEfectivo** → `tierDelDispositivo`
- **apps/tamiz/src/lib/documento/adaptacion/plan.ts :: topeLadoLargoPx** → `tierDelDispositivo`
- **apps/tamiz/src/lib/documento/bridge/captura.ts :: (módulo)** → `defaultQuad`
- **apps/tamiz/src/lib/documento/bridge/captura.ts :: decodeArchivoMemo** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/bridge/captura.ts :: entradaSimDeImagen** → `dibujarImagenSimulada`
- **apps/tamiz/src/lib/documento/bridge/captura.ts :: esperarWorkerCaliente** → `getScannerWorker`, `res`, `waitReady`
- **apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts :: areaDeQuad** → `tri`
- **apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts :: conTimeout** → `resolve`
- **apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts :: detectarQuadDeFoto** → `areaDeQuad`, `conTimeout`, `defaultQuad`, `detect`, `detectDocumentEdgesDetail`, `getScannerWorker`, `loadImageMemo`, `perimetroEsPapel`, `punto`, `waitReady`
- **apps/tamiz/src/lib/documento/bridge/estructura.ts :: evaluarEstructuraDelActa** → `canvasDesdeDataUrl`, `clamp01`, `crearDetectorLayout`, `evaluarEstructura`, `leerFlags`, `moldeActivo`, `normalizarClase`, `warn`
- **apps/tamiz/src/lib/documento/bridge/ocr-worker.ts :: ASSET** → `urlAbsoluta`
- **apps/tamiz/src/lib/documento/bridge/ocr-worker.ts :: getWorker** → `ASSET`, `createWorker`
- **apps/tamiz/src/lib/documento/bridge/ocr-worker.ts :: reiniciarWorkerTesseractSiInactivo** → `terminate`
- **apps/tamiz/src/lib/documento/bridge/ocr.ts :: reconocerTesseractPagina** → `canvasCon`, `dimsSinAgrandar`, `getWorker`, `info`, `lineasDesdeBlocksTesseract`, `loadImageMemo`, `marcarReconocimientoTesseract`, `onProgress`, `recognize`
- **apps/tamiz/src/lib/documento/bridge/pipeline-recorte.ts :: correrPipelineRecorte** → `aplicarPoliticaUniversal`, `calidadDeActa`, `clasificarDesdeOcr`, `conRampa`, `contrasteEfectivoDe`, `emitir`, `esquinasDeActa`, `evaluarGate`, `processImage`, `reconocerTesseractPagina`, `scoreDeCalidad`, `senalDeContenido`, `senalDeLectura`
- **apps/tamiz/src/lib/documento/bridge/progreso.ts :: conRampa** → `baseDe`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: construirActa** → `tituloYUbicacionDe`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: emitir** → `onProgreso`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: escanearActa** → `capturarFrame`, `construirActa`, `correrPipelineL2`, `emitirPerfDeActa`, `entradaSimDeImagen`, `info`, `onRescateTardio`, `pasosPipelineL2`, `presupuestoEscaneoEfectivo`, `reject`, `resolve`, `warn`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: evaluarGate** → `ocrTextIsValid`, `statusDeScore`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: horaEnvio** → `dosDigitos`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: horaHistorial** → `dosDigitos`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: mejorarResolucion** → `defaultQuad`, `detectarQuadDeFoto`, `recortar`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: pasosPipelineL2** → `construirActa`, `evaluarGate`, `evaluarMoldeEnActa`, `leerFlags`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: reconocerTexto** → `processImage`, `reconocerTesseractPagina`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: recortar** → `correrPipelineRecorte`, `evaluarGate`, `reject`, `resolve`
- **apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts :: revelar** → `defaultQuad`, `processImage`
- **apps/tamiz/src/lib/documento/checklist.ts :: (módulo)** → `grupoFirmas`, `grupoIntegridad`, `grupoObligatorios`, `grupoVariables`
- **apps/tamiz/src/lib/documento/checklist.ts :: construirChecklist** → `construir`
- **apps/tamiz/src/lib/documento/checklist.ts :: grupoFirmas** → `itemAlerta`, `itemFallo`, `itemOk`
- **apps/tamiz/src/lib/documento/checklist.ts :: grupoIntegridad** → `itemAlerta`, `itemFallo`, `itemOk`
- **apps/tamiz/src/lib/documento/checklist.ts :: grupoObligatorios** → `etiquetaFormulario`, `itemAlerta`, `itemFallo`, `itemOk`, `pad3`, `tipoDeBanda`
- **apps/tamiz/src/lib/documento/checklist.ts :: grupoVariables** → `itemAlerta`, `itemOk`, `pushCampo`
- **apps/tamiz/src/lib/documento/checklist.ts :: pushCampo** → `itemAlerta`, `itemOk`
- **apps/tamiz/src/lib/documento/conversion/chandra-bridge.ts :: agruparEnBandas** → `mismaBanda`
- **apps/tamiz/src/lib/documento/conversion/chandra-bridge.ts :: camposParaVisor** → `recortesDeFirma`
- **apps/tamiz/src/lib/documento/conversion/chandra-bridge.ts :: convertirActaAChandra** → `camposParaVisor`, `convertirTodo`, `paginaDesdeFoto`
- **apps/tamiz/src/lib/documento/conversion/chandra-bridge.ts :: paginaDesdeFoto** → `agruparEnBandas`, `bandaSuperior`, `canvasDesdeDataUrl`, `esTituloDeDocumento`, `lineaEnRect`, `mapLineasAConversion`, `ocrLines`, `recortarTodos`, `regionesDesdeCampos`
- **apps/tamiz/src/lib/documento/conversion/chandra-bridge.ts :: regionesDesdeCampos** → `rectAPx`
- **apps/tamiz/src/lib/documento/conversion/visor-conversion.ts :: armarDocumentoVisorConv** → `escapar`, `kb`, `seccionCapturas`, `seccionLoImportante`
- **apps/tamiz/src/lib/documento/conversion/visor-conversion.ts :: estadoHtml** → `escapar`
- **apps/tamiz/src/lib/documento/conversion/visor-conversion.ts :: prepararVisorConversionDev** → `armarDocumentoVisorConv`, `convertirActaAChandra`, `fotosAConvertir`
- **apps/tamiz/src/lib/documento/conversion/visor-conversion.ts :: seccionCapturas** → `escapar`
- **apps/tamiz/src/lib/documento/conversion/visor-conversion.ts :: seccionLoImportante** → `dniDe`, `escapar`, `estadoHtml`, `fechaDeTexto`, `filaResumen`, `firmaHtml`, `nombreDe`, `valorTexto`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: abrirCamaraPrincipal** → `abrirConTimeout`, `abrirPorCache`, `cancelado`, `chooseMainProbe`, `clearMainCameraCache`, `esErrorPermiso`, `huellaDispositivos`, `leerFacingDeStream`, `leerLenteDeStream`, `leerVideoinputs`, `lenteCoincide`, `probeCamera`, `readMainCameraCache`, `writeMainCameraCache`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: abrirCamaraTrasera** → `abrirCamaraPrincipal`, `abrirConCascada`, `cancelado`, `registrarTelemetria`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: abrirConCascada** → `abrirConTimeout`, `esErrorPermiso`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: abrirConTimeout** → `resolve`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: abrirPorCache** → `abrirConTimeout`, `clearMainCameraCache`, `esErrorPermiso`, `leerFacingDeStream`, `leerHuellaVideoinput`, `leerLenteDeStream`, `lenteCoincide`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: capsCoinciden** → `cerca`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: chooseMainProbe** → `byRes`, `esSondaFrontal`, `poolSinMenores`, `tieneRealAF`, `wordCount`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: leerHuellaVideoinput** → `huellaDispositivos`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: lenteCoincide** → `capsCoinciden`, `tieneRealAF`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: poolSinMenores** → `areaSonda`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: probeCamera** → `readCapsNum`, `resolve`
- **apps/tamiz/src/lib/documento/core/camara-principal.ts :: readMainCameraCache** → `clearMainCameraCache`
- **apps/tamiz/src/lib/documento/core/captura-refuerzo.ts :: alcanzaMinimo** → `ladoMayor`
- **apps/tamiz/src/lib/documento/core/captura-refuerzo.ts :: ladoMayor** → `medidasValidas`
- **apps/tamiz/src/lib/documento/core/captura-refuerzo.ts :: necesitaRefuerzo** → `ladoMayor`
- **apps/tamiz/src/lib/documento/core/captura-refuerzo.ts :: planRefuerzo** → `necesitaRefuerzo`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: emit** → `onFrame`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: frameHistogram** → `lumaHistogram`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: handleResult** → `computeEccentricityScore`, `computeExposureScore`, `computeSharpnessScore`, `computeShutterDecision`, `computeStabilityScore`, `computeTotalScore`, `detectionTimedOut`, `emit`, `isDeviceStable`, `onNoDetectTimeout`, `onTrigger`, `quadTouchesEdge`, `shouldTriggerShutter`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: scheduleNext** → `tick`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: start** → `getScannerWorker`, `scheduleNext`, `stop`, `waitReady`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: stop** → `destroy`
- **apps/tamiz/src/lib/documento/core/frame-loop.ts :: tick** → `detectRaw`, `frameHistogram`, `handleResult`, `longSideProceso`, `scheduleNext`
- **apps/tamiz/src/lib/documento/core/motion-stabilizer.ts :: (módulo)** → `init`
- **apps/tamiz/src/lib/documento/core/motion-stabilizer.ts :: requestMotionPermission** → `requestPermission`
- **apps/tamiz/src/lib/documento/core/pdf-export.ts :: paginaDe** → `cabecera`, `formatoDe`
- **apps/tamiz/src/lib/documento/core/pdf-export.ts :: pdfConsolidadoDeActas** → `paginaDe`
- **apps/tamiz/src/lib/documento/core/pdf-export.ts :: pdfDeActa** → `paginaDe`
- **apps/tamiz/src/lib/documento/core/quality.ts :: shouldTriggerShutter** → `computeShutterDecision`
- **apps/tamiz/src/lib/documento/core/sensor-profiler.ts :: clampBlobToSafeCap** → `dentroDelTope`, `jpegDimensionsFromBlob`, `resolve`
- **apps/tamiz/src/lib/documento/core/sensor-profiler.ts :: profileActiveSensor** → `topeLadoLargoPx`
- **apps/tamiz/src/lib/documento/core/wake-lock.ts :: adquirir** → `addEventListener`, `adquirir`, `request`
- **apps/tamiz/src/lib/documento/core/wake-lock.ts :: alVisible** → `adquirir`
- **apps/tamiz/src/lib/documento/core/wake-lock.ts :: useWakeLock** → `adquirir`, `release`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: abrirDb** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: blobADataUrl** → `resolve`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: borrarEvidencia** → `abrirDb`, `reject`, `resolve`, `warn`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: compactarFoto** → `dataUrlABlob`, `resolve`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: guardarCorridaEvidencia** → `abrirDb`, `cabeceraEvidencia`, `compactarFoto`, `mereceEvidencia`, `pedir`, `reject`, `resolve`, `warn`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: listarCorridasEvidencia** → `abrirDb`, `pedir`, `warn`
- **apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts :: pedir** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/dla/config.ts :: (módulo)** → `configurarModelo`
- **apps/tamiz/src/lib/documento/dla/plusl.ts :: (módulo)** → `rutaPublica`
- **apps/tamiz/src/lib/documento/dla/plusl.ts :: descargarPlusL** → `combinarTrozos`, `formatearMB`, `onProgreso`, `sha256HexDeBytes`, `urlPlusL`
- **apps/tamiz/src/lib/documento/dla/plusl.ts :: urlPlusL** → `rutaPublica`
- **apps/tamiz/src/lib/documento/fachada.ts :: detectDocumentEdges** → `detectarQuadDeFoto`
- **apps/tamiz/src/lib/documento/fachada.ts :: warmUpScannerWorker** → `warmUpScannerWorker`
- **apps/tamiz/src/lib/documento/flags.ts :: leerFlags** → `refrescarFlags`
- **apps/tamiz/src/lib/documento/flags.ts :: opcionesRescateHeic** → `leerFlags`
- **apps/tamiz/src/lib/documento/flags.ts :: refrescarFlags** → `sanearFlags`
- **apps/tamiz/src/lib/documento/flags.ts :: sanearFlags** → `num`
- **apps/tamiz/src/lib/documento/hash.ts :: claveRevisionVisor** → `sha256HexDeDataUrl`
- **apps/tamiz/src/lib/documento/jornada.ts :: abrirJornada** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/jornada.ts :: blobADataUrl** → `resolve`
- **apps/tamiz/src/lib/documento/jornada.ts :: cargarJornada** → `abrirJornada`, `pedir`
- **apps/tamiz/src/lib/documento/jornada.ts :: compactarActa** → `dataUrlABlob`, `desenlaceSinOriginal`
- **apps/tamiz/src/lib/documento/jornada.ts :: guardarActaEnRevision** → `abrirJornada`, `compactarActa`, `notificarFallo`, `reject`, `resolve`
- **apps/tamiz/src/lib/documento/jornada.ts :: guardarCrudaEnIdb** → `abrirJornada`, `dataUrlABlob`, `notificarFallo`, `reject`, `resolve`
- **apps/tamiz/src/lib/documento/jornada.ts :: guardarJornada** → `abrirJornada`, `notificarFallo`, `reject`, `resolve`
- **apps/tamiz/src/lib/documento/jornada.ts :: leerActaEnRevision** → `abrirJornada`, `esSlotActa`, `materializarActa`, `pedir`
- **apps/tamiz/src/lib/documento/jornada.ts :: materializarActa** → `blobADataUrl`
- **apps/tamiz/src/lib/documento/jornada.ts :: mesasRealesDe** → `construir`
- **apps/tamiz/src/lib/documento/jornada.ts :: notificarFallo** → `alFallarEscritura`
- **apps/tamiz/src/lib/documento/jornada.ts :: pedir** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: abrirDb** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: activarGuardado** → `abrirDb`, `activarMolde`, `pedir`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: borrarMolde** → `abrirDb`, `pedir`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: guardarMolde** → `abrirDb`, `idDe`, `pedir`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: listarMoldes** → `abrirDb`, `pedir`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: migrarDesdeLocalStorage** → `abrirDb`, `pedir`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: moldePorNombre** → `listarMoldes`
- **apps/tamiz/src/lib/documento/molde/almacen.ts :: pedir** → `reject`, `resolve`
- **apps/tamiz/src/lib/documento/molde/catalogo.ts :: sembrarCatalogo** → `borrarMolde`, `decidirSiembra`, `erroresMolde`, `esMoldeUniversal`, `guardarMolde`, `info`, `leerMarca`, `listarMoldes`, `nombresDeOperador`, `origen`, `planDeDuplicados`, `sellar`, `sha256HexDeTexto`, `urlDelMolde`, `warn`
- **apps/tamiz/src/lib/documento/molde/desenlaces.ts :: ausenciaComprobada** → `anclaUbicada`
- **apps/tamiz/src/lib/documento/molde/desenlaces.ts :: clasificarDesenlace** → `ausenciaComprobada`
- **apps/tamiz/src/lib/documento/molde/diagnostico-chat.ts :: textoDiagnosticoChat** → `confTextual`, `forenseCrudo`, `valorCorto`
- **apps/tamiz/src/lib/documento/molde/edicion.ts :: reevaluarResumenConEdiciones** → `campoEditable`, `patronCumple`, `validacionesDe`, `veredictoDeResumen`
- **apps/tamiz/src/lib/documento/molde/edicion.ts :: validacionesDe** → `evaluarValidaciones`, `filaAResultado`
- **apps/tamiz/src/lib/documento/molde/enrutamiento.ts :: candidatosDeSesion** → `listarMoldes`, `moldeActivo`
- **apps/tamiz/src/lib/documento/molde/enrutamiento.ts :: debeEnrutar** → `moldeElectoral`
- **apps/tamiz/src/lib/documento/molde/enrutamiento.ts :: elegirCandidato** → `moldesIdentificados`, `ratioAnclasDe`
- **apps/tamiz/src/lib/documento/molde/enrutamiento.ts :: ratioAnclasDe** → `anclasDeMolde`, `buscarAncla`
- **apps/tamiz/src/lib/documento/molde/enrutamiento.ts :: sembrarMoldeDemo** → `guardarMolde`, `listarMoldes`
- **apps/tamiz/src/lib/documento/molde/enrutamiento.ts :: veredictoDeResumen** → `clasificarDesenlace`, `rechazo`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: asegurarProveedor** → `configurarProveedorOcr`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: banderaManuscritoSiDisponible** → `leerFlags`, `regionesManuscritas`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: evaluarMoldeEnActa** → `asegurarProveedor`, `banderaManuscritoSiDisponible`, `candidatosDeSesion`, `canvasDesdeDataUrl`, `debeEnrutar`, `elegirCandidato`, `evaluarDocumentoUniversal`, `evaluarIdentificacion`, `info`, `leerFlags`, `moldeActivo`, `obligatoriosOk`, `ocrLines`, `paginasEsperadasDe`, `ratioAnclasDe`, `resumir`, `segundaOpinionCasillas`, `sembrarCatalogo`, `sembrarMoldeDemo`, `warn`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: evaluarMoldeMultipagina** → `asegurarProveedor`, `canvasDesdeDataUrl`, `evaluarDocumentoUniversal`, `info`, `leerFlags`, `moldeActivo`, `moldePorNombre`, `paginasEsperadasDe`, `resumir`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: filasDeCampos** → `umbralEfectivo`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: resumir** → `banderasAgregadas`, `filasDeCampos`, `geometriaDe`
- **apps/tamiz/src/lib/documento/molde/evaluacion.ts :: segundaOpinionCasillas** → `crearDetectorCasillas`, `detectar`, `leerFlags`, `warn`
- **apps/tamiz/src/lib/documento/molde/importar.ts :: importarMoldeDesdeTexto** → `erroresMolde`, `esMoldeUniversal`, `esSobreConMolde`, `revisarPaginasRef`, `verificarSobreMolde`
- **apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts :: (módulo)** → `ocrLines`
- **apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts :: ocrLines** → `getWorker`, `lineasDesdeBlocksTesseract`, `marcarReconocimientoTesseract`, `recognize`, `setParameters`
- **apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts :: ocrTextoUnico** → `getWorker`, `marcarReconocimientoTesseract`, `recognize`, `setParameters`
- **apps/tamiz/src/lib/documento/molde/registry.ts :: activarMolde** → `erroresMolde`, `esMoldeUniversal`
- **apps/tamiz/src/lib/documento/molde/registry.ts :: moldeActivo** → `esMoldeUniversal`
- **apps/tamiz/src/lib/documento/molde/registry.ts :: paginasEsperadas** → `moldeActivo`, `paginasEsperadasDe`
- **apps/tamiz/src/lib/documento/obs/captura.tsx :: componentDidCatch** → `breadcrumb`
- **apps/tamiz/src/lib/documento/obs/captura.tsx :: emitirPerfDeActa** → `breadcrumb`
- **apps/tamiz/src/lib/documento/obs/captura.tsx :: instalarCaptura** → `breadcrumb`
- **apps/tamiz/src/lib/documento/obs/sensores.ts :: iniciarTransporte** → `breadcrumb`
- **apps/tamiz/src/lib/documento/obs/sensores.ts :: iniciarUso** → `breadcrumb`
- **apps/tamiz/src/lib/documento/obs/sensores.ts :: instalarObserverLcpCls** → `reportar`
- **apps/tamiz/src/lib/documento/obs/sensores.ts :: reportar** → `cls`, `lcp`
- **apps/tamiz/src/lib/documento/ocr/tesseract.ts :: tessPrecalentar** → `getWorker`
- **apps/tamiz/src/lib/documento/pipeline.ts :: correrPipelineL2** → `aplicarPoliticaUniversal`, `calidadDeActa`, `clasificarDesdeOcr`, `conRampa`, `construirActa`, `contrasteEfectivoDe`, `decodeArchivoMemo`, `decodificarQrCapa0Camara`, `defaultQuad`, `detectarQuadDeFoto`, `emitir`, `esperarWorkerCaliente`, `esquinasDeActa`, `evaluarEstructuraActa`, `evaluarGate`, `evaluarMolde`, `info`, `leerFlags`, `marcar`, `processImage`, `processImageDual`, `razonTinta`, `reconocerTesseractPagina`, `scoreDeCalidad`, `senalDeContenido`, `senalDeLectura`, `veredictoDeResumen`, `warn`
- **apps/tamiz/src/lib/documento/pipeline.ts :: onProgresoOcr** → `conRampa`, `emitir`
- **apps/tamiz/src/lib/documento/pipeline.ts :: razonTinta** → `loadImageMemo`, `razonTintaDePixeles`
- **apps/tamiz/src/lib/documento/politica/auto-guardado.ts :: decidirAutoGuardado** → `obligatorioValido`
- **apps/tamiz/src/lib/documento/politica/auto-guardado.ts :: esLegible** → `decidirAutoGuardado`
- **apps/tamiz/src/lib/documento/puente/enganche.ts :: iniciarPuenteSupervision** → `iniciarPuenteSupervision`
- **apps/tamiz/src/lib/documento/puente/envio.ts :: esOrigenLocal** → `hubEnUso`
- **apps/tamiz/src/lib/documento/puente/envio.ts :: iniciarPuenteSupervision** → `sincronizarAhora`
- **apps/tamiz/src/lib/documento/puente/envio.ts :: sincronizarAhora** → `hubEnUso`
- **apps/tamiz/src/lib/documento/simulacion-imagenes.ts :: dibujarImagenSimulada** → `dibujarActaOptima`, `dibujarActaRechazada`, `dibujarDocumentoNoIdentificado`, `dibujarReciboLuz`
- **apps/tamiz/src/lib/documento/store/edicion.ts :: editarCampoActa** → `campoEditable`, `candidatosDeSesion`, `decidirAutoGuardado`, `get`, `guardarActaEnRevision`, `info`, `leerFlags`, `reevaluarResumenConEdiciones`, `registrarEnvio`, `set`, `tituloDeEdicion`, `warn`
- **apps/tamiz/src/lib/documento/store/edicion.ts :: tituloDeEdicion** → `tituloPaginaActual`
- **apps/tamiz/src/lib/documento/store/envio.ts :: archivarCaptura** → `fotoParaLibro`, `get`, `getBridge`, `horaHistorial`, `idHistorial`, `set`, `sha256HexDeDataUrl`
- **apps/tamiz/src/lib/documento/store/envio.ts :: archivarHueco** → `claveDeMesa`, `claveDePuesto`, `ocupado`, `tipoPaginaDe`
- **apps/tamiz/src/lib/documento/store/envio.ts :: crearEnvio** → `archivarHueco`, `get`, `getBridge`, `guardarCrudaEnIdb`, `horaHistorial`, `idHistorial`, `refrescarMesasDeArchivo`, `registrarEnvio`, `set`, `sha256HexDeDataUrl`, `tituloPaginaActual`, `tituloYUbicacionDe`
- **apps/tamiz/src/lib/documento/store/envio.ts :: fotoParaLibro** → `loadImageMemo`
- **apps/tamiz/src/lib/documento/store/envio.ts :: registrarEnvio** → `archivarHueco`, `fotoParaLibro`, `get`, `getBridge`, `horaHistorial`, `idHistorial`, `marcarPaginaOK`, `redActual`, `refrescarMesasDeArchivo`, `set`, `sha256HexDeDataUrl`
- **apps/tamiz/src/lib/documento/store/envio.ts :: tituloPaginaActual** → `etiquetaFormulario`, `get`
- **apps/tamiz/src/lib/documento/store/guion.ts :: refrescarMesasDeArchivo** → `get`, `mesasRealesDe`, `set`
- **apps/tamiz/src/lib/documento/store/index.ts :: (módulo)** → `crearCaptura`, `crearEnvio`, `crearJornada`, `crearNavegacion`, `enFalloEscrituraJornada`, `guardarJornada`, `warn`
- **apps/tamiz/src/lib/documento/store/index.ts :: crearCaptura** → `archivarCaptura`, `debug`, `decidirAutoGuardado`, `dispararEscaneo`, `editarCampoActa`, `error`, `escanearActa`, `esFalloMemoriaMotor`, `evaluarMoldeMultipagina`, `get`, `getBridge`, `guardarCorridaEvidencia`, `info`, `leerFlags`, `mejorarResolucion`, `moldeActivo`, `mostrarAvisoVisor`, `paginasEsperadas`, `procedeArchivadoAutomatico`, `reciclarWorkersPostEscaneo`, `reconocerTexto`, `recortar`, `registrarEnvio`, `revelar`, `rotarDataUrl90`, `set`, `simularImagen`, `tituloDeArchivo`, `veredictoDeResumen`, `warn`
- **apps/tamiz/src/lib/documento/store/index.ts :: crearJornada** → `cargarJornada`, `guardarActaEnRevision`, `guardarJornada`, `refrescarMesasDeArchivo`, `set`, `warn`
- **apps/tamiz/src/lib/documento/store/index.ts :: reciclarWorkersPostEscaneo** → `leerFlags`, `reiniciarWorkerTesseractSiInactivo`
- **apps/tamiz/src/lib/documento/store/index.ts :: tituloDeArchivo** → `get`, `moldeActivo`, `tituloPaginaActual`
- **apps/tamiz/src/lib/documento/store/navegacion.ts :: crearNavegacion** → `get`, `set`, `sha256HexDeDataUrl`
- **apps/tamiz/src/lib/documento/ui/banner.ts :: faltantesDelMolde** → `clasificarDesenlace`
- **apps/tamiz/src/lib/documento/ui/banner.ts :: mandaElMolde** → `estaClasificado`, `estaIdentificado`
- **apps/tamiz/src/lib/documento/ui/banner.ts :: notaDelBanner** → `clasificarDesenlace`, `estaClasificado`, `etiquetasInseguras`, `faltantesDelMolde`, `mandaElMolde`
- **apps/tamiz/src/lib/documento/ui/banner.ts :: textoDelBanner** → `estaClasificado`, `estaIdentificado`
- **apps/tamiz/src/lib/documento/ui/banner.ts :: tituloDelAviso** → `estaClasificado`, `mandaElMolde`
- **apps/tamiz/src/lib/documento/ui/forense.ts :: detalleForense** → `filasMedicionBruta`, `insigniaUbicacion`, `pct`
- **apps/tamiz/src/lib/documento/ui/forense.ts :: lineasGeometria** → `chipEncuadre`, `rotuloRecorte`
- **apps/tamiz/src/lib/documento/ui/ZoomableVisor.tsx :: medir** → `setOverlayBox`
- **apps/tamiz/src/lib/documento/ui/ZoomableVisor.tsx :: ZoomableVisor** → `cancelDeferredTap`, `clampZoomPan`, `commitZoomScale`, `endCompare`, `medir`, `onClose`, `onNext`, `onOpenFullscreen`, `onPrev`, `onStagePointerUp`, `resetZoom`, `setComparing`, `setOverlayBox`, `setZoomHintVisible`, `setZoomPct`, `startCompareTimer`, `vibrarSeguro`, `zoomAtPoint`, `zoomRelToCenter`
- **apps/tamiz/src/lib/logger.ts :: debug** → `linea`
- **apps/tamiz/src/lib/logger.ts :: error** → `linea`
- **apps/tamiz/src/lib/logger.ts :: info** → `linea`
- **apps/tamiz/src/lib/logger.ts :: warn** → `linea`
- **packages/dla-onnx/src/casillas.ts :: crearDetectorCasillas** → `configuracionLista`, `crearDetector`, `detectar`
- **packages/dla-onnx/src/manuscrito.ts :: crearDetectorManuscrito** → `configuracionLista`, `crearDetector`, `detectar`
- **packages/dla-onnx/src/manuscrito.ts :: regionesManuscritas** → `crearDetectorManuscrito`, `detectar`
- **packages/dla-onnx/src/regiones.ts :: crearDetectorLayout** → `configuracionLista`, `crearDetector`, `detectar`
- **packages/dla-onnx/src/runtime.ts :: configuracionLista** → `urlModelo`
- **packages/dla-onnx/src/runtime.ts :: crearDetector** → `crearWorkerDetector`
- **packages/dla-onnx/src/runtime.ts :: crearWorkerDetector** → `pedir`, `reject`, `resolve`, `urlModelo`
- **packages/dla-onnx/src/worker.ts :: (módulo)** → `crearSesion`, `detectarConSesion`, `responder`
- **packages/dla-onnx/src/worker.ts :: aDeteccion** → `clamp01`, `nombreClase`
- **packages/dla-onnx/src/worker.ts :: crearSesion** → `bufferModelo`
- **packages/dla-onnx/src/worker.ts :: decodificarDetr** → `clamp01`, `data0`, `nombreClase`
- **packages/dla-onnx/src/worker.ts :: decodificarYolo** → `aDeteccion`, `nms`
- **packages/dla-onnx/src/worker.ts :: detectarConSesion** → `decodificarDetr`, `decodificarYolo`, `detectarLayoutDocumento`
- **packages/dla-onnx/src/worker.ts :: detectarLayoutDocumento** → `clamp01`, `nms`
- **packages/dla-onnx/src/worker.ts :: nms** → `iou`
- **packages/layout-core/src/clases.ts :: (módulo)** → `normalizaClave`
- **packages/layout-core/src/clases.ts :: normalizarClase** → `normalizaClave`
- **packages/layout-core/src/evaluar.ts :: evaluarEstructura** → `evaluarRegla`, `iou`
- **packages/layout-core/src/evaluar.ts :: evaluarRegla** → `area`, `cumpleTamano`, `dentroZona`, `nmsClaseAgnostico`, `normalizarClase`, `partirContenedor`
- **packages/layout-core/src/evaluar.ts :: partirContenedor** → `clamp01`
- **packages/layout-core/src/geom.ts :: contencion** → `area`, `inter`
- **packages/layout-core/src/geom.ts :: contenidoEn** → `area`, `inter`
- **packages/layout-core/src/geom.ts :: iou** → `area`, `inter`
- **packages/layout-core/src/matcher.ts :: matchVsGt** → `contencion`, `iou`
- **packages/layout-core/src/matcher.ts :: metricas** → `matchVsGt`
- **packages/layout-core/src/nms.ts :: nmsClaseAgnostico** → `iou`
- **packages/layout-core/tests/evaluar.test.ts :: (módulo)** → `cajas`, `conModelo`, `evaluarEstructura`, `metricas`, `nmsClaseAgnostico`, `normalizarClase`
- **packages/layout-core/tests/evaluar.test.ts :: cajas** → `normalizarClase`
- **packages/layout-core/tests/geom.test.ts :: (módulo)** → `area`, `clamp01`, `comoXYXY`, `contencion`, `contencionZona`, `contenidoEn`, `inter`, `interseccionZona`, `iou`, `iouZona`, `predFuso`, `predLocal`
- **packages/layout-core/tests/geom.test.ts :: contencionZona** → `interseccionZona`
- **packages/layout-core/tests/geom.test.ts :: iouZona** → `interseccionZona`
- **packages/layout-core/tests/geom.test.ts :: predFuso** → `comoXYXY`, `contenidoEn`, `iou`
- **packages/layout-core/tests/geom.test.ts :: predLocal** → `contencionZona`, `iouZona`
- **packages/scanner-core/conversion/exportHtml.ts :: exportarHtml** → `renderBloque`
- **packages/scanner-core/conversion/exportHtml.ts :: inlinearImagenes** → `dataUri`
- **packages/scanner-core/conversion/exportHtml.ts :: renderBloque** → `inlinearImagenes`, `renderTabla`
- **packages/scanner-core/conversion/html.ts :: htmlFirmaInline** → `escapar`
- **packages/scanner-core/conversion/html.ts :: htmlPie** → `unirLineas`
- **packages/scanner-core/conversion/html.ts :: htmlSeccion** → `unirLineas`
- **packages/scanner-core/conversion/html.ts :: htmlTexto** → `escapar`
- **packages/scanner-core/conversion/html.ts :: unirLineas** → `escapar`, `vaciar`
- **packages/scanner-core/conversion/lectura.ts :: ordenarRegiones** → `esFooter`, `esHeader`, `ordenarEdge`
- **packages/scanner-core/conversion/md.ts :: bloqueAMd** → `imgAMd`, `mdDeHtmlInterno`
- **packages/scanner-core/conversion/md.ts :: exportarMarkdown** → `bloqueAMd`, `tablaAMd`
- **packages/scanner-core/conversion/md.ts :: tablaAMd** → `celdasDeHtmlTabla`, `expandir`, `renderFila`
- **packages/scanner-core/conversion/md5.ts :: base64ABytes** → `from`
- **packages/scanner-core/conversion/md5.ts :: bytesABase64** → `from`, `toString`
- **packages/scanner-core/conversion/md5.ts :: md5Hex** → `rotl`
- **packages/scanner-core/conversion/md5.ts :: nombreArchivoImagen** → `md5Hex`
- **packages/scanner-core/conversion/recortes.ts :: bitmapDesdeBytes** → `reject`, `resolve`
- **packages/scanner-core/conversion/recortes.ts :: recortar** → `bytesABase64`
- **packages/scanner-core/conversion/recortes.ts :: recortarConCanvas** → `recortar`
- **packages/scanner-core/conversion/recortes.ts :: recortarConOffscreen** → `recortar`
- **packages/scanner-core/conversion/recortes.ts :: recortarTodos** → `recortar`
- **packages/scanner-core/conversion/serializar.ts :: asignarLineas** → `centro`, `onAviso`, `tipoDeRegion`
- **packages/scanner-core/conversion/serializar.ts :: convertirAChandra** → `serializarPagina`
- **packages/scanner-core/conversion/serializar.ts :: convertirTodo** → `convertirAChandra`, `exportarHtml`, `exportarMarkdown`, `pareceChandraPropio`
- **packages/scanner-core/conversion/serializar.ts :: pareceChandraPropio** → `base64ABytes`
- **packages/scanner-core/conversion/serializar.ts :: serializarPagina** → `armarTabla`, `asignarLineas`, `base64ABytes`, `cropper`, `htmlFirmaInline`, `htmlPicture`, `htmlPie`, `htmlSeccion`, `htmlTexto`, `nombreArchivoImagen`, `onAviso`, `ordenarRegiones`, `polygonDe`, `tipoDeRegion`
- **packages/scanner-core/conversion/tablas.ts :: armarTabla** → `centroEn`, `escapar`, `htmlDeEstructura`, `indiceCol`, `unicos`
- **packages/scanner-core/core/calidad.ts :: calidadDeActa** → `dataUrlAGris`
- **packages/scanner-core/core/calidad.ts :: dataUrlAGris** → `canvasDesdeDataUrl`, `grisesDesdeCanvas`
- **packages/scanner-core/core/calidad.ts :: esquinasDeActa** → `dataUrlAGris`, `lado`
- **packages/scanner-core/core/calidad.ts :: lado** → `fraccionTinta`
- **packages/scanner-core/core/calidad.ts :: scoreDeCalidad** → `contrasteEfectivoDe`
- **packages/scanner-core/core/canvas-imagen.ts :: estirarContrasteEnCanvas** → `percentilesP5P95`
- **packages/scanner-core/core/canvas-imagen.ts :: rotarDataUrl90** → `canvasDesdeDataUrl`, `rotarCanvas90`
- **packages/scanner-core/core/detector-client.ts :: (módulo)** → `getScannerWorker`
- **packages/scanner-core/core/detector-client.ts :: detect** → `computeProcessDims`, `enqueue`, `nextTs`, `send`
- **packages/scanner-core/core/detector-client.ts :: detectRaw** → `nextTs`, `send`
- **packages/scanner-core/core/detector-client.ts :: dispose** → `rejectAll`
- **packages/scanner-core/core/detector-client.ts :: enhance** → `enqueue`, `nextTs`, `send`
- **packages/scanner-core/core/detector-client.ts :: handleMessage** → `readyResolve`, `reject`
- **packages/scanner-core/core/detector-client.ts :: rejectAll** → `reject`
- **packages/scanner-core/core/detector-client.ts :: send** → `reject`
- **packages/scanner-core/core/detector-client.ts :: spawn** → `handleMessage`, `readyResolve`, `rejectAll`, `WORKER_URL`
- **packages/scanner-core/core/detector-client.ts :: waitReady** → `origResolve`, `rejectAll`, `resolve`, `spawn`
- **packages/scanner-core/core/detector-client.ts :: warmUpScannerWorker** → `getScannerWorker`, `waitReady`
- **packages/scanner-core/core/detector-client.ts :: warp** → `enqueue`, `nextTs`, `send`
- **packages/scanner-core/core/detector-client.ts :: WORKER_URL** → `urlAssetPublico`
- **packages/scanner-core/core/hash.ts :: sha256HexDeBytes** → `aHex`
- **packages/scanner-core/core/hash.ts :: sha256HexDeDataUrl** → `sha256HexDeBytes`
- **packages/scanner-core/core/hash.ts :: sha256HexDeTexto** → `sha256HexDeBytes`
- **packages/scanner-core/core/image-modes.ts :: bradleyRoth** → `integralImage`, `oddWindow`
- **packages/scanner-core/core/image-modes.ts :: enhanceToRgba** → `bradleyRoth`, `correctedGrayWithModel`, `despeckleBinary`, `edgeAwareSharpenGray`, `estimateShadowModel`, `grayToRgba`, `rebuildRgbaWithChroma`, `rgbaToGray`, `sauvola`, `textTargetLumaLut`, `whitePointStretchPct`
- **packages/scanner-core/core/image-modes.ts :: estimateIlluminationMap** → `morphClose`, `sampleDownscale`
- **packages/scanner-core/core/image-modes.ts :: estimateShadowModel** → `estimateIlluminationMap`
- **packages/scanner-core/core/image-modes.ts :: morphClose** → `slidingMinMax1D`
- **packages/scanner-core/core/image-modes.ts :: sauvola** → `integralImage`, `integralImageSq`, `oddWindow`
- **packages/scanner-core/core/image-modes.ts :: slidingMinMax1D** → `better`
- **packages/scanner-core/core/image-modes.ts :: unsharpRgba** → `blurChannel`, `gaussianKernel1D`
- **packages/scanner-core/core/image-processor.ts :: aplicarFiltroBw** → `enhanceToRgba`, `unsharpRgba`
- **packages/scanner-core/core/image-processor.ts :: applyFilterToCanvas** → `enhanceToRgba`, `filterToEnhanceMode`, `unsharpRgba`
- **packages/scanner-core/core/image-processor.ts :: applyUnsharpToCanvas** → `unsharpRgba`
- **packages/scanner-core/core/image-processor.ts :: blobToDataURL** → `reject`, `resolve`
- **packages/scanner-core/core/image-processor.ts :: detectDocumentEdgesDetail** → `detectSobel`, `detectWithWorker`
- **packages/scanner-core/core/image-processor.ts :: detectDocumentEdgesSobel** → `detectSobel`
- **packages/scanner-core/core/image-processor.ts :: detectSobel** → `clampMargen`, `decodificar`, `findEdgeX`, `findEdgeY`, `findEdgeYBottom`, `gray`
- **packages/scanner-core/core/image-processor.ts :: detectWithWorker** → `decodificar`, `detect`, `floatsToQuad`, `getScannerWorker`, `isValidQuadFloats`, `quadArea`, `waitReady`
- **packages/scanner-core/core/image-processor.ts :: fileToCaptureDataUrl** → `reject`, `resolve`
- **packages/scanner-core/core/image-processor.ts :: findEdgeYBottom** → `colPeak`, `lateralVivo`
- **packages/scanner-core/core/image-processor.ts :: jpegDimensionsFromBlob** → `u16`
- **packages/scanner-core/core/image-processor.ts :: loadImage** → `reject`, `resolve`
- **packages/scanner-core/core/image-processor.ts :: obtenerFallbackCanvasWorker** → `publicBaseEfectivo`, `rechazar`, `resolver`, `romperFallbackCanvasWorker`
- **packages/scanner-core/core/image-processor.ts :: processImage** → `anchoSalidaDeQuad`, `anguloDeskew`, `aplicarFiltroBw`, `corregirDeskew`, `decodificar`, `enhanceToRgba`, `imgACanvas`, `processImagePrecise`, `processImageViaFallbackWorker`, `quadSesgado`, `sanearQuad`, `warn`, `warpPerspectiva`
- **packages/scanner-core/core/image-processor.ts :: processImageDual** → `aplicarFiltroBw`, `decodificar`, `imgACanvas`, `processImage`
- **packages/scanner-core/core/image-processor.ts :: processImagePrecise** → `anguloDeskew`, `applyFilterToCanvas`, `applyUnsharpToCanvas`, `bitmapToRotatedCanvas`, `blobToCanvas`, `blobToDataURL`, `corregirDeskew`, `dataUrlToBlob`, `decodificar`, `enhance`, `filterToEnhanceMode`, `getScannerWorker`, `jpegDimensionsFromBlob`, `resolve`, `solidCorners`, `thumbnailFromBlob`, `thumbnailFromCanvas`, `thumbnailFromDataURL`, `waitReady`, `warp`
- **packages/scanner-core/core/image-processor.ts :: processImageViaFallbackWorker** → `fallbackCanvasHabilitado`, `obtenerFallbackCanvasWorker`, `resolve`, `romperFallbackCanvasWorker`, `warn`
- **packages/scanner-core/core/image-processor.ts :: quadArea** → `tri`
- **packages/scanner-core/core/image-processor.ts :: romperFallbackCanvasWorker** → `rechazar`
- **packages/scanner-core/core/image-processor.ts :: thumbnailFromDataURL** → `loadImage`
- **packages/scanner-core/core/quad-guardas.ts :: anchoSalidaDeQuad** → `lado`
- **packages/scanner-core/core/quad-guardas.ts :: sanearQuad** → `defaultQuad`
- **packages/scanner-core/core/types.ts :: esQuadIdentidad** → `defaultQuad`
- **packages/scanner-core/dominio/clasificador.ts :: clasificarDesdeOcr** → `num`, `tipoDeBanda`
- **packages/scanner-core/dominio/clasificador.ts :: claveDeMesa** → `claveDePuesto`, `pad`
- **packages/scanner-core/dominio/clasificador.ts :: claveDePuesto** → `pad`
- **packages/scanner-core/dominio/entorno.ts :: urlAssetPublico** → `publicBaseEfectivo`
- **packages/scanner-core/dominio/image-utils.ts :: decodeImagenLru** → `canvasCon`, `decodeLru`
- **packages/scanner-core/dominio/image-utils.ts :: decodeImagenLruDeBlob** → `decodeImagenLru`
- **packages/scanner-core/dominio/image-utils.ts :: decodeLru** → `loadImage`
- **packages/scanner-core/dominio/image-utils.ts :: encodePngDataUrl** → `reject`, `resolve`
- **packages/scanner-core/dominio/image-utils.ts :: loadImageMemo** → `decodeImagenLru`
- **packages/scanner-core/dominio/image-utils.ts :: procesadaVaciaDataUrl** → `canvasCon`, `loadImageMemo`
- **packages/scanner-core/dominio/image-utils.ts :: rotateProcessedDataUrl** → `canvasCon`, `encodePngDataUrl`, `loadImageMemo`
- **packages/scanner-core/dominio/logger.ts :: error** → `transportar`
- **packages/scanner-core/dominio/logger.ts :: transportar** → `appendEvento`, `appVersion`, `archivoDeStack`, `aTexto`, `digestDe`, `idDispositivo`, `idSesion`, `obtenerBreadcrumbs`
- **packages/scanner-core/dominio/logger.ts :: warn** → `transportar`
- **packages/scanner-core/dominio/senal-lectura.ts :: norm** → `normalizarSimbolo`
- **packages/scanner-core/dominio/senal-lectura.ts :: senalDeLectura** → `norm`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: (módulo)** → `ajustarAfin`, `alloc`, `barra`, `base`, `baseAnclada`, `baseDer`, `baseHermana`, `campoAncla`, `comoCanvas`, `encuadreDifiere`, `escalaDeEncuadre`, `evaluarValidaciones`, `letrasANumero`, `lienzo`, `linea`, `moldeConCruce`, `pal`, `proyectarPorArnes`, `rectTintaEfectivo`, `repararNumeroAmbiguo`, `resFallback`, `resFija`, `resOk`, `rF`, `rotuloDer`, `rotuloProyectado`, `seal`, `traslacion`, `votosDesdeOcrRef`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: base** → `resFallback`, `resOk`, `S`, `traslacion`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: baseAnclada** → `resFallback`, `resOk`, `traslacion`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: baseDer** → `resFallback`, `resOk`, `traslacion`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: baseHermana** → `resFallback`, `resOk`, `traslacion`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: moldeConCruce** → `campoAncla`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: rF** → `resFallback`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: rotuloDer** → `barra`
- **packages/scanner-core/molde/arnes-geometrico.test.ts :: rotuloProyectado** → `barra`
- **packages/scanner-core/molde/banda-fina.test.ts :: (módulo)** → `bboxDeBanda`, `campo`, `decidirBandaFina`, `fila`, `fusionarLineas`, `planDeBanda`
- **packages/scanner-core/molde/banda-fina.ts :: decidirBandaFina** → `unirRect`, `zonaDeCampo`
- **packages/scanner-core/molde/banda-fina.ts :: fusionarLineas** → `iou`
- **packages/scanner-core/molde/canvas-falso.ts :: (módulo)** → `alloc`
- **packages/scanner-core/molde/canvas-falso.ts :: regla** → `pincel`
- **packages/scanner-core/molde/canvas-falso.ts :: toDataURL** → `hashFNV`
- **packages/scanner-core/molde/canvas-falso.ts :: trazo** → `pincel`
- **packages/scanner-core/molde/dictamen-htr.test.ts :: (módulo)** → `dictaminarCampo`
- **packages/scanner-core/molde/encuadre.test.ts :: (módulo)** → `anclas`, `correr`, `def`, `desmontar`, `encuadreDifiere`, `escalaDeEncuadre`, `montarDomFalso`, `proveedor`, `rectMuestraTinta`, `res`
- **packages/scanner-core/molde/encuadre.test.ts :: anclas** → `def`, `res`
- **packages/scanner-core/molde/encuadre.test.ts :: barra** → `pincel`
- **packages/scanner-core/molde/encuadre.test.ts :: correr** → `evaluarDocumentoUniversal`, `hoja`
- **packages/scanner-core/molde/encuadre.test.ts :: hoja** → `barra`, `comoCanvas`, `lienzo`, `trazo`
- **packages/scanner-core/molde/encuadre.test.ts :: proveedor** → `configurarProveedorOcr`
- **packages/scanner-core/molde/extraccion-relacional.test.ts :: (módulo)** → `buscarAncla`, `campo`, `endurecerFallbackNoVerificado`, `firma`, `linea`, `parsearFechaTexto`, `parsearRango`, `resolverRectCampo`, `resultado`, `textoEnRect`, `utc`
- **packages/scanner-core/molde/homografia.ts :: ajustarAfin** → `gauss3`
- **packages/scanner-core/molde/homografia.ts :: anguloDeskew** → `adaptiveThresholdInv`, `grayFromImageData`, `varianzaPerfil`
- **packages/scanner-core/molde/homografia.ts :: resolverHomografia** → `gauss8`
- **packages/scanner-core/molde/homografia.ts :: varianzaPerfil** → `rotarMiniatura`
- **packages/scanner-core/molde/homografia.ts :: warpPerspectiva** → `aplicarHomografia`, `dist`, `resolverHomografia`
- **packages/scanner-core/molde/identificacion-impresos.test.ts :: (módulo)** → `anclaIdentificacionPresente`, `evaluarIdentificacion`, `linea`, `molde`, `moldesIdentificados`
- **packages/scanner-core/molde/identificacion-molde.ts :: anclaIdentificacionPresente** → `contieneFrase`, `contieneTokens`, `normalizarTextoIdent`, `tokens`
- **packages/scanner-core/molde/identificacion-molde.ts :: evaluarIdentificacion** → `anclaIdentificacionPresente`
- **packages/scanner-core/molde/identificacion-molde.ts :: moldesIdentificados** → `evaluarIdentificacion`
- **packages/scanner-core/molde/identificacion-molde.ts :: normalizarTextoIdent** → `plegarDiacriticos`
- **packages/scanner-core/molde/identificacion-molde.ts :: tokens** → `normalizarTextoIdent`
- **packages/scanner-core/molde/imageproc.ts :: adaptiveThresholdInv** → `gaussianBlurReplicate`, `gaussianKernel`
- **packages/scanner-core/molde/imageproc.ts :: binarizeNoLines** → `adaptiveThresholdInv`, `opening1D`
- **packages/scanner-core/molde/imageproc.ts :: canvasOtsu** → `canvasGrayscale`, `otsuThreshold`
- **packages/scanner-core/molde/imageproc.ts :: canvasRealce** → `canvasGrayscale`, `percentilesP5P95`
- **packages/scanner-core/molde/imageproc.ts :: inkRatio** → `connectedComponents`
- **packages/scanner-core/molde/imageproc.ts :: medidaCelda** → `connectedComponents`
- **packages/scanner-core/molde/imageproc.ts :: opening1D** → `idx`, `pushDil`, `pushEros`
- **packages/scanner-core/molde/imageproc.ts :: pushEros** → `idx`
- **packages/scanner-core/molde/letras-numero.ts :: letrasANumero** → `acumular`, `plegarDiacriticos`
- **packages/scanner-core/molde/marca.ts :: cajasHuecasEnBin** → `connectedComponents`, `senalCajaHueca`
- **packages/scanner-core/molde/marca.ts :: clasificarMarcaBin** → `compTocaBorde`, `connectedComponents`, `senalCajaHueca`
- **packages/scanner-core/molde/marca.ts :: clasificarMarcaSobreCrop** → `binarizeNoLines`, `clasificarMarcaBin`, `grayFromImageData`
- **packages/scanner-core/molde/marca.ts :: compTocaBorde** → `esPerimetro`
- **packages/scanner-core/molde/marca.ts :: densidadBorde** → `marca`
- **packages/scanner-core/molde/marca.ts :: detectarCajasHuecas** → `binarizeNoLines`, `cajasHuecasEnBin`, `grayFromImageData`
- **packages/scanner-core/molde/marca.ts :: diferencialSiNo** → `ratioTintaSubCanvas`
- **packages/scanner-core/molde/marca.ts :: metricasFirma** → `binarizeNoLines`, `connectedComponents`, `grayFromImageData`, `inkRatio`
- **packages/scanner-core/molde/marca.ts :: ratioTintaSubCanvas** → `adaptiveThresholdInv`, `grayFromImageData`
- **packages/scanner-core/molde/marca.ts :: senalCajaHueca** → `densidadBorde`
- **packages/scanner-core/molde/medicion-rect.test.ts :: (módulo)** → `aplicarEscalonTinta`, `campo`, `comoCanvas`, `correr`, `desmontar`, `fraccionNegro`, `huerfana`, `lienzo`, `montarDomFalso`, `proveedor`, `trazo`
- **packages/scanner-core/molde/medicion-rect.test.ts :: barra** → `pincel`
- **packages/scanner-core/molde/medicion-rect.test.ts :: correr** → `evaluarDocumentoUniversal`, `hoja`
- **packages/scanner-core/molde/medicion-rect.test.ts :: hoja** → `comoCanvas`, `lienzo`, `palabra`, `trazo`
- **packages/scanner-core/molde/medicion-rect.test.ts :: palabra** → `barra`
- **packages/scanner-core/molde/medicion-rect.test.ts :: proveedor** → `configurarProveedorOcr`
- **packages/scanner-core/molde/numero.test.ts :: (módulo)** → `campo`, `evaluarValidaciones`, `moldeCon`, `numeroDeTexto`, `parsearNumeroEs`, `valorNumerico`
- **packages/scanner-core/molde/numero.ts :: parsearNumeroEs** → `limpiar`
- **packages/scanner-core/molde/orientacion.test.ts :: (módulo)** → `correr`, `desmontar`, `montarDomFalso`, `proveedor`
- **packages/scanner-core/molde/orientacion.test.ts :: correr** → `comoCanvas`, `evaluarDocumentoUniversal`, `lienzo`
- **packages/scanner-core/molde/orientacion.test.ts :: lineasLeidas** → `pal`
- **packages/scanner-core/molde/orientacion.test.ts :: proveedor** → `configurarProveedorOcr`, `lineasLeidas`
- **packages/scanner-core/molde/perfil.ts :: bandasDeTinta** → `grayFromImageData`, `medianaDe`, `otsuThreshold`
- **packages/scanner-core/molde/perfil.ts :: gradosDeEje** → `perfilesDeTinta`
- **packages/scanner-core/molde/perfil.ts :: perfilesDeTinta** → `cv`, `grayFromImageData`, `otsuThreshold`
- **packages/scanner-core/molde/presentacion.ts :: cajaPintada** → `ubicacionVerificada`
- **packages/scanner-core/molde/presentacion.ts :: filasMedicionBruta** → `deltaMedicion`, `pct`
- **packages/scanner-core/molde/presentacion.ts :: recorteVisible** → `veredictoDe`
- **packages/scanner-core/molde/presentacion.ts :: rotuloDocumentoNoIdentificado** → `rotuloDesdeMotivo`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: (módulo)** → `alloc`, `campoEsDeTinta`, `comoCanvas`, `configurarProveedorOcr`, `correr`, `correrAnclada`, `evaluarDocumentoUniversal`, `paginaAnclada`, `paginaBw`, `porId`, `reescalar`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: correr** → `comoCanvas`, `evaluarDocumentoUniversal`, `paginaOriginal`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: correrAnclada** → `comoCanvas`, `evaluarDocumentoUniversal`, `paginaAnclada`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: paginaAnclada** → `lienzo`, `pincel`, `regla`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: paginaBw** → `lienzo`, `trazoZona`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: paginaOriginal** → `lienzo`, `regla`, `trazoZona`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: reescalar** → `drawImage`, `getContext`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: regla** → `pincel`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: toDataURL** → `hashFNV`
- **packages/scanner-core/molde/recorte-tinta-bw.test.ts :: trazoZona** → `pincel`
- **packages/scanner-core/molde/respaldos.test.ts :: (módulo)** → `aplicar`, `aplicarRespaldos`, `equivalenRespaldo`, `fila`, `numeroDeTexto`
- **packages/scanner-core/molde/respaldos.test.ts :: aplicar** → `aplicarRespaldos`, `fila`
- **packages/scanner-core/molde/respaldos.ts :: aplicarRespaldos** → `equivalenRespaldo`, `textoValor`
- **packages/scanner-core/molde/respaldos.ts :: equivalenRespaldo** → `normAlnum`, `numeroDeTexto`
- **packages/scanner-core/molde/respaldos.ts :: normAlnum** → `plegarDiacriticos`
- **packages/scanner-core/molde/respaldos.ts :: numeroDeTexto** → `letrasANumero`, `parsearNumeroEs`
- **packages/scanner-core/molde/respaldos.ts :: transformarFechaMesAnio** → `plegarDiacriticos`
- **packages/scanner-core/molde/respaldos.ts :: transformarImporte** → `formatImporte`, `numeroDeTexto`
- **packages/scanner-core/molde/rubrica.test.ts :: (módulo)** → `aplicarEscalonTinta`, `buscarRubrica`, `comoCanvas`, `desmontar`, `huerfana`, `lienzo`, `montarDomFalso`, `pareja`, `pincel`, `regla`, `trazo`
- **packages/scanner-core/molde/rubrica.test.ts :: pareja** → `trazo`
- **packages/scanner-core/molde/rubrica.ts :: buscarRubrica** → `adaptiveThresholdInv`, `connectedComponents`, `esLineaImpresa`, `esTrazoGrueso`, `grayFromImageData`, `hueco`, `mediana`, `raiz`, `solapeCon`, `ventanaDeRastreo`
- **packages/scanner-core/molde/tabla-detect.ts :: detectarTabla** → `CLAMP01`, `columnasPorOcupacion`, `columnasPorVoto`
- **packages/scanner-core/molde/tabla-detect.ts :: detectarTablaCompleta** → `detectarTabla`, `reticulaDesdeImagen`, `tablaDesdeReticula`
- **packages/scanner-core/molde/tabla-detect.ts :: tablaDesdeReticula** → `bandasAContenido`, `CLAMP01`
- **packages/scanner-core/molde/tabla-imagen.ts :: binarizarZona** → `adaptiveThresholdInv`, `grayFromImageData`
- **packages/scanner-core/molde/tabla-imagen.ts :: reticulaDesdeImagen** → `bandasDesdePerfil`, `binarizarZona`, `opening1D`
- **packages/scanner-core/molde/texto.ts :: normalizarSimbolo** → `plegarDiacriticos`
- **packages/scanner-core/molde/universal-engine.ts :: afinAplicable** → `afinDecente`
- **packages/scanner-core/molde/universal-engine.ts :: afinViable** → `afinDecente`, `ajustarAfin`
- **packages/scanner-core/molde/universal-engine.ts :: alinearAnclas** → `buscarAncla`, `lineasEnFaro`, `ocrLines`, `proveedorOcr`
- **packages/scanner-core/molde/universal-engine.ts :: altoRenglonDe** → `bandasDeTinta`
- **packages/scanner-core/molde/universal-engine.ts :: aplicarEncuadreVisual** → `campoEsDeTinta`, `clampRect`, `cropDataUrl`, `encuadreDifiere`, `fuenteParaTinta`, `rectMuestraTinta`
- **packages/scanner-core/molde/universal-engine.ts :: aplicarEscalonTinta** → `altoRenglonDe`, `buscarRubrica`, `clampRect`, `confPresencia`, `cropDataUrl`, `fuenteParaTinta`, `medirRectCompleto`, `medirTinta`, `metricasFirma`, `recortar`, `umbralEfectivo`
- **packages/scanner-core/molde/universal-engine.ts :: buscarAncla** → `editDistancePonderada`, `normTxt`
- **packages/scanner-core/molde/universal-engine.ts :: contarAnclas** → `buscarAncla`
- **packages/scanner-core/molde/universal-engine.ts :: contarRotulos** → `buscarAncla`
- **packages/scanner-core/molde/universal-engine.ts :: contextoPresente** → `buscarAncla`
- **packages/scanner-core/molde/universal-engine.ts :: costeIndel** → `esDigito`
- **packages/scanner-core/molde/universal-engine.ts :: costeSubstitucion** → `esDigito`
- **packages/scanner-core/molde/universal-engine.ts :: cropDataUrl** → `recortar`
- **packages/scanner-core/molde/universal-engine.ts :: desambiguado** → `contextoPresente`
- **packages/scanner-core/molde/universal-engine.ts :: difierenSoloEnDigitos** → `editDistancePonderada`
- **packages/scanner-core/molde/universal-engine.ts :: editDistancePonderada** → `costeIndel`, `costeSubstitucion`
- **packages/scanner-core/molde/universal-engine.ts :: endurecerFallbackNoVerificado** → `ocrTextIsValid`
- **packages/scanner-core/molde/universal-engine.ts :: escalaDeEncuadre** → `encuadreEnBanda`, `medianaDe`
- **packages/scanner-core/molde/universal-engine.ts :: evaluarCampo** → `canvasGrayscale`, `canvasOtsu`, `canvasRealce`, `clasificarMarcaSobreCrop`, `compilarPatron`, `confPresencia`, `cropDataUrl`, `cumplePatron`, `dictaminarCampo`, `diferencialSiNo`, `esFragmentoDeRotulo`, `fuenteParaTinta`, `limpiarValor`, `lineaDelAncla`, `medirRectCompleto`, `medirTinta`, `metricasFirma`, `norm`, `obtenerLineas`, `ocrTextoUnico`, `patronEfectivo`, `proveedorOcr`, `recortar`, `rectTintaEfectivo`, `rescateAntiTachon`, `resolverRectCampo`, `textoEnRect`, `umbralEfectivo`, `valorRelacionalDe`
- **packages/scanner-core/molde/universal-engine.ts :: evaluarDocumentoUniversal** → `aplicarEncuadreVisual`, `aplicarEscalonTinta`, `aplicarRespaldos`, `bboxDeBanda`, `canvasJpeg`, `decidirBandaFina`, `endurecerFallbackNoVerificado`, `escalaDeEncuadre`, `evaluarCampo`, `evaluarGrupos`, `evaluarValidaciones`, `fusionarLineas`, `marcarAproximadoTinta`, `marcarColisiones`, `medir`, `ocrLines`, `ocrLinesPsm`, `onProgreso`, `planDeBanda`, `proveedorOcr`, `proyectarPorArnes`, `rotarCanvas`, `vocabDeRotulos`
- **packages/scanner-core/molde/universal-engine.ts :: evaluarGrupos** → `demotarPorGrupo`, `restriccionesEfectivas`
- **packages/scanner-core/molde/universal-engine.ts :: evaluarValidaciones** → `evaluarValidacionRango`, `numeroConLetras`, `parsearIgualdad`, `repararCruceNumeroLetras`
- **packages/scanner-core/molde/universal-engine.ts :: evaluarValidacionRango** → `fechaLegible`, `parsearFechaTexto`, `parsearRango`
- **packages/scanner-core/molde/universal-engine.ts :: fallbackReferencia** → `aplicarFinura`, `bandaAdyacente`, `clampRect`
- **packages/scanner-core/molde/universal-engine.ts :: fuenteParaTinta** → `campoEsDeTinta`
- **packages/scanner-core/molde/universal-engine.ts :: grisesDe** → `canvasGrayscale`
- **packages/scanner-core/molde/universal-engine.ts :: identificarDocumento** → `buscarAncla`, `lineasEnFaro`
- **packages/scanner-core/molde/universal-engine.ts :: inliersDe** → `proyectar`
- **packages/scanner-core/molde/universal-engine.ts :: lineasEnFaro** → `puntoEnRect`
- **packages/scanner-core/molde/universal-engine.ts :: mapaOcrRescate** → `binACanvas`, `binarizeNoLines`, `canvasGrayscale`, `ocrLines`, `proveedorOcr`
- **packages/scanner-core/molde/universal-engine.ts :: marcarColisiones** → `iou`
- **packages/scanner-core/molde/universal-engine.ts :: medir** → `contarAnclas`, `contarRotulos`
- **packages/scanner-core/molde/universal-engine.ts :: medirRectCompleto** → `binarizeNoLines`, `fraccionNegro`, `grisesDe`, `inkRatio`
- **packages/scanner-core/molde/universal-engine.ts :: medirTinta** → `binarizeNoLines`, `canvasGrayscale`, `inkRatio`
- **packages/scanner-core/molde/universal-engine.ts :: modeloTraslacion** → `afinViable`, `mediana`
- **packages/scanner-core/molde/universal-engine.ts :: norm** → `plegarDiacriticos`
- **packages/scanner-core/molde/universal-engine.ts :: normTxt** → `normalizarSimbolo`
- **packages/scanner-core/molde/universal-engine.ts :: numeroConLetras** → `letrasANumero`, `valorNumerico`
- **packages/scanner-core/molde/universal-engine.ts :: obtenerMapaRescate** → `mapaOcrRescate`, `onProgreso`
- **packages/scanner-core/molde/universal-engine.ts :: parsearFechaTexto** → `fechaUtc`, `plegarDiacriticos`
- **packages/scanner-core/molde/universal-engine.ts :: proponerAnclas** → `confLinea`, `difierenSoloEnDigitos`, `distanciaRectAZona`, `normTxt`
- **packages/scanner-core/molde/universal-engine.ts :: proyectar** → `aplicarAfin`
- **packages/scanner-core/molde/universal-engine.ts :: proyectarPorArnes** → `afinAplicable`, `afinDecente`, `afinViable`, `aplicarAfin`, `clampRect`, `compilarPatron`, `confPresencia`, `cropDataUrl`, `distCentros`, `escalaPorRecorte`, `fuenteParaTinta`, `inliersDe`, `limpiarValor`, `mediana`, `medirRectCompleto`, `medirTinta`, `metricasFirma`, `modeloTraslacion`, `ocrTextIsValid`, `patronEfectivo`, `pesoDe`, `proyectar`, `proyectarRect`, `recortar`, `rectEditor`, `rectTintaEfectivo`, `rotuloHermano`, `textoEnRect`, `umbralEfectivo`, `votosDesdeReferencia`, `yaVotado`
- **packages/scanner-core/molde/universal-engine.ts :: proyectarRect** → `proyectar`
- **packages/scanner-core/molde/universal-engine.ts :: recortar** → `rectAPx`
- **packages/scanner-core/molde/universal-engine.ts :: rectEditor** → `aplicarFinura`, `bandaAdyacente`
- **packages/scanner-core/molde/universal-engine.ts :: rectMuestraTinta** → `clampRect`
- **packages/scanner-core/molde/universal-engine.ts :: repararCruceNumeroLetras** → `compilarPatron`, `letrasANumero`, `numeroConLetras`, `patronEfectivo`, `repararNumeroAmbiguo`, `valorNumerico`
- **packages/scanner-core/molde/universal-engine.ts :: rescateAntiTachon** → `binACanvas`, `binarizeNoLines`, `canvasGrayscale`, `ocrTextoUnico`, `proveedorOcr`
- **packages/scanner-core/molde/universal-engine.ts :: resolverPorVoto** → `aplicarOffset`, `buscarAncla`, `contextoPresente`, `rectConsensuado`, `votosCoinciden`
- **packages/scanner-core/molde/universal-engine.ts :: resolverRectCampo** → `aplicarOffset`, `buscarAncla`, `desambiguado`, `resolverPorVoto`, `resolverRectRelacional`
- **packages/scanner-core/molde/universal-engine.ts :: resolverRectRelacional** → `aplicarFinura`, `bandaAdyacente`, `buscarAncla`, `clampRect`, `desambiguado`, `detectarCajasHuecas`, `distanciaRelacional`, `elegirCandidatoRelacional`, `fallbackReferencia`, `lineasEnFaro`, `rectsSeSolapan`
- **packages/scanner-core/molde/universal-engine.ts :: sube** → `normTxt`
- **packages/scanner-core/molde/universal-engine.ts :: sugerirUmbralClustering** → `brechaMaximaLog`, `kmeans1D`, `mediaLog`, `sugerirUmbral`
- **packages/scanner-core/molde/universal-engine.ts :: valorNumerico** → `parsearNumeroEs`
- **packages/scanner-core/molde/universal-engine.ts :: verificarFixture** → `valorNumerico`
- **packages/scanner-core/molde/universal-engine.ts :: vocabDeRotulos** → `sube`
- **packages/scanner-core/molde/universal-engine.ts :: votosCoinciden** → `centroDe`, `iou`
- **packages/scanner-core/molde/universal-engine.ts :: votosDesdeReferencia** → `normTxt`
- **packages/scanner-core/molde/universal-types.ts :: erroresHuella** → `esRectValido`
- **packages/scanner-core/molde/universal-types.ts :: erroresLayout** → `esRectValido`
- **packages/scanner-core/molde/universal-types.ts :: erroresMolde** → `erroresExtraccion`, `erroresFixtures`, `erroresGrupos`, `erroresHerencia`, `erroresHuella`, `erroresIdentificacion`, `erroresLayout`, `erroresRespaldos`, `esRectEnPagina`, `esRectValido`, `esRelacionValida`, `idsCamposDe`
- **packages/scanner-core/molde/universal-types.ts :: esMoldeUniversal** → `erroresExtraccion`, `erroresFixtures`, `erroresGrupos`, `erroresHerencia`, `erroresHuella`, `erroresIdentificacion`, `erroresLayout`, `erroresRespaldos`, `esRectEnPagina`, `esRectValido`, `esRelacionValida`, `idsCamposDe`
- **packages/scanner-core/molde/universal-types.ts :: esRectEnPagina** → `esRectValido`
- **packages/scanner-core/molde/valor-relacional.ts :: lineaDelAncla** → `solape`
- **packages/scanner-core/molde/valor-relacional.ts :: lineaSiguiente** → `solape`
- **packages/scanner-core/molde/valor-relacional.ts :: valorRelacionalDe** → `bboxDe`, `confMedia`, `lineaDelAncla`, `lineaSiguiente`, `palabrasEnBanda`, `palabrasResto`, `textoDe`
- **packages/scanner-core/molde/valores-leidos.test.ts :: (módulo)** → `dniDe`, `nombreDe`, `valorTexto`
- **packages/scanner-core/molde/veredicto-campo.test.ts :: (módulo)** → `banderasDelCodigo`, `corregidoPorOperador`, `dictaminarCampo`, `lecturaVerificada`, `motivosContraOk`, `nuncaOk`, `sinConfianza`
- **packages/scanner-core/molde/veredicto-campo.test.ts :: banderasDelCodigo** → `esComentario`
- **packages/scanner-core/molde/veredicto-campo.ts :: lecturaVerificada** → `nuncaOk`
- **packages/scanner-core/molde/veredicto-campo.ts :: motivosContraOk** → `presentes`
- **packages/scanner-core/molde/veredicto-campo.ts :: nuncaOk** → `corregidoPorOperador`, `motivosContraOk`
- **packages/scanner-core/obs-base/breadcrumbs.ts :: breadcrumb** → `registrarBreadcrumb`
- **packages/scanner-core/obs-base/breadcrumbs.ts :: detalleDeTarget** → `closest`, `getAttribute`
- **packages/scanner-core/obs-base/breadcrumbs.ts :: onClic** → `detalleDeTarget`, `registrarBreadcrumb`
- **packages/scanner-core/obs-base/breadcrumbs.ts :: registrarVista** → `registrarBreadcrumb`
- **packages/scanner-core/obs-base/buffer.ts :: abrir** → `reject`, `resolve`
- **packages/scanner-core/obs-base/buffer.ts :: abrirBuffer** → `abrir`
- **packages/scanner-core/obs-base/buffer.ts :: appendEvento** → `abrir`, `completarEvento`, `esperarTx`, `mantener`, `registrarDescarteBuffer`, `transaccion`
- **packages/scanner-core/obs-base/buffer.ts :: completarEvento** → `appVersion`, `idDispositivo`, `idSesion`, `nuevoUuid`
- **packages/scanner-core/obs-base/buffer.ts :: contarEventos** → `abrir`, `pedir`, `transaccion`
- **packages/scanner-core/obs-base/buffer.ts :: esperarTx** → `reject`, `resolve`
- **packages/scanner-core/obs-base/buffer.ts :: eventosPorDigest** → `agregarErrores`, `leerEventos`
- **packages/scanner-core/obs-base/buffer.ts :: leerEventos** → `abrir`, `pedir`, `transaccion`
- **packages/scanner-core/obs-base/buffer.ts :: mantener** → `abrir`, `esperarTx`, `pedir`, `registrarDescarteBuffer`, `resolve`, `transaccion`
- **packages/scanner-core/obs-base/buffer.ts :: pedir** → `reject`, `resolve`
- **packages/scanner-core/obs-base/buffer.ts :: purgarBuffer** → `abrir`, `esperarTx`, `transaccion`
- **packages/scanner-core/obs-base/buffer.ts :: registrarDescarteBuffer** → `appendEvento`, `digestDe`, `obtenerBreadcrumbs`
- **packages/scanner-core/obs-base/digest.ts :: digestDe** → `archivoDeStack`, `fnv1a8`, `normalizarMensaje`
- **packages/scanner-core/obs-base/identidad.ts :: idDispositivo** → `nuevoUuid`
- **packages/scanner-core/obs-base/identidad.ts :: idSesion** → `nuevoUuid`
- **packages/scanner-core/qr/capa0-qr.client.ts :: decodificarQrCapa0Camara** → `canvasDeBlobParaPrechequeo`, `decodificarQrCapa0Worker`, `decodificarQrDeCapture`, `habilitado`, `info`, `prechequeoDesdeCanvas`, `tier`
- **packages/scanner-core/qr/capa0-qr.client.ts :: decodificarQrCapa0Worker** → `habilitado`, `obtenerWorker`, `resolve`, `terminarWorker`, `warn`
- **packages/scanner-core/qr/capa0-qr.client.ts :: enError** → `terminarWorker`
- **packages/scanner-core/qr/capa0-qr.client.ts :: enMensaje** → `fasesValidas`, `resolve`
- **packages/scanner-core/qr/capa0-qr.client.ts :: obtenerWorker** → `info`, `WORKER_URL`
- **packages/scanner-core/qr/capa0-qr.client.ts :: terminarWorker** → `resolve`
- **packages/scanner-core/qr/capa0-qr.client.ts :: WORKER_URL** → `publicBaseEfectivo`
- **packages/scanner-core/qr/identidad-qr.ts :: barridoQrZxingDePixeles** → `ladoDeVentana`, `limitesDeCuadrante`, `moduloZxingDe`, `ventanaDePixeles`, `zxingDeVentana`
- **packages/scanner-core/qr/identidad-qr.ts :: decodificarQrDeCapture** → `barridoQrDePixeles`, `decodificarQrDePixeles`, `info`, `ladderBaseDePixeles`, `pixelesDeCapture`, `trazaQr`
- **packages/scanner-core/qr/identidad-qr.ts :: decodificarQrDePixeles** → `barridoQrDePixeles`, `barridoQrZxingDePixeles`, `binarizadaQrDePixeles`, `decodificarQrDeRecorte`, `info`, `intentoSobrePixeles`, `ladderBaseDePixeles`, `nitidezQrDePixeles`, `rotarPixeles`, `trazaQr`, `vencido`
- **packages/scanner-core/qr/identidad-qr.ts :: decodificarQrDeRecorte** → `jsQrDeVentana`, `ventanaDePixeles`, `zxingDeVentana`
- **packages/scanner-core/qr/identidad-qr.ts :: moduloZxingDe** → `urlAssetPublico`, `warn`
- **packages/scanner-core/qr/identidad-qr.ts :: pixelesDeCapture** → `canvasCon`, `decodeImagenLru`
- **packages/scanner-core/qr/identidad-qr.ts :: trazaQr** → `info`, `qrCorto`
- **packages/scanner-core/qr/identidad-qr.ts :: zxingDeVentana** → `moduloZxingDe`, `OPCIONES_ZXING_VENTANA`
- **packages/scanner-core/qr/prechequeo-qr.test.ts :: (módulo)** → `azar`, `detectarPatronesLocalizador`, `dibujarPatron`, `lienzoBlanco`
- **packages/scanner-core/qr/prechequeo-qr.test.ts :: dibujarPatron** → `pintar`
- **packages/scanner-core/qr/prechequeo-qr.ts :: confirmaColumna** → `ventanaValida`
- **packages/scanner-core/qr/prechequeo-qr.ts :: detectarPatronesLocalizador** → `escaneoAScala`, `resultadoVacio`
- **packages/scanner-core/qr/prechequeo-qr.ts :: escaneoAScala** → `confirmaColumna`, `registrar`, `umbralOtsu`, `ventanaValida`
- **packages/scanner-core/qr/prechequeo-qr.ts :: prechequeoDesdeCanvas** → `detectarPatronesLocalizador`, `resultadoVacio`
- **packages/scanner-core/qr/qr-pixeles.ts :: barridoQrDePixeles** → `barridoVencido`, `jsQrDeVentana`, `ladoDeVentana`, `limitesDeCuadrante`, `ventanaDePixeles`
- **packages/scanner-core/qr/qr-pixeles.ts :: barridoVencido** → `guardBarridoVencido`
- **packages/scanner-core/qr/qr-pixeles.ts :: intentoSobrePixeles** → `jsQR`
- **packages/scanner-core/qr/qr-pixeles.ts :: jsQrDeVentana** → `jsQR`
- **packages/scanner-core/qr/qr-pixeles.ts :: ladderBaseDePixeles** → `intentoSobrePixeles`
- **packages/scanner-core/qr/qr-pixeles.ts :: rotarPixeles** → `rotar90Pixeles`
- **packages/scanner-core/src/contract/contrato-aditivo.test.ts :: (módulo)** → `erroresContrato`, `esMoldeUniversal`, `fixture`, `molde34`
- **packages/scanner-core/src/contract/contrato-aditivo.test.ts :: molde34** → `fixture`
- **packages/scanner-core/src/contract/contrato.test.ts :: (módulo)** → `crearSobreMolde`, `erroresContrato`, `esMoldeUniversal`, `esSobreConMolde`, `fixture`, `verificarSobreMolde`
- **packages/scanner-core/src/contract/contrato.ts :: erroresContrato** → `erroresMolde`
- **packages/scanner-core/src/contract/sobre.ts :: checksumDeMolde** → `sha256HexDeTexto`
- **packages/scanner-core/src/contract/sobre.ts :: crearSobreMolde** → `checksumDeMolde`
- **packages/scanner-core/src/contract/sobre.ts :: verificarSobreMolde** → `checksumDeMolde`
- **packages/scanner-core/workers/capa0-qr.worker.ts :: (módulo)** → `capa0EnWorker`, `respuestaOcupado`
- **packages/scanner-core/workers/capa0-qr.worker.ts :: cadenaCapa0EnWorker** → `activarGuardBarrido`, `barridoQrDePixeles`, `binarizadaQrDePixeles`, `estamparRescate`, `intentoSobrePixeles`, `jsQrDeVentana`, `ladderBaseDePixeles`, `nitidezQrDePixeles`, `pixelesDeBlob`, `rotarPixeles`, `vencido`, `ventanaDePixeles`
- **packages/scanner-core/workers/capa0-qr.worker.ts :: capa0EnWorker** → `cadenaCapa0EnWorker`
- **packages/scanner-core/workers/fallback-canvas.ts :: (módulo)** → `procesar`
- **packages/scanner-core/workers/fallback-canvas.ts :: aplicarFiltroAPixeles** → `aplicarFiltroForkAPixeles`
- **packages/scanner-core/workers/fallback-canvas.ts :: aplicarFiltroForkAPixeles** → `enhanceToRgba`, `unsharpRgba`
- **packages/scanner-core/workers/fallback-canvas.ts :: cropQuadCanvas** → `canvasDePixeles`
- **packages/scanner-core/workers/fallback-canvas.ts :: procesar** → `aplicarFiltroAPixeles`, `canvasDePixeles`, `cropQuadCanvas`, `pixelesDe`, `rotarCanvas`, `sanearQuadPlano`, `warpQuadAPixeles`
- **packages/scanner-core/workers/fallback-canvas.ts :: warpQuadAPixeles** → `dist`, `resolverHomografiaDstASrc`

## 2. Cómo se conecta cada botón

Total: 309 elementos con manejador.

| Archivo | Línea | Componente | Etiqueta | Manejador | Dispara |
|---|---|---|---|---|---|
| `apps/molde-studio/src/app/page.tsx` | 82 | button | Ir a la Biblioteca | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/app/page.tsx` | 116 | button | Inicio | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/app/page.tsx` | 124 | button | Biblioteca | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/app/page.tsx` | 146 | button | Inicio | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/app/page.tsx` | 154 | button | Biblioteca | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/app/page.tsx` | 217 | Button | Cambiar tema | `onClick=() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')` | `setTheme` |
| `apps/molde-studio/src/app/page.tsx` | 254 | button | (sin texto) | `onClick=() => setPestana(m.id)` | `setPestana` |
| `apps/molde-studio/src/components/studio/DeclararDatoResumen.tsx` | 88 | Input | (sin texto) | `onChange=(e) => setRotulo(e.target.value)` | `setRotulo` |
| `apps/molde-studio/src/components/studio/DeclararDatoResumen.tsx` | 97 | button | (sin texto) | `onClick=() => setRotulo(s)` | `setRotulo` |
| `apps/molde-studio/src/components/studio/DeclararDatoResumen.tsx` | 115 | button | (sin texto) | `onClick=() => setModo(m.id)` | `setModo` |
| `apps/molde-studio/src/components/studio/DeclararDatoResumen.tsx` | 138 | Button | Cancelar | `onClick=onCerrar` | `onCerrar` |
| `apps/molde-studio/src/components/studio/DeclararDatoResumen.tsx` | 141 | Button | Declarar dato | `onClick=() => onConfirmar(rotulo.trim() \|\| textoAncla, modo)` | `onConfirmar` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 415 | Button | Volver a Biblioteca | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1003 | button | Volver a Biblioteca | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1029 | Button | imagenRef
                ? 'Resumen armado con la imagen de referencia del editor y las anclas del molde'
                : 'Sube el escaneo de referencia de esta página para poder leer el documento'
            } | `onClick=alternarResumen` | `alternarResumen` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1049 | Button | Probar Plantilla | `onClick=() => { void probarPlantilla(); }` | `probarPlantilla` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1065 | Button | Guardar Plantilla | `onClick=guardar` | `guardar` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1172 | input | Filtrar campos | `onChange=(e) => setBusqueda(e.target.value)` | `setBusqueda` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1187 | button | (sin texto) | `onClick=() => setFiltroTipo(f.id)` | `setFiltroTipo` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1234 | button | (sin texto) | `onClick=() => setCampoSeleccionado(c.id)` | `setCampoSeleccionado` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1251 | button | oculto ? 'Mostrar zona' : 'Ocultar zona'} | `onClick=() => alternarOculto(c.id)` | `alternarOculto` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1271 | DropdownMenuItem | Editar | `onClick=() => setCampoSeleccionado(c.id)` | `setCampoSeleccionado` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1274 | DropdownMenuItem | Duplicar | `onClick=() => duplicarCampo(c.id)` | `duplicarCampo` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1277 | DropdownMenuItem | Eliminar | `onClick=() => eliminarCampo(c.id)` | `eliminarCampo` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1302 | DropdownMenuItem | Zona fija | `onClick=() => nuevoCampo('zona_fija')` | `nuevoCampo` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1305 | DropdownMenuItem | Con ancla OCR | `onClick=() => nuevoCampo('ancla_relativa')` | `nuevoCampo` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1309 | DropdownMenuItem | Relacional (faro) | `onClick=() => nuevoCampo('ancla_relacional')` | `nuevoCampo` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1325 | button | Ajustar al 100% | `onClick=() => cambiarZoom(100)` | `cambiarZoom` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1336 | button | Alejar | `onClick=() => cambiarZoom((z) => Math.max(30, z - 10))` | `cambiarZoom` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1345 | button | Acercar | `onClick=() => cambiarZoom((z) => Math.min(220, z + 10))` | `cambiarZoom` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1359 | button | Reconocer texto (LiteRT PP-OCRv6, lado 1600) y señalar palabras sobre la imagen | `onClick=reconocerTexto` | `reconocerTexto` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1434 | button | Detectar tabla: arrastra un rectángulo sobre la tabla en el lienzo; se agrupan renglones y columnas y se generan campos por celda (revisables antes de crear) | `onClick=alternarModoTabla` | `alternarModoTabla` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1448 | button | Recalcular capa OCR para esta página | `onClick=ejecutarOcrCapa` | `ejecutarOcrCapa` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1484 | button | 'Agregar página ${paginas[paginas.length - 1] + 1}'} | `onClick=() => { setPagina(paginas[paginas.length - 1] + 1); setOcrMenu(null); setOcrDestacada(null` | `setOcrDestacada`, `setOcrMenu`, `setPagina` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1502 | div | (sin texto) | `onPointerUp=onPointerUpZona` | `onPointerUpZona` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1502 | div | (sin texto) | `onClick=() => { seleccionarCampo(null); setOcrMenu(null); setOcrDestacada(null); }` | `seleccionarCampo`, `setOcrDestacada`, `setOcrMenu` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1515 | div | (sin texto) | `onPointerUp=onPointerUpTabla` | `onPointerUpTabla` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1536 | Button | Subir escaneo | `onClick=() => inputImagenRef.current?.click()` | — |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1595 | div | mapearOcr
                            ? '${l.texto.trim() \|\| '(sin texto)'}${confMedia !== null ? ' · ${Math.round(confMedia * 100)}%' : ''}'
                            : undefined
                        } | `onClick=(e) => { if (!mapearOcr) return; e.stopPropagation(); abrirMenuOcr(i); }` | `abrirMenuOcr` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1640 | button | '${texto}${w.conf >= 0 ? ' · ${Math.round(w.conf * 100)}%' : ''}'} | `onClick=(e) => { e.stopPropagation(); alternarPalabra(id); }` | `alternarPalabra` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1674 | div | Acciones de mapeo para la línea OCR | `onClick=(e) => e.stopPropagation()` | — |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1689 | button | Crear campo (zona fija) | `onClick=() => crearCampoDesdeOcr(l, 'fija')` | `crearCampoDesdeOcr` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1697 | button | Crear campo anclado aquí | `onClick=() => crearCampoDesdeOcr(l, 'anclada')` | `crearCampoDesdeOcr` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1705 | button | Ancla del campo activo | `onClick=() => usarLineaComoAncla(l)` | `usarLineaComoAncla` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1713 | button | Ajustar zona del activo | `onClick=() => ajustarZonaActivaAOcr(l)` | `ajustarZonaActivaAOcr` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1721 | button | Copiar texto | `onClick=() => { navigator.clipboard.writeText(l.texto).then(() => toast({ title: 'Texto OCR copiad` | `cerrarMenuOcr`, `toast` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1732 | button | Eliminar línea OCR | `onClick=() => eliminarLineaOcr(ocrMenu.idx)` | `eliminarLineaOcr` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1951 | button | 'Quitar «${p.texto}» de la selección'} | `onClick=() => alternarPalabra(p.id)` | `alternarPalabra` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1962 | button | Copiar | `onClick=() => { navigator.clipboard .writeText(textoMarcado()) .then(() => toast({ title: 'Texto s` | `textoMarcado`, `toast` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1973 | button | Limpiar | `onClick=() => setPalabrasMarcadas(null)` | `setPalabrasMarcadas` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1980 | button | Declarar estas palabras como dato del resumen (marca el rótulo, no el valor) | `onClick=() => setDialogoDeclarar(true)` | `setDialogoDeclarar` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 1992 | button | Cerrar | `onClick=() => setSenalarTexto(false)` | `setSenalarTexto` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 2054 | button | Reemplazar escaneo | `onClick=() => inputImagenRef.current?.click()` | — |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 2075 | input | (sin texto) | `onChange=subirImagen` | `subirImagen` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 2259 | Input | (sin texto) | `onChange=(e) => setTablaOpts((o) => ({ ...o, prefijo: e.target.value }))` | `setTablaOpts` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 2314 | Input | 'Celda renglón ${f + 1} columna ${c + 1}'} | `onChange=(e) => setTablaDialog((d) => d ? { ...d, textos: d.textos.map((rf, i) => i === f ? rf.map(` | `setTablaDialog` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 2343 | Button | Cancelar | `onClick=() => { setTablaDialog(null); setTablaDetectada(null); }` | `setTablaDetectada`, `setTablaDialog` |
| `apps/molde-studio/src/components/studio/EditorTab.tsx` | 2352 | Button | Generar campos de tabla | `onClick=generarCamposTabla` | `generarCamposTabla` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 233 | div | 'Zona ${b.etiqueta}'} | `onClick=b.onClick` | `onClick` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 282 | button | title} | `onClick=onClick` | `onClick` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 776 | button | (sin texto) | `onClick=() => setBorrador((b) => ({ ...b, modeloPreferido: m.id }))` | `setBorrador` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 803 | Button | (sin texto) | `onClick=detectarEstructura` | `detectarEstructura` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 816 | Button | Probar molde | `onClick=probarMolde` | `probarMolde` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 833 | Button | Crear reglas desde campos | `onClick=crearDesdeCampos` | `crearDesdeCampos` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 845 | Button | Crear reglas desde campos | `onClick=crearDesdeCampos` | `crearDesdeCampos` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 950 | Button | Añadir regla | `onClick=anadirReglaManual` | `anadirReglaManual` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 971 | Button | Cancelar | `onClick=() => setFusionFuente(null)` | `setFusionFuente` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1018 | button | (sin texto) | `onClick=() => toggleAbrir(r.id)` | `toggleAbrir` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1033 | button | Alternar obligatoria/opcional | `onClick=() => mutarRegla(r.id, { obligatorio: !r.obligatorio })` | `mutarRegla` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1049 | BotonIcono | Fusionar con esta regla | `onClick=() => fusionar(fusionActiva.id, r.id)` | `fusionar` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1057 | BotonIcono | Partir en cortes | `onClick=() => toggleDividir(r.id)` | `toggleDividir` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1064 | BotonIcono | Fusionar con otra regla | `onClick=() => setFusionFuente((f) => (f === r.id ? null : r.id))` | `setFusionFuente` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1071 | BotonIcono | Descartar regla | `onClick=() => descartar(r.id)` | `descartar` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1096 | Input | (sin texto) | `onChange=(e) => mutarRegla(r.id, { etiqueta: e.target.value })` | `mutarRegla` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1108 | Input | (sin texto) | `onChange=(e) => { const v = Math.max(0, Math.floor(Number(e.target.value) \|\| 0)); mutarRegla(r.id, ` | `mutarRegla` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1128 | Input | (sin texto) | `onChange=(e) => { const v = Math.max(0, Math.floor(Number(e.target.value) \|\| 0)); mutarRegla(r.id, ` | `mutarRegla` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1171 | Input | (sin texto) | `onChange=(e) => setNuevoCampoEtiqueta(e.target.value)` | `setNuevoCampoEtiqueta` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1180 | Button | Crear | `onClick=confirmarNuevoCampo` | `confirmarNuevoCampo` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1188 | Button | Cancelar | `onClick=() => setNuevoCampoPara(null)` | `setNuevoCampoPara` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1217 | Input | (sin texto) | `onChange=(e) => { setDivCortes(e.target.value); aplicarDividir(r.id, e.target.value, divEtiquetas);` | `aplicarDividir`, `setDivCortes` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1237 | Input | (sin texto) | `onChange=(e) => { setDivEtiquetas(e.target.value); aplicarDividir(r.id, divCortes, e.target.value);` | `aplicarDividir`, `setDivEtiquetas` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1276 | Button | Quitar layout del molde | `onClick=onQuitarLayout` | `onQuitarLayout` |
| `apps/molde-studio/src/components/studio/LayoutAssistant.tsx` | 1285 | Button | Guardar en el molde | `onClick=guardar` | `guardar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 603 | Button | Importar JSON / Chandra | `onClick=() => abrirDialogoImportar()` | `abrirDialogoImportar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 611 | Button | Crear desde cero | `onClick=() => setDialogNuevo(true)` | `setDialogNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 625 | input | Buscar moldes | `onChange=(e) => setBusqueda(e.target.value)` | `setBusqueda` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 646 | button | (sin texto) | `onClick=() => setFiltro(f.id)` | `setFiltro` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 757 | DropdownMenuItem | Editar | `onClick=() => abrirEditor(m.id)` | `abrirEditor` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 760 | DropdownMenuItem | Probar | `onClick=() => abrirPruebas(m.id)` | `abrirPruebas` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 763 | DropdownMenuItem | Duplicar | `onClick=() => duplicar(m.id)` | `duplicar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 766 | DropdownMenuItem | Renombrar | `onClick=() => setDialogRenombrar({ id: m.id, nombre: m.nombre })` | `setDialogRenombrar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 770 | DropdownMenuItem | Eliminar | `onClick=() => { if (confirm('¿Eliminar el molde "${m.nombre}" y sus pruebas?')) eliminarMolde(m.id` | `eliminarMolde` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 842 | Button | Abrir en Editor Visual | `onClick=() => abrirEditor(m.id)` | `abrirEditor` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 854 | Button | Descargar JSON del molde | `onClick=() => descargarJson(m)` | `descargarJson` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 894 | Input | (sin texto) | `onChange=(e) => setNombreNuevo(e.target.value)` | `setNombreNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 903 | Input | (sin texto) | `onChange=(e) => setDocumentoNuevo(e.target.value)` | `setDocumentoNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 912 | Input | Documento de referencia del nuevo molde | `onChange=procesarReferenciaNueva` | `procesarReferenciaNueva` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 935 | button | Quitar documento de referencia | `onClick=() => setRefNuevo(null)` | `setRefNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 948 | Input | Archivo JSON del molde | `onChange=leerMoldeJsonNuevo` | `leerMoldeJsonNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 966 | button | Quitar molde JSON | `onClick=() => setJsonMoldeNuevo(null)` | `setJsonMoldeNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 979 | Button | Cancelar | `onClick=() => setDialogNuevo(false)` | `setDialogNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 982 | Button | Crear molde | `onClick=crearNuevo` | `crearNuevo` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1004 | button | Molde JSON | `onClick=() => setModoImport('json')` | `setModoImport` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1016 | button | Salida Chandra (datalab-convert) | `onClick=() => setModoImport('chandra')` | `setModoImport` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1029 | Input | Cargar archivo JSON | `onChange=leerArchivoJson` | `leerArchivoJson` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1036 | Textarea | (sin texto) | `onChange=(e) => setJsonImport(e.target.value)` | `setJsonImport` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1075 | Input | (sin texto) | `onChange=(e) => setChandraNombre(e.target.value)` | `setChandraNombre` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1210 | Button | Volver al JSON | `onClick=() => setChandraParse(null)` | `setChandraParse` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1216 | Button | Crear molde ( campos) | `onClick=() => void crearDesdeChandra()` | `crearDesdeChandra` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1226 | Button | Cancelar | `onClick=() => setDialogImportar(false)` | `setDialogImportar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1229 | Button | (sin texto) | `onClick=() => void importar()` | `importar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1248 | Input | (sin texto) | `onChange=(e) => setDialogRenombrar((d) => (d ? { ...d, nombre: e.target.value } : d))` | `setDialogRenombrar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1255 | Button | Cancelar | `onClick=() => setDialogRenombrar(null)` | `setDialogRenombrar` |
| `apps/molde-studio/src/components/studio/MoldesTab.tsx` | 1258 | Button | Guardar nombre | `onClick=renombrar` | `renombrar` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 131 | input | 'Rótulo de la fila ${f.etiqueta}'} | `onChange=(e) => onEtiqueta?.(e.target.value)` | `onEtiqueta` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 144 | button | oculto ? 'Mostrar esta fila en el resumen' : 'Ocultar esta fila del resumen'} | `onClick=onToggleOculto` | `onToggleOculto` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 154 | button | Quitar este dato del resumen (no borra el campo del molde) | `onClick=onQuitar` | `onQuitar` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 277 | button | Armar el resumen leyendo la imagen de referencia con las anclas del molde | `onClick=onLeer` | `onLeer` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 295 | button | Guardar rótulos y filas del resumen en el molde | `onClick=guardarEdicion` | `guardarEdicion` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 304 | button | Cancelar la edición del resumen | `onClick=() => setEditando(false)` | `setEditando` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 315 | button | Editar rótulos y qué filas salen en el resumen | `onClick=abrirEdicion` | `abrirEdicion` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 325 | button | Cerrar resumen | `onClick=onCerrar` | `onCerrar` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 343 | button | (sin texto) | `onClick=onReejecutar` | `onReejecutar` |
| `apps/molde-studio/src/components/studio/ResumenCorridaPanel.tsx` | 432 | button | Leer documento | `onClick=onLeer` | `onLeer` |
| `apps/molde-studio/src/components/studio/TabDiag.tsx` | 48 | Button | (sin texto) | `onClick=onAnalizar` | `onAnalizar` |
| `apps/molde-studio/src/components/studio/TabDiag.tsx` | 103 | Button | Fortalecer campo sin respaldo | `onClick=onFortalecerTodo` | `onFortalecerTodo` |
| `apps/molde-studio/src/components/studio/TabDiag.tsx` | 211 | Button | Usar | `onClick=() => onFortalecerRespaldo(inf.id, sug.texto)` | `onFortalecerRespaldo` |
| `apps/molde-studio/src/components/studio/TabJson.tsx` | 81 | Button | Copiar | `onClick=() => navigator.clipboard.writeText(jsonVivo).then(() => toast({ title: 'JSON copiado' }))` | `toast` |
| `apps/molde-studio/src/components/studio/TabJson.tsx` | 89 | Button | Descargar | `onClick=descargarJson` | `descargarJson` |
| `apps/molde-studio/src/components/studio/TabJson.tsx` | 98 | Button | Descargar .molde.json (con checksum) | `onClick=descargarJsonConChecksum` | `descargarJsonConChecksum` |
| `apps/molde-studio/src/components/studio/TabJson.tsx` | 113 | Textarea | (sin texto) | `onChange=(e) => setJsonAplicar(e.target.value)` | `setJsonAplicar` |
| `apps/molde-studio/src/components/studio/TabJson.tsx` | 120 | Button | Aplicar al editor | `onClick=aplicarJson` | `aplicarJson` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 68 | Button | (sin texto) | `onClick=onAnalizar` | `onAnalizar` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 88 | Input | Filtrar líneas OCR | `onChange=(e) => onBusqueda(e.target.value)` | `onBusqueda` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 105 | button | Devuelve todas las líneas eliminadas a la capa OCR | `onClick=onRestaurar` | `onRestaurar` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 115 | button | Elimina de la capa todas las líneas sin texto reconocido | `onClick=onQuitarVacias` | `onQuitarVacias` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 147 | button | 'Destacar la línea ${i + 1} en el lienzo'} | `onClick=() => onDestacar(i)` | `onDestacar` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 172 | button | Crear campo (zona fija) con el rect de esta caja | `onClick=() => onCrearCampo(l, 'fija')` | `onCrearCampo` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 181 | button | Crear campo anclado a esta línea (ancla_relativa) | `onClick=() => onCrearCampo(l, 'anclada')` | `onCrearCampo` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 190 | button | Usar esta línea como ancla del campo activo | `onClick=() => onUsarComoAncla(l)` | `onUsarComoAncla` |
| `apps/molde-studio/src/components/studio/TabOcr.tsx` | 199 | button | Ajustar la zona del campo activo al rect de esta caja | `onClick=() => onAjustarZona(l)` | `onAjustarZona` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 115 | button | Copiar ID | `onClick=() => navigator.clipboard.writeText(campoSel.id).then(() => toast({ title: 'ID copiado' })` | `toast` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 124 | button | Eliminar campo | `onClick=() => onEliminar(campoSel.id)` | `onEliminar` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 150 | Input | (sin texto) | `onChange=(e) => onUpdate(campoSel.id, { etiqueta: e.target.value })` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 219 | Input | (sin texto) | `onChange=(e) => onUpdate(campoSel.id, { pagina: Math.max(1, Number(e.target.value) \|\| 1) })` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 242 | Textarea | (sin texto) | `onChange=(e) => onUpdate(campoSel.id, { nota: e.target.value \|\| undefined })` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 262 | Input | Texto del ancla | `onChange=(e) => onUpdate(campoSel.id, { ancla: { texto: e.target.value, rect: campoSel.ancla?.rect ` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 280 | button | Aplicar este texto como ancla (fija texto + rect de la línea reconocida) | `onClick=() => onAplicarSugerencia(s)` | `onAplicarSugerencia` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 299 | Input | Ancla de respaldo | `onChange=(e) => onUpdate(campoSel.id, { ancla_respaldo: e.target.value \|\| undefined })` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 315 | Input | 'Ancla ${k}'} | `onChange=(e) => onUpdate(campoSel.id, { ancla: { ...campoSel.ancla!, rect: { ...campoSel.ancla!.rec` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 365 | button | Expande un faro generoso alrededor del ancla de referencia (el faro es generoso, la caja relativa es fina) | `onClick=() => { if (!campoSel.ancla?.rect) { toast({ title: 'Sin ancla de referencia', description` | `faroDesdeRect`, `onUpdate`, `toast` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 389 | Input | 'Faro ${k}'} | `onChange=(e) => onUpdate(campoSel.id, { zona_busqueda: { ...campoSel.zona_busqueda!, [k]: parseFloa` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 493 | Input | Índice del candidato | `onChange=(e) => onUpdate(campoSel.id, { relacion: { ...campoSel.relacion!, indice: Math.max(1, Math` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 520 | button | Corre resolverRectRelacional (LA MISMA función del motor) contra la capa OCR de la página de referencia y pinta el rect resuelto | `onClick=() => void onProbarFaro()` | `onProbarFaro` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 575 | Input | 'Zona ${k}'} | `onChange=(e) => onUpdate(campoSel.id, { zona: { ...campoSel.zona, [k]: parseFloat(e.target.value) \|` | `onUpdate` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 606 | button | Calcula el umbral a partir de los ratios de tinta medidos en las corridas guardadas (trazo más fino × 0.7) | `onClick=() => void onSugerirUmbral()` | `onSugerirUmbral` |
| `apps/molde-studio/src/components/studio/TabPropiedades.tsx` | 628 | Input | (sin texto) | `onChange=(e) => onUpdate(campoSel.id, { patron: e.target.value \|\| undefined })` | `onUpdate` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1149 | Button | Ir a la Biblioteca | `onClick=() => setPestana('moldes')` | `setPestana` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1223 | button | Ver resumen del documento | `onClick=() => setVerResumen(true)` | `setVerResumen` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1240 | button | Volver al Editor | `onClick=() => setPestana('editor')` | `setPestana` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1272 | button | Normalización de Tamiz — detector de quad (OpenCV → Sobel → identidad) + warp + deskew + filtro B/W en una pasada. El OCR lee el original warpeado; el B/W es solo visor. Apágalo para comparar A/B sin corrección. | `onClick=() => setNormalizarActivo((v) => !v)` | `setNormalizarActivo` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1295 | button | normalizarActivo
                      ? 'Recorte de TINTA en B/W — firmas, checks, presencia y manuscritos se recortan y miden sobre el filtro de Tamiz (unsharp + sombras + Bradley-Roth + despeckle) en vez del original. El OCR del texto IMPRESO y las anclas siguen leyendo el original. Apágalo para comparar A/B con la tinta medida sobre el warpeado.' +
                        (hayBwPorPagina
                          ? ''
                          : ' (la última corrida no produjo B/W: el toggle actúa en la siguiente)')
                      : 'Necesita la normalización ON: sin warp no hay canvas B/W que pasarle al motor.'
                  } | `onClick=() => setTintaBw((v) => !v)` | `setTintaBw` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1323 | button | Añadir foto de comparación (foto o PDF) | `onClick=anadirFoto` | `anadirFoto` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1345 | button | '${p.archivo} · ${p.score ?? '—'}%${desactualizada
                          ? ' · DESACTUALIZADA (última ejecución antes del último cambio del molde — ${new Date(
                              p.updatedAt ?? p.createdAt,
                            ).toLocaleString()})'
                          : ''}'} | `onClick=() => seleccionarCorrida(p)` | `seleccionarCorrida` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1366 | button | 'Eliminar corrida ${i + 1} (${p.archivo})'} | `onClick=() => eliminarCorrida(p.id)` | `eliminarCorrida` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1383 | button | Página anterior | `onClick=() => setPaginaIdx((i) => Math.max(0, i - 1))` | `setPaginaIdx` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1445 | button | 'Vista B/W (filtro de Tamiz) — el OCR del texto impreso leyó el original warpeado; ${fuenteTinta === 'bw' ? 'las firmas y manuscritos de esta corrida SÍ se midieron y recortaron sobre este B/W.' : 'en esta corrida las firmas y manuscritos se midieron sobre el original (toggle tinta bw OFF).'}'} | `onClick=() => setVerBw((v) => !v)` | `setVerBw` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1462 | button | Página siguiente | `onClick=() => setPaginaIdx((i) => Math.min(paginasVisibles.length - 1, i + 1))` | `setPaginaIdx` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1495 | Button | Re-ejecutar con cambios guardados | `onClick=() => detalle && void reejecutarCorrida(detalle)` | `reejecutarCorrida` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1505 | Button | Guardar molde | `onClick=guardarDesdeBanner` | `guardarDesdeBanner` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1540 | Button | Añadir foto de comparación | `onClick=anadirFoto` | `anadirFoto` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1552 | button | Abrir la hoja completa, ajustada a la pantalla | `onClick=() => setHojaAmpliada(true)` | `setHojaAmpliada` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1624 | button | Vista Completa | `onClick=() => setVista('todos')` | `setVista` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1627 | button | Recortes: Firmas y Manuscritos ( ) | `onClick=() => setVista('crops')` | `setVista` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1631 | button | Datos Variables (Lista) | `onClick=() => setVista('variables')` | `setVista` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1635 | button | Anclas OCR (Lista) | `onClick=() => setVista('anclas')` | `setVista` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1640 | Button | Reporte JSON | `onClick=() => setModalReporte(true)` | `setModalReporte` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1869 | Button | Subir foto o PDF | `onClick=anadirFoto` | `anadirFoto` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1967 | div | (sin texto) | `onClick=() => setHojaAmpliada(false)` | `setHojaAmpliada` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1972 | div | 'Página ${pagina.pagina} completa'} | `onClick=(e) => e.stopPropagation()` | — |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 1996 | button | Cerrar hoja completa | `onClick=() => setHojaAmpliada(false)` | `setHojaAmpliada` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 2024 | div | (sin texto) | `onClick=() => setModalReporte(false)` | `setModalReporte` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 2029 | div | Reporte forense para agente de código | `onClick=(e) => e.stopPropagation()` | — |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 2050 | button | Cerrar reporte | `onClick=() => setModalReporte(false)` | `setModalReporte` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 2069 | Button | Copiar al Portapapeles | `onClick=copiarReporte` | `copiarReporte` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 2076 | Button | Cerrar | `onClick=() => setModalReporte(false)` | `setModalReporte` |
| `apps/molde-studio/src/components/studio/VerificacionTab.tsx` | 2090 | input | (sin texto) | `onChange=onArchivosInput` | `onArchivosInput` |
| `apps/molde-studio/src/components/studio/ZonaCampo.tsx` | 47 | div | 'Zona ${etiqueta}'} | `onClick=(e) => e.stopPropagation()` | — |
| `apps/molde-studio/src/components/studio/ZonaCampo.tsx` | 77 | span | Redimensionar zona | `onClick=(e) => e.stopPropagation()` | — |
| `apps/tamiz/src/components/documento/AyudaOverlay.tsx` | 191 | div | Cómo funciona el Digitalizador de Documentos | `onClick=cerrarYRecordar` | `cerrarYRecordar` |
| `apps/tamiz/src/components/documento/AyudaOverlay.tsx` | 199 | div | (sin texto) | `onClick=(e) => e.stopPropagation()` | — |
| `apps/tamiz/src/components/documento/AyudaOverlay.tsx` | 323 | button | Entendido — empezar | `onClick=cerrarYRecordar` | `cerrarYRecordar` |
| `apps/tamiz/src/components/documento/BottomNav.tsx` | 44 | button | (sin texto) | `onClick=() => navegar(v)` | `navegar` |
| `apps/tamiz/src/components/documento/BottomNav.tsx` | 88 | button | Escanear documento | `onClick=() => navegar("escanear")` | `navegar` |
| `apps/tamiz/src/components/documento/dev/BotonConversionDev.tsx` | 129 | button | aria} | `onClick=() => void pulsar()` | `pulsar` |
| `apps/tamiz/src/components/documento/dev/PanelDev.tsx` | 45 | button | Cerrar | `onClick=onClose` | `onClose` |
| `apps/tamiz/src/components/documento/dev/PanelDev.tsx` | 98 | button | DESACTIVAR MOLDE | `onClick=() => { desactivarMolde(); setMolde(null); }` | `desactivarMolde`, `setMolde` |
| `apps/tamiz/src/components/documento/dev/PanelDev.tsx` | 114 | button | MODO DEV: | `onClick=alternarModoDev` | `alternarModoDev` |
| `apps/tamiz/src/components/documento/dev/PanelEvidencia.tsx` | 67 | button | Refrescar la lista de corridas | `onClick=() => void refrescar()` | `refrescar` |
| `apps/tamiz/src/components/documento/dev/PanelEvidencia.tsx` | 89 | button | (sin texto) | `onClick=() => setAbierto(abierto === c.id ? null : c.id)` | `setAbierto` |
| `apps/tamiz/src/components/documento/dev/PanelEvidencia.tsx` | 146 | button | BORRAR TODO | `onClick=() => { void borrarEvidencia().then(refrescar); }` | `borrarEvidencia` |
| `apps/tamiz/src/components/documento/dev/TuercaResumen.tsx` | 14 | button | Abrir panel de diagnóstico | `onClick=onAbrirPanel` | `onAbrirPanel` |
| `apps/tamiz/src/components/documento/GaleriaSimulacion.tsx` | 16 | div | (sin texto) | `onClick=(e) => { if (e.target === e.currentTarget) onCerrar(); }` | `onCerrar` |
| `apps/tamiz/src/components/documento/GaleriaSimulacion.tsx` | 30 | button | Cerrar galería | `onClick=onCerrar` | `onCerrar` |
| `apps/tamiz/src/components/documento/GaleriaSimulacion.tsx` | 36 | button | (sin texto) | `onClick=() => onElegir(img.id)` | `onElegir` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 78 | button | (sin texto) | `onClick=() => onCambiar(o.valor)` | `onCambiar` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 249 | input | Código de departamento o consulado | `onChange=(e) => setDep(e.target.value)` | `setDep` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 259 | input | Código de municipio o país | `onChange=(e) => setMun(e.target.value)` | `setMun` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 270 | input | Código de zona | `onChange=(e) => setZon(e.target.value)` | `setZon` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 280 | input | Código de sede | `onChange=(e) => setStd(e.target.value)` | `setStd` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 294 | select | Departamento o consulado | `onChange=(e) => { setDep(e.target.value); setMun(""); setZon(""); setStd(""); }` | `setDep`, `setMun`, `setStd`, `setZon` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 314 | select | Municipio o país | `onChange=(e) => { setMun(e.target.value); setZon(""); setStd(""); }` | `setMun`, `setStd`, `setZon` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 335 | select | Zona | `onChange=(e) => { setZon(e.target.value); setStd(""); }` | `setStd`, `setZon` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 354 | select | Sede | `onChange=(e) => setStd(e.target.value)` | `setStd` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 381 | input | Número de documento | `onChange=(e) => setMesa(e.target.value)` | `setMesa` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 423 | PrimaryBtn | (sin texto) | `onClick=guardar` | `guardar` |
| `apps/tamiz/src/components/documento/PanelClasificacion.tsx` | 427 | PrimaryBtn | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/PanelModelos.tsx` | 121 | button | BORRAR PLUS-L | `onClick=onBorrar` | `onBorrar` |
| `apps/tamiz/src/components/documento/PanelModelos.tsx` | 129 | button | (sin texto) | `onClick=onDescargar` | `onDescargar` |
| `apps/tamiz/src/components/documento/PanelModelos.tsx` | 180 | button | ACTIVAR ALMACENAMIENTO PERSISTENTE | `onClick=onPersistir` | `onPersistir` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 295 | input | (sin texto) | `onChange=onArchivo` | `onArchivo` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 299 | textarea | Pegar JSON del molde | `onChange=(e) => setTextoPegado(e.target.value)` | `setTextoPegado` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 306 | button | APLICAR JSON PEGADO | `onClick=onAplicarPegado` | `onAplicarPegado` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 316 | button | soportaQr ? undefined : 'Requiere Chrome Android'} | `onClick=onEscanearQr` | `onEscanearQr` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 355 | button | CANCELAR ESCANEO | `onClick=onCancelarQr` | `onCancelarQr` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 416 | button | ACTIVAR | `onClick=onActivarPrevia` | `onActivarPrevia` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 423 | button | GUARDAR EN EL DISPOSITIVO | `onClick=onGuardarPrevia` | `onGuardarPrevia` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 452 | button | ACTIVAR | `onClick=() => void onActivarGuardado(g.id, g.nombre)` | `onActivarGuardado` |
| `apps/tamiz/src/components/documento/PanelMoldes.tsx` | 459 | button | 'Borrar ${g.nombre}'} | `onClick=() => void onBorrarGuardado(g.id)` | `onBorrarGuardado` |
| `apps/tamiz/src/components/documento/primitives.tsx` | 26 | button | ariaLabel} | `onClick=onClick` | `onClick` |
| `apps/tamiz/src/components/documento/primitives.tsx` | 43 | button | etiqueta} | `onClick=onClick` | `onClick` |
| `apps/tamiz/src/components/documento/PwaRegister.tsx` | 54 | button | RECARGAR AHORA | `onClick=() => window.location.reload()` | — |
| `apps/tamiz/src/components/documento/QuadEditor.tsx` | 481 | button | Cancelar el ajuste de bordes | `onClick=aplicando ? undefined : onCancelar` | — |
| `apps/tamiz/src/components/documento/QuadEditor.tsx` | 509 | div | (sin texto) | `onPointerUp=onContainerPointerUp` | `onContainerPointerUp` |
| `apps/tamiz/src/components/documento/QuadEditor.tsx` | 702 | button | Rotar la imagen 90 grados | `onClick=aplicando ? undefined : () => setRotLocal((r) => (r + 90) % 360)` | `setRotLocal` |
| `apps/tamiz/src/components/documento/QuadEditor.tsx` | 715 | button | Detectar automáticamente los bordes del documento | `onClick=aplicando \|\| detectando ? undefined : () => void detectar()` | `detectar` |
| `apps/tamiz/src/components/documento/QuadEditor.tsx` | 733 | button | Aplicar el recorte | `onClick=aplicando ? undefined : () => onAplicar(displayRef.current, rotLocal)` | `onAplicar` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 188 | button | Ver detalle | `onClick=onToggleDetalle` | `onToggleDetalle` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 198 | button | Repetir captura | `onClick=onRepetir` | `onRepetir` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 444 | button | Modo simulación: llena el historial con documentos demo | `onClick=alternarModoSimulacion` | `alternarModoSimulacion` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 458 | button | 'Exportar ${pdfLibro.length} documentos a PDF'} | `onClick=exportarPdf` | `exportarPdf` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 468 | button | buscadorAbierto ? Cerrar buscador : Buscar documentos} | `onClick=() => { setBuscadorAbierto((v) => !v); if (buscadorAbierto) setBusqueda(""); }` | `setBuscadorAbierto`, `setBusqueda` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 489 | input | Buscar documentos por título | `onChange=(e) => setBusqueda(e.target.value)` | `setBusqueda` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 499 | button | Limpiar búsqueda | `onClick=() => setBusqueda("")` | `setBusqueda` |
| `apps/tamiz/src/components/documento/screens/ActasView.tsx` | 519 | button | ( ) | `onClick=() => setFiltro(f.id)` | `setFiltro` |
| `apps/tamiz/src/components/documento/screens/AnalyzingView.tsx` | 351 | button | Cancelar análisis | `onClick=cancelarAnalisis` | `cancelarAnalisis` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 326 | button | Seleccionar archivo local | `onClick=() => inputArchivo.current?.click()` | — |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 333 | input | Seleccionar archivo de molde .json | `onChange=(e) => { const file = e.target.files?.[0]; if (file) void registrarArchivo(file); e.target` | `registrarArchivo` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 368 | textarea | Pegar JSON del molde | `onChange=(e) => setTextoPegadoMold(e.target.value)` | `setTextoPegadoMold` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 379 | button | Usar JSON pegado | `onClick=() => void registrarPegado()` | `registrarPegado` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 483 | button | Reemplazar .JSON | `onClick=() => inputArchivo.current?.click()` | — |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 490 | button | Eliminar | `onClick=eliminarMolde` | `eliminarMolde` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 499 | button | Probar | `onClick=() => navegar("escanear")` | `navegar` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 512 | button | (sin texto) | `onClick=() => setAjustesAbiertos((v) => !v)` | `setAjustesAbiertos` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 565 | button | Sincronizar ahora con el panel de supervisión | `onClick=() => { void sincronizarPuente(); }` | `sincronizarPuente` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 578 | button | Apuntar el puente al hub local de este equipo | `onClick=apuntarHubLocal` | `apuntarHubLocal` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 605 | button | 'Exportar ${pdfLibro.length} documentos a PDF'} | `onClick=exportarPdf` | `exportarPdf` |
| `apps/tamiz/src/components/documento/screens/ResumenView.tsx` | 618 | button | reiniciarArmado
                    ? Confirmar reiniciar la jornada completa
                    : Reiniciar la jornada completa
                } | `onClick=() => { if (!reiniciarArmado) { setReiniciarArmado(true); return; } setReiniciarArmado(fal` | `reiniciarJornada`, `setReiniciarArmado` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 663 | button | zonasVisibles ? Ocultar zonas detectadas : Mostrar zonas detectadas
            } | `onClick=(e) => { e.stopPropagation(); setZonasVisibles((v) => !v); }` | `setZonasVisibles` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 689 | button | camposVisibles ? Ocultar campos : Mostrar campos} | `onClick=(e) => { e.stopPropagation(); setCamposVisibles((v) => !v); }` | `setCamposVisibles` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 872 | ToolbarBtn | (sin texto) | `onClick=esReal && acta.fotoOriginal ? () => setEditando(true) : undefined` | `setEditando` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 877 | ToolbarBtn | (sin texto) | `onClick=acta.fotoProcesada ? () => void rotarFoto() : undefined` | `rotarFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 882 | ToolbarBtn | Descargar imagen en alta calidad | `onClick=acta.fotoProcesada ? () => void descargarImagen() : undefined` | `descargarImagen` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1006 | div | Ver documento a pantalla completa | `onClick=hayFoto ? () => setVisorAbierto(true) : undefined` | `setVisorAbierto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1160 | PrimaryBtn | (sin texto) | `onClick=onClick` | `onClick` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1207 | button | Guardar la foto original sin verificación | `onClick=async () => { setEnVuelo(true); try { await guardarCruda(); } finally { setEnVuelo(false);` | `guardarCruda`, `setEnVuelo` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1265 | button | (sin texto) | `onClick=siguientePagina` | `siguientePagina` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1276 | button | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1284 | button | (sin texto) | `onClick=cancelarDocumento` | `cancelarDocumento` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1304 | button | (sin texto) | `onClick=() => navegar("escanear")` | `navegar` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1324 | button | (sin texto) | `onClick=() => navegar("escanear")` | `navegar` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1341 | button | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1349 | BtnRevisionHumana | (sin texto) | `onClick=escalarRevisionHumana` | `escalarRevisionHumana` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1353 | button | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1382 | button | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1390 | BtnRevisionHumana | (sin texto) | `onClick=escalarRevisionHumana` | `escalarRevisionHumana` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1394 | button | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1420 | PrimaryBtn | (sin texto) | `onClick=repetirFoto` | `repetirFoto` |
| `apps/tamiz/src/components/documento/screens/ReviewView.tsx` | 1432 | PrimaryBtn | (sin texto) | `onClick=() => navegar("escanear")` | `navegar` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 629 | button | Capturar fotografía del documento | `onClick=alDisparar` | `alDisparar` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 652 | input | Importar imagen | `onChange=alElegirArchivo` | `alElegirArchivo` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 660 | input | Tomar foto con la cámara del sistema | `onChange=alElegirFotoCamara` | `alElegirFotoCamara` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 706 | button | Volver a la vista anterior | `onClick=volverAlApp` | `volverAlApp` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 727 | button | Alternar cuadrícula | `onClick=() => setGridOn((v) => !v)` | `setGridOn` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 743 | button | Captura automática | `onClick=alternarAutoHUD` | `alternarAutoHUD` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 767 | button | Cómo funciona — abrir la guía de uso | `onClick=abrirAyuda` | `abrirAyuda` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 796 | button | (sin texto) | `onClick=() => setFuente("CAMARA")` | `setFuente` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 808 | button | Abrir la galería de imágenes simuladas | `onClick=abrirGaleriaSim` | `abrirGaleriaSim` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 888 | button | PROBAR CON SIMULACIÓN | `onClick=() => { setAvisoCamara(null); abrirGaleriaSim(); }` | `abrirGaleriaSim`, `setAvisoCamara` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 899 | button | Reintentar cámara | `onClick=() => { setAvisoCamara(null); setCamEstado("iniciando"); setReintentoCamara((n) => n + 1);` | `setAvisoCamara`, `setCamEstado`, `setReintentoCamara` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 910 | button | Subir foto del documento | `onClick=() => { setAvisoCamara(null); inputRef.current?.click(); }` | `setAvisoCamara` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1118 | button | Ver imágenes simuladas | `onClick=abrirGaleriaSim` | `abrirGaleriaSim` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1127 | button | Elegir imagen | `onClick=() => inputRef.current?.click()` | — |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1183 | button | Reintentar | `onClick=reintentarDesdeAviso` | `reintentarDesdeAviso` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1199 | button | Recargar | `onClick=() => window.location.reload()` | — |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1207 | button | Descartar el aviso | `onClick=descartarAvisoVisor` | `descartarAvisoVisor` |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1240 | button | Importar imagen | `onClick=() => inputRef.current?.click()` | — |
| `apps/tamiz/src/components/documento/screens/ScanView.tsx` | 1259 | button | modoCamara
                ? torchOn
                  ? Apagar la linterna
                  : torchDisponible
                    ? Encender la linterna
                    : Linterna — toca para ver el motivo
                : Linterna (flash): solo disponible con la cámara viva — cambia a modo CÁMARA
            } | `onClick=modoCamara ? () => void alternarLinterna() : undefined` | `alternarLinterna` |
| `apps/tamiz/src/components/documento/SideNav.tsx` | 77 | button | (sin texto) | `onClick=() => navegar(v)` | `navegar` |
| `apps/tamiz/src/components/documento/SideNav.tsx` | 155 | button | Cómo funciona | `onClick=abrirAyuda` | `abrirAyuda` |
| `apps/tamiz/src/components/documento/TopBar.tsx` | 133 | button | Volver al menú de escaneo | `onClick=() => navegar("escanear")` | `navegar` |
| `apps/tamiz/src/components/documento/TopBar.tsx` | 166 | button | online
                ? En línea — tocar para simular sin conexión
                : Sin conexión — tocar para reconectar
            } | `onClick=alternarConexion` | `alternarConexion` |
| `apps/tamiz/src/components/documento/VerificacionDocumental.tsx` | 205 | button | (sin texto) | `onClick=onToggle` | `onToggle` |
| `apps/tamiz/src/components/documento/VerificacionDocumental.tsx` | 569 | button | (sin texto) | `onClick=() => setOverrideAbierta(!abierta)` | `setOverrideAbierta` |
| `apps/tamiz/src/components/documento/VerificacionDocumental.tsx` | 671 | button | (sin texto) | `onClick=() => setMostrarTodos((v) => !v)` | `setMostrarTodos` |
| `apps/tamiz/src/components/documento/VerificacionDocumental.tsx` | 685 | button | Copia lo que Tamiz no pudo leer, para pegarlo en el chat que autoró el molde. Lleva los valores leídos: pégalo solo donde quieras. | `onClick=() => void copiarDiagnostico()` | `copiarDiagnostico` |
| `apps/tamiz/src/lib/documento/obs/captura.tsx` | 67 | button | RECARGAR | `onClick=() => window.location.reload()` | — |
| `apps/tamiz/src/lib/documento/ui/ZoomableVisor.tsx` | 605 | div | (sin texto) | `onPointerUp=onStagePointerUp` | `onStagePointerUp` |
| `apps/tamiz/src/lib/documento/ui/ZoomableVisor.tsx` | 728 | button | Restablecer el zoom | `onClick=resetZoom` | `resetZoom` |

## 3. Funciones repetidas

### 3.1 Cuerpo idéntico (hash exacto): 23 grupos

- `alloc` en packages/scanner-core/molde/arnes-geometrico.test.ts:320, packages/scanner-core/molde/canvas-falso.ts:154, packages/scanner-core/molde/recorte-tinta-bw.test.ts:168
- `areaDeQuad` en apps/molde-studio/src/lib/molde/deteccion-quad.ts:51, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:38
- `barra` en packages/scanner-core/molde/encuadre.test.ts:229, packages/scanner-core/molde/medicion-rect.test.ts:111
- `clamp01` en apps/molde-studio/src/components/studio/LayoutAssistant.tsx:131, apps/molde-studio/src/lib/molde/declaracion-resumen.ts:34
- `clamp01` en apps/tamiz/src/lib/documento/bridge/estructura.ts:103, packages/dla-onnx/src/worker.ts:414
- `comoCanvas` en packages/scanner-core/molde/arnes-geometrico.test.ts:332, packages/scanner-core/molde/canvas-falso.ts:170, packages/scanner-core/molde/recorte-tinta-bw.test.ts:184
- `conTimeout` en apps/molde-studio/src/lib/molde/deteccion-quad.ts:44, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:31
- `createImageData` en packages/scanner-core/molde/arnes-geometrico.test.ts:279, packages/scanner-core/molde/canvas-falso.ts:112, packages/scanner-core/molde/recorte-tinta-bw.test.ts:126
- `dirUploads` en apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:43, apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:63
- `dist` en packages/scanner-core/molde/homografia.ts:120, packages/scanner-core/workers/fallback-canvas.ts:142
- `drawImage` en packages/scanner-core/molde/canvas-falso.ts:57, packages/scanner-core/molde/recorte-tinta-bw.test.ts:71
- `getContext` en packages/scanner-core/molde/arnes-geometrico.test.ts:325, packages/scanner-core/molde/canvas-falso.ts:159, packages/scanner-core/molde/recorte-tinta-bw.test.ts:173
- `getImageData` en packages/scanner-core/molde/arnes-geometrico.test.ts:261, packages/scanner-core/molde/canvas-falso.ts:94, packages/scanner-core/molde/recorte-tinta-bw.test.ts:108
- `hashFNV` en packages/scanner-core/molde/canvas-falso.ts:15, packages/scanner-core/molde/recorte-tinta-bw.test.ts:28
- `pedir` en apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:92, apps/tamiz/src/lib/documento/jornada.ts:117, packages/scanner-core/obs-base/buffer.ts:70
- `punto` en apps/molde-studio/src/lib/molde/deteccion-quad.ts:145, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:93
- `putImageData` en packages/scanner-core/molde/arnes-geometrico.test.ts:283, packages/scanner-core/molde/canvas-falso.ts:116, packages/scanner-core/molde/recorte-tinta-bw.test.ts:130
- `scale` en packages/scanner-core/molde/canvas-falso.ts:51, packages/scanner-core/molde/recorte-tinta-bw.test.ts:65
- `toDataURL` en packages/scanner-core/molde/canvas-falso.ts:165, packages/scanner-core/molde/recorte-tinta-bw.test.ts:179
- `translate` en packages/scanner-core/molde/canvas-falso.ts:46, packages/scanner-core/molde/recorte-tinta-bw.test.ts:60
- `tri` en apps/molde-studio/src/lib/molde/deteccion-quad.ts:53, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:40, packages/scanner-core/core/image-processor.ts:224
- `urlAbsoluta` en apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:39, apps/tamiz/src/lib/documento/bridge/ocr-worker.ts:18
- `vencido` en packages/scanner-core/qr/identidad-qr.ts:360, packages/scanner-core/workers/capa0-qr.worker.ts:253

### 3.2 Copia con nombres cambiados (hash estructural): 29 grupos

- {alloc} en packages/scanner-core/molde/arnes-geometrico.test.ts:320, packages/scanner-core/molde/canvas-falso.ts:154, packages/scanner-core/molde/recorte-tinta-bw.test.ts:168
- {areaDeQuad, quadArea} en apps/molde-studio/src/lib/molde/deteccion-quad.ts:51, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:38, packages/scanner-core/core/image-processor.ts:222
- {barra} en packages/scanner-core/molde/encuadre.test.ts:229, packages/scanner-core/molde/medicion-rect.test.ts:111
- {cerrar, onKey} en apps/molde-studio/src/components/studio/VerificacionTab.tsx:477, apps/tamiz/src/components/documento/screens/ReviewView.tsx:517
- {clamp01} en apps/molde-studio/src/components/studio/LayoutAssistant.tsx:131, apps/molde-studio/src/lib/molde/declaracion-resumen.ts:34
- {clamp01, CLAMP01} en apps/tamiz/src/lib/documento/bridge/estructura.ts:103, packages/dla-onnx/src/worker.ts:414, packages/scanner-core/molde/tabla-detect.ts:52
- {comoCanvas} en packages/scanner-core/molde/arnes-geometrico.test.ts:332, packages/scanner-core/molde/canvas-falso.ts:170, packages/scanner-core/molde/recorte-tinta-bw.test.ts:184
- {conTimeout} en apps/molde-studio/src/lib/molde/deteccion-quad.ts:44, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:31
- {createImageData} en packages/scanner-core/molde/arnes-geometrico.test.ts:279, packages/scanner-core/molde/canvas-falso.ts:112, packages/scanner-core/molde/recorte-tinta-bw.test.ts:126
- {dataUrlABlob} en apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:99, apps/tamiz/src/lib/documento/jornada.ts:230
- {dirUploads} en apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:43, apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:63
- {dist} en packages/scanner-core/molde/homografia.ts:120, packages/scanner-core/workers/fallback-canvas.ts:142
- {drawImage} en packages/scanner-core/molde/canvas-falso.ts:57, packages/scanner-core/molde/recorte-tinta-bw.test.ts:71
- {getContext} en packages/scanner-core/molde/arnes-geometrico.test.ts:325, packages/scanner-core/molde/canvas-falso.ts:159, packages/scanner-core/molde/recorte-tinta-bw.test.ts:173
- {getImageData} en packages/scanner-core/molde/arnes-geometrico.test.ts:261, packages/scanner-core/molde/canvas-falso.ts:94, packages/scanner-core/molde/recorte-tinta-bw.test.ts:108
- {getSensorSafeCap, hardKillsQrWorker} en apps/tamiz/src/lib/documento/core/sensor-profiler.ts:22, packages/scanner-core/qr/capa0-qr.client.ts:96
- {hashFNV} en packages/scanner-core/molde/canvas-falso.ts:15, packages/scanner-core/molde/recorte-tinta-bw.test.ts:28
- {lienzo} en packages/scanner-core/molde/arnes-geometrico.test.ts:337, packages/scanner-core/molde/recorte-tinta-bw.test.ts:195
- {norm, normTxt} en packages/scanner-core/dominio/senal-lectura.ts:49, packages/scanner-core/molde/universal-engine.ts:71
- {pedir} en apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:92, apps/tamiz/src/lib/documento/jornada.ts:117, packages/scanner-core/obs-base/buffer.ts:70
- {punto} en apps/molde-studio/src/lib/molde/deteccion-quad.ts:145, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:93
- {putImageData} en packages/scanner-core/molde/arnes-geometrico.test.ts:283, packages/scanner-core/molde/canvas-falso.ts:116, packages/scanner-core/molde/recorte-tinta-bw.test.ts:130
- {scale} en packages/scanner-core/molde/canvas-falso.ts:51, packages/scanner-core/molde/recorte-tinta-bw.test.ts:65
- {toDataURL} en packages/scanner-core/molde/canvas-falso.ts:165, packages/scanner-core/molde/recorte-tinta-bw.test.ts:179
- {translate} en packages/scanner-core/molde/canvas-falso.ts:46, packages/scanner-core/molde/recorte-tinta-bw.test.ts:60
- {tri} en apps/molde-studio/src/lib/molde/deteccion-quad.ts:53, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:40, packages/scanner-core/core/image-processor.ts:224
- {unionRect, unirRect} en apps/molde-studio/src/components/studio/LayoutAssistant.tsx:169, packages/scanner-core/molde/banda-fina.ts:35
- {urlAbsoluta} en apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:39, apps/tamiz/src/lib/documento/bridge/ocr-worker.ts:18
- {vencido} en packages/scanner-core/qr/identidad-qr.ts:360, packages/scanner-core/workers/capa0-qr.worker.ts:253

### 3.3 Mismo nombre en varios archivos: 86 grupos

- `clamp01` (7×): apps/molde-studio/src/components/studio/LayoutAssistant.tsx:131, apps/molde-studio/src/lib/molde/declaracion-resumen.ts:34, apps/molde-studio/src/lib/molde/importar-chandra.ts:85, apps/tamiz/src/lib/documento/bridge/estructura.ts:103, packages/dla-onnx/src/worker.ts:414, packages/layout-core/src/geom.ts:34, packages/scanner-core/core/image-processor.ts:234
- `GET` (6×): apps/molde-studio/src/app/api/moldes/[id]/route.ts:9, apps/molde-studio/src/app/api/moldes/route.ts:7, apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:106, apps/molde-studio/src/app/api/pruebas/[id]/route.ts:8, apps/molde-studio/src/app/api/pruebas/route.ts:23, apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:128
- `onKey` (6×): apps/molde-studio/src/components/studio/EditorTab.tsx:319, apps/tamiz/src/app/page.tsx:145, apps/tamiz/src/components/documento/AyudaOverlay.tsx:172, apps/tamiz/src/components/documento/QuadEditor.tsx:451, apps/tamiz/src/components/documento/screens/ActasView.tsx:425, apps/tamiz/src/components/documento/screens/ReviewView.tsx:517
- `pedir` (6×): apps/molde-studio/src/lib/repo-idb.ts:55, apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:92, apps/tamiz/src/lib/documento/jornada.ts:117, apps/tamiz/src/lib/documento/molde/almacen.ts:35, packages/dla-onnx/src/runtime.ts:78, packages/scanner-core/obs-base/buffer.ts:70
- `campo` (4×): packages/scanner-core/molde/banda-fina.test.ts:16, packages/scanner-core/molde/extraccion-relacional.test.ts:215, packages/scanner-core/molde/medicion-rect.test.ts:178, packages/scanner-core/molde/numero.test.ts:7
- `correr` (4×): packages/scanner-core/molde/encuadre.test.ts:269, packages/scanner-core/molde/medicion-rect.test.ts:166, packages/scanner-core/molde/orientacion.test.ts:85, packages/scanner-core/molde/recorte-tinta-bw.test.ts:303
- `iou` (4×): packages/dla-onnx/src/worker.ts:429, packages/layout-core/src/geom.ts:22, packages/scanner-core/molde/banda-fina.ts:156, packages/scanner-core/molde/universal-engine.ts:2484
- `linea` (4×): apps/tamiz/src/lib/logger.ts:6, packages/scanner-core/molde/arnes-geometrico.test.ts:31, packages/scanner-core/molde/extraccion-relacional.test.ts:24, packages/scanner-core/molde/identificacion-impresos.test.ts:21
- `abrir` (3×): apps/molde-studio/src/lib/repo-idb.ts:31, apps/tamiz/src/components/documento/hooks/useSesionCamara.ts:199, packages/scanner-core/obs-base/buffer.ts:38
- `alloc` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:320, packages/scanner-core/molde/canvas-falso.ts:154, packages/scanner-core/molde/recorte-tinta-bw.test.ts:168
- `barra` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:351, packages/scanner-core/molde/encuadre.test.ts:229, packages/scanner-core/molde/medicion-rect.test.ts:111
- `comoCanvas` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:332, packages/scanner-core/molde/canvas-falso.ts:170, packages/scanner-core/molde/recorte-tinta-bw.test.ts:184
- `createImageData` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:279, packages/scanner-core/molde/canvas-falso.ts:112, packages/scanner-core/molde/recorte-tinta-bw.test.ts:126
- `drawImage` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:231, packages/scanner-core/molde/canvas-falso.ts:57, packages/scanner-core/molde/recorte-tinta-bw.test.ts:71
- `getContext` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:325, packages/scanner-core/molde/canvas-falso.ts:159, packages/scanner-core/molde/recorte-tinta-bw.test.ts:173
- `getImageData` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:261, packages/scanner-core/molde/canvas-falso.ts:94, packages/scanner-core/molde/recorte-tinta-bw.test.ts:108
- `getWorker` (3×): apps/molde-studio/src/lib/ocr/ocr-client.ts:91, apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:78, apps/tamiz/src/lib/documento/bridge/ocr-worker.ts:29
- `guardar` (3×): apps/molde-studio/src/components/studio/EditorTab.tsx:857, apps/molde-studio/src/components/studio/LayoutAssistant.tsx:682, apps/tamiz/src/components/documento/PanelClasificacion.tsx:185
- `lienzo` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:337, packages/scanner-core/molde/canvas-falso.ts:173, packages/scanner-core/molde/recorte-tinta-bw.test.ts:195
- `num` (3×): apps/molde-studio/src/lib/molde/importar-e14.ts:56, apps/tamiz/src/lib/documento/flags.ts:108, packages/scanner-core/dominio/clasificador.ts:110
- `POST` (3×): apps/molde-studio/src/app/api/moldes/route.ts:16, apps/molde-studio/src/app/api/pruebas/route.ts:66, apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:74
- `proveedor` (3×): packages/scanner-core/molde/encuadre.test.ts:249, packages/scanner-core/molde/medicion-rect.test.ts:146, packages/scanner-core/molde/orientacion.test.ts:72
- `PUT` (3×): apps/molde-studio/src/app/api/moldes/[id]/route.ts:17, apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:124, apps/molde-studio/src/app/api/pruebas/[id]/route.ts:57
- `putImageData` (3×): packages/scanner-core/molde/arnes-geometrico.test.ts:283, packages/scanner-core/molde/canvas-falso.ts:116, packages/scanner-core/molde/recorte-tinta-bw.test.ts:130
- `recortar` (3×): apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts:348, packages/scanner-core/conversion/recortes.ts:43, packages/scanner-core/molde/universal-engine.ts:1058
- `tick` (3×): apps/tamiz/src/components/documento/QuadEditor.tsx:219, apps/tamiz/src/components/documento/screens/AnalyzingView.tsx:148, apps/tamiz/src/lib/documento/core/frame-loop.ts:230
- `tri` (3×): apps/molde-studio/src/lib/molde/deteccion-quad.ts:53, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:40, packages/scanner-core/core/image-processor.ts:224
- `abrirDb` (2×): apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:59, apps/tamiz/src/lib/documento/molde/almacen.ts:43
- `areaDeQuad` (2×): apps/molde-studio/src/lib/molde/deteccion-quad.ts:51, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:38
- `ASSET` (2×): apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:43, apps/tamiz/src/lib/documento/bridge/ocr-worker.ts:23
- `blobADataUrl` (2×): apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:112, apps/tamiz/src/lib/documento/jornada.ts:249
- `conRecuperacion` (2×): apps/molde-studio/src/lib/ocr/ocr-client.ts:109, apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:115
- `conTimeout` (2×): apps/molde-studio/src/lib/molde/deteccion-quad.ts:44, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:31
- `crearWorker` (2×): apps/molde-studio/src/lib/ocr/ocr-client.ts:64, apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:56
- `dataUrlABlob` (2×): apps/tamiz/src/lib/documento/diagnostico/almacen-evidencia.ts:99, apps/tamiz/src/lib/documento/jornada.ts:230
- `dataUrlToBlob` (2×): apps/tamiz/src/components/documento/screens/ReviewView.tsx:62, packages/scanner-core/core/image-processor.ts:606
- `debug` (2×): apps/tamiz/src/lib/logger.ts:11, packages/scanner-core/dominio/logger.ts:102
- `DELETE` (2×): apps/molde-studio/src/app/api/moldes/[id]/route.ts:50, apps/molde-studio/src/app/api/pruebas/[id]/route.ts:85
- `descargarJson` (2×): apps/molde-studio/src/components/studio/MoldesTab.tsx:547, apps/molde-studio/src/components/studio/TabJson.tsx:49
- `detectarQuadDeFoto` (2×): apps/molde-studio/src/lib/molde/deteccion-quad.ts:123, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:72
- `dirUploads` (2×): apps/molde-studio/src/app/api/ocr/[[...file]]/route.ts:43, apps/molde-studio/src/app/api/upload/[[...file]]/route.ts:63
- `dist` (2×): packages/scanner-core/molde/homografia.ts:120, packages/scanner-core/workers/fallback-canvas.ts:142
- `dniDe` (2×): apps/molde-studio/src/lib/molde/resumen-corrida.ts:46, apps/tamiz/src/lib/documento/conversion/visor-conversion.ts:147
- `eliminarMolde` (2×): apps/molde-studio/src/lib/repo.ts:100, apps/tamiz/src/components/documento/screens/ResumenView.tsx:270
- `error` (2×): apps/tamiz/src/lib/logger.ts:20, packages/scanner-core/dominio/logger.ts:115
- `escala` (2×): apps/molde-studio/src/lib/ocr/ocr-client.ts:177, apps/molde-studio/src/lib/ocr/ocr-geometria.ts:33
- `exportarPdf` (2×): apps/tamiz/src/components/documento/screens/ActasView.tsx:370, apps/tamiz/src/components/documento/screens/ResumenView.tsx:85
- `fechaLegible` (2×): apps/molde-studio/src/lib/molde/resumen-corrida.ts:78, packages/scanner-core/molde/universal-engine.ts:2434
- `fila` (2×): packages/scanner-core/molde/banda-fina.test.ts:27, packages/scanner-core/molde/respaldos.test.ts:13
- `fixture` (2×): packages/scanner-core/src/contract/contrato-aditivo.test.ts:12, packages/scanner-core/src/contract/contrato.test.ts:12
- `hashFNV` (2×): packages/scanner-core/molde/canvas-falso.ts:15, packages/scanner-core/molde/recorte-tinta-bw.test.ts:28
- `hoja` (2×): packages/scanner-core/molde/encuadre.test.ts:237, packages/scanner-core/molde/medicion-rect.test.ts:133
- `huerfana` (2×): packages/scanner-core/molde/medicion-rect.test.ts:234, packages/scanner-core/molde/rubrica.test.ts:143
- `info` (2×): apps/tamiz/src/lib/logger.ts:14, packages/scanner-core/dominio/logger.ts:106
- `iniciarPuenteSupervision` (2×): apps/tamiz/src/lib/documento/puente/enganche.ts:3, apps/tamiz/src/lib/documento/puente/envio.ts:74
- `lado` (2×): packages/scanner-core/core/calidad.ts:92, packages/scanner-core/core/quad-guardas.ts:60
- `limpiar` (2×): apps/molde-studio/src/components/studio/hooks/useArrastreZonas.ts:38, packages/scanner-core/molde/numero.ts:16
- `listarMoldes` (2×): apps/molde-studio/src/lib/repo.ts:57, apps/tamiz/src/lib/documento/molde/almacen.ts:69
- `mediana` (2×): packages/scanner-core/molde/rubrica.ts:156, packages/scanner-core/molde/universal-engine.ts:2883
- `medianaDe` (2×): packages/scanner-core/molde/perfil.ts:157, packages/scanner-core/molde/universal-engine.ts:1187
- `medir` (2×): apps/tamiz/src/lib/documento/ui/ZoomableVisor.tsx:296, packages/scanner-core/molde/universal-engine.ts:4155
- `nombreDe` (2×): apps/molde-studio/src/lib/molde/resumen-corrida.ts:66, apps/tamiz/src/lib/documento/conversion/visor-conversion.ts:156
- `norm` (2×): packages/scanner-core/dominio/senal-lectura.ts:49, packages/scanner-core/molde/universal-engine.ts:1933
- `ocrLines` (2×): apps/molde-studio/src/lib/ocr/ocr-client.ts:149, apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts:20
- `ocrTextoUnico` (2×): apps/molde-studio/src/lib/ocr/ocr-client.ts:198, apps/tamiz/src/lib/documento/molde/ocr-proveedor.ts:51
- `pal` (2×): packages/scanner-core/molde/arnes-geometrico.test.ts:926, packages/scanner-core/molde/orientacion.test.ts:35
- `perimetroEsPapel` (2×): apps/molde-studio/src/lib/molde/deteccion-quad.ts:60, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:47
- `pincel` (2×): packages/scanner-core/molde/canvas-falso.ts:187, packages/scanner-core/molde/recorte-tinta-bw.test.ts:208
- `punto` (2×): apps/molde-studio/src/lib/molde/deteccion-quad.ts:145, apps/tamiz/src/lib/documento/bridge/deteccion-quad.ts:93
- `reconocerTexto` (2×): apps/molde-studio/src/components/studio/hooks/useCapaOcr.ts:318, apps/tamiz/src/lib/documento/bridge/real-core-bridge.ts:575
- `rectAPx` (2×): apps/tamiz/src/lib/documento/conversion/chandra-bridge.ts:180, packages/scanner-core/molde/universal-engine.ts:1033
- `reescalar` (2×): apps/molde-studio/src/lib/ocr/ocr-geometria.ts:32, packages/scanner-core/molde/recorte-tinta-bw.test.ts:270
- `regla` (2×): packages/scanner-core/molde/canvas-falso.ts:201, packages/scanner-core/molde/recorte-tinta-bw.test.ts:222
- `RootLayout` (2×): apps/molde-studio/src/app/layout.tsx:23, apps/tamiz/src/app/layout.tsx:65
- `rotarCanvas` (2×): packages/scanner-core/molde/universal-engine.ts:2451, packages/scanner-core/workers/fallback-canvas.ts:235
- `scale` (2×): packages/scanner-core/molde/canvas-falso.ts:51, packages/scanner-core/molde/recorte-tinta-bw.test.ts:65
- `SearchIcon` (2×): apps/molde-studio/src/components/studio/SearchIcon.tsx:5, apps/tamiz/src/components/documento/icons.tsx:427
- `toDataURL` (2×): packages/scanner-core/molde/canvas-falso.ts:165, packages/scanner-core/molde/recorte-tinta-bw.test.ts:179
- `translate` (2×): packages/scanner-core/molde/canvas-falso.ts:46, packages/scanner-core/molde/recorte-tinta-bw.test.ts:60
- `update` (2×): apps/molde-studio/src/hooks/use-toast.ts:148, apps/tamiz/src/components/documento/QuadEditor.tsx:195
- `urlAbsoluta` (2×): apps/molde-studio/src/lib/ocr/ocr-tesseract.ts:39, apps/tamiz/src/lib/documento/bridge/ocr-worker.ts:18
- `valorTexto` (2×): apps/molde-studio/src/lib/molde/resumen-corrida.ts:36, apps/tamiz/src/lib/documento/conversion/visor-conversion.ts:137
- `vencido` (2×): packages/scanner-core/qr/identidad-qr.ts:360, packages/scanner-core/workers/capa0-qr.worker.ts:253
- `warmUpScannerWorker` (2×): apps/tamiz/src/lib/documento/fachada.ts:40, packages/scanner-core/core/detector-client.ts:551
- `warn` (2×): apps/tamiz/src/lib/logger.ts:17, packages/scanner-core/dominio/logger.ts:110
- `WORKER_URL` (2×): packages/scanner-core/core/detector-client.ts:176, packages/scanner-core/qr/capa0-qr.client.ts:80

---

Total: 1573 funciones, 5104 aristas de llamada, 309 botones, 274 archivos.
