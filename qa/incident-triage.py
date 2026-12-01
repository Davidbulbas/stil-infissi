"""Offline incident triage for CI results. No production access or deployments."""
import json
import re
from copy import deepcopy
from pathlib import Path

REQUIRED = (
    "Quality and Security Audit",
    "Isolated ZAP baseline",
    "Isolated browser audit",
    "Experimental ecosystem fixtures",
    "Experimental local AI reviewer",
    "Experimental local vision reviewer",
    "Experimental validated browser agent",
)
VALIDATED = "Experimental validated browser agent"
LEGACY = "Experimental Browser Use"
STATUSES = {"queued", "pending", "in_progress", "completed", "waiting", "requested"}
CONCLUSIONS = {None, "success", "failure", "cancelled", "skipped", "timed_out", "neutral", "action_required", "startup_failure"}


def triage(snapshot, provider):
    if type(snapshot) is not dict or type(snapshot.get("headRevision")) is not str or not re.fullmatch("[a-f0-9]{40}", snapshot["headRevision"]):
        raise ValueError("invalid snapshot revision")
    if type(snapshot.get("runs")) is not list or type(snapshot.get("complete")) is not bool or type(snapshot.get("truncated")) is not bool or snapshot.get("approvalRequired") is not True:
        raise ValueError("invalid snapshot contract")
    if type(provider) is not dict:
        raise ValueError("invalid provider report")
    latest = {}
    seen = set()
    for item in snapshot["runs"]:
        if type(item) is not dict or not {"id", "name", "status", "conclusion"} <= set(item):
            raise ValueError("invalid workflow entry")
        if type(item["id"]) is not int or item["id"] <= 0 or item["id"] in seen:
            raise ValueError("invalid or duplicate workflow id")
        seen.add(item["id"])
        if type(item["name"]) is not str or item["status"] not in STATUSES or item["conclusion"] not in CONCLUSIONS:
            raise ValueError("invalid workflow state")
        if item["status"] != "completed" and item["conclusion"] is not None:
            raise ValueError("unfinished workflow has conclusion")
        old = latest.get(item["name"])
        if old is None or item["id"] > old["id"]:
            latest[item["name"]] = item

    blocking = []
    experimental = []
    for name in REQUIRED:
        item = latest.get(name)
        if item is None:
            blocking.append({"workflow": name, "reason": "missing"})
        elif item["status"] != "completed":
            blocking.append({"workflow": name, "reason": "not_completed", "runId": item["id"]})
        elif item["conclusion"] != "success":
            blocking.append({"workflow": name, "reason": item["conclusion"] or "unknown", "runId": item["id"]})
    if not snapshot["complete"]:
        blocking.append({"workflow": "collector", "reason": "incomplete"})
    if snapshot["truncated"]:
        blocking.append({"workflow": "collector", "reason": "truncated"})

    validated = latest.get(VALIDATED)
    valid_metadata = provider.get("validatedBrowser")
    selected = (
        provider.get("headRevision") == snapshot["headRevision"]
        and provider.get("selectionReady") is True
        and provider.get("selectedProvider") == "validated-browser"
        and provider.get("humanApprovalRequired") is True
        and provider.get("productionReleaseAuthorized") is False
        and type(valid_metadata) is dict
        and validated is not None
        and valid_metadata.get("runId") == validated["id"]
        and valid_metadata.get("status") == validated["status"]
        and valid_metadata.get("conclusion") == validated["conclusion"]
        and validated["status"] == "completed"
        and validated["conclusion"] == "success"
    )
    if not selected:
        blocking.append({"workflow": "provider-policy", "reason": "validated_provider_not_confirmed"})

    legacy = latest.get(LEGACY)
    legacy_meta = provider.get("legacyBrowserUse")
    if legacy is not None:
        if type(legacy_meta) is not dict or legacy_meta.get("runId") != legacy["id"] or legacy_meta.get("status") != legacy["status"] or legacy_meta.get("conclusion") != legacy["conclusion"]:
            blocking.append({"workflow": "provider-policy", "reason": "legacy_status_mismatch"})
        elif legacy["status"] == "completed" and legacy["conclusion"] in {"failure", "timed_out", "startup_failure", "action_required"}:
            experimental.append({"workflow": LEGACY, "reason": legacy["conclusion"] or "unknown", "runId": legacy["id"]})
    elif legacy_meta is not None:
        blocking.append({"workflow": "provider-policy", "reason": "legacy_run_missing"})

    ready = not blocking
    return {
        "scope": "Same-revision CI triage only; experimental incidents are not production incidents",
        "headRevision": snapshot["headRevision"], "requiredWorkflows": len(REQUIRED),
        "requiredChecksPassed": all(
            name in latest and latest[name]["status"] == "completed" and latest[name]["conclusion"] == "success"
            for name in REQUIRED
        ),
        "blockingIncidents": blocking, "experimentalObservations": experimental,
        "legacyExperimentSkipped": bool(legacy is not None and legacy["status"] == "completed" and legacy["conclusion"] == "skipped"),
        "readyForHumanReview": ready, "selectedBrowser": "validated-browser" if selected else None,
        "needsHumanReview": True, "productionReleaseAuthorized": False,
        "agentExecutionPerformed": False
    }


def tests():
    sha = "a" * 40
    entries = [{"id": i+1, "name": name, "status": "completed", "conclusion": "success"} for i, name in enumerate(REQUIRED)]
    entries.append({"id": 20, "name": LEGACY, "status": "completed", "conclusion": "failure"})
    snapshot = {"headRevision": sha, "complete": True, "truncated": False,
                "approvalRequired": True, "runs": entries}
    valid = next(row for row in entries if row["name"] == VALIDATED)
    provider = {"headRevision": sha, "selectionReady": True, "selectedProvider": "validated-browser",
                "humanApprovalRequired": True, "productionReleaseAuthorized": False,
                "validatedBrowser": {"runId": valid["id"], "status": "completed", "conclusion": "success"},
                "legacyBrowserUse": {"runId": 20, "status": "completed", "conclusion": "failure"}}
    baseline = triage(snapshot, provider)
    assert baseline["readyForHumanReview"] and baseline["requiredChecksPassed"]
    assert baseline["experimentalObservations"] == [{"workflow": LEGACY, "reason": "failure", "runId": 20}]
    assert baseline["productionReleaseAuthorized"] is False and not baseline["blockingIncidents"]
    skipped_snapshot = deepcopy(snapshot)
    skipped_snapshot["runs"][-1]["conclusion"] = "skipped"
    skipped_policy = deepcopy(provider)
    skipped_policy["legacyBrowserUse"]["conclusion"] = "skipped"
    skipped_result = triage(skipped_snapshot, skipped_policy)
    assert skipped_result["readyForHumanReview"] and skipped_result["legacyExperimentSkipped"] is True
    assert skipped_result["experimentalObservations"] == []
    cancelled_snapshot = deepcopy(snapshot)
    cancelled_snapshot["runs"][-1]["conclusion"] = "cancelled"
    cancelled_policy = deepcopy(provider)
    cancelled_policy["legacyBrowserUse"]["conclusion"] = "cancelled"
    cancelled_result = triage(cancelled_snapshot, cancelled_policy)
    assert cancelled_result["readyForHumanReview"] and cancelled_result["experimentalObservations"] == []
    mutants = []
    x = deepcopy(snapshot); x["runs"][0]["conclusion"] = "failure"; mutants.append((x, provider))
    x = deepcopy(snapshot); x["runs"][0].update(status="in_progress", conclusion=None); mutants.append((x, provider))
    x = deepcopy(snapshot); x["runs"].pop(0); mutants.append((x, provider))
    x = deepcopy(snapshot); x["complete"] = False; mutants.append((x, provider))
    x = deepcopy(snapshot); x["truncated"] = True; mutants.append((x, provider))
    x = deepcopy(snapshot); x["runs"].append({"id": 30, "name": VALIDATED, "status": "completed", "conclusion": "failure"}); mutants.append((x, provider))
    p = deepcopy(provider); p["selectedProvider"] = None; mutants.append((snapshot, p))
    p = deepcopy(provider); p["headRevision"] = "b" * 40; mutants.append((snapshot, p))
    p = deepcopy(provider); p["legacyBrowserUse"]["runId"] = 999; mutants.append((snapshot, p))
    for s, p in mutants:
        assert not triage(s, p)["readyForHumanReview"]
    malformed = []
    x = deepcopy(snapshot); x["headRevision"] = "invalid"; malformed.append(x)
    x = deepcopy(snapshot); x["approvalRequired"] = False; malformed.append(x)
    x = deepcopy(snapshot); x["runs"][0]["id"] = 20; malformed.append(x)
    x = deepcopy(snapshot); x["runs"][0].update(status="queued", conclusion="success"); malformed.append(x)
    for s in malformed:
        try:
            triage(s, provider)
        except ValueError:
            continue
        raise AssertionError("malformed monitoring snapshot accepted")
    result = {"scope": "Synthetic incident triage tests", "passed": True,
              "positiveCases": 1, "blockingCases": len(mutants),
              "invalidCases": len(malformed), "deploymentAuthorized": False}
    Path("incident-triage-tests.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result))


if __name__ == "__main__":
    tests()
    status = Path("workflow-status.json")
    backend = Path("browser-backend-decision.json")
    if not status.is_file() or not backend.is_file():
        raise ValueError("required monitoring reports missing; fail closed")
    report = triage(json.loads(status.read_text()), json.loads(backend.read_text()))
    Path("ci-incident-triage.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report))
