// F2 repro 3 — contradicción regla 2: dictaminarCampo deja 'ok' en campos
// OPCIONALES con conf null / < 0.5 (que llevan bandera conf_baja /
// sin_confianza_ocr, ambas en BANDERAS_NO_LECTURA), y el score del motor
// (estado==='ok') las cuenta.
// Ejecutar: bun AUDITORIA/repros/f2-repro-dictamen-conf-null.ts
import { dictaminarCampo } from '../../packages/scanner-core/molde/universal-engine';
import { nuncaOk, lecturaVerificada } from '../../packages/scanner-core/molde/veredicto-campo';

console.log('--- dictaminarCampo (motor) ---');
console.log(
  'obligatorio=false, conf=null, banderas=[] →',
  JSON.stringify(dictaminarCampo(false, false, null, [])),
);
console.log(
  'obligatorio=false, conf=0.3, banderas=[] →',
  JSON.stringify(dictaminarCampo(false, false, 0.3, [])),
);
console.log(
  'obligatorio=true,  conf=null, banderas=[] →',
  JSON.stringify(dictaminarCampo(false, true, null, [])),
);

console.log('\n--- regla 2 (veredicto-campo) sobre el resultado que el motor dejó ok ---');
const campoMotorOk = { estado: 'ok', conf: null, banderas: ['conf_baja', 'sin_confianza_ocr'] };
console.log('nuncaOk({estado:"ok", conf:null, banderas:[conf_baja,sin_confianza_ocr]}) =', nuncaOk(campoMotorOk));
console.log('lecturaVerificada(mismo campo) =', lecturaVerificada(campoMotorOk));
console.log(
  '→ el mismo campo es "ok" para el score del motor (ok.length = estado==="ok") pero "falso ok" para la regla 2 del paquete',
);
