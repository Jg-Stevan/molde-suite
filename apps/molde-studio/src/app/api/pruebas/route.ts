import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { errorInterno, esUrlUploadLocal, protegerEscritura } from '@/lib/api-guard';

// GET /api/pruebas?moldeId=&take=&cursor= — historial de corridas (sin
// resultados pesados). N-7a: `take` configurable (default 100, máx. 500) y
// header X-Total con el total real del filtro, para que el cliente avise
// cuando la lista está truncada (antes se cortaba en 100 en silencio).

/** Parseo seguro de la columna `fuenteUrls` (JSON array de URLs de páginas).
 * D1: la re-ejecución multi-página del cliente necesita la lista ordenada. */
function parseFuenteUrls(raw: unknown): string[] | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr) || !arr.length || !arr.every((u) => typeof u === 'string' && u)) return null;
    return arr as string[];
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    const moldeId = req.nextUrl.searchParams.get('moldeId') ?? undefined;
    const takeRaw = Number(req.nextUrl.searchParams.get('take') ?? '100');
    const take = Number.isFinite(takeRaw) ? Math.min(500, Math.max(1, Math.trunc(takeRaw))) : 100;
    const cursor = req.nextUrl.searchParams.get('cursor') ?? undefined;
    // Un cursor basura no puede llegar a Prisma: `new Date('x')` es Invalid
    // Date y el findMany lanzaría (500 crudo fuera del contrato {error}).
    let fechaCursor: Date | undefined;
    if (cursor) {
      fechaCursor = new Date(cursor);
      if (Number.isNaN(fechaCursor.getTime())) {
        return NextResponse.json({ error: 'cursor inválido (se espera una fecha ISO)' }, { status: 400 });
      }
    }
    const where = {
      ...(moldeId ? { moldeId } : {}),
      // Keyset: createdAt estrictamente menor al cursor (página ya vista).
      ...(cursor ? { createdAt: { lt: fechaCursor } } : {}),
    };
    const [pruebas, total] = await Promise.all([
      db.prueba.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true, moldeId: true, archivo: true, score: true, requiereRevision: true, createdAt: true,
          // fuenteUrl: para saber desde el cliente si la corrida es re-ejecutable
          // sin volver a subir el archivo; updatedAt: para el aviso de versión.
          // fuenteUrls (D1): páginas fuente ordenadas de una corrida multi-página.
          fuenteUrl: true, fuenteUrls: true, updatedAt: true,
          molde: { select: { nombre: true } },
        },
      }),
      db.prueba.count({ where: moldeId ? { moldeId } : {} }),
    ]);
    return NextResponse.json(
      pruebas.map((p) => ({
        ...p,
        fuente_urls: parseFuenteUrls(p.fuenteUrls),
        fuenteUrls: undefined,
      })),
      {
        status: 200,
        headers: {
          'X-Total': String(total),
          'X-Take': String(take),
        },
      },
    );
  } catch (e) {
    return errorInterno('GET /api/pruebas', e);
  }
}

// POST /api/pruebas — guardar una corrida
export async function POST(req: NextRequest) {
  // Fase 6.2: token opcional (X_API_TOKEN) + rate-limit por IP.
  const denegado = protegerEscritura(req);
  if (denegado) return denegado;
  try {
    const body = await req.json();
    if (!body.moldeId || !body.archivo || !body.resultados) {
      return NextResponse.json({ error: 'moldeId, archivo y resultados son obligatorios' }, { status: 400 });
    }
    // F5-005: formas y límites de lo que entra a la BD. Las referencias solo
    // apuntan a esta misma API; nada de URLs externas ni cadenas kilométricas.
    if (typeof body.moldeId !== 'string' || body.moldeId.length > 64) {
      return NextResponse.json({ error: 'moldeId inválido' }, { status: 400 });
    }
    if (typeof body.archivo !== 'string' || !body.archivo || body.archivo.length > 300) {
      return NextResponse.json({ error: 'archivo debe ser un nombre de ≤300 caracteres' }, { status: 400 });
    }
    if (body.fuenteUrl != null && !esUrlUploadLocal(body.fuenteUrl)) {
      return NextResponse.json(
        { error: 'fuenteUrl debe ser una URL /api/upload/<uuid>.<ext> de esta API' },
        { status: 400 },
      );
    }
    if (body.fuenteUrls != null) {
      if (
        !Array.isArray(body.fuenteUrls) ||
        body.fuenteUrls.length < 2 ||
        body.fuenteUrls.length > 50 ||
        !body.fuenteUrls.every(esUrlUploadLocal)
      ) {
        return NextResponse.json(
          { error: 'fuenteUrls debe ser un array de 2..50 URLs /api/upload/<uuid>.<ext>' },
          { status: 400 },
        );
      }
    }
    const resultadosStr =
      typeof body.resultados === 'string' ? body.resultados : JSON.stringify(body.resultados);
    if (resultadosStr.length > 5_000_000) {
      return NextResponse.json({ error: 'resultados demasiado grandes (máximo 5 MB)' }, { status: 413 });
    }
    const molde = await db.molde.findUnique({ where: { id: body.moldeId }, select: { id: true } });
    if (!molde) return NextResponse.json({ error: 'Molde no encontrado' }, { status: 404 });
    const creado = await db.prueba.create({
      data: {
        moldeId: body.moldeId,
        archivo: String(body.archivo),
        // URL del documento fuente (/uploads/...) si el cliente la subió.
        fuenteUrl: typeof body.fuenteUrl === 'string' && body.fuenteUrl ? body.fuenteUrl : null,
        // D1: páginas fuente ordenadas de una corrida multi-página (JSON array).
        // La forma YA quedó validada arriba (2..50 URLs /api/upload locales):
        // aquí solo se decide si se persiste — la doble validación débil que
        // re-chequeaba con una regla más blanda salió con el plan 2026-12-06.
        fuenteUrls: body.fuenteUrls != null ? JSON.stringify(body.fuenteUrls) : null,
        resultados: resultadosStr,
        score: typeof body.score === 'number' ? body.score : null,
        requiereRevision: Boolean(body.requiereRevision),
      },
    });
    return NextResponse.json({ id: creado.id }, { status: 201 });
  } catch (e) {
    return errorInterno('POST /api/pruebas', e);
  }
}
