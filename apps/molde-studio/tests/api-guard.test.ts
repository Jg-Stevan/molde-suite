import { describe, expect, test } from 'bun:test';
import { NextRequest, NextResponse } from 'next/server';

import { esUrlUploadLocal, motivoRechazoOrigen, protegerEscritura } from '@/lib/api-guard';

// Tests del hardening de la API (auditoría F5-001/F5-005/F5-007): el gate
// misma-origen, el rate-limit a prueba de XFF forjado y el validador de
// referencias de documento. Estos tests corren SIN base de datos: solo
// ejercitan el guard.

function reqDe(host: string, origin?: string, xff?: string): NextRequest {
  const h = new Headers({ host });
  if (origin) h.set('origin', origin);
  if (xff) h.set('x-forwarded-for', xff);
  return new NextRequest('http://127.0.0.1:3000/api/moldes', { method: 'POST', headers: h });
}

describe('api-guard — same-origin para escrituras (F5-001)', () => {
  test('un navegador cross-site (Origin de otro dominio) → 403', () => {
    const r = protegerEscritura(reqDe('localhost:3000', 'https://evil.example'));
    expect(r?.status).toBe(403);
  });

  test('mismo host, distinto puerto → 403', () => {
    const r = protegerEscritura(reqDe('localhost:3000', 'http://localhost:9999'));
    expect(r?.status).toBe(403);
  });

  test('Origin igual al Host → pasa (null)', () => {
    expect(protegerEscritura(reqDe('localhost:3000', 'http://localhost:3000'))).toBeNull();
  });

  test('sin Origin + Host local (curl del operador) → pasa', () => {
    expect(protegerEscritura(reqDe('localhost:3000'))).toBeNull();
    expect(protegerEscritura(reqDe('127.0.0.1:3000'))).toBeNull();
    expect(protegerEscritura(reqDe('[::1]:3000'))).toBeNull();
  });

  test('sin Origin + Host público → 403 (DNS rebinding)', () => {
    const r = protegerEscritura(reqDe('studio-atascado.evil.example'));
    expect(r?.status).toBe(403);
  });

  test('Origin malformado → 403', () => {
    const r = protegerEscritura(reqDe('localhost:3000', 'no-es-una-url'));
    expect(r?.status).toBe(403);
  });

  test('X_HOST_PUBLICO=1 sin token → 403; con token correcto → pasa', () => {
    process.env.X_HOST_PUBLICO = '1';
    delete process.env.X_API_TOKEN;
    expect(protegerEscritura(reqDe('studio.ejemplo.com'))?.status).toBe(403);
    process.env.X_API_TOKEN = 'secreto-de-prueba';
    expect(protegerEscritura(reqDe('studio.ejemplo.com'))?.status).toBe(401);
    const h = new Headers({ host: 'studio.ejemplo.com', 'x-api-token': 'secreto-de-prueba' });
    const r = new NextRequest('http://studio.ejemplo.com/api/x', { method: 'POST', headers: h });
    expect(protegerEscritura(r)).toBeNull();
    delete process.env.X_HOST_PUBLICO;
    delete process.env.X_API_TOKEN;
  });

  test('token configurado y header equivocado → 401 (sin X_HOST_PUBLICO, host local)', () => {
    process.env.X_API_TOKEN = 'secreto-de-prueba';
    expect(protegerEscritura(reqDe('localhost:3000'))?.status).toBe(401);
    const h = new Headers({ host: 'localhost:3000', 'x-api-token': 'secreto-de-prueba' });
    const r = new NextRequest('http://localhost:3000/api/x', { method: 'POST', headers: h });
    expect(protegerEscritura(r)).toBeNull();
    delete process.env.X_API_TOKEN;
  });

  test('motivoRechazoOrigen reporta el motivo (útil en logs)', () => {
    expect(motivoRechazoOrigen(reqDe('localhost:3000'))).toBeNull();
    expect(motivoRechazoOrigen(reqDe('localhost:3000', 'https://evil.example'))).toContain('cross-site');
    expect(motivoRechazoOrigen(reqDe('evil.example'))).toContain('DNS rebinding');
  });
});

// ÚLTIMO bloque del archivo: agota el cubo 'local' del rate-limit (los tests
// de arriba ya consumieron algunos golpes, así que el techo salta antes).
describe('api-guard — rate-limit a prueba de XFF forjado (F5-007)', () => {
  test('sin X_TRUST_PROXY, 80 escrituras con XFF distinto cada una → la última es 429', () => {
    let ultima: NextResponse | null = null;
    for (let i = 0; i < 80; i++) {
      ultima = protegerEscritura(reqDe('localhost:3000', undefined, `203.0.113.${i % 256}`));
    }
    expect(ultima?.status).toBe(429);
  });

  test('con X_TRUST_PROXY=1, IPs distintas NO comparten cubo (la 3ª pasa)', () => {
    process.env.X_TRUST_PROXY = '1';
    const r1 = protegerEscritura(reqDe('localhost:3000', undefined, '198.51.100.7'));
    const r2 = protegerEscritura(reqDe('localhost:3000', undefined, '198.51.100.8'));
    delete process.env.X_TRUST_PROXY;
    expect(r1).toBeNull();
    expect(r2).toBeNull();
  });
});

describe('api-guard — esUrlUploadLocal (F5-005)', () => {
  test('acepta la forma que genera el POST de /api/upload', () => {
    expect(esUrlUploadLocal('/api/upload/a1b2c3d4e5f6-7788-99aa-bbcc-ddeeff001122.png')).toBe(true);
    expect(esUrlUploadLocal('/api/upload/a1b2c3d4-e5f6-7788-99aa-bbccddeeff00.pdf')).toBe(true);
  });

  test('rechaza URLs externas, otras rutas y basura', () => {
    expect(esUrlUploadLocal('https://cdn.evil.example/doc.png')).toBe(false);
    expect(esUrlUploadLocal('/api/ocr/a1b2c3d4.png')).toBe(false);
    expect(esUrlUploadLocal('/api/upload/../../etc/passwd')).toBe(false);
    expect(esUrlUploadLocal('/api/upload/../../../etc/passwd')).toBe(false);
    expect(esUrlUploadLocal(42)).toBe(false);
    expect(esUrlUploadLocal(null)).toBe(false);
    expect(esUrlUploadLocal('')).toBe(false);
  });
});
