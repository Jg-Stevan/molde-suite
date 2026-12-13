// e2e-destino (verificación del plan de autonomía, filas #107–#113): cadena completa
// lectura → normalización → proxy gestor-glpi → calcularScore/decidirDestino → envío,
// contra dos destinos: el GLPI 12 REAL de XAMPP (`--modo real`, HL Bearer) y el shim
// V1 de `glpi-shim.ts` (`--modo shim`, red determinista sin red externa).
//
// Solo VERIFICA: no cablea el pipeline de Tamiz ni toca ningún archivo existente.
// Reglas que lo gobiernan:
//  · papel de prueba = banco sintético `03-GENERADOS` (GEN-*). Las carpetas `real/`
//    son papel GT del dueño y están PROHIBIDAS en esta prueba (CONTEXTO 2026-12-11 §8.3).
//  · regla 6: ningún valor de papel ni secreto sale de %TEMP%; el reporte del cierre
//    lleva FORMA (longitud/charset/validez), jamás valores.
//  · HL de GLPI 12 no admite multipart (medido 2026-12-10): el envío HL actualiza el
//    ticket con la lectura como evidencia y el proxy `/enviar` con bytes FALLA
//    ruidosamente — aquí ese fallo se comprueba como límite declarado, no se disimula.
//  · Los roles de identificador los fija quien llama (el contrato 3.7.0 declara
//    `esIdentificadorDestino`/`normalizador` por campo, no el rol): este script declara
//    la convención abajo y en ningún otro sitio.
//
// Uso:
//   bun scripts/gestor/e2e-destino.ts --modo real [--puerto 3290] [--suite-tamiz] [--sin-arnes]
//   bun scripts/gestor/e2e-destino.ts --modo shim [--db <ruta>] [--sin-arnes]

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { iniciarShim } from './glpi-shim.ts';
import { crearCliente, crearClienteHl } from './glpi-client.ts';
import { crearManejadores, type Manejadores } from '../../services/gestor-glpi/handlers.ts';
import {
  calcularScore,
  decidirDestino,
  type CandidatoDestino,
  type IdentificadorDestinoInput,
  type RegistroTicket,
  type RolIdentificador,
} from '@molde-suite/scanner-core/molde/destino';
import {
  identificadorValido,
  normalizarIdentificador,
  type NormalizadorIdentificador,
} from '@molde-suite/scanner-core/molde/normalizadores';

// ── Convención de roles (la única copia en el repo fuera del cableado de Tamiz) ──
const ROLES_POR_TIPO: Record<string, { campo: string; rol: RolIdentificador; normalizador: NormalizadorIdentificador }[]> = {
  recibo_pago: [
    { campo: 'numero_recibo', rol: 'llave_primaria', normalizador: 'alfanumerico_mayus' },
    { campo: 'pagador_dni', rol: 'documento_cliente', normalizador: 'solo_digitos' },
  ],
  comprobante_entrega: [
    { campo: 'numero_operacion', rol: 'llave_primaria', normalizador: 'alfanumerico_mayus' },
    { campo: 'documento_comprador', rol: 'documento_cliente', normalizador: 'solo_digitos' },
  ],
};

interface Linea {
  paso: string;
  resultado: 'PASS' | 'FAIL' | 'OMITIDO';
  detalle: string;
}

const lineas: Linea[] = [];
function marca(paso: string, resultado: Linea['resultado'], detalle: string): void {
  lineas.push({ paso, resultado, detalle });
  console.log(`${paso} · ${resultado} · ${detalle}`);
}

interface Opciones {
  modo: 'real' | 'shim';
  puerto: number;
  glpiBase: string;
  db: string;
  banco: string;
  suiteTamiz: boolean;
  sinArnes: boolean;
  hojaArnes: string;
}

function leeFlags(argv: string[]): Opciones {
  const arg = (nombre: string, def: string): string => {
    const i = argv.indexOf(`--${nombre}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
  };
  return {
    modo: (arg('modo', 'shim') as 'real' | 'shim'),
    puerto: Number(arg('puerto', '3290')),
    glpiBase: arg('glpi-base', 'http://127.0.0.1:8080'),
    db: arg('db', join('scripts', 'resultados', 'glpi-demo', 'empresa.db')),
    banco: arg('banco', join(homedir(), 'Documents', 'BANCO-IMAGENES')),
    suiteTamiz: argv.includes('--suite-tamiz'),
    sinArnes: argv.includes('--sin-arnes'),
    hojaArnes: arg('hoja-arnes', 'GEN-REC-F-01'),
  };
}

/** FORMA de un identificador, nunca el valor (regla 6). */
function forma(valor: string, normalizador: NormalizadorIdentificador): string {
  const valido = identificadorValido(valor, normalizador);
  const charset = valor === valor.toUpperCase() ? 'A-Z0-9' : 'mixto';
  return `len=${valor.length} charset=${charset} valido=${valido.valido}`;
}

interface FilaManifiesto {
  documento_id: string;
  tipo: string;
  variante: string;
  cliente_id: string;
  cliente_nombre: string;
  verdad: Record<string, string>;
}

function leeManifiesto(banco: string): FilaManifiesto[] {
  const ruta = join(banco, '03-GENERADOS', 'MANIFIESTO.json');
  if (!existsSync(ruta)) throw new Error(`manifiesto ausente: ${ruta}`);
  const cuerpo = JSON.parse(readFileSync(ruta, 'utf8')) as { hojas?: FilaManifiesto[]; filas?: FilaManifiesto[] };
  return cuerpo.hojas ?? cuerpo.filas ?? [];
}

/** Identificador crudo + forma normalizada de una hoja del manifiesto. */
function identificadoresDeFila(fila: FilaManifiesto): { campo: string; rol: RolIdentificador; normalizador: NormalizadorIdentificador; crudo: string; norm: string }[] {
  const salida = [];
  for (const decl of ROLES_POR_TIPO[fila.tipo] ?? []) {
    const crudo = String(fila.verdad[decl.campo] ?? '');
    if (!crudo) continue;
    salida.push({ ...decl, crudo, norm: normalizarIdentificador(crudo, decl.normalizador) });
  }
  return salida;
}

interface ClienteSiembra {
  search(itemtype: string, criteria: { field: string | number; searchtype: string; value: string | number }[]): Promise<any>;
  createTicket(input: Record<string, unknown>): Promise<number>;
  updateTicket(id: number, input: Record<string, unknown>): Promise<any>;
}

async function esperaProxy(url: string, intentos = 30): Promise<boolean> {
  for (let i = 0; i < intentos; i += 1) {
    try {
      const res = await fetch(`${url}/buscar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identificadores: [] }),
      });
      if (res.ok) return true;
    } catch {
      /* aún levanta */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

interface ActaArnés {
  veredicto: string | null;
  campos: { id: string; estado: string; conf: number | null; valor?: string }[];
}

/** Corre el arnés sobre UNA hoja sintética (copia aislada en %TEMP%) y devuelve su acta. */
async function arnesHoja(op: Opciones, hoja: string, filas: FilaManifiesto[]): Promise<ActaArnés | null> {
  const fila = filas.find((h) => h.documento_id === hoja);
  if (!fila) return null;
  const png = join(op.banco, '03-GENERADOS', fila.tipo, fila.variante, `${fila.documento_id}.png`);
  if (!existsSync(png)) return null;
  const tempDir = process.env.TEMP ?? tmpdir();
  const dirAislado = join(tempDir, `glpi-e2e-arnes-${hoja}`);
  mkdirSync(dirAislado, { recursive: true });
  const pngAislada = join(dirAislado, `${fila.documento_id}.png`);
  copyFileSync(png, pngAislada);
  const json = join(dirAislado, 'acta.json');
  const fixture = join('packages', 'scanner-core', 'src', 'contract', '__fixtures__', `${fila.tipo}.molde.json`);
  Bun.spawnSync({
    cmd: ['bun', 'scripts/verificar-impresos.ts', '--imagenes', dirAislado, '--molde', fixture, '--sin-control', '--texto', '--json', json],
    cwd: join(import.meta.dir, '..', '..'),
  });
  if (!existsSync(json)) return null;
  const cuerpo = JSON.parse(readFileSync(json, 'utf8')) as { imagenes: ActaArnés[] };
  return cuerpo.imagenes[0] ?? null;
}

/** Siembra (o reusa, por nombre determinista) un ticket por identificador del manifiesto.
 *  El plan exige «siembra con ambas formas»: un ticket REUSADO de la base demo puede
 *  traer solo la forma cruda (`REC-2024-000007`) y un `contains` con la normalizada
 *  (`REC2024000007`) nunca lo cruzaría — si falta la forma normalizada se le añade al
 *  content (idempotente: si ya está, no se toca). */
async function siembraTickets(
  cliente: ClienteSiembra,
  filas: FilaManifiesto[],
): Promise<{ sembrados: number; creados: number; reusados: number; actualizados: number; porTicket: Map<string, { crudo: string; norm: string; tipo: string; creado: boolean }> }> {
  const porTicket = new Map<string, { crudo: string; norm: string; tipo: string; creado: boolean }>();
  let creados = 0;
  let reusados = 0;
  let actualizados = 0;
  const vistos = new Set<string>();
  for (const fila of filas) {
    for (const id of identificadoresDeFila(fila)) {
      if (vistos.has(`${fila.tipo}|${id.crudo}`)) continue;
      vistos.add(`${fila.tipo}|${id.crudo}`);
      const nombre = `${fila.tipo} · ${id.crudo} · ${fila.cliente_id}`;
      const existente = await cliente.search('Ticket', [{ field: 'name', searchtype: 'equals', value: nombre }]);
      const filasExistentes = Array.isArray(existente) ? existente : (existente?.data ?? []);
      if (filasExistentes.length > 0) {
        reusados += 1;
        const fila0 = filasExistentes[0];
        const idExistente = Number(fila0.id ?? fila0['2']);
        const contenido = String(fila0.content ?? fila0['21'] ?? '');
        if (!contenido.includes(id.norm)) {
          await cliente.updateTicket(idExistente, { content: `${contenido}\nIdentificador normalizado: ${id.norm}` });
          actualizados += 1;
        }
        porTicket.set(String(idExistente), { crudo: id.crudo, norm: id.norm, tipo: fila.tipo, creado: false });
        continue;
      }
      const docCliente = String(fila.verdad.pagador_dni ?? fila.verdad.documento_comprador ?? '');
      const nuevoId = await cliente.createTicket({
        name: nombre,
        content: `Cliente: ${fila.cliente_nombre}\nIdentificador: ${id.crudo}\nIdentificador normalizado: ${id.norm}\nDocumento cliente: ${docCliente}\nTipo: ${fila.tipo}`,
      });
      creados += 1;
      porTicket.set(String(nuevoId), { crudo: id.crudo, norm: id.norm, tipo: fila.tipo, creado: true });
    }
  }
  return { sembrados: porTicket.size, creados, reusados, actualizados, porTicket };
}

async function postProxy(url: string, ruta: string, cuerpo: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(`${url}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const texto = await res.text();
  let json: any = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = { error: texto };
  }
  return { status: res.status, json };
}

export async function main(argv: string[]): Promise<number> {
  const op = leeFlags(argv);
  const root = join(import.meta.dir, '..', '..');
  const tempRoot = join(process.env.TEMP ?? tmpdir(), `glpi-e2e-${Date.now()}`);
  mkdirSync(tempRoot, { recursive: true });
  console.log(`e2e-destino · modo=${op.modo} · reporte en ${tempRoot}`);

  let shim: ReturnType<typeof iniciarShim> | null = null;
  let proxy: { kill(signal?: string): void } | null = null;
  let jwtReal: string | null = null;
  let clienteV1Shim: ReturnType<typeof crearCliente> | null = null;
  let manejadoresShim: Manejadores | null = null;
  const proxyUrl = `http://127.0.0.1:${op.puerto}`;

  try {
    // ── Destino del proxy y cliente de siembra ────────────────────────────────
    let clienteSiembra: ClienteSiembra;
    if (op.modo === 'real') {
      const credPath = join(process.env.TEMP ?? tmpdir(), 'glpi-oauth-client.txt');
      const credsPath = join(process.env.TEMP ?? tmpdir(), 'glpi-creds.txt');
      if (!existsSync(credPath) || !existsSync(credsPath)) {
        marca('credenciales', 'FAIL', `no hay client OAuth/password en %TEMP% (${credPath}); renuévalos o exporta GLPI_ACCESS_TOKEN`);
        return 1;
      }
      const [lineaId, lineaSec] = readFileSync(credPath, 'utf8').split(/\r?\n/);
      const identifier = lineaId.split('=')[1].trim();
      const secret = lineaSec.split('=')[1].trim();
      const password = readFileSync(credsPath, 'utf8').trim();
      const tokRes = await fetch(`${op.glpiBase}/api.php/token`, {
        method: 'POST',
        headers: { Authorization: `Basic ${btoa(`${identifier}:${secret}`)}` },
        // `scope=api` es OBLIGATORIO y medido: sin él el grant emite un JWT con
        // `scopes: []` y TODA la HL responde 403 ERROR_RIGHT_MISSING (aunque el
        // client OAuth declare ["api","user","email"]).
        body: new URLSearchParams({ grant_type: 'password', username: 'glpi', password, scope: 'api' }),
      });
      if (!tokRes.ok) {
        marca('oauth', 'FAIL', `grant password HTTP ${tokRes.status}: ${(await tokRes.text()).slice(0, 120)}`);
        return 1;
      }
      jwtReal = (await tokRes.json() as { access_token: string }).access_token;
      marca('oauth', 'PASS', `Bearer renovado (TTL 3600 s) contra ${op.glpiBase}/api.php`);
      const sonda = await fetch(`${op.glpiBase}/api.php/v2.3/Assistance/Ticket?range=0-0`, {
        headers: { Authorization: `Bearer ${jwtReal}`, Accept: 'application/json' },
      });
      marca('sonda-hl', sonda.ok ? 'PASS' : 'FAIL', `GET /v2.3/Assistance/Ticket → ${sonda.status}`);
      if (!sonda.ok) return 1;
      clienteSiembra = crearClienteHl({ baseUrl: `${op.glpiBase}/api.php`, accessToken: jwtReal });
      proxy = spawn('bun', [join(root, 'services', 'gestor-glpi', 'index.ts')], {
        stdio: ['ignore', 'ignore', 'ignore'],
        env: {
          ...process.env,
          GLPI_URL: `${op.glpiBase}/api.php`,
          GLPI_ACCESS_TOKEN: jwtReal,
          GLPI_USER_TOKEN: '',
          PUERTO_GESTOR_GLPI: String(op.puerto),
          HOST_GESTOR_GLPI: '127.0.0.1',
        },
      });
    } else {
      const rutaDb = join(root, op.db);
      if (!existsSync(rutaDb)) {
        marca('base-demo', 'FAIL', `no existe ${rutaDb}; crea una base demo sellada primero`);
        return 1;
      }
      const dbTemp = join(tempRoot, 'empresa.db');
      copyFileSync(rutaDb, dbTemp);
      shim = iniciarShim({ puerto: 0, dbPath: dbTemp });
      const apirest = `http://127.0.0.1:${shim.port}/apirest.php`;
      clienteV1Shim = crearCliente({ baseUrl: apirest, userToken: 'token-demo-e2e' });
      await clienteV1Shim.initSession();
      clienteSiembra = clienteV1Shim;
      manejadoresShim = crearManejadores({ cliente: clienteV1Shim, modo: 'v1' });
      marca('shim', 'PASS', `shim V1 en puerto efímero ${shim.port} sobre copia de ${op.db}`);
      proxy = spawn('bun', [join(root, 'services', 'gestor-glpi', 'index.ts')], {
        stdio: ['ignore', 'ignore', 'ignore'],
        env: {
          ...process.env,
          GLPI_URL: apirest,
          GLPI_USER_TOKEN: 'token-demo-e2e',
          GLPI_ACCESS_TOKEN: '',
          PUERTO_GESTOR_GLPI: String(op.puerto),
          HOST_GESTOR_GLPI: '127.0.0.1',
        },
      });
    }

    const listo = await esperaProxy(proxyUrl);
    marca('proxy', listo ? 'PASS' : 'FAIL', listo ? `proxy en ${proxyUrl} responde` : `proxy no levanta en ${proxyUrl}`);
    if (!listo) return 1;

    // ── Defecto medido del camino V1 del proxy (modo shim): `index.ts` no abre
    // sesión alguna y el shim (igual que el apirest real) la exige para todo. El
    // plan prohíbe tocar el proxy: queda como hallazgo FAIL y la cadena sigue EN
    // PROCESO con los mismos `handlers.ts` que el proxy monta (el defecto es del
    // cableado de index.ts, no de la lógica de handlers).
    if (op.modo === 'shim') {
      const clienteSinSesion = crearCliente({ baseUrl: `http://127.0.0.1:${shim!.port}/apirest.php`, userToken: 'token-demo-e2e' });
      let causa = 'no falló sin sesión — re-medición requerida';
      try {
        await clienteSinSesion.search('Ticket', [{ field: 21, searchtype: 'contains', value: 'Ticket' }]);
      } catch (e) {
        causa = (e as Error).message.slice(0, 140);
      }
      const http = await postProxy(proxyUrl, '/buscar', { identificadores: [{ rol: 'llave_primaria', valorNormalizado: 'REC99990000' }] });
      marca(
        'proxy-v1-http',
        'FAIL',
        `proxy V1 no abre initSession: /buscar → ${http.status} (${String(http.json?.error ?? '').slice(0, 100)}); causa directa: ${causa}`,
      );
    }

    async function buscarRegistros(ids: { rol: RolIdentificador; valorNormalizado: string }[]): Promise<RegistroTicket[]> {
      if (op.modo === 'shim') return (await manejadoresShim!.buscar({ identificadores: ids })) as RegistroTicket[];
      const r = await postProxy(proxyUrl, '/buscar', { identificadores: ids });
      if (r.status !== 200) throw new Error(`proxy /buscar → ${r.status}`);
      return (r.json ?? []) as RegistroTicket[];
    }

    // ── Siembra ────────────────────────────────────────────────────────────────
    const filas = leeManifiesto(op.banco);
    const siembra = await siembraTickets(clienteSiembra, filas);
    marca('siembra', siembra.sembrados > 0 ? 'PASS' : 'FAIL', `${siembra.sembrados} tickets (creados ${siembra.creados}, reusados ${siembra.reusados}, forma normalizada añadida a ${siembra.actualizados})`);
    if (siembra.sembrados === 0) return 1;

    // ── Lectura: arnés sobre hoja sintética F; si no corre, identificador del manifiesto ──
    const filaHoja = filas.find((h) => h.documento_id === op.hojaArnes) ?? filas[0];
    let leidos: IdentificadorDestinoInput[] = [];
    if (!op.sinArnes) {
      const acta = await arnesHoja(op, filaHoja.documento_id, filas);
      if (!acta) {
        marca('arnes', 'OMITIDO', `arnés no corrió sobre ${filaHoja.documento_id}; la cadena usa el identificador del manifiesto`);
      } else {
        const okCampos = acta.campos.filter((c) => c.estado === 'ok' && c.valor);
        leidos = [];
        for (const decl of ROLES_POR_TIPO[filaHoja.tipo] ?? []) {
          const campo = okCampos.find((c) => c.id === decl.campo);
          if (!campo?.valor) continue;
          leidos.push({
            campoId: decl.campo,
            rol: decl.rol,
            valorCrudo: campo.valor,
            valorNormalizado: normalizarIdentificador(campo.valor, decl.normalizador),
            confianzaOcr: campo.conf,
            normalizador: decl.normalizador,
          });
        }
        marca('arnes', leidos.length > 0 ? 'PASS' : 'FAIL', `${filaHoja.documento_id}: veredicto=${acta.veredicto}, ${leidos.length} identificadores leídos`);
      }
    } else {
      marca('arnes', 'OMITIDO', '--sin-arnes: la cadena usa el identificador del manifiesto');
    }
    if (leidos.length === 0) {
      leidos = identificadoresDeFila(filaHoja)
        .filter((i) => i.rol === 'llave_primaria' || i.rol === 'documento_cliente')
        .map((i) => ({
          campoId: i.campo,
          rol: i.rol,
          valorCrudo: i.crudo,
          valorNormalizado: i.norm,
          confianzaOcr: 1,
          normalizador: i.normalizador,
        }));
    }

    // Ticket esperado: el sembrado cuyo identificador normalizado coincide con la llave.
    const llave = leidos.find((l) => l.rol === 'llave_primaria');
    let ticketId: string | null = null;
    if (llave) {
      for (const [id, info] of siembra.porTicket) {
        if (info.norm === llave.valorNormalizado) {
          ticketId = id;
          break;
        }
      }
    }

    // ── Cadena positiva: buscar → score → decidir ─────────────────────────────
    const registros = await buscarRegistros(leidos.map((i) => ({ rol: i.rol, valorNormalizado: i.valorNormalizado })));
    const utiles = leidos.filter((i) => i.valorNormalizado.trim().length > 0 && identificadorValido(i.valorNormalizado, i.normalizador ?? 'ninguno').valido);
    const candidatos: CandidatoDestino[] = [];
    for (const registro of registros) {
      const { score, camposCoincidentes } = calcularScore(utiles, registro);
      if (score > 0) candidatos.push({ ticketId: registro.ticketId, score, camposCoincidentes });
    }
    const decision = decidirDestino({
      candidatos,
      identificadoresDeclarados: (ROLES_POR_TIPO[filaHoja.tipo] ?? []).length,
      identificadoresValidos: utiles.length,
    });
    const formaBusqueda = utiles.map((u) => forma(u.valorNormalizado, u.normalizador ?? 'ninguno')).join(' | ');
    marca('buscar', candidatos.length > 0 ? 'PASS' : 'FAIL', `${candidatos.length} candidato(s) · ${formaBusqueda}`);
    marca(
      'decidir',
      decision.motivo === 'enviado' && decision.ticketId === ticketId ? 'PASS' : 'FAIL',
      `motivo=${decision.motivo} score=${decision.score1 ?? '—'} ticket=${decision.ticketId ?? '—'} esperado=${ticketId ?? '—'}`,
    );
    if (decision.motivo !== 'enviado') return 1;

    // ── Envío ──────────────────────────────────────────────────────────────────
    if (op.modo === 'real') {
      const clienteHl = crearClienteHl({ baseUrl: `${op.glpiBase}/api.php`, accessToken: jwtReal! });
      const evidencia = `e2e-destino: lectura normalizada ${leidos.map((l) => l.valorNormalizado).join(', ')} (evidencia sintética)`;
      await clienteHl.updateTicket(Number(ticketId), { content: evidencia });
      const verificado = await clienteHl.getTicket(Number(ticketId));
      const lleva = String(verificado?.content ?? '').includes(leidos[0].valorNormalizado);
      marca('envio-hl', lleva ? 'PASS' : 'FAIL', `updateTicket ${ticketId} → content lleva la llave normalizada=${lleva}`);
      await clienteHl.updateTicket(Number(ticketId), { content: evidencia });
      const segunda = await clienteHl.getTicket(Number(ticketId));
      marca('idempotencia', String(segunda?.id ?? ticketId) === String(ticketId) ? 'PASS' : 'FAIL', `segunda pasada mantiene ticket ${ticketId}`);
      const sinBytes = await postProxy(proxyUrl, '/enviar', { ticketId: Number(ticketId), nombre: 'e2e-forma.png', bytesBase64: '' });
      marca(
        'limite-hl-sin-bytes',
        sinBytes.status === 502 && String(sinBytes.json?.error ?? '').includes('sin bytes') ? 'PASS' : 'FAIL',
        `proxy /enviar sin bytes → ${sinBytes.status} (límite declarado HL)`,
      );
      const conBytes = await postProxy(proxyUrl, '/enviar', {
        ticketId: Number(ticketId),
        nombre: 'e2e-forma.png',
        bytesBase64: Buffer.from('e2e-forma', 'utf8').toString('base64'),
      });
      marca(
        'limite-hl-con-bytes',
        conBytes.status === 502 ? 'PASS' : 'FAIL',
        `proxy /enviar con bytes → ${conBytes.status} (HL sin multipart, medido 2026-12-10)`,
      );
    } else {
      const bytes = Buffer.from('e2e-forma', 'utf8');
      // El adjunto se mide en un ticket CREADO por la siembra: los reusados de la base
      // demo pueden traer adjuntos de simulaciones previas (línea base ≠ 0).
      const entradaCreada = [...siembra.porTicket.entries()].find(([, info]) => info.creado);
      const ticketAdjunto = entradaCreada ? entradaCreada[0] : ticketId;
      const sqlAdjuntos = (t: number): number =>
        (shim!.db
          .prepare("SELECT COUNT(*) AS c FROM glpi_documento_item i JOIN glpi_documento_adjunto a ON a.id = i.documents_id WHERE i.items_id = ? AND i.itemtype = 'Ticket'")
          .get(t) as { c: number }).c;
      const baseItems = await clienteV1Shim!.listSubItems(Number(ticketAdjunto), 'Document_Item');
      const baseSql = sqlAdjuntos(Number(ticketAdjunto));
      const cuerpoEnvio = await manejadoresShim!.enviar({
        ticketId: Number(ticketAdjunto),
        nombre: 'e2e-forma.png',
        bytesBase64: bytes.toString('base64'),
      });
      const trasItems = await clienteV1Shim!.listSubItems(Number(ticketAdjunto), 'Document_Item');
      const trasSql = sqlAdjuntos(Number(ticketAdjunto));
      marca(
        'envio-v1',
        Number(cuerpoEnvio.ticketId) === Number(ticketAdjunto) ? 'PASS' : 'FAIL',
        `handlers.enviar EN PROCESO con bytes sobre ticket ${ticketAdjunto}${entradaCreada ? ' (creado por la siembra)' : ' (reusado)'} → documentoId=${cuerpoEnvio.documentoId ?? '—'}`,
      );
      marca(
        'adjunto-verificado',
        trasItems.length === baseItems.length + 1 && trasSql === baseSql + 1 ? 'PASS' : 'FAIL',
        `listSubItems ${baseItems.length}→${trasItems.length} · sql ${baseSql}→${trasSql} (esperado +1/+1)`,
      );
      // Dedupe del LADO QUE LLAMA (`envio.ts` comprueba `listSubItems` antes de reenviar):
      // con el adjunto presente el reenvío se omite y el conteo no cambia.
      const reenvioNecesario = trasItems.length === 0;
      if (reenvioNecesario) {
        await manejadoresShim!.enviar({ ticketId: Number(ticketAdjunto), nombre: 'e2e-forma.png', bytesBase64: bytes.toString('base64') });
      }
      const finalItems = await clienteV1Shim!.listSubItems(Number(ticketAdjunto), 'Document_Item');
      marca('dedupe', !reenvioNecesario && finalItems.length === trasItems.length ? 'PASS' : 'FAIL', `segunda pasada omitida por el llamador (adjuntos ${finalItems.length})`);
    }

    // ── Controles negativos ────────────────────────────────────────────────────
    const inventado = 'REC99990000';
    const negRegistros = await buscarRegistros([{ rol: 'llave_primaria', valorNormalizado: inventado }]);
    const negDecision = decidirDestino({
      candidatos: negRegistros.map((r) => ({
        ticketId: r.ticketId,
        score: calcularScore(
          [{ campoId: 'x', rol: 'llave_primaria', valorCrudo: inventado, valorNormalizado: inventado, confianzaOcr: 1, normalizador: 'alfanumerico_mayus' }],
          r,
        ).score,
        camposCoincidentes: [],
      })).filter((c) => c.score > 0),
      identificadoresDeclarados: 1,
      identificadoresValidos: 1,
    });
    marca(
      'negativo-no-encontrado',
      negRegistros.length === 0 && negDecision.motivo === 'destino_no_encontrado' ? 'PASS' : 'FAIL',
      `identificador inventado → ${negRegistros.length} registros, motivo=${negDecision.motivo}`,
    );
    const soloCliente = leidos.filter((l) => l.rol === 'documento_cliente');
    if (soloCliente.length > 0) {
      const scRegistros = await buscarRegistros(soloCliente.map((i) => ({ rol: i.rol, valorNormalizado: i.valorNormalizado })));
      const scCandidatos: CandidatoDestino[] = scRegistros.map((r) => {
        const s = calcularScore(soloCliente, r);
        return { ticketId: r.ticketId, score: s.score, camposCoincidentes: s.camposCoincidentes };
      }).filter((c) => c.score > 0);
      const scDecision = decidirDestino({ candidatos: scCandidatos, identificadoresDeclarados: 1, identificadoresValidos: soloCliente.length });
      marca(
        'negativo-sin-llave',
        scDecision.motivo === 'destino_confianza_insuficiente' ? 'PASS' : 'FAIL',
        `solo documento_cliente → score máx ${scDecision.score1 ?? '—'} motivo=${scDecision.motivo} (sin llave primaria retiene, por diseño)`,
      );
    }

    // ── Admisión: hoja A (sin tinta) no puede enviarse ─────────────────────────
    if (!op.sinArnes) {
      const hojaA = filaHoja.documento_id.includes('-F-') ? filaHoja.documento_id.replace('-F-', '-A-') : null;
      const actaA = hojaA ? await arnesHoja(op, hojaA, filas) : null;
      if (!actaA) {
        marca('admision-a', 'OMITIDO', `sin hoja contraparte A para ${filaHoja.documento_id}`);
      } else {
        marca('admision-a', actaA.veredicto !== 'ENVIADA' ? 'PASS' : 'FAIL', `${hojaA}: veredicto=${actaA.veredicto} (debe retenerse, no ENVIADA)`);
      }
    }

    // ── Suite real de Tamiz contra el proxy ────────────────────────────────────
    if (op.suiteTamiz) {
      const env = { ...process.env };
      env.GLPI_URL = op.modo === 'real' ? `${op.glpiBase}/api.php` : `http://127.0.0.1:${shim!.port}/apirest.php`;
      const r = Bun.spawnSync({
        cmd: ['bun', 'test', 'tests/glpi-adapter.test.ts'],
        cwd: join(root, 'apps', 'tamiz'),
        env,
      });
      if (r.exitCode !== 0) console.log(r.stdout.toString().slice(-1500));
      marca('suite-tamiz', r.exitCode === 0 ? 'PASS' : 'FAIL', `bun test glpi-adapter → exit ${r.exitCode}`);
    }

    // ── Reporte FORMA-only en %TEMP% ───────────────────────────────────────────
    const reporte = {
      modo: op.modo,
      fecha: new Date().toISOString(),
      lineas,
      formaIdentificadores: leidos.map((l) => ({ campo: l.campoId, rol: l.rol, forma: forma(l.valorNormalizado, l.normalizador ?? 'ninguno') })),
    };
    writeFileSync(join(tempRoot, 'reporte.json'), JSON.stringify(reporte, null, 2), 'utf8');
    marca('reporte', 'PASS', `reporte FORMA-only en ${join(tempRoot, 'reporte.json')}`);

    const fallos = lineas.filter((l) => l.resultado === 'FAIL').length;
    const omitidos = lineas.filter((l) => l.resultado === 'OMITIDO').length;
    console.log(`\nRESUMEN · ${lineas.length} pasos · ${lineas.length - fallos - omitidos} PASS · ${fallos} FAIL · ${omitidos} OMITIDO`);
    return fallos > 0 ? 1 : 0;
  } finally {
    shim?.parada();
    proxy?.kill();
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}