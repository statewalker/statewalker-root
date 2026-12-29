#!/bin/sh
# Builds the two Workers (proj/<kind>), their CellB browser folders (site/<kind>) and the page (out/).
set -e
cd "$(dirname "$0")"
node --input-type=module -e '
import fs from "node:fs"; const d = "node_modules/typescript/lib/", o = {};
for (const f of fs.readdirSync(d)) if (/^lib\..*d\.ts$/.test(f)) o[f] = fs.readFileSync(d + f, "utf8");
fs.writeFileSync("src/libs.json", JSON.stringify(o));'
for kind in volar thin; do
  mkdir -p "proj/$kind"
  sed "s/\"name\":\"lsp\"/\"name\":\"lsp-$kind\"/" proj/wrangler.json > "proj/$kind/wrangler.json"
  cp proj/w.capnp "proj/$kind/"
  npx rolldown "src/worker-$kind.js" --format esm --platform browser --minify --external cloudflare:workers -o "proj/$kind/worker.js"
  npx cellb build "proj/$kind" --out "site/$kind"
  echo "$kind: $(gzip -9c "proj/$kind/worker.js" | wc -c) bytes compressed"
done
for f in page cellb-worker; do npx rolldown "src/$f.js" --format esm --platform browser -d out; done
cp node_modules/@sqlite.org/sqlite-wasm/dist/sqlite3.wasm out/ 2>/dev/null || cp "$(find node_modules/@sqlite.org -name sqlite3.wasm | head -1)" out/
