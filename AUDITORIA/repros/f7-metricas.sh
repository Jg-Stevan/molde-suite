#!/bin/bash
# f7-metricas.sh — Fase F7 (calidad/deuda/cobertura). Solo lectura del repo.
# Evidencia para AUDITORIA/07-CALIDAD.md. No modifica nada del repo.
cd /home/z/my-project/molde-suite || exit 1
INC="--include=*.ts --include=*.tsx --include=*.js --include=*.mjs --include=*.py"
EXC="--exclude-dir=node_modules --exclude-dir=.next --exclude-dir=AUDITORIA --exclude-dir=.git --exclude=bun.lock"

echo "===== 0. CONTEXTO ====="
git log -1 --oneline; git branch --show-current
echo "--- ls AUDITORIA ---"; ls AUDITORIA
echo "--- ls AUDITORIA/repros ---"; ls AUDITORIA/repros | head -30

echo "===== 1. HEADERS de informes F2-F5 (para localizar mapas) ====="
for f in 02-SCANNER-CORE 03-DLA-LAYOUT 04-TAMIZ 05-STUDIO; do
  echo "--- $f ---"
  grep -n "^## \|^### " AUDITORIA/$f.md | head -40
done

echo "===== 2. DEUDA MARCADA (conteo total por patrón, repo sin node_modules) ====="
for p in "TODO" "FIXME" "HACK" "XXX" "@ts-ignore" "@ts-expect-error" "as any" ": any" "eslint-disable"; do
  n=$(grep -rEo "$p" $INC $EXC . 2>/dev/null | wc -l)
  echo "PATRON [$p] = $n"
done

echo "===== 2b. Deuda por carpeta raíz (unión de patrones) ====="
grep -rlE "TODO|FIXME|HACK|XXX|@ts-ignore|@ts-expect-error|as any|: any|eslint-disable" $INC $EXC . 2>/dev/null | sed 's|^\./||; s|/.*||' | sort | uniq -c | sort -rn

echo "===== 2c. TOP 12 archivos con más marcas (unión, por línea coincidente) ====="
grep -rcE "TODO|FIXME|HACK|XXX|@ts-ignore|@ts-expect-error|as any|: any|eslint-disable" $INC $EXC . 2>/dev/null | awk -F: '$2>0' | sort -t: -k2 -rn | head -12

echo "===== 2d. Muestra de citas @ts-ignore/@ts-expect-error/as any (primeras 12) ====="
grep -rnE "@ts-ignore|@ts-expect-error|as any" $INC $EXC apps packages 2>/dev/null | head -12

echo "===== 3. CATCH VACÍOS ====="
echo "--- catch { } literal ---"
grep -rnE "catch\s*(\([^)]*\))?\s*\{\s*\}" $INC $EXC . 2>/dev/null | head -20
echo "--- catch solo con comentario ---"
grep -rnE "catch\s*(\([^)]*\))?\s*\{\s*/\*[^*]*\*/\s*\}|catch\s*(\([^)]*\))?\s*\{\s*//[^\n]*\n\s*\}" $INC $EXC . 2>/dev/null | head -10
echo "--- todos los catch en apps (muestra 25 para muestreo manual) ---"
grep -rn "catch" $INC apps 2>/dev/null | head -25

echo "===== 3b. PROMISES .then sin .catch en apps (heurística por archivo) ====="
for f in $(grep -rl "\.then(" $INC apps 2>/dev/null); do
  t=$(grep -c "\.then(" "$f"); c=$(grep -c "\.catch(" "$f")
  echo "$f then=$t catch=$c"
done

echo "===== 4. TESTS: conteo por workspace ====="
for w in packages/scanner-core packages/layout-core packages/dla-onnx apps/tamiz apps/molde-studio tests; do
  n=$(find $w -name "*.test.ts" -not -path "*/node_modules/*" 2>/dev/null | wc -l)
  echo "TESTFILES [$w] = $n"
done
echo "TOTAL test.ts repo = $(find packages apps tests -name '*.test.ts' -not -path '*/node_modules/*' 2>/dev/null | wc -l)"
echo "--- test files dla-onnx ---"; find packages/dla-onnx -name "*.test.ts" 2>/dev/null

echo "===== 5. LESSONS ====="
echo "--- archivos .md por carpeta ---"
for d in lessons/acta_e14 lessons/app_tamiz lessons/comprobante_entrega lessons/recibo_pago; do
  n=$(find $d -name "*.md" 2>/dev/null | wc -l); echo "LESSON [$d] = $n"
done
echo "--- total lessons md ---"; find lessons -name "*.md" | wc -l
echo "--- P-headers en lessons/INDEX.md ---"
grep -nE "^#{1,3} P[0-9]" lessons/INDEX.md
echo "COUNT P-headers = $(grep -cE '^#{1,3} P[0-9]' lessons/INDEX.md)"
echo "--- README L45-52 (claim P1..P14) ---"; sed -n '45,52p' README.md
echo "--- INDEX.md completo (para validar enlaces) ---"; cat lessons/INDEX.md

echo "===== 5b. Validación de enlaces de lessons/INDEX.md ====="
for p in $(grep -oE "\(([^)]+\.md)\)" lessons/INDEX.md | tr -d '()' | sort -u); do
  if [ -f "lessons/$p" ] || [ -f "$p" ]; then echo "OK  $p"; else echo "MISSING  $p"; fi
done

echo "===== 6. CAMBIOS.md ====="
wc -l docs/CAMBIOS.md
echo "--- últimas 30 líneas ---"; tail -30 docs/CAMBIOS.md

echo "===== 7. SCRIPTS RAÍZ: package.json + knip.json ====="
grep -A15 '"scripts"' package.json
echo "--- knip.json ---"; cat knip.json

echo "===== 7b. ¿Qué hace agent:map? (solo inspección, NO ejecutar) ====="
AGMAP=$(grep -o '"agent:map"[^,]*' package.json)
echo "script def: $AGMAP"
AGFILE=$(echo "$AGMAP" | grep -oE "(scripts|tools)[^\" ]+\.(ts|mjs|js)" | head -1)
echo "archivo: $AGFILE"
[ -n "$AGFILE" ] && head -40 "$AGFILE"

echo "===== 7c. Cabeza de scripts de inventario y falsos-ok ====="
head -25 scripts/inventario.ts
echo "---"
head -25 scripts/medir-falsos-ok-lab.ts

echo "===== 8. Módulos fuente vs tests en scanner-core (re-verificación F2-011) ====="
echo "--- módulos .ts en molde/ y dominio/ ---"
find packages/scanner-core/molde packages/scanner-core/dominio -name "*.ts" ! -name "*.test.ts" | wc -l
echo "--- tests en molde/ y dominio/ ---"
find packages/scanner-core/molde packages/scanner-core/dominio -name "*.test.ts" | wc -l
echo "--- módulos sin test adyacente (molde+dominio) ---"
for m in $(find packages/scanner-core/molde packages/scanner-core/dominio -name "*.ts" ! -name "*.test.ts" 2>/dev/null); do
  base=$(basename "$m" .ts); d=$(dirname "$m")
  if ! ls "$d"/${base}.test.ts >/dev/null 2>&1; then echo "SIN_TEST $m"; fi
done | wc -l
echo "FIN F7-METRICAS"
