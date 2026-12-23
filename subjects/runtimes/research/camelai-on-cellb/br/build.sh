set -e; cd /home/user/lab; . env.sh; rm -rf web; mkdir -p web/app
node prepare.mjs /home/user/qaml-ai/camelai/build appb http://127.0.0.1:9200/__cellb/projects/camelrun/v2
TAB=1 node make-project.mjs appb /home/user/qaml-ai/camelai/.selfhost/workerd/camelai.capnp cbb && node_modules/.bin/cellb build cbb --out web/app/camelai
node make-camelrun.mjs crb http://127.0.0.1:9200/__cellb/projects/camelrun/v2 && node_modules/.bin/cellb build crb --out web/app/camelrun
for f in host shard; do node_modules/.bin/esbuild br/$f.ts --bundle --format=esm --outfile=web/$f.js --log-level=warning --loader:.wasm=file; done
node_modules/.bin/esbuild br/sw.ts --bundle --format=esm --outfile=web/sw.js --log-level=warning
cp node_modules/@sqlite.org/sqlite-wasm/dist/sqlite3.wasm web/ 2>/dev/null || cp $(find node_modules/@sqlite.org -name sqlite3.wasm | head -1) web/
echo '<!doctype html><title>camelAI in a tab</title><pre id=s></pre><script type=module src=/__cellb/host.js></script>' > web/index.html
node -e 'process.getBuiltinModule("fs").writeFileSync("web/admin.json",JSON.stringify({admin:JSON.parse(process.getBuiltinModule("fs").readFileSync("env.json")).camelrun.ADMIN_SECRET}))'
