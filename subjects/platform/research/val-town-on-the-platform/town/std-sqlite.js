import { host } from "./host-shim.js";
const st = (s, args) => typeof s === "string" ? { sql: s, args: args ?? [] } : { sql: s.sql, args: s.args ?? [] };
export const sqlite = { execute: (s, a) => host().api.sql([st(s, a)]).then((r) => r[0]), batch: (l) => host().api.sql(l.map((s) => st(s))) };
export default sqlite;
