import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import { serveProjectShard } from "@statewalker/cellb/browser";
serveProjectShard({ isolateScript: new URL("/__cellb/isolate-worker.js", location.href), sqlite3: () => (sqlite3InitModule as any)({ locateFile: (n: string) => "/__cellb/" + n, print() {}, printErr() {} }) });
