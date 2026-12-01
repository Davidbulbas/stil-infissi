"""Deterministic, read-only remediation recommendations from bounded CI evidence."""
import json
import re
from pathlib import Path
from copy import deepcopy

SHA = re.compile(r"[a-f0-9]{40}\Z")
LEGACY = "Experimental Browser Use"
ALLOWED = {LEGACY, "Experimental validated browser agent", "Isolated browser audit", "Experimental ecosystem fixtures"}

def propose(incidents, trends):
    for name, data in (("incidents", incidents), ("trends", trends)):
        if type(data) is not dict or type(data.get("headRevision")) is not str or not SHA.fullmatch(data["headRevision"]):
            raise ValueError("invalid "+name+" revision")
        if data.get("productionReleaseAuthorized") is not False or data.get("needsHumanReview") is not True:
            raise ValueError("unsafe "+name+" authorization")
    if incidents["headRevision"] != trends["headRevision"]:
        raise ValueError("mismatched evidence revisions")
    if type(incidents.get("blockingIncidents")) is not list or type(incidents.get("readyForHumanReview")) is not bool:
        raise ValueError("invalid incident contract")
    if type(trends.get("currentRevisionObservedForAll")) is not bool or type(trends.get("workflows")) is not dict or type(trends.get("repeatedFailureSignals")) is not list:
        raise ValueError("invalid trend contract")
    failures = trends["repeatedFailureSignals"]
    if any(type(x) is not str or x not in ALLOWED for x in failures) or len(failures) != len(set(failures)):
        raise ValueError("invalid repeated failure evidence")
    proposals = []
    for x in incidents["blockingIncidents"]:
        if type(x) is not dict or type(x.get("workflow")) is not str or type(x.get("reason")) is not str:
            raise ValueError("invalid blocking incident")
        proposals.append({"id": "blocking-ci-review", "priority": "high", "source": x["workflow"],
                          "action": "Inspect the failing same-revision CI job and test any proposed fix in sandbox.",
                          "automaticActionAuthorized": False})
    if not trends["currentRevisionObservedForAll"]:
        proposals.append({"id": "missing-history", "priority": "high",
                          "action": "Collect all current-revision workflow records before considering a review.",
                          "automaticActionAuthorized": False})
    for name in failures:
        row = trends["workflows"].get(name)
        if type(row) is not dict or type(row.get("consecutiveNonSuccesses")) is not int or row["consecutiveNonSuccesses"] < 2:
            raise ValueError("unsubstantiated repeated failure")
        if name == LEGACY:
            selected = incidents.get("selectedBrowser") == "validated-browser" and incidents["readyForHumanReview"] is True
            proposals.append({"id": "legacy-browser-reliability", "priority": "medium", "source": name,
                              "failures": row["consecutiveNonSuccesses"],
                              "action": "Inspect model action-JSON parsing in isolated logs and compare with validated-browser on identical synthetic tasks.",
                              "validatedAlternativeObserved": selected, "automaticActionAuthorized": False})
        else:
            proposals.append({"id": "repeated-ci-failure", "priority": "high", "source": name,
                              "failures": row["consecutiveNonSuccesses"],
                              "action": "Review consecutive failed CI attempts and rerun reproducible sandbox tests.",
                              "automaticActionAuthorized": False})
    if not proposals:
        proposals.append({"id": "no-new-evidence", "priority": "info",
                          "action": "Continue collecting observations; no remediation justified by current sampled evidence.",
                          "automaticActionAuthorized": False})
    return {"scope": "Read-only, deterministic CI remediation suggestions; not autonomous agent repair",
            "headRevision": incidents["headRevision"], "proposals": proposals,
            "readyForHumanReview": incidents["readyForHumanReview"] and trends["currentRevisionObservedForAll"] and not incidents["blockingIncidents"],
            "humanApprovalRequired": True, "codeChangesPerformed": False, "productionReleaseAuthorized": False}

def tests():
    sha = "a"*40
    base = {"headRevision": sha, "blockingIncidents": [], "readyForHumanReview": True,
            "selectedBrowser": "validated-browser", "productionReleaseAuthorized": False,
            "needsHumanReview": True}
    trend = {"headRevision": sha, "currentRevisionObservedForAll": True,
             "repeatedFailureSignals": [LEGACY],
             "workflows": {LEGACY: {"consecutiveNonSuccesses": 4}},
             "productionReleaseAuthorized": False, "needsHumanReview": True}
    report = propose(base, trend)
    assert report["readyForHumanReview"] and report["productionReleaseAuthorized"] is False
    assert report["proposals"][0]["id"] == "legacy-browser-reliability"
    assert report["proposals"][0]["validatedAlternativeObserved"] is True
    assert report["proposals"][0]["failures"] == 4
    assert all(p["automaticActionAuthorized"] is False for p in report["proposals"])
    b = deepcopy(base); b["blockingIncidents"] = [{"workflow":"Quality and Security Audit","reason":"failure"}]; b["readyForHumanReview"] = False
    assert not propose(b, trend)["readyForHumanReview"]
    assert propose(b, trend)["proposals"][0]["priority"] == "high"
    t = deepcopy(trend); t["currentRevisionObservedForAll"] = False
    assert any(p["id"]=="missing-history" for p in propose(base,t)["proposals"])
    t = deepcopy(trend); t["repeatedFailureSignals"] = []
    assert propose(base,t)["proposals"][0]["id"]=="no-new-evidence"
    errors=[]
    t = deepcopy(trend);t["headRevision"]="b"*40;errors.append((base,t))
    t = deepcopy(trend);t["repeatedFailureSignals"]=[LEGACY,LEGACY];errors.append((base,t))
    t = deepcopy(trend);t["repeatedFailureSignals"]=["unknown"];errors.append((base,t))
    t = deepcopy(trend);t["workflows"][LEGACY]["consecutiveNonSuccesses"]=1;errors.append((base,t))
    b = deepcopy(base);b["productionReleaseAuthorized"]=True;errors.append((b,trend))
    b = deepcopy(base);b["blockingIncidents"]=["invalid"];errors.append((b,trend))
    for b,t in errors:
        try: propose(b,t)
        except ValueError: continue
        raise AssertionError("unsafe incident report was accepted")
    output={"scope":"Synthetic CI remediation proposal tests","passed":True,
            "positiveCases":5,"negativeCases":len(errors),
            "codeChangesPerformed":False,"productionReleaseAuthorized":False}
    Path("remediation-advisor-tests.json").write_text(json.dumps(output,indent=2))
    print(json.dumps(output))

if __name__=="__main__":
    tests()
    p=Path("ci-incident-triage.json")
    t=Path("ci-health-trends.json")
    if not p.is_file() or not t.is_file():
        raise ValueError("CI evidence unavailable; no recommendations authorized")
    result=propose(json.loads(p.read_text()), json.loads(t.read_text()))
    Path("remediation-advisor.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result))
