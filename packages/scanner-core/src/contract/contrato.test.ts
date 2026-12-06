// Guardas del contrato que NO dependen de un molde de ejemplo: la versión es
// semver y las claves de primer nivel están documentadas. Los golden con moldes
// reales salieron del repo el 2026-12-05 junto con los fixtures E-14; el
// round-trip del sobre lo cubre `sobre.test.ts`.

import { describe, expect, test } from 'bun:test';
import { CLAVES_TOP_LEVEL, MOLDE_UNIVERSAL_VERSION } from './contrato';

describe('contrato del molde .json', () => {
  test('MOLDE_UNIVERSAL_VERSION es semver y las claves del contrato están documentadas', () => {
    expect(MOLDE_UNIVERSAL_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(CLAVES_TOP_LEVEL).toContain('campos');
    expect(CLAVES_TOP_LEVEL).toContain('layout');
  });
});
