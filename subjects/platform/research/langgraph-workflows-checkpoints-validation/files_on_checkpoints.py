import tempfile, pathlib
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatResult, ChatGeneration
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore
from deepagents import create_deep_agent
from deepagents.backends import StateBackend, FilesystemBackend, CompositeBackend, StoreBackend

class Scripted(GenericFakeChatModel):
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        k = sum(isinstance(m, AIMessage) for m in messages)
        steps = [
          [{"name": "write_file", "id": "w1", "args": {"file_path": "/a.txt", "content": "v1"}},
           {"name": "write_file", "id": "w2", "args": {"file_path": "/memories/m.txt", "content": "v1"}}],
          [{"name": "edit_file", "id": "e1", "args": {"file_path": "/a.txt", "old_string": "v1", "new_string": "v2"}},
           {"name": "edit_file", "id": "e2", "args": {"file_path": "/memories/m.txt", "old_string": "v1", "new_string": "v2"}}],
        ]
        msg = AIMessage("", tool_calls=steps[k]) if k < len(steps) else AIMessage("done")
        return ChatResult(generations=[ChatGeneration(message=msg)])

def run(label, backend, root=None, store=None):
    agent = create_deep_agent(model=Scripted(messages=iter([])), backend=backend,
                              checkpointer=InMemorySaver(), store=store)
    cfg = {"configurable": {"thread_id": label}}
    agent.invoke({"messages": [{"role": "user", "content": "go"}]}, cfg)
    hist = list(agent.get_state_history(cfg))
    # checkpoint right after the first tool round (2 ToolMessages, before 2nd model call)
    tgt = next(s for s in reversed(hist) if s.next == ("model",) and
               sum(m.type == "tool" for m in s.values["messages"]) == 2)
    state_files = {k: v["content"] for k, v in (tgt.values.get("files") or {}).items()}
    disk = {str(p.relative_to(root)): p.read_text() for p in pathlib.Path(root).rglob("*") if p.is_file()} if root else {}
    mem = {i.key: i.value.get("content") for i in store.search(("fs",))} if store else {}
    print(f"[{label}] rewound to step {tgt.metadata['step']}: state.files={state_files} disk={disk} store={mem}")
    # resume from the rewound point: what does the agent now see?
    out = agent.invoke(None, tgt.config)
    print("   replay tool results:", [m.content[:70] for m in out["messages"] if m.type == "tool"][-2:])

run("state", StateBackend())
d = tempfile.mkdtemp(); run("disk", FilesystemBackend(root_dir=d, virtual_mode=True), root=d)
st = InMemoryStore()
run("composite", CompositeBackend(default=StateBackend(), routes={"/memories/": StoreBackend(namespace=lambda rt: ("fs",))}), store=st)
