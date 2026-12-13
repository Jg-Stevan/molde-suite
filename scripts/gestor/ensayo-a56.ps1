param(
  [ValidateSet('A56CAM','REPETIR')] [string] $Lote = 'A56CAM',
  [ValidateSet('Comprobar','Preparar','Reconectar','Retirar')] [string] $Accion = 'Comprobar',
  [string] $Serie = $env:TAMIZ_ADB_SERIE
)
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$puerto = if ($Lote -eq 'A56CAM') { 3112 } else { 3113 }
$ids = if ($Lote -eq 'A56CAM') { '30,31' } else { '32,33' }
$origen = "http://127.0.0.1:$puerto"
$adb = if ($env:TAMIZ_ADB) { $env:TAMIZ_ADB } else { 'C:\platform-tools\adb.exe' }
$salida = Join-Path $raiz 'apps/tamiz/out'
$moldes = Join-Path $raiz 'scripts/resultados/moldes-destino'
function Confirmar-ArchivoDemo([string]$Ruta, [string]$Esperado) {
  if ((Get-FileHash -LiteralPath $Ruta -Algorithm SHA256).Hash -ne $Esperado) {
    throw "El archivo difiere de la versión prevista para el ensayo. $Ruta"
  }
}
function Invocar-DispositivoDemo {
  if ($Serie) { & $adb -s $Serie @args }
  else { & $adb -d @args }
  if ($LASTEXITCODE -ne 0) { throw 'Fallo de ADB. Verifica que haya un solo A56 conectado y autorizado.' }
}
function Confirmar-PuertoLibreDemo([int]$PuertoLocal) {
  $ocupado = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
    Where-Object { $_.Port -eq $PuertoLocal }
  if ($ocupado) {
    throw "Puerto $PuertoLocal ocupado en el computador. Revisa el servicio antes de conectar el teléfono."
  }
}
Write-Output "$Lote · $origen/ · tickets $ids"
if ($Accion -ne 'Retirar') {
  Confirmar-ArchivoDemo "$salida/sw.js" '0C8A863198BB226EE04DF366933EC312793BDB97B0D13E78DEF9106438D64789'
  Confirmar-ArchivoDemo "$moldes/recibo_pago.molde.json" '8B841BD05FC63EE2661DC8E1D6DF6B7AEA852BAB0F383962713820A93BD7A47A'
  Confirmar-ArchivoDemo "$moldes/comprobante_entrega_v2.molde.json" 'EFD9ED1D38B16EECF5E336148A6FB1DB2DCA9DA82B9C4FDF1CBF4E011B178838'
  $sw = Get-Content -Raw -LiteralPath "$salida/sw.js"
  $manifest = [regex]::Match($sw,'const RECURSOS = (\[.*\]);').Groups[1].Value | ConvertFrom-Json
  if ($manifest.Count -ne 55) { throw 'Precarga inesperada' }
  foreach ($recurso in $manifest) {
    $ruta = if ($recurso[0] -eq '/') { 'index.html' } else { $recurso[0].TrimStart('/') }
    $hash = [BitConverter]::ToString([Convert]::FromBase64String($recurso[1].Substring(7))).Replace('-','')
    Confirmar-ArchivoDemo (Join-Path $salida $ruta) $hash
  }
  Write-Output '55 recursos verificados · recibo 2.8.0 y entrega 1.5.3'
}
if ($Accion -eq 'Comprobar' -and !$Serie) { return }
if ($Accion -in @('Preparar','Reconectar')) {
  Confirmar-PuertoLibreDemo 3290
  if ($Accion -eq 'Preparar') { Confirmar-PuertoLibreDemo $puerto }
}
$modelo = (Invocar-DispositivoDemo shell getprop ro.product.model | Out-String).Trim()
if ($modelo -notmatch '^SM-A566') { throw 'El teléfono detectado no es el A56 previsto.' }
if ($Accion -eq 'Comprobar') {
  Write-Output "A56 verificado · $modelo"
  Invocar-DispositivoDemo reverse --list
  return
}
if ($Accion -eq 'Retirar') {
  foreach ($p in @($puerto,3290)) {
    $reglas = Invocar-DispositivoDemo reverse --list
    if ($reglas -match "tcp:$p tcp:$p\s*$") { Invocar-DispositivoDemo reverse --remove "tcp:$p" }
  }
  return
}
if ($Accion -eq 'Preparar') {
  if ((Invocar-DispositivoDemo reverse --list) -match 'tcp:3290\s') { throw 'Ya existe un puente para el proxy. Revisar antes de iniciar.' }
  foreach ($nombre in @('recibo_pago','comprobante_entrega_v2')) {
    Invocar-DispositivoDemo push "$moldes/$nombre.molde.json" "/sdcard/Download/$Lote-$nombre.molde.json"
  }
  Invocar-DispositivoDemo reverse --no-rebind "tcp:$puerto" "tcp:$puerto"
  $env:TAMIZ_PUERTO_DEMO = "$puerto"
  bun "$raiz/apps/tamiz/scripts/servir-demo.mjs"
} else {
  if ($env:GLPI_ACCESS_TOKEN -or $env:GLPI_USER_TOKEN -or $env:GLPI_APP_TOKEN) { throw 'Usa un entorno de demo sin tokens de otras instancias.' }
  $env:GLPI_URL = 'http://127.0.0.1:8080/api.php/v1'
  $env:GLPI_USUARIO_LOCAL = 'glpi'
  $env:HOST_GESTOR_GLPI = '127.0.0.1'
  $env:PUERTO_GESTOR_GLPI = '3290'
  $env:TAMIZ_ORIGEN_DEMO = $origen
  $env:GLPI_LOTE_DEMO = $Lote
  $env:GLPI_TICKETS_DEMO = $ids
  $acceso = Read-Host 'Clave local de GLPI para esta pasada' -AsSecureString
  $puenteCreado = $false
  try {
    Confirmar-PuertoLibreDemo 3290
    Invocar-DispositivoDemo reverse --no-rebind tcp:3290 tcp:3290
    $puenteCreado = $true
    $env:GLPI_CLAVE_LOCAL = [System.Net.NetworkCredential]::new('', $acceso).Password
    bun "$raiz/services/gestor-glpi/index.ts"
    if ($LASTEXITCODE -ne 0) { throw 'El proxy se detuvo con error. Comprueba la cola antes de reconectar.' }
  } finally {
    Remove-Item Env:GLPI_CLAVE_LOCAL -ErrorAction SilentlyContinue
    $acceso.Dispose()
    if ($puenteCreado) {
      try { Invocar-DispositivoDemo reverse --remove tcp:3290 }
      catch { Write-Warning 'No se pudo confirmar la retirada del puente. Ejecuta Retirar con el A56 conectado.' }
    }
  }
}
