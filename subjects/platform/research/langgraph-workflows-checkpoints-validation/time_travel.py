from typing import Any
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.memory import InMemorySaver
from deepagents import create_deep_agent

class Scripted(GenericFakeChatModel):
    """Fake model: replies are chosen from the last human message + step count."""
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        from langchain_core.outputs import ChatResult, ChatGeneration
        human = [m for m in messages if isinstance(m, HumanMessage)][-1].content
        n_ai = sum(isinstance(m, AIMessage) for m in messages)
        lang = "python" if "python" in human else "rust"
        if n_ai == 0:
            msg = AIMessage("", tool_calls=[{"name": "write_file", "id": "c1",
                  "args": {"file_path": "/plan.md", "content": f"plan in {lang}\n"}}])
        elif n_ai == 1:
            msg = AIMessage("", tool_calls=[{"name": "write_file", "id": "c2",
                  "args": {"file_path": "/code.txt", "content": f"code in {lang}\n"}}])
        else:
            msg = AIMessage(f"done ({lang})")
        return ChatResult(generations=[ChatGeneration(message=msg)])

cp = InMemorySaver()
agent = create_deep_agent(model=Scripted(messages=iter([])), checkpointer=cp)
cfg = {"configurable": {"thread_id": "t1"}}
agent.invoke({"messages": [HumanMessage("build it in python")]}, cfg)

def show(snap):
    files = sorted((snap.values.get("files") or {}).keys())
    last = snap.values["messages"][-1] if snap.values.get("messages") else None
    print(f"  step={snap.metadata.get('step'):>2} id={snap.config['configurable']['checkpoint_id'][-8:]}"
          f" next={snap.next} files={files} last={type(last).__name__ if last else None}")

print("== history of t1 (newest first)")
hist = list(agent.get_state_history(cfg))
for s in hist: show(s)

# pick the checkpoint right after /plan.md was written, before the model's 2nd turn
target = next(s for s in reversed(hist) if "/plan.md" in (s.values.get("files") or {}) and s.next == ("model",))
print("\n== target checkpoint:"); show(target)

print("\n== 1) REPLAY from target (same thread): re-executes nodes after it")
out = agent.invoke(None, target.config)
print("  result:", out["messages"][-1].content, sorted(out["files"]))

print("\n== 2) FORK: edit state at an earlier point, then resume")
first = next(s for s in reversed(hist) if s.metadata.get("source") == "input")
start = next(s for s in reversed(hist) if s.parent_config and s.parent_config["configurable"]["checkpoint_id"] == first.config["configurable"]["checkpoint_id"])
show(start)
fork_cfg = agent.update_state(start.config, {"messages": [HumanMessage("actually, rust", id=start.values["messages"][0].id)]})
print("  fork checkpoint:", fork_cfg["configurable"]["checkpoint_id"][-8:])
out = agent.invoke(None, fork_cfg)
print("  result:", out["messages"][-1].content, {k: v["content"] for k, v in out["files"].items()} if isinstance(next(iter(out["files"].values())), dict) else out["files"])

print("\n== thread t1 now holds all branches; latest:")
show(agent.get_state(cfg))
print("  total checkpoints:", len(list(agent.get_state_history(cfg))))

print("\n== 3) FORK INTO A NEW THREAD t2 from the target checkpoint")
snap = agent.get_state(target.config)
cfg2 = {"configurable": {"thread_id": "t2"}}
agent.update_state(cfg2, snap.values, as_node="tools")   # pretend 'tools' just ran -> next is 'model'
print("  t2 next:", agent.get_state(cfg2).next)
out = agent.invoke(None, cfg2)
print("  t2 result:", out["messages"][-1].content, "| t2 checkpoints:", len(list(agent.get_state_history(cfg2))))
