"""Read-only browser provider policy based on same-revision CI results."""
import json
import re
from pathlib import Path
from copy import deepcopy

VALIDATED = "Experimental validated browser agent"
LEGACY = "Experimental Browser Use"
STATUSES = {"queued", "pending", "in_progress", "completed", "waiting", "requested"}
CONCLUSIONS = {None, "success", "failure", "cancelled", "skipped", "timed_out", "neutral", "action_required", "startup_failure"}

def decide(snapshot):
    if type(snapshot) is not dict or type(snapshot.get("headRevision")) is not str or not re.fullmatch(r"[a-f0-9]{40}", snapshot["headRevision"]):
        raise ValueError("invalid revision")
    if type(snapshot.get("runs")) is not list or type(snapshot.get("complete")) is not bool or type(snapshot.get("truncated")) is not bool:
        raise ValueError("invalid workflow snapshot")
    latest = {}
    seen_ids = set()
    for row in snapshot["runs"]:
        if type(row) is not dict or not {"id", "name", "status", "conclusion"} <= set(row):
            raise ValueError("invalid CI row")
        if type(row["id"]) is not int or row["id"] <= 0 or row["id"] in seen_ids:
            raise ValueError("invalid or duplicate run id")
        seen_ids.add(row["id"])
        if type(row["name"]) is not str or row["status"] not in STATUSES or row["conclusion"] not in CONCLUSIONS:
            raise ValueError("invalid CI state")
        if row["status"] != "completed" and row["conclusion"] is not None:
            raise ValueError("unfinished run has a conclusion")
        if row["name"] in (VALIDATED, LEGACY) and (row["name"] not in latest or row["id"] > latest[row["name"]]["id"]):
            latest[row["name"]] = row
    valid, legacy = latest.get(VALIDATED), latest.get(LEGACY)
    ready = snapshot["complete"] and not snapshot["truncated"] and valid is not None and valid["status"] == "completed" and valid["conclusion"] == "success"
    legacy_failed = legacy is not None and legacy["status"] == "completed" and legacy["conclusion"] in {"failure", "timed_out", "startup_failure", "action_required"}
    return {
        "scope": "Read-only CI provider policy; no browser, agent or production execution",
        "headRevision": snapshot["headRevision"],
        "selectedProvider": "validated-browser" if ready else None,
        "selectionReady": bool(ready),
        "validatedBrowser": {k: valid[v] for k,v in (("runId","id"),("status","status"),("conclusion","conclusion"))} if valid else None,
        "legacyBrowserUse": {k: legacy[v] for k,v in (("runId","id"),("status","status"),("conclusion","conclusion"))} if legacy else None,
        "legacyFailureObserved": bool(legacy_failed),
        "legacyExperimentSkipped": bool(legacy is not None and legacy["status"] == "completed" and legacy["conclusion"] == "skipped"),
        "incidents": [{"component":LEGACY,"reason":legacy["conclusion"]}] if legacy_failed else [],
        "humanApprovalRequired": True, "productionReleaseAuthorized": False,
        "agentExecutionPerformed": False
    }

def tests():
    base = {"headRevision":"a"*40,"complete":True,"truncated":False,
            "runs":[{"id":11,"name":VALIDATED,"status":"completed","conclusion":"success"},
                    {"id":12,"name":LEGACY,"status":"completed","conclusion":"failure"}]}
    good = decide(base)
    assert good["selectionReady"] and good["selectedProvider"] == "validated-browser"
    assert good["legacyFailureObserved"] and good["incidents"]
    skipped = deepcopy(base)
    skipped["runs"][1]["conclusion"] = "skipped"
    skip_report = decide(skipped)
    assert skip_report["selectionReady"] and skip_report["legacyExperimentSkipped"] is True
    assert skip_report["legacyFailureObserved"] is False and skip_report["incidents"] == []
    cancelled = deepcopy(base)
    cancelled["runs"][1]["conclusion"] = "cancelled"
    cancel_report = decide(cancelled)
    assert cancel_report["selectionReady"] and cancel_report["legacyFailureObserved"] is False
    assert good["productionReleaseAuthorized"] is False
    negative = []
    m = deepcopy(base); m["runs"][0]["conclusion"]="failure";negative.append(m)
    m = deepcopy(base); m["runs"][0].update(status="in_progress",conclusion=None);negative.append(m)
    m = deepcopy(base); m["complete"]=False;negative.append(m)
    m = deepcopy(base); m["truncated"]=True;negative.append(m)
    m = deepcopy(base); m["runs"]=m["runs"][1:];negative.append(m)
    m = deepcopy(base); m["runs"].append({"id":13,"name":VALIDATED,"status":"completed","conclusion":"failure"});negative.append(m)
    for m in negative:
        assert not decide(m)["selectionReady"]
    m = deepcopy(base);m["runs"].append({"id":13,"name":VALIDATED,"status":"completed","conclusion":"success"})
    assert decide(m)["selectionReady"]
    invalid = []
    m=deepcopy(base);m["runs"][0]["id"]=12;invalid.append(m)
    m=deepcopy(base);m["headRevision"]="invalid";invalid.append(m)
    m=deepcopy(base);m["runs"]="not a list";invalid.append(m)
    m=deepcopy(base);m["runs"][0]["status"]="in_progress";invalid.append(m)
    for m in invalid:
        try: decide(m)
        except ValueError: continue
        raise AssertionError("invalid CI data accepted")
    report={"scope":"Synthetic browser provider decision tests","passed":True,
            "positiveCases":2,"negativeCases":10,"productionReleaseAuthorized":False}
    Path("browser-backend-policy-tests.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report))

if __name__=="__main__":
    tests()
    file=Path("workflow-status.json")
    if not file.is_file(): raise ValueError("missing same-revision workflow status")
    result=decide(json.loads(file.read_text()))
    Path("browser-backend-decision.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result))
