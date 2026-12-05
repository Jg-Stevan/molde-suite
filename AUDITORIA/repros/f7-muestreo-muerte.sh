#!/bin/bash
# f7-muestreo-muerte.sh — F7 paso 1 alternativo (knip falló con RangeError).
# Muestreo manual: exports cuyo símbolo no aparece en NINGÚN test del repo
# ni es importado por otro archivo. Solo lectura.
cd /home/z/my-project/molde-suite || exit 1
TARGETS="packages/dla-onnx/src packages/scanner-core/src/contract packages/scanner-core/qr packages/layout-core/src"
for f in $(find $TARGETS -name "*.ts" ! -name "*.test.ts" 2>/dev/null); do
  # símbolos exportados top-level (function/const/class)
  grep -oE "^export (async )?(function|const|class) [A-Za-z_][A-Za-z0-9_]*" "$f" | awk '{print $NF}' | while read -r sym; do
    [ ${#sym} -lt 5 ] && continue
    # referencias fuera de su propio archivo (repo, sin node_modules)
    ext=$(grep -rlE "\\b$sym\\b" --include=*.ts --include=*.tsx --exclude-dir=node_modules --exclude-dir=AUDITORIA packages apps tests scripts herramientas 2>/dev/null | grep -v "^$f\$" | wc -l)
    # referencias desde tests del repo
    tst=$(grep -rlE "\\b$sym\\b" --include=*.test.ts --exclude-dir=node_modules packages apps tests 2>/dev/null | wc -l)
    if [ "$ext" -le 1 ] && [ "$tst" -eq 0 ]; then
      ln=$(grep -nE "^export (async )?(function|const|class) $sym\\b" "$f" | head -1 | cut -d: -f1)
      echo "MUERTO $f:$ln $sym ext=$ext test=$tst"
    fi
  done
done | sort -u | head -30
echo "FIN-MUESTREO"
