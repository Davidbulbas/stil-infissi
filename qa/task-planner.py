"""Deterministic offline task planner; no deployment or tool execution."""
import json
from pathlib import Path

ROLES={"architecture","api","privacy","qa"}
def plan(tasks, completed=()):
    if type(tasks) is not list or type(completed) not in (list,tuple,set):
        raise ValueError("invalid inputs")
    if any(type(x) is not str for x in completed): raise ValueError("invalid completed")
    known=set(completed)
    if not all(x.isidentifier() for x in known): raise ValueError("invalid completed")
    ids=set()
    for task in tasks:
        if type(task) is not dict or set(task)!={"id","role","dependsOn"}:
            raise ValueError("invalid task")
        tid=task["id"]
        if type(tid) is not str or not tid.isidentifier() or tid in ids or tid in known:
            raise ValueError("duplicate or invalid id")
        if type(task["role"]) is not str or task["role"] not in ROLES or type(task["dependsOn"]) is not list:
            raise ValueError("invalid role/dependencies")
        if any(type(d) is not str for d in task["dependsOn"]) or len(set(task["dependsOn"]))!=len(task["dependsOn"]) or tid in task["dependsOn"]:
            raise ValueError("invalid dependencies")
        ids.add(tid)
    if any(d not in ids|known for t in tasks for d in t["dependsOn"]):
        raise ValueError("unknown dependency")
    pending={t["id"]:t for t in tasks}
    batches=[]
    while pending:
        ready=sorted((t for t in pending.values() if set(t["dependsOn"])<=known),key=lambda t:t["id"])
        if not ready: raise ValueError("dependency cycle")
        batches.append([{"id":t["id"],"role":t["role"]} for t in ready])
        known.update(t["id"] for t in ready)
        for t in ready: del pending[t["id"]]
    return batches

def tests():
    tasks=[
        {"id":"architecture_review","role":"architecture","dependsOn":[]},
        {"id":"privacy_review","role":"privacy","dependsOn":[]},
        {"id":"api_review","role":"api","dependsOn":["architecture_review"]},
        {"id":"qa_retest","role":"qa","dependsOn":["api_review","privacy_review"]},
    ]
    batches=plan(tasks)
    assert [[t["id"] for t in b] for b in batches]==[["architecture_review","privacy_review"],["api_review"],["qa_retest"]]
    invalid=[
      [dict(tasks[0]),dict(tasks[0])],
      [{"id":"x","role":"qa","dependsOn":["missing"]}],
      [{"id":"a","role":"qa","dependsOn":["b"]},{"id":"b","role":"qa","dependsOn":["a"]}],
      [{"id":"x","role":"deployment","dependsOn":[]}],
      [{"id":"x","role":"qa","dependsOn":["x"]}],
      [{"id":"../escape","role":"qa","dependsOn":[]}],
      [{"id":"x","role":["qa"],"dependsOn":[]}],
      [{"id":"x","role":"qa","dependsOn":[["invalid"]]}],
    ]
    for item in invalid:
        try: plan(item)
        except ValueError: continue
        raise AssertionError("invalid plan accepted")
    try: plan([], [["unhashable"]])
    except ValueError: pass
    else: raise AssertionError("unhashable completed id accepted")
    try: plan([],["../unsafe"])
    except ValueError: pass
    else: raise AssertionError("invalid completed id accepted")
    assert plan([{"id":"qa_retest","role":"qa","dependsOn":["architecture_review"]}],["architecture_review"])==[[{"id":"qa_retest","role":"qa"}]]
    report={"scope":"Synthetic deterministic dependency scheduling; no agent execution or deployment","passed":True,"batches":batches,"negativeCases":len(invalid),"deploymentAuthorized":False}
    Path("task-planner.json").write_text(json.dumps(report))
    print(json.dumps(report))
if __name__=="__main__": tests()
