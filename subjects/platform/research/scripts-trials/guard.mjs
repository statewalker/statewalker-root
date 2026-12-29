// THROWAWAY (#1146): counts the turns of every loop and every function call; past the limit it throws
import { parse } from "acorn"; 
export function guard(code, { calls = true } = {}) {
  const ins = []; const seen = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(seen);
    if (/^(While|DoWhile|For|ForIn|ForOf)Statement$/.test(n.type)) body(n.body);
    if (calls && /^(FunctionDeclaration|FunctionExpression)$/.test(n.type)) { const at = after(n.body); ins.push([at, "__t();"]); }
    for (const k in n) if (k !== "type" && k !== "start" && k !== "end") seen(n[k]);
  };
  const after = (b) => { let at = b.start + 1; for (const s of b.body) { if (s.directive) at = s.end; else break; } return at; };
  const body = (b) => b.type === "BlockStatement" ? ins.push([b.start + 1, "__t();"]) : ins.push([b.start, "{__t();"], [b.end, "}"]);
  seen(parse(code, { ecmaVersion: "latest", sourceType: "module" }));
  ins.sort((a, b) => a[0] - b[0]); let out = "", at = 0; for (const [p, s] of ins) { out += code.slice(at, p) + s; at = p; }
  return `let __n=0;const __t=()=>{if(++__n>2e8)throw new Error("too many steps")};\n` + out + code.slice(at);
}
