import ast, sys
sys.path.insert(0, ".")
from spec_engine import REG, S  # noqa (runs the spec demo too; output trimmed below)

STATE_KEYS = set(S.__annotations__)
def validate(spec):
    errs, nodes = [], set(spec["nodes"])
    succ = {n: set() for n in nodes | {"START"}}
    for n, nd in spec["nodes"].items():
        if nd["impl"] not in REG: errs.append(f"{n}: unknown impl {nd['impl']}")
        for t in nd.get("goto", []):                           # declared Command destinations
            if t not in set(spec["nodes"]) | {"END"}: errs.append(f"{n}: goto unknown {t}")
            succ[n].add(t)
    for e in spec["edges"]:
        if e["from"] not in succ: errs.append(f"edge from unknown {e['from']}"); continue
        tgts = [t for _, t in e["when"]] + [e["else"]] if "when" in e else [e["to"]]
        for x, _ in e.get("when", []):
            names = {n.id for n in ast.walk(ast.parse(x, mode="eval")) if isinstance(n, ast.Name)}
            if names - STATE_KEYS: errs.append(f"guard '{x}' reads undeclared {sorted(names - STATE_KEYS)}")
        for t in tgts:
            if t not in nodes | {"END"}: errs.append(f"{e['from']} -> unknown {t}")
            succ[e["from"]].add(t)
    def reach(src, g):
        seen, st = set(), [src]
        while st:
            x = st.pop()
            if x in seen: continue
            seen.add(x); st += list(g.get(x, ()))
        return seen
    fwd = reach("START", succ)
    if len(succ["START"]) == 0: errs.append("no entry edge")
    for n in nodes - fwd: errs.append(f"{n}: unreachable from START")
    pred = {}
    for a, bs in succ.items():
        for b in bs: pred.setdefault(b, set()).add(a)
    back = reach("END", pred)
    for n in (nodes & fwd) - back: errs.append(f"{n}: cannot reach END (dead end or closed cycle)")
    for n in nodes & fwd:
        if not succ[n]: errs.append(f"{n}: no outgoing edge (run silently stops here)")
    return errs

cases = {
 "good": {"nodes": {"inc": {"impl": "inc"}, "dbl": {"impl": "dbl"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "when": [["n < 5", "inc"]], "else": "dbl"}, {"from": "dbl", "to": "END"}]},
 "unreachable": {"nodes": {"inc": {"impl": "inc"}, "orphan": {"impl": "noop"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "END"}, {"from": "orphan", "to": "END"}]},
 "dead end": {"nodes": {"inc": {"impl": "inc"}, "dbl": {"impl": "dbl"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "dbl"}]},
 "closed cycle": {"nodes": {"inc": {"impl": "inc"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "inc"}]},
 "goto undeclared": {"nodes": {"jump": {"impl": "jump", "goto": ["nowhere"]}}, "edges": [{"from": "START", "to": "jump"}]},
 "bad guard": {"nodes": {"inc": {"impl": "inc"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "when": [["missing > 1", "END"]], "else": "END"}]},
}
print("=== validator")
for k, v in cases.items(): print(f"{k:16}", validate(v) or "OK")
