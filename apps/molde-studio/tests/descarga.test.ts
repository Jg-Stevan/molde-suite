/// <reference types="bun-types" />
// Fase F-3: las tres salidas de JSON del Studio compartían el cuerpo de la
// descarga y cometían el mismo error — `revokeObjectURL` en el MISMO tick del
// `click()`. El navegador todavía no empezó a leer el blob cuando el URL deja de
// existir, así que en Safari/Firefox y en el WebView de Android la descarga
// puede no salir. Tamiz lo hace bien desde el principio (`setTimeout(…, 5000)`).
//
// Ejecutar desde apps/molde-studio:  bun test tests/descarga.test.ts

import { expect, test } from 'bun:test';

import { descargarArchivo, descargarBlob } from '@/lib/descarga';

interface Ancla {
  href: string;
  download: string;
  click: () => void;
}

let clicks = 0;
let creadas: string[] = [];
let revocadas: string[] = [];
let diferidos: (() => void)[] = [];
let ultimoBlob: Blob | null = null;
let ultimaAncla: Ancla | null = null;

const globalURL = URL as unknown as {
  createObjectURL: (b: Blob) => string;
  revokeObjectURL: (u: string) => void;
};
const originales = {
  createObjectURL: globalURL.createObjectURL,
  revokeObjectURL: globalURL.revokeObjectURL,
  setTimeout: globalThis.setTimeout,
  document: (globalThis as { document?: unknown }).document,
};

function instalarStub() {
  clicks = 0;
  creadas = [];
  revocadas = [];
  diferidos = [];
  ultimoBlob = null;
  ultimaAncla = null;
  let n = 0;
  globalURL.createObjectURL = (blob: Blob) => {
    n += 1;
    const u = `blob:test/${n}`;
    creadas.push(u);
    ultimoBlob = blob;
    return u;
  };
  globalURL.revokeObjectURL = (u: string) => revocadas.push(u);
  // El reloj no se corre: se guarda el callback y este test lo dispara a mano,
  // que es lo que permite afirmar que la revocación es DIFERIDA y no inmediata.
  globalThis.setTimeout = ((cb: () => void) => {
    diferidos.push(cb);
    return 0 as unknown as NodeJS.Timeout;
  }) as typeof setTimeout;
  (globalThis as { document?: unknown }).document = {
    createElement: (): Ancla => {
      const a: Ancla = {
        href: '',
        download: '',
        click: () => {
          clicks += 1;
        },
      };
      ultimaAncla = a;
      return a;
    },
  };
}

function desinstalarStub() {
  globalURL.createObjectURL = originales.createObjectURL;
  globalURL.revokeObjectURL = originales.revokeObjectURL;
  globalThis.setTimeout = originales.setTimeout;
  (globalThis as { document?: unknown }).document = originales.document;
}

test('descargarBlob: click con el URL y el nombre, y revoca DESPUÉS (no en el tick)', () => {
  instalarStub();
  try {
    const blob = new Blob(['{}'], { type: 'application/json' });
    descargarBlob(blob, 'molde.molde.json');
    expect(creadas).toHaveLength(1);
    expect(ultimaAncla?.download).toBe('molde.molde.json');
    expect(ultimaAncla?.href).toBe(creadas[0]);
    expect(clicks).toBe(1);
    // El defecto arreglado: si revoke fuera sincrónico, revocadas ya tendría 1.
    expect(revocadas).toEqual([]);
    expect(diferidos).toHaveLength(1);
    diferidos[0]!();
    expect(revocadas).toEqual(creadas);
  } finally {
    desinstalarStub();
  }
});

test('descargarArchivo: JSON con 2 espacios y tipo application/json, misma ruta de descarga', async () => {
  instalarStub();
  try {
    descargarArchivo({ nombre: 'Recibo', campos: [] }, 'recibo.molde.json');
    expect(clicks).toBe(1);
    expect(ultimaAncla?.download).toBe('recibo.molde.json');
    const blob = ultimoBlob;
    // Bun añade `;charset=utf-8` al type del Blob; el navegador no. Se afirma el
    // medio, que es lo que el helper declara.
    expect(blob?.type.startsWith('application/json')).toBe(true);
    expect(await blob!.text()).toBe(JSON.stringify({ nombre: 'Recibo', campos: [] }, null, 2));
    expect(diferidos).toHaveLength(1);
    diferidos[0]!();
    expect(revocadas).toEqual(creadas);
  } finally {
    desinstalarStub();
  }
});
