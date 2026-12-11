#!/usr/bin/env bash
# Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
# Testes da lógica pura da app (ficheiros *.test.ts sem React Native). Compila com o TypeScript da própria app para uma
# pasta temporária e corre com o node:test do Node. Não instala nada.
set -euo pipefail
cd "$(dirname "$0")/.."
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc --outDir "$out" --rootDir src --module node16 --moduleResolution node16 --target es2022 \
  --ignoreConfig --strict --skipLibCheck --types node src/employee/v2/rules.test.ts
node --test "$out"/employee/v2/*.test.js
