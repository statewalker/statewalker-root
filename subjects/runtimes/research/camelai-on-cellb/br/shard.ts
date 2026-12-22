import "./shim.ts"; import sqlite3InitModule from "@sqlite.org/sqlite-wasm"; import { serveProjectShard } from "@statewalker/cellb/browser";
serveProjectShard({ sqlite3: () => (sqlite3InitModule as any)({ locateFile: (n: string) => "/__cellb/" + n, print() {}, printErr() {} }) } as any);
