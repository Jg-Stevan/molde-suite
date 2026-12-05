/**
 * scripts/inventario.ts — Inventario AST de llamadas, botones y duplicados.
 *
 * Uso:
 *   bun run scripts/inventario.ts                 # escribe .agent/inventario.md
 *   bun run scripts/inventario.ts <ruta> [...]    # raíces custom
 *
 * Complementa a scripts/agent-map.ts (que solo indexa exports de packages/*) y
 * a graphify (grafo de imports/llamadas, pero sin UI ni duplicados). Cubre lo
 * que ninguno de los dos da:
 *   1. Qué llama cada función (solo destinos dentro del proyecto).
 *   2. Qué hace cada botón (onClick → acción → funciones que dispara).
 *   3. Funciones repetidas: idénticas (hash exacto) y copias con nombres
 *      cambiados (hash estructural, identificadores normalizados).
 *
 * Determinista: sin dependencias nuevas, salida ordenada, sin timestamps.
 */

import ts from 'typescript';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const RAIZ = process.cwd();
const REL = (p: string) => relative(RAIZ, p).replaceAll('\\', '/');
// sf.fileName llega absoluto con barras diagonales; las rutas de entrada son
// relativas con barras de Windows: se equiparan en absoluto + posix.
const abso = (p: string) => resolve(RAIZ, p).replaceAll('\\', '/');
const EXCLUIDOS = new Set(['node_modules', '.next', 'dist', 'build', '__fixtures__']);
const RAICES_DEFAULT = ['apps/tamiz/src', 'apps/molde-studio/src', 'packages', 'services'];
const DESTINO = join(RAIZ, '.agent', 'inventario.md');

function archivosTs(dir: string): string[] {
  const out: string[] = [];
  const recorrer = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!EXCLUIDOS.has(e.name)) recorrer(join(d, e.name));
      } else if (/\.tsx?$/.test(e.name)) {
        out.push(join(d, e.name));
      }
    }
  };
  recorrer(dir);
  return out;
}

// F7-010 (auditoría): flags con `--` y raíces posicionales se separan —
// antes cualquier flag se colaba como raíz a escanear.
const args = process.argv.slice(2);
const QUIERE_ESCRIBIR = args.includes('--write');
const raicesArgs = args.filter((a) => !a.startsWith('--'));
const raices = raicesArgs.length ? raicesArgs : RAICES_DEFAULT;
const rootNames = raices.flatMap(archivosTs).sort();

const program = ts.createProgram({
  rootNames,
  options: {
    allowJs: false,
    esModuleInterop: true,
    skipLibCheck: true,
    jsx: ts.JsxEmit.Preserve,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    resolveJsonModule: true,
    lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    baseUrl: RAIZ,
    paths: { '@/*': ['./apps/tamiz/src/*', './apps/molde-studio/src/*'] },
  },
});
const checker = program.getTypeChecker();
const enProyecto = new Set(rootNames.map(abso));
const esPropio = (sf: ts.SourceFile) => enProyecto.has(abso(sf.fileName));

/** Etiqueta legible de una declaración de función con nombre. */
function nombreFuncion(node: ts.Node): string | null {
  if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) {
    return node.name ? node.name.text : null;
  }
  if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name)) return node.name.text;
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
    const ini = node.initializer;
    if (ini && (ts.isArrowFunction(ini) || ts.isFunctionExpression(ini))) return node.name.text;
  }
  return null;
}

/** Función más interna que envuelve a un nodo (con nombre). */
function contenedorDe(node: ts.Node): string | null {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    const n = nombreFuncion(cur);
    if (n) return n;
    cur = cur.parent;
  }
  return null;
}

function posicion(sf: ts.SourceFile, pos: number) {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

/** Texto normalizado del cuerpo: base para los dos hashes. */
function normalizar(sf: ts.SourceFile, fn: ts.Node, estructural: boolean): string {
  const cuerpo = fn.getText(sf);
  if (!estructural) return cuerpo.replace(/\s+/g, ' ').trim();
  // Copia con nombres cambiados: se anulan identificadores locales, se
  // conservan palabras clave, literales y estructura de llamadas.
  const partes: string[] = [];
  const escan = (n: ts.Node) => {
    if (ts.isIdentifier(n) && !ts.isPropertyAccessExpression(n.parent) && !isClave(n)) {
      partes.push('I');
    } else if (ts.isStringLiteralLike(n) || ts.isNumericLiteral(n)) {
      partes.push(JSON.stringify(n.text ?? n.getText(sf)));
    } else {
      partes.push(ts.SyntaxKind[n.kind]);
    }
    n.forEachChild(escan);
  };
  escan(fn);
  return partes.join(',');
}
function isClave(n: ts.Node) {
  return (
    (ts.isPropertyAssignment(n.parent) && n.parent.name === n) ||
    (ts.isMethodDeclaration(n.parent) && n.parent.name === n) ||
    (ts.isShorthandPropertyAssignment(n.parent) && n.parent.name === n) ||
    ts.isEnumMember(n.parent)
  );
}

// ---------- Recorrido principal ----------

type Arista = { desde: string; hacia: string; archivo: string; linea: number };
const aristas: Arista[] = [];

type Boton = {
  archivo: string;
  linea: number;
  etiqueta: string;
  componente: string;
  handler: string;
  dispara: string[];
};
const botones: Boton[] = [];

type FuncionDecl = { nombre: string; archivo: string; linea: number; sf: ts.SourceFile; nodo: ts.Node };
const funciones: FuncionDecl[] = [];
const dupPorNombre = new Map<string, FuncionDecl[]>();
const dupPorHash = new Map<string, FuncionDecl[]>();

function handlersDe(n: ts.JsxAttribute): { expr: ts.Expression; texto: string } | null {
  if (!n.initializer || !ts.isJsxExpression(n.initializer) || !n.initializer.expression) return null;
  return { expr: n.initializer.expression, texto: n.initializer.expression.getText(n.getSourceFile()) };
}

function etiquetaDelBoton(el: ts.JsxElement | ts.JsxSelfClosingElement): string {
  const atributos = ts.isJsxSelfClosingElement(el)
    ? el.attributes.properties
    : el.openingElement.attributes.properties;
  for (const a of atributos) {
    if (!ts.isJsxAttribute(a) || !a.name) continue;
    const clave = a.name.getText();
    if ((clave === 'aria-label' || clave === 'title' || clave === 'alt') && a.initializer) {
      const t = a.initializer.getText().replace(/^"|"|^\{|^\}|^"|"$/g, '').trim();
      if (t) return t;
    }
  }
  if (ts.isJsxElement(el)) {
    const txt = el.children
      .map((c) => (ts.isJsxText(c) ? c.getText().trim() : ''))
      .filter(Boolean)
      .join(' ');
    if (txt) return txt;
  }
  return '(sin texto)';
}

function recolectar(sf: ts.SourceFile) {
  const visitar = (n: ts.Node) => {
    // Funciones propias
    const nombre = nombreFuncion(n);
    if (nombre && esPropio(sf)) {
      const decl: FuncionDecl = { nombre, archivo: REL(sf.fileName), linea: posicion(sf, n.getStart(sf)), sf, nodo: n };
      funciones.push(decl);
    }

    // Llamadas: destino resuelto dentro del proyecto
    if (ts.isCallExpression(n)) {
      const desde = contenedorDe(n);
      const sim = resolver(n.expression);
      if (sim) {
        for (const d of sim.getDeclarations() ?? []) {
          const dsf = d.getSourceFile();
          if (!esPropio(dsf)) continue;
          aristas.push({
            desde: desde ?? '(módulo)',
            hacia: sim.getName(),
            archivo: REL(sf.fileName),
            linea: posicion(sf, n.getStart(sf)),
          });
          break;
        }
      }
    }

    // Botones: cualquier elemento JSX con manejador de evento
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxElement(n)) {
      const opening = ts.isJsxElement(n) ? n.openingElement : n;
      const componente = opening.tagName.getText();
      for (const a of opening.attributes.properties) {
        if (!ts.isJsxAttribute(a) || !a.name) continue;
        const evento = a.name.getText();
        if (!/^(onClick|onPointerUp|onMouseDown|onLongPress|onChange|onSubmit)$/.test(evento)) continue;
        const h = handlersDe(a);
        if (!h) continue;
        const dispara: string[] = [];
        const buscar = (m: ts.Node) => {
          if (ts.isCallExpression(m)) {
            const sim = resolver(m.expression);
            if (sim && (sim.getDeclarations() ?? []).some((d) => esPropio(d.getSourceFile()))) {
              dispara.push(sim.getName());
            }
          }
          m.forEachChild(buscar);
        };
        buscar(h.expr);
        // Handler suelto (`onClick=alDisparar`): no hay CallExpression que
        // recorrer, pero la referencia SÍ es el destino.
        if (dispara.length === 0 && !ts.isArrowFunction(h.expr) && !ts.isFunctionExpression(h.expr)) {
          const sim = resolver(h.expr);
          if (sim && (sim.getDeclarations() ?? []).some((d) => esPropio(d.getSourceFile()))) {
            dispara.push(sim.getName());
          }
        }
        botones.push({
          archivo: REL(sf.fileName),
          linea: posicion(sf, opening.getStart(sf)),
          etiqueta: etiquetaDelBoton(n),
          componente,
          handler: `${evento}=${h.texto.replace(/\s+/g, ' ').trim().slice(0, 90)}`,
          dispara: [...new Set(dispara)].sort(),
        });
      }
    }
    n.forEachChild(visitar);
  };
  visitar(sf);
}

/** Resuelve el símbolo de una expresión llamada, saltando alias de import. */
function resolver(expr: ts.Expression): ts.Symbol | null {
  let sim = checker.getSymbolAtLocation(expr);
  if (!sim) return null;
  if (sim.flags & ts.SymbolFlags.Alias) sim = checker.getAliasedSymbol(sim);
  return sim ?? null;
}

const fuentes = program
  .getSourceFiles()
  .filter((sf) => esPropio(sf) && !/\.d\.ts$/.test(sf.fileName))
  .sort((a, b) => REL(a.fileName).localeCompare(REL(b.fileName)));

for (const sf of fuentes) recolectar(sf);

// ---------- Duplicados ----------
for (const f of funciones) {
  if (!dupPorNombre.has(f.nombre)) dupPorNombre.set(f.nombre, []);
  dupPorNombre.get(f.nombre)!.push(f);
  const clave = normalizar(f.sf, f.nodo, false);
  if (!dupPorHash.has('X:' + clave)) dupPorHash.set('X:' + clave, []);
  dupPorHash.get('X:' + clave)!.push(f);
  const estr = normalizar(f.sf, f.nodo, true);
  if (!dupPorHash.has('E:' + estr)) dupPorHash.set('E:' + estr, []);
  dupPorHash.get('E:' + estr)!.push(f);
}

// ---------- Render ----------
const ord = (a: string, b: string) => a.localeCompare(b);
let md =
  '# Inventario del proyecto (scripts/inventario.ts)\n\n' +
  '> Determinista: sin timestamps, rutas relativas al repo, orden alfabético.\n' +
  '> Regenerar con `bun run scripts/inventario.ts`.\n' +
  '> Alcance: ' + raices.join(', ') + '. Solo destinos dentro del proyecto.\n\n';

md += `## 1. Qué llama cada función\n\nTotal: ${aristas.length} aristas.\n\n`;
const porLlamador = new Map<string, Set<string>>();
for (const a of aristas) {
  const k = `${a.archivo} :: ${a.desde}`;
  if (!porLlamador.has(k)) porLlamador.set(k, new Set());
  porLlamador.get(k)!.add(a.hacia);
}
for (const k of [...porLlamador.keys()].sort(ord)) {
  md += `- **${k}** → ${[...porLlamador.get(k)!].sort(ord).map((x) => `\`${x}\``).join(', ')}\n`;
}

md += '\n## 2. Cómo se conecta cada botón\n\n';
md += `Total: ${botones.length} elementos con manejador.\n\n| Archivo | Línea | Componente | Etiqueta | Manejador | Dispara |\n|---|---|---|---|---|---|\n`;
for (const b of [...botones].sort((x, y) => ord(x.archivo, y.archivo) || x.linea - y.linea)) {
  const cel = (s: string) => s.replace(/\|/g, '\\|').replace(/`/g, "'");
  md += `| \`${b.archivo}\` | ${b.linea} | ${b.componente} | ${cel(b.etiqueta)} | \`${cel(b.handler)}\` | ${b.dispara.map((x) => `\`${x}\``).join(', ') || '—'} |\n`;
}

md += '\n## 3. Funciones repetidas\n\n';
// Dos funciones hermanas del MISMO archivo con forma idéntica no son código
// repetido: se exige que el grupo cruce al menos dos archivos.
const crossFile = (v: FuncionDecl[]) => new Set(v.map((f) => f.archivo)).size > 1;
const exactas = [...dupPorHash.entries()].filter(([k, v]) => k.startsWith('X:') && crossFile(v) && v[0].nombre.length > 2);
const estruct = [...dupPorHash.entries()].filter(([k, v]) => k.startsWith('E:') && crossFile(v) && v[0].nombre.length > 2);
const homonimas = [...dupPorNombre.entries()].filter(([, v]) => new Set(v.map((f) => f.archivo)).size > 1 && v[0].nombre.length > 2);

md += `### 3.1 Cuerpo idéntico (hash exacto): ${exactas.length} grupos\n\n`;
for (const [, v] of exactas.sort((a, b) => a[1][0].nombre.localeCompare(b[1][0].nombre))) {
  md += `- \`${v[0].nombre}\` en ${v.map((f) => `${f.archivo}:${f.linea}`).join(', ')}\n`;
}
md += `\n### 3.2 Copia con nombres cambiados (hash estructural): ${estruct.length} grupos\n\n`;
for (const [, v] of estruct.sort((a, b) => a[1][0].nombre.localeCompare(b[1][0].nombre))) {
  const nombres = [...new Set(v.map((f) => f.nombre))];
  md += `- {${nombres.join(', ')}} en ${v.map((f) => `${f.archivo}:${f.linea}`).join(', ')}\n`;
}
md += `\n### 3.3 Mismo nombre en varios archivos: ${homonimas.length} grupos\n\n`;
for (const [nombre, v] of homonimas.sort((a, b) => b[1].length - a[1].length || ord(a[0], b[0]))) {
  md += `- \`${nombre}\` (${v.length}×): ${v.map((f) => `${f.archivo}:${f.linea}`).join(', ')}\n`;
}

md += `\n---\n\nTotal: ${funciones.length} funciones, ${aristas.length} aristas de llamada, ${botones.length} botones, ${fuentes.length} archivos.\n`;

// F7-010 (auditoría): el inventario ESCRIBÍA `.agent/inventario.md` en cada
// corrida sin preguntar — una herramienta de consulta no muta el repo por
// defecto. Sin `--write` imprime el inventario a stdout; con `--write`
// persiste como siempre.
if (QUIERE_ESCRIBIR) {
  mkdirSync(join(RAIZ, '.agent'), { recursive: true });
  writeFileSync(DESTINO, md);
  console.log(
    `[inventario] ${funciones.length} funciones · ${aristas.length} aristas · ${botones.length} botones · ` +
      `${exactas.length} duplicados exactos · ${estruct.length} estructurales · ${homonimas.length} homónimas → ${REL(DESTINO)}`,
  );
} else {
  // Consulta: el inventario va a stdout, el repo queda intacto.
  console.log(`[inventario] (consulta — usa --write para persistir)\n${md}`);
}
