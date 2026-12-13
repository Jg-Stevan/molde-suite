import { expect, test } from 'bun:test';
import { consensoFecha } from '../src/lib/documento/molde/consenso-fecha';

const voto = (texto: string, conf = 0.98, minimo = 0.83) => ({ texto, conf, minimo });
test('el lector conserva el año y exige dos lecturas de la fecha completa', () => {
  const v = voto('29 de FEBRERO de 2024');
  expect(consensoFecha([v])).toBeNull();
  expect(consensoFecha([v, voto('29 de febrero de 2024', 0.94, 0.59)])).toEqual({
    texto: '29 de febrero de 2024', conf: 0.94,
  });
});
test('fecha imposible, mes mal leído o día contradictorio bloquean el consenso', () => {
  for (const texto of ['31 abril 2025','29 febrero 25','03 julo 27','12 mayo','abriL 2026','12 mayo 25 extra']) {
    const v = voto(texto);
    expect(consensoFecha([v,v])).toBeNull();
  }
  const v = voto('10 junio 25');
  expect(consensoFecha([v,v,voto('11 junio 25',0.62)])).toBeNull();
  expect(consensoFecha([v,voto(v.texto,0.97,0.2)])).toBeNull();
  expect(consensoFecha([voto(v.texto,0.94),voto(v.texto,0.95)])).toBeNull();
});
