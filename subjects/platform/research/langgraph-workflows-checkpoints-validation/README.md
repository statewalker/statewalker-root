# Scripts for `langgraph-workflows-checkpoints-validation.md`

Each script runs offline: the agent scripts use a scripted fake chat model, so no API key is needed.

```bash
python3 -m venv venv && ./venv/bin/pip install deepagents==0.7.48 langgraph==1.3.1
./venv/bin/python time_travel.py           # §2: replay, fork in place, fork into a new thread
./venv/bin/python spec_engine.py           # §1, §5: JSON spec -> StateGraph; what compile() catches
./venv/bin/python validate_spec.py         # §5: static checks compile() does not make
./venv/bin/python files_on_checkpoints.py  # §3: State vs Filesystem vs Composite backends on rewind
./venv/bin/python cas_and_crash.py         # §3, §4: content-addressed manifest; resume after a crash
```
