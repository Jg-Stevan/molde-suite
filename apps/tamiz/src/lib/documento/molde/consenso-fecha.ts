export type LecturaFecha = { texto: string; conf: number; minimo: number };
const meses = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');

export function consensoFecha(lecturas: LecturaFecha[]) {
  let clave = '';
  const votos: LecturaFecha[] = [];
  for (const lectura of lecturas) {
    const texto = lectura.texto.toLowerCase().trim().replace(/\s+/g, ' ');
    const m = /^(\d{1,2}) (?:de )?([a-z]+) (?:de )?(\d{2}|\d{4})$/.exec(texto);
    if (!m) continue;
    const mes = meses.indexOf(m[2]);
    if (mes < 0) continue;
    if (clave && clave !== texto) return null;
    clave = texto;
    const anio = Number(m[3]) + (m[3].length === 2 ? 2000 : 0);
    if (!anio || +m[1] < 1 || +m[1] > new Date(Date.UTC(anio, mes+1, 0)).getUTCDate()) return null;
    if (lectura.conf >= 0.93 && lectura.minimo >= 0.5) votos.push(lectura);
  }
  if (votos.length < 2 || !votos.some(v => v.minimo >= 0.75 && v.conf >= 0.96)) return null;
  return { texto: clave, conf: Math.min(...votos.map(v => v.conf)) };
}
