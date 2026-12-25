@AGENTS.md

## Workbench rules

Use Python 3.11+ on PATH from the project root. No virtual environment is required for the standard library scripts.
Create outputs/scope/closed/<task_id>.json before starting each task. Match its acceptance criteria to the task board.
Run each command with `python scripts/run_with_feedback.py --timeout 300 <command>`.
Mark a task done only when `python scripts/verify_agent.py <task_id>` exits 0.
At session end, update agent_state.json and run `python scripts/generate_handoff.py <task_id>`.
Keep secrets and generated runtime reports out of Git.
