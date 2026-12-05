import { describe, expect, test } from 'bun:test';

import { sha256HexDeBuffer, verificarBytesModelo } from './integridad';

// Primer test del paquete dla-onnx (F3-006 arranca aquí): la verificación de
// integridad de modelos (F3-001). El caso positivo exige el modelo real
// (4.9 MB / 129.7 MB) y se valida en el banco; aquí el negativo — cualquier
// buffer que no sea exactamente el modelo del dossier se rechaza.

describe('sha256HexDeBuffer', () => {
  test('vector conocido: sha256("abc")', async () => {
    const buf = new TextEncoder().encode('abc').buffer as ArrayBuffer;
    expect(await sha256HexDeBuffer(buf)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  test('buffer vacío → sha256 del vacío', async () => {
    expect(await sha256HexDeBuffer(new ArrayBuffer(0))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('verificarBytesModelo (F3-001)', () => {
  test('bytes que NO son el modelo S real → lanza con mensaje del contrato', async () => {
    const impostor = new TextEncoder().encode('no-es-el-modelo').buffer as ArrayBuffer;
    expect(verificarBytesModelo('s', impostor)).rejects.toThrow('no cumple el contrato');
  });

  test('bytes que NO son el modelo plus-L real → lanza (verifica ambos ids)', async () => {
    const impostor = new ArrayBuffer(129_736_329 / 1024); // tamaño también incorrecto
    expect(verificarBytesModelo('plusL', impostor)).rejects.toThrow('no cumple el contrato');
  });
});
