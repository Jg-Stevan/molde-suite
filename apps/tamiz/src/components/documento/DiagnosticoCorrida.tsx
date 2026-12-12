"use client";

// Ventana «Diagnóstico de corrida» (2026-12-07). Se abre al tocar el nombre del
// documento en la TopBar de REVISIÓN y muestra SOLO lo medido en el acta, con
// su procedencia. Vive en la app (no en otra pestaña) porque la corrida está
// solo en memoria. Sin descargas: el texto se copia al portapapeles.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { Documento } from "@/lib/documento/fachada";
import {
  cajasDelMapa,
  construirInforme,
  type CajaMapa,
  type DiagnosticoCampo,
} from "@/lib/documento/diagnostico/corrida";
import { useDialogFocus } from "./hooks/useDialogFocus";

function tonoEstado(estado: string): string {
  if (estado === "ok") return "text-marca";
  if (estado === "no_encontrado") return "text-rechazo";
  return "text-alerta";
}

function trazoEstado(estado: string): string {
  if (estado === "ok") return "stroke-marca";
  if (estado === "no_encontrado") return "stroke-rechazo";
  return "stroke-alerta";
}

function Chip({ children, tono = "text-tinta-2" }: { children: ReactNode; tono?: string }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border border-linea-dim bg-ink-1 text-s1 font-bold uppercase tracking-wider ${tono}`}
    >
      {children}
    </span>
  );
}

function Seccion({
  titulo,
  extra,
  children,
  abierta = true,
}: {
  titulo: string;
  extra?: ReactNode;
  children: ReactNode;
  abierta?: boolean;
}) {
  return (
    <details open={abierta} className="border-b border-linea/60">
      <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none tap-action">
        <span className="text-s2 font-bold uppercase tracking-[0.18em] text-marca">{titulo}</span>
        {extra}
      </summary>
      <div className="px-4 pb-4 space-y-2">{children}</div>
    </details>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-linea/40 py-1 last:border-0">
      <span className="text-s1 font-bold uppercase tracking-wider text-tinta-3">{etiqueta}</span>
      <span className="text-s2 font-mono text-white text-right break-words">{valor}</span>
    </div>
  );
}

function CartaCampo({ campo, indice }: { campo: DiagnosticoCampo; indice: number }) {
  return (
    <article className="rounded-xl border border-linea/80 bg-ink-1/70 p-3 space-y-2">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-s3 font-bold text-white">
            {indice}. {campo.etiqueta}
          </h4>
          <p className="text-s1 font-mono text-tinta-3">id={campo.id}</p>
        </div>
        <span className={`text-s2 font-black uppercase ${tonoEstado(campo.estado)}`}>{campo.estado}</span>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <Chip>{campo.tipo}</Chip>
        {campo.obligatorio ? <Chip tono="text-alerta">obligatorio</Chip> : <Chip>opcional</Chip>}
        {campo.nuncaOk ? <Chip tono="text-rechazo">no-lectura</Chip> : null}
      </div>

      <p className="text-s3 text-white break-words">
        <span className="text-tinta-3">valor: </span>
        <span className="font-mono">{campo.valor === null ? "sin medición" : campo.valorTexto}</span>
      </p>

      <div className="rounded-lg bg-ink-2/80 border border-linea/60 px-3 py-1.5">
        <Dato etiqueta="conf" valor={campo.conf === null ? "sin medición" : campo.conf.toFixed(2)} />
        <Dato
          etiqueta="ratio / umbral"
          valor={
            campo.ratio === null
              ? "sin medición"
              : `${campo.ratio.toFixed(3)}${campo.umbral !== null ? ` / ${campo.umbral.toFixed(3)}` : ""}`
          }
        />
        <Dato
          etiqueta="fuente"
          valor={campo.fuenteLegible ?? campo.fuente ?? "sin medición"}
        />
        <Dato
          etiqueta="rect (x,y,w,h)"
          valor={
            campo.rect
              ? `${campo.rect.x.toFixed(3)}, ${campo.rect.y.toFixed(3)}, ${campo.rect.w.toFixed(3)}, ${campo.rect.h.toFixed(3)}`
              : "sin medición"
          }
        />
        {campo.anclaRect ? (
          <Dato
            etiqueta="ancla rect"
            valor={`${campo.anclaRect.x.toFixed(3)}, ${campo.anclaRect.y.toFixed(3)}, ${campo.anclaRect.w.toFixed(3)}, ${campo.anclaRect.h.toFixed(3)}`}
          />
        ) : null}
      </div>

      {campo.banderas.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {/* Las banderas viajan crudas y COMPLETAS, con sus repeticiones: el
              motor puede emitir la misma dos veces y el índice es lo único
              estable como key. */}
          {campo.banderas.map((b, i) => (
            <span key={`${b}-${i}`} className="text-s1 font-mono text-tinta-2 border border-linea/60 rounded px-1.5 py-0.5">
              {b}
            </span>
          ))}
        </div>
      ) : null}

      {campo.causa ? (
        <p className="text-s2 text-alerta leading-snug">
          <span className="font-bold uppercase tracking-wider text-s1">[traducción] </span>
          {campo.causa}
        </p>
      ) : null}

      {/* v3.7.0 (plan de autonomía): evidencia ajustada a la palabra — de qué
          pasada salió la lectura y cuántas palabras la sostienen. Solo se nombra
          la excepción (la pasada global normal no ensucia el informe). */}
      {campo.evidencia && !campo.evidencia.includes("pasada global") ? (
        <p className="text-s2 text-tinta-2 leading-snug">
          <span className="font-bold uppercase tracking-wider text-s1">[evidencia] </span>
          {campo.evidencia}
        </p>
      ) : null}

      {campo.crop ? (
        <figure className="space-y-1">
          <img
            src={campo.crop}
            alt={`Recorte medido de ${campo.etiqueta}`}
            decoding="async"
            className="max-h-24 w-auto max-w-full rounded border border-linea/70 bg-white"
          />
          <figcaption className="text-s1 font-mono text-tinta-3">
            recorte {campo.cropDims ? `${campo.cropDims[0]}×${campo.cropDims[1]} px` : "sin dims"}
            {campo.cropBytes !== null ? ` · ~${Math.max(1, Math.round(campo.cropBytes / 1024))} KB` : ""}
          </figcaption>
        </figure>
      ) : (
        <p className="text-s1 font-mono text-tinta-3">recorte: sin medición</p>
      )}
    </article>
  );
}

function MapaCajas({ cajas, dimensiones }: { cajas: CajaMapa[]; dimensiones: [number, number] | null }) {
  if (cajas.length === 0) {
    return <p className="text-s2 text-tinta-3">sin rects medidos en esta corrida</p>;
  }
  const [w, h] = dimensiones ?? [1000, 1414];
  const grosor = Math.max(2, Math.round(w / 300));
  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full max-h-[60dvh] rounded-lg border border-linea/70 bg-ink-1"
        role="img"
        aria-label="Mapa de cajas medidas sobre la hoja"
      >
        <rect x={0} y={0} width={w} height={h} className="fill-ink-2" />
        {cajas.map((c, i) => {
          const x = c.rect.x * w;
          const y = c.rect.y * h;
          const rw = c.rect.w * w;
          const rh = c.rect.h * h;
          return (
            <g key={c.id}>
              <rect
                x={x}
                y={y}
                width={Math.max(rw, 1)}
                height={Math.max(rh, 1)}
                fill="none"
                strokeWidth={grosor}
                className={trazoEstado(c.estado)}
              >
                <title>{`${i + 1}. ${c.etiqueta} · ${c.estado} · rect ${c.rect.x.toFixed(3)}, ${c.rect.y.toFixed(3)}, ${c.rect.w.toFixed(3)}, ${c.rect.h.toFixed(3)}`}</title>
              </rect>
              {c.anclaRect ? (
                <rect
                  x={c.anclaRect.x * w}
                  y={c.anclaRect.y * h}
                  width={Math.max(c.anclaRect.w * w, 1)}
                  height={Math.max(c.anclaRect.h * h, 1)}
                  fill="none"
                  strokeWidth={grosor / 2}
                  strokeDasharray={`${grosor * 3} ${grosor * 2}`}
                  className="stroke-tinta-3"
                >
                  <title>{`ancla de ${c.etiqueta}`}</title>
                </rect>
              ) : null}
              <text
                x={x + grosor}
                y={y + grosor * 6}
                fontSize={Math.max(14, Math.round(w / 45))}
                className="fill-white font-bold"
              >
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      {!dimensiones ? (
        <p className="text-s1 font-mono text-alerta">
          sin dimensiones medidas en el acta: proporción de referencia, cajas normalizadas
        </p>
      ) : null}
      <ol className="space-y-0.5">
        {cajas.map((c, i) => (
          <li key={c.id} className="text-s1 font-mono text-tinta-2">
            <span className={tonoEstado(c.estado)}>{i + 1}.</span> {c.etiqueta} · {c.estado}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function DiagnosticoCorrida({
  acta,
  abierto,
  onCerrar,
  versionMolde,
}: {
  acta: Documento;
  abierto: boolean;
  onCerrar: () => void;
  versionMolde?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [copia, setCopia] = useState<"inicial" | "ok" | "fallo">("inicial");
  const [copiaOcr, setCopiaOcr] = useState<"inicial" | "ok" | "fallo">("inicial");
  useDialogFocus(ref, abierto, onCerrar);

  const informe = useMemo(
    () => construirInforme(acta, { versionMolde: versionMolde ?? null }),
    [acta, versionMolde],
  );

  useEffect(() => {
    if (!abierto) {
      setCopia("inicial");
      setCopiaOcr("inicial");
    }
  }, [abierto]);

  if (!abierto || typeof document === "undefined") return null;

  const copiar = async () => {
    try {
      const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
      if (!clipboard?.writeText) throw new Error("sin portapapeles");
      await clipboard.writeText(informe.textoAgente);
      setCopia("ok");
    } catch {
      setCopia("fallo");
    }
  };

  const copiarOcr = async () => {
    try {
      const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
      if (!clipboard?.writeText) throw new Error("sin portapapeles");
      await clipboard.writeText(informe.ocr.textoCompleto);
      setCopiaOcr("ok");
    } catch {
      setCopiaOcr("fallo");
    }
  };

  const cajas = cajasDelMapa(informe);
  const nombre = informe.resumen?.moldeNombre ?? "Sin molde evaluado";
  const f = informe.resumen;

  return createPortal(
    <div
      ref={ref}
      className="fixed inset-0 z-[75] flex justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Diagnóstico de la corrida"
    >
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" aria-hidden onClick={onCerrar} />
      <div className="relative z-10 flex h-[100dvh] w-full max-w-2xl flex-col overflow-y-auto thin-scroll bg-ink-2 border-x border-linea/60 shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <header className="sticky top-0 z-10 bg-ink-2/95 backdrop-blur border-b border-linea/80 px-4 pt-4 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-s1 font-bold uppercase tracking-[0.2em] text-marca">
                Diagnóstico de corrida
              </p>
              <h2 className="text-s5 font-extrabold text-white truncate" title={nombre}>
                {nombre}
              </h2>
              <p className="text-s1 font-mono text-tinta-3">
                {informe.versionMolde ? `molde activo v${informe.versionMolde} · ` : ""}
                acta {informe.estadoActa}
                {f ? ` · score ${f.score.toFixed(1)} · ${f.ok}/${f.total}` : ""}
              </p>
              <p className="text-s1 font-mono text-tinta-3">
                solo datos medidos; lo ausente dice «sin medición»
              </p>
              {informe.aceptacion && (
                <p
                  className={`mt-1 text-s2 font-extrabold ${
                    informe.aceptacion.apto ? "text-marca" : "text-alerta"
                  }`}
                >
                  {informe.aceptacion.apto
                    ? "APTO — cumple los estándares del molde"
                    : "REVISAR — no cumple los estándares del molde"}
                  <span className="font-mono text-s1 text-tinta-3">
                    {" "}
                    · score mínimo {informe.aceptacion.scoreMinimo}%
                  </span>
                </p>
              )}
            </div>
            <button
              type="button"
              data-autofocus
              onClick={onCerrar}
              aria-label="Cerrar diagnóstico"
              className="min-h-[44px] shrink-0 rounded-lg border border-linea px-3 text-s2 font-bold text-tinta-2 tap-action hover:bg-ink-3"
            >
              CERRAR
            </button>
          </div>
        </header>

        {!informe.hayMolde || !f ? (
          <div className="p-4">
            <div className="rounded-xl border border-alerta/40 bg-alerta/10 p-4">
              <p className="text-s3 font-bold text-alerta">Esta acta no tiene corrida de molde.</p>
              <p className="text-s2 text-tinta-2 mt-1">
                No hay cifras del motor que mostrar para este documento.
              </p>
            </div>
          </div>
        ) : (
          <div className="pb-10">
            {informe.aceptacion && (
              <Seccion titulo="Aceptación">
                <Dato
                  etiqueta="veredicto"
                  valor={informe.aceptacion.apto ? "APTO" : "REVISAR"}
                />
                <Dato
                  etiqueta="score mínimo"
                  valor={`${informe.aceptacion.scoreMinimo}%`}
                />
                {informe.aceptacion.razones.map((r) => (
                  <p key={r} className="text-s2 text-alerta break-words">
                    · {r}
                  </p>
                ))}
                {informe.aceptacion.advertencias.map((a) => (
                  <p key={a} className="text-s2 text-alerta/80 break-words">
                    advertencia · {a}
                  </p>
                ))}
              </Seccion>
            )}
            <Seccion titulo="Resumen">
              <Dato etiqueta="score" valor={f.score.toFixed(1)} />
              <Dato etiqueta="campos ok" valor={`${f.ok} / ${f.total}`} />
              <Dato etiqueta="requiere revisión" valor={String(f.requiereRevision)} />
              {f.tiempos ? (
                <Dato
                  etiqueta="tiempos (ms)"
                  valor={`render ${f.tiempos.render_ms} · ocr ${f.tiempos.ocr_ms} · motor ${f.tiempos.motor_ms}`}
                />
              ) : null}
              <div className="pt-1">
                <p className="text-s1 font-bold uppercase tracking-wider text-tinta-3 mb-1">
                  obligatorios faltantes ({f.obligatoriosFaltantes.length})
                </p>
                <ul className="space-y-1">
                  {f.obligatoriosFaltantes.length === 0 ? (
                    <li className="text-s2 text-tinta-2">ninguno</li>
                  ) : (
                    f.obligatoriosFaltantes.map((o) => (
                      <li key={o} className="text-s2 text-alerta">
                        · {o}
                      </li>
                    ))
                  )}
                </ul>
              </div>
              {f.banderas.length > 0 ? (
                <div className="flex flex-wrap gap-1 pt-1">
                  {f.banderas.map((b) => (
                    <span key={b} className="text-s1 font-mono text-tinta-2 border border-linea/60 rounded px-1.5 py-0.5">
                      {b}
                    </span>
                  ))}
                </div>
              ) : null}
            </Seccion>

            <Seccion titulo="Identificación">
              {!informe.identificacion ? (
                <p className="text-s2 text-tinta-3">sin medición</p>
              ) : (
                <>
                  <Dato
                    etiqueta="identificado"
                    valor={
                      informe.identificacion.identificado === null
                        ? "sin medición"
                        : String(informe.identificacion.identificado)
                    }
                  />
                  <Dato
                    etiqueta="anclas"
                    valor={`${informe.identificacion.hits ?? "sin medición"} / mínimo ${informe.identificacion.minimo ?? "sin medición"} · ruta ${informe.identificacion.ruta}`}
                  />
                  <Dato
                    etiqueta="ratio anclas"
                    valor={
                      informe.identificacion.ratioAnclas === null
                        ? "sin medición"
                        : informe.identificacion.ratioAnclas.toFixed(3)
                    }
                  />
                  <div>
                    <p className="text-s1 font-bold uppercase tracking-wider text-tinta-3 mt-1">
                      encontradas ({informe.identificacion.encontradas.length})
                    </p>
                    <p className="text-s2 text-white break-words">
                      {informe.identificacion.encontradas.join("; ") || "ninguna"}
                    </p>
                  </div>
                  <div>
                    <p className="text-s1 font-bold uppercase tracking-wider text-tinta-3 mt-1">
                      faltantes ({informe.identificacion.faltantes.length})
                    </p>
                    <p className="text-s2 text-alerta break-words">
                      {informe.identificacion.faltantes.join("; ") || "ninguna"}
                    </p>
                  </div>
                </>
              )}
            </Seccion>

            <Seccion titulo="Captura y geometría">
              <Dato
                etiqueta="dimensiones"
                valor={
                  informe.captura.dimensiones
                    ? `${informe.captura.dimensiones[0]}×${informe.captura.dimensiones[1]} px`
                    : "sin medición"
                }
              />
              <Dato
                etiqueta="métricas (crudas)"
                valor={
                  informe.captura.metricas
                    ? [
                        `contraste ${informe.captura.metricas.contrast === null ? "sin medición" : Math.round(informe.captura.metricas.contrast)}`,
                        `nitidez ${informe.captura.metricas.sharpness === null ? "sin medición" : Math.round(informe.captura.metricas.sharpness)}`,
                        `brillo ${informe.captura.metricas.brightness === null ? "sin medición" : Math.round(informe.captura.metricas.brightness)}`,
                      ].join(" · ")
                    : "sin medición"
                }
              />
              {informe.captura.geometria.map((g) => (
                <p key={g} className="text-s2 text-tinta-2 font-mono break-words">
                  · {g}
                </p>
              ))}
              <Dato
                etiqueta="recorte"
                valor={
                  informe.captura.recorte
                    ? `${informe.captura.recorte.recortada ? "sí" : "no"}${informe.captura.recorte.lados.length ? ` (${informe.captura.recorte.lados.join(", ")})` : ""}`
                    : "sin medición"
                }
              />
              {informe.captura.estructura ? (
                <Dato
                  etiqueta="estructura"
                  valor={`ok ${informe.captura.estructura.ok} · faltantes ${informe.captura.estructura.obligatoriasFaltantes.length}`}
                />
              ) : null}
            </Seccion>

            <Seccion titulo="OCR">
              <Dato etiqueta="líneas" valor={informe.ocr.lineas ?? "sin medición"} />
              <Dato
                etiqueta="confianza"
                valor={informe.ocr.conf === null ? "sin medición" : informe.ocr.conf.toFixed(2)}
              />
              <Dato etiqueta="ms" valor={informe.ocr.ms ?? "sin medición"} />
              <Dato etiqueta="caracteres" valor={informe.ocr.chars} />
              <p className="text-s1 font-mono text-tinta-3">
                líneas y confianza son del motor (binarizada); caracteres, del texto de página.
                Son dos pasadas: los conteos no tienen por qué coincidir.
              </p>
              <p className="text-s1 font-mono text-tinta-3">
                muestra: {informe.ocr.muestra.length} líneas (fuente: {informe.ocr.muestraFuente}; no es el papel entero)
              </p>
              <p className="text-s1 font-mono text-tinta-3">
                los espacios reproducen el hueco medido entre palabras: dos rótulos
                separados en el papel no se leen pegados
              </p>
              <pre className="whitespace-pre-wrap break-words rounded-lg bg-ink-1 p-3 text-s1 font-mono text-tinta-2">
                {informe.ocr.muestra.join("\n") || "(sin texto)"}
              </pre>
            </Seccion>

            <Seccion
              titulo="Texto OCR completo"
              extra={
                <button
                  type="button"
                  onClick={() => void copiarOcr()}
                  className="min-h-[44px] shrink-0 rounded-lg border border-marca/40 px-3 text-s2 font-bold text-marca tap-action hover:bg-ink-3"
                >
                  {copiaOcr === "ok" ? "COPIADO" : "COPIAR"}
                </button>
              }
            >
              <p className="text-s1 font-mono text-tinta-3">
                texto de la pasada de página con el aire medido entre palabras ({informe.ocr.chars}{" "}
                caracteres, en memoria; no se guarda)
              </p>
              <pre className="max-h-96 overflow-auto thin-scroll whitespace-pre-wrap break-words rounded-lg bg-ink-1 p-3 text-s1 font-mono text-tinta-2 select-text">
                {informe.ocr.textoCompleto || "(sin texto)"}
              </pre>
            </Seccion>

            <Seccion titulo="Mapa de cajas">
              <MapaCajas cajas={cajas} dimensiones={informe.captura.dimensiones} />
            </Seccion>

            <Seccion titulo={`Campos (${informe.campos.length})`} abierta={false}>
              <div className="space-y-2">
                {informe.campos.map((c, i) => (
                  <CartaCampo key={c.id} campo={c} indice={i + 1} />
                ))}
              </div>
            </Seccion>

            {/* Abierta cuando hay recortes: el dueño pidió VER las firmas en el
                diagnóstico (plan 2026-12-07 §5), no solo su recuento. */}
            <Seccion
              titulo="Recortes (incl. firmas)"
              extra={<Chip>{informe.recortes.length}</Chip>}
              abierta={informe.recortes.length > 0}
            >
              {informe.recortes.length === 0 ? (
                <p className="text-s2 text-tinta-3">(ninguno en el acta)</p>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {informe.recortes.map((rec) => (
                    <figure key={rec.id} className="rounded-lg border border-linea/70 bg-ink-1/60 p-2 space-y-1">
                      <img
                        src={rec.crop}
                        alt={`Recorte de ${rec.etiqueta}`}
                        loading="lazy"
                        decoding="async"
                        className="max-h-32 w-auto max-w-full rounded border border-linea/60 bg-white"
                      />
                      <figcaption className="text-s1 font-mono text-tinta-2">
                        {rec.etiqueta} · {rec.dims ? `${rec.dims[0]}×${rec.dims[1]} px` : "dims sin medición"}
                        {rec.bytes !== null ? ` · ~${Math.max(1, Math.round(rec.bytes / 1024))} KB` : ""}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </Seccion>

            <Seccion titulo="Causas de los fallos">
              {informe.causas.length === 0 ? (
                <p className="text-s2 text-tinta-3">(ningún campo falló)</p>
              ) : (
                <ul className="space-y-2">
                  {informe.causas.map((c) => (
                    <li key={c.id} className="rounded-lg border border-linea/60 bg-ink-1/50 p-2">
                      <p className="text-s2 font-bold text-white">
                        {c.etiqueta} <span className="font-mono text-s1 text-tinta-3">({c.estado})</span>
                      </p>
                      <p className="text-s1 font-mono text-tinta-3 break-words">
                        {c.motivos.length ? c.motivos.join("|") : "(sin bandera de no-lectura)"}
                      </p>
                      <p className="text-s2 text-alerta">
                        <span className="font-bold uppercase tracking-wider text-s1">[traducción] </span>
                        {c.causa}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>

            <Seccion
              titulo="Verificaciones automáticas"
              extra={<Chip tono={informe.verificaciones.some((v) => v.nivel === "error") ? "text-rechazo" : "text-tinta-2"}>{informe.verificaciones.length}</Chip>}
            >
              {informe.verificaciones.length === 0 ? (
                <p className="text-s2 text-tinta-3">sin incoherencias detectadas</p>
              ) : (
                <ul className="space-y-1">
                  {informe.verificaciones.map((v, i) => (
                    <li key={`${v.codigo}-${i}`} className="text-s2">
                      <span className={v.nivel === "error" ? "text-rechazo" : "text-alerta"}>
                        [{v.nivel}] {v.codigo}
                      </span>{" "}
                      <span className="text-tinta-2">{v.detalle}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>

            {informe.faltantes.length > 0 ? (
              <Seccion titulo="Sin medición (procedencia ausente)" abierta={false}>
                <ul className="space-y-0.5">
                  {informe.faltantes.map((x) => (
                    <li key={x} className="text-s1 font-mono text-tinta-3">
                      · {x}
                    </li>
                  ))}
                </ul>
              </Seccion>
            ) : null}

            <Seccion titulo="Texto para el agente">
              <div className="flex items-center justify-between gap-2">
                <p className="text-s1 text-tinta-3">
                  Copia y pega este bloque tal cual. Incluye solo la muestra del OCR.
                </p>
                <button
                  type="button"
                  onClick={() => void copiar()}
                  className="min-h-[44px] shrink-0 rounded-lg border border-marca/40 px-3 text-s2 font-bold text-marca tap-action hover:bg-ink-3"
                >
                  {copia === "ok" ? "COPIADO" : "COPIAR"}
                </button>
              </div>
              {copia === "fallo" ? (
                <p className="text-s1 text-rechazo">
                  No se pudo copiar: selecciona el texto de abajo y cópialo a mano.
                </p>
              ) : null}
              <pre className="max-h-72 overflow-auto thin-scroll whitespace-pre-wrap break-words rounded-lg bg-ink-1 p-3 text-s1 font-mono text-tinta-2 select-text">
                {informe.textoAgente}
              </pre>
            </Seccion>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
