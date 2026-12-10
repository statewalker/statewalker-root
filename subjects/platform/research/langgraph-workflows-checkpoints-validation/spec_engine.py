"""A generic engine: a JSON workflow spec interpreted into a LangGraph StateGraph."""
import json, operator
from typing import Annotated, Any, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command
from langgraph.checkpoint.memory import InMemorySaver

class S(TypedDict, total=False):
    n: int
    log: Annotated[list[str], operator.add]

# registry of node implementations the spec may reference (the "activities")
REG = {
    "inc":   lambda s: {"n": s.get("n", 0) + 1, "log": ["inc"]},
    "dbl":   lambda s: {"n": s["n"] * 2, "log": ["dbl"]},
    "noop":  lambda s: {"log": ["noop"]},
    "jump":  lambda s: Command(goto="nowhere", update={"log": ["jump"]}),
}
# guard expressions, evaluated over state (a real engine would use a safe evaluator)
def guard(expr): return lambda s: eval(expr, {}, dict(s))

def build(spec):
    g = StateGraph(S)
    for name, nd in spec["nodes"].items():
        g.add_node(name, REG[nd["impl"]])
    for e in spec["edges"]:
        src = START if e["from"] == "START" else e["from"]
        if "when" in e:   # conditional: {"from":..., "when": [[expr, target], ...], "else": target}
            cases = e["when"]; other = e["else"]
            fn = lambda s, cases=cases, other=other: next((t for x, t in cases if guard(x)(s)), other)
            targets = {t: (END if t == "END" else t) for _, t in cases} | {other: END if other == "END" else other}
            g.add_conditional_edges(src, fn, targets)
        else:
            g.add_edge(src, END if e["to"] == "END" else e["to"])
    return g

good = {"nodes": {"inc": {"impl": "inc"}, "dbl": {"impl": "dbl"}},
        "edges": [{"from": "START", "to": "inc"},
                  {"from": "inc", "when": [["n < 5", "inc"]], "else": "dbl"},
                  {"from": "dbl", "to": "END"}]}
g = build(good).compile(checkpointer=InMemorySaver())
print("good run:", g.invoke({"n": 0}, {"configurable": {"thread_id": "a"}}))
print("exported graph (to_json keys):", list(g.get_graph().to_json().keys()))
print(g.get_graph().draw_mermaid())

def try_spec(label, spec):
    try:
        c = build(spec).compile()
        print(f"[{label}] compiled OK", end="; ")
        try: print("run ->", c.invoke({"n": 0}, {"recursion_limit": 10}))
        except Exception as ex: print("run FAILED:", type(ex).__name__, str(ex).splitlines()[0][:110])
    except Exception as ex: print(f"[{label}] compile FAILED:", type(ex).__name__, str(ex)[:110])

try_spec("unknown target", {"nodes": {"inc": {"impl": "inc"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "ghost"}]})
try_spec("no entry", {"nodes": {"inc": {"impl": "inc"}}, "edges": [{"from": "inc", "to": "END"}]})
try_spec("unreachable node", {"nodes": {"inc": {"impl": "inc"}, "orphan": {"impl": "noop"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "END"}, {"from": "orphan", "to": "END"}]})
try_spec("dead end (no out-edge)", {"nodes": {"inc": {"impl": "inc"}, "dbl": {"impl": "dbl"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "dbl"}]})
try_spec("cycle w/o exit", {"nodes": {"inc": {"impl": "inc"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "to": "inc"}]})
try_spec("Command goto undeclared", {"nodes": {"jump": {"impl": "jump"}}, "edges": [{"from": "START", "to": "jump"}]})
try_spec("guard reads missing key", {"nodes": {"inc": {"impl": "inc"}}, "edges": [{"from": "START", "to": "inc"}, {"from": "inc", "when": [["missing > 1", "END"]], "else": "END"}]})
