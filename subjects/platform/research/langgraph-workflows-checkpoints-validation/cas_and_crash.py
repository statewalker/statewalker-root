import hashlib, operator, pathlib, shutil, tempfile
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import RetryPolicy

# ---- A) files outside state, versioned through a content-addressed manifest in state
BLOBS = pathlib.Path(tempfile.mkdtemp())          # immutable blob store (sha -> bytes)
def put_blob(data: bytes) -> str:
    h = hashlib.sha256(data).hexdigest(); (BLOBS / h).write_bytes(data); return h
def merge(a, b): return {**(a or {}), **b}
class S(TypedDict, total=False):
    manifest: Annotated[dict[str, str], merge]    # path -> sha; tiny, checkpointed per step
def writer(content):
    return lambda s: {"manifest": {"/report.md": put_blob(content.encode())}}
g = StateGraph(S)
g.add_node("draft", writer("draft 1")); g.add_node("final", writer("final"))
g.add_edge(START, "draft"); g.add_edge("draft", "final"); g.add_edge("final", END)
app = g.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "cas"}}
app.invoke({}, cfg)
def materialize(manifest, root):                   # rebuild a workspace from a checkpoint
    shutil.rmtree(root, ignore_errors=True)
    for p, h in manifest.items():
        f = pathlib.Path(root) / p.lstrip("/"); f.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(BLOBS / h, f)
for snap in reversed(list(app.get_state_history(cfg))):
    if snap.values.get("manifest"):
        ws = tempfile.mkdtemp(); materialize(snap.values["manifest"], ws)
        print(f"A) step {snap.metadata['step']}: /report.md = {(pathlib.Path(ws)/'report.md').read_text()!r}")

# ---- B) crash mid-superstep, then resume: finished parallel task is not re-run
calls = {"ok": 0, "flaky": 0}; fail = {"on": True}
class P(TypedDict, total=False):
    out: Annotated[list[str], operator.add]
def ok(s):    calls["ok"] += 1; return {"out": ["ok"]}
def flaky(s):
    calls["flaky"] += 1
    if fail["on"]: raise RuntimeError("boom")
    return {"out": ["flaky"]}
p = StateGraph(P); p.add_node("ok", ok); p.add_node("flaky", flaky)
p.add_edge(START, "ok"); p.add_edge(START, "flaky"); p.add_edge("ok", END); p.add_edge("flaky", END)
papp = p.compile(checkpointer=InMemorySaver()); pc = {"configurable": {"thread_id": "crash"}}
try: papp.invoke({}, pc)
except RuntimeError as e: print("B) first run raised:", e, "| pending writes saved:", [w[1] for w in papp.checkpointer.get_tuple(pc).pending_writes])
fail["on"] = False
print("B) resume ->", papp.invoke(None, pc), "| calls:", calls)
