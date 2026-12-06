import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { errorInterno, esUrlUploadLocal, protegerEscritura } from '@/lib/api-guard';
import { esMoldeUniversal } from '@/lib/molde/universal-types';

type Params = { params: Promise<{ id: string }> };

// GET /api/moldes/:id
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const molde = await db.molde.findUnique({ where: { id }, include: { _count: { select: { pruebas: true } } } });
    if (!molde) return NextResponse.json({ error: 'Molde no encontrado' }, { status: 404 });
    return NextResponse.json(molde);
  } catch (e) {
    return errorInterno('GET /api/moldes/:id', e);
  }
}

// PUT /api/moldes/:id — actualizar metadatos y/o el JSON del molde
export async function PUT(req: NextRequest, { params }: Params) {
  // Fase 6.2: token opcional (X_API_TOKEN) + rate-limit por IP.
  const denegado = protegerEscritura(req);
  if (denegado) return denegado;
  const { id } = await params;
  try {
    const body = await req.json();
    const data: Record<string, string | null> = {};
    // F5-005: cadenas cortas en los metadatos (mismos topes que el POST).
    if (typeof body.nombre === 'string') {
      if (body.nombre.length > 200) {
        return NextResponse.json({ error: 'nombre debe ser un texto de ≤200 caracteres' }, { status: 400 });
      }
      data.nombre = body.nombre;
    }
    if (typeof body.descripcion === 'string' || body.descripcion === null) {
      if (typeof body.descripcion === 'string' && body.descripcion.length > 2000) {
        return NextResponse.json({ error: 'descripcion debe ser un texto de ≤2000 caracteres' }, { status: 400 });
      }
      data.descripcion = body.descripcion;
    }
    if (typeof body.documento === 'string' || body.documento === null) {
      if (typeof body.documento === 'string' && body.documento.length > 300) {
        return NextResponse.json({ error: 'documento debe ser un nombre de ≤300 caracteres' }, { status: 400 });
      }
      data.documento = body.documento;
    }
    // F5-005: imagenRef solo puede apuntar a esta misma API (o ser null).
    if (body.imagenRef === null) data.imagenRef = null;
    else if (typeof body.imagenRef === 'string') {
      if (!esUrlUploadLocal(body.imagenRef)) {
        return NextResponse.json(
          { error: 'imagenRef debe ser una URL /api/upload/<uuid>.<ext> de esta API' },
          { status: 400 },
        );
      }
      data.imagenRef = body.imagenRef;
    }
    if (body.json !== undefined) {
      let parsed: unknown;
      try {
        parsed = typeof body.json === 'string' ? JSON.parse(body.json) : body.json;
      } catch {
        return NextResponse.json({ error: 'El JSON del molde es inválido' }, { status: 400 });
      }
      if (!esMoldeUniversal(parsed)) {
        return NextResponse.json({ error: 'Estructura de molde universal inválida' }, { status: 400 });
      }
      const jsonStr = JSON.stringify(parsed);
      if (jsonStr.length > 5_000_000) {
        return NextResponse.json({ error: 'El JSON del molde es demasiado grande (máximo 5 MB)' }, { status: 413 });
      }
      data.json = jsonStr;
      if (typeof parsed.nombre === 'string' && !data.nombre) data.nombre = parsed.nombre;
    }
    const actualizado = await db.molde.update({ where: { id }, data });
    return NextResponse.json(actualizado);
  } catch (e) {
    return errorInterno('PUT /api/moldes/:id', e);
  }
}

// DELETE /api/moldes/:id — elimina el molde y sus pruebas (cascada)
export async function DELETE(req: NextRequest, { params }: Params) {
  // Fase 6.2: token opcional (X_API_TOKEN) + rate-limit por IP.
  const denegado = protegerEscritura(req);
  if (denegado) return denegado;
  const { id } = await params;
  try {
    await db.molde.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorInterno('DELETE /api/moldes/:id', e);
  }
}
