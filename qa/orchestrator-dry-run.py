"""Offline orchestration dry run. No agents, network, credentials, or deployments."""
import importlib.util
import json
from pathlib import Path

spec=importlib.util.spec_from_file_location("task_planner",Path(__file__).with_name("task-planner.py"))
planner=importlib.util.module_from_spec(spec)
spec.loader.exec_module(planner)

def orchestrate(tasks, approvals=None):
    """Plan only; never execute a task or grant permissions."""
    if approvals is not None and approvals is not False:
        raise ValueError("dry-run cannot accept deployment approval")
    batches=planner.plan(tasks)
    allowed={"architecture","api","privacy","qa"}
    if any(task["role"] not in allowed for batch in batches for task in batch):
        raise ValueError("unsupported role")
    return {"mode":"dry_run","deploymentAuthorized":False,
            "executionPerformed":False,"batches":batches,
            "plannedCount":sum(len(batch) for batch in batches)}

def tests():
    tasks=[
        {"id":"architecture","role":"architecture","dependsOn":[]},
        {"id":"privacy","role":"privacy","dependsOn":[]},
        {"id":"api","role":"api","dependsOn":["architecture"]},
        {"id":"qa","role":"qa","dependsOn":["api","privacy"]},
    ]
    report=orchestrate(tasks)
    assert report["plannedCount"]==4
    assert [[x["id"] for x in batch] for batch in report["batches"]]==[["architecture","privacy"],["api"],["qa"]]
    assert report["deploymentAuthorized"] is False and report["executionPerformed"] is False
    assert orchestrate([])["plannedCount"]==0
    assert orchestrate(list(reversed(tasks)))["batches"]==report["batches"]
    assert orchestrate(tasks,approvals=False)["batches"]==report["batches"]
    for bad in (True,{"approved":True},"yes"):
        try: orchestrate(tasks,approvals=bad)
        except ValueError: continue
        raise AssertionError("approval accepted in dry-run")
    try: orchestrate([{"id":"deploy","role":"deployment","dependsOn":[]}])
    except ValueError: pass
    else: raise AssertionError("deployment role accepted")
    try: orchestrate([{"id":"a","role":"qa","dependsOn":["b"]},{"id":"b","role":"qa","dependsOn":["a"]}])
    except ValueError: pass
    else: raise AssertionError("cycle accepted")
    report["scope"]="Deterministic isolated orchestration plan only; no agents executed"
    report["passed"]=True
    Path("orchestrator-dry-run.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report))
if __name__=="__main__": tests()
