"""Generate a safe, human-readable CI summary for the GitHub Actions run page."""
import json
import os
import re
from pathlib import Path

SHA = re.compile(r"[0-9a-f]{40}\Z")
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\Z")
NAMES = (
    "Quality and Security Audit",
    "Isolated ZAP baseline",
    "Isolated browser audit",
    "Experimental ecosystem fixtures",
    "Experimental local AI reviewer",
    "Experimental local vision reviewer",
    "Experimental validated browser agent",
    "Experimental Browser Use",
)
ALLOWED_STATES = {"queued", "pending", "in_progress", "completed", "waiting", "requested"}
ALLOWED_RESULTS = {None, "success", "failure", "cancelled", "skipped", "timed_out",
                   "neutral", "action_required", "startup_failure"}

def build(status, report, history, repo):
    if type(repo) is not str or not REPO.fullmatch(repo):
        raise ValueError("invalid repository")
    for label, item in (("status", status), ("readiness", report), ("history", history)):
        if type(item) is not dict or type(item.get("headRevision")) is not str or not SHA.fullmatch(item["headRevision"]):
            raise ValueError("invalid " + label + " revision")
    sha = status["headRevision"]
    if sha != report["headRevision"] or sha != history["headRevision"]:
        raise ValueError("mixed-revision reports")
    if type(status.get("runs")) is not list or status.get("approvalRequired") is not True:
        raise ValueError("invalid status contract")
    if report.get("deploymentAuthorized") is not False or report.get("humanApprovalRequired") is not True:
        raise ValueError("unsafe readiness")
    if history.get("productionReleaseAuthorized") is not False:
        raise ValueError("unsafe trend report")
    if type(report.get("readyForReview")) is not bool:
        raise ValueError("invalid review readiness")
    if type(history.get("repeatedFailureSignals")) is not list:
        raise ValueError("invalid trend signals")
    latest = {}
    for x in status["runs"]:
        if type(x) is not dict or not {"id", "name", "status", "conclusion"} <= set(x):
            raise ValueError("invalid run entry")
        if type(x["id"]) is not int or x["id"] <= 0 or type(x["name"]) is not str:
            raise ValueError("invalid run identifier")
        if x["status"] not in ALLOWED_STATES or x["conclusion"] not in ALLOWED_RESULTS:
            raise ValueError("invalid run outcome")
        if x["status"] != "completed" and x["conclusion"] is not None:
            raise ValueError("unfinished run has conclusion")
        if x["name"] in NAMES and (x["name"] not in latest or x["id"] > latest[x["name"]]["id"]):
            latest[x["name"]] = x
    labels = {"success": "✅ Reușit", "failure": "❌ Eșuat", "cancelled": "↪️ Anulat",
              "skipped": "⏭️ Omis intenționat", "timed_out": "❌ Timp depășit",
              "neutral": "⚪ Neutru", "action_required": "⚠️ Acțiune necesară",
              "startup_failure": "❌ Eroare la pornire"}
    table = []
    rows = []
    for name in NAMES:
        x = latest.get(name)
        result = ("missing" if x is None else x["conclusion"] if x["status"] == "completed" else x["status"])
        state = "⚠️ Lipsă" if result == "missing" else labels.get(result, "⏳ În curs")
        url = "https://github.com/" + repo + "/actions/runs/" + str(x["id"]) if x is not None else None
        rows.append({"workflow": name, "result": result, "url": url})
        link = "[" + name + "](" + url + ")" if url else name
        table.append("| " + link + " | " + state + " |")
    trend_names = history["repeatedFailureSignals"]
    if any(type(n) is not str or n not in NAMES for n in trend_names):
        raise ValueError("unexpected workflow name in trends")
    candidate = report["readyForReview"] and all(
        latest.get(n, {}).get("status") == "completed" and latest[n]["conclusion"] == "success"
        for n in NAMES if n != "Experimental Browser Use"
    )
    md = [
        "# Situația testelor — aceeași versiune",
        "",
        "**Commit analizat:** " + sha[:10] + "  ",
        "**Pregătit pentru verificare umană:** " + ("Da" if candidate else "Nu") + "  ",
        "**Publicare în producție autorizată:** Nu",
        "",
        "| Test | Rezultat |",
        "|---|---|",
        *table,
        "",
        "**Atenție:** rezultatele roșii din rulări anterioare pot rămâne vizibile în istoric; tabelul indică numai rezultatele ultimelor rulări pentru commitul analizat.",
        "",
        "**Tendințe experimentale observate:** " + (", ".join(trend_names) if trend_names else "Niciuna în eșantionul consultat"),
        "",
        "Acesta este un rezumat al verificărilor CI în mediu de test, nu o certificare de securitate, legalitate sau disponibilitate a producției. Orice publicare necesită aprobare umană separată.",
    ]
    data = {"headRevision": sha, "readyForHumanReview": bool(candidate),
            "productionReleaseAuthorized": False, "humanApprovalRequired": True,
            "rows": rows, "repeatedFailureSignals": trend_names,
            "scope": "Same-revision CI summary, no site changes"}
    return "\n".join(md) + "\n", data

def tests():
    sha = "a"*40
    runs = [{"id":i+1, "name":n, "status":"completed",
             "conclusion":"success" if n != "Experimental Browser Use" else "skipped"}
            for i,n in enumerate(NAMES)]
    status = {"headRevision":sha,"approvalRequired":True,"runs":runs}
    readiness = {"headRevision":sha,"readyForReview":True,
                 "deploymentAuthorized":False,"humanApprovalRequired":True}
    trends = {"headRevision":sha,"productionReleaseAuthorized":False,
              "repeatedFailureSignals":["Experimental Browser Use"]}
    md,info = build(status,readiness,trends,"example/project")
    assert info["readyForHumanReview"] is True
    assert info["productionReleaseAuthorized"] is False
    assert "Omis intenționat" in md and "Publicare în producție autorizată:** Nu" in md
    assert md.count("https://github.com/example/project/actions/runs/") == len(NAMES)
    from copy import deepcopy
    fail = deepcopy(status);fail["runs"][0]["conclusion"]="failure"
    assert build(fail,readiness,trends,"example/project")[1]["readyForHumanReview"] is False
    no = deepcopy(status);no["runs"][0]["status"]="in_progress";no["runs"][0]["conclusion"]=None
    assert build(no,readiness,trends,"example/project")[1]["readyForHumanReview"] is False
    for bad_status,bad_report,bad_history in [
        ({**status,"headRevision":"b"*40},readiness,trends),
        (status,{**readiness,"deploymentAuthorized":True},trends),
        (status,readiness,{**trends,"repeatedFailureSignals":["[bad](https://evil.invalid)"]}),
    ]:
        try: build(bad_status,bad_report,bad_history,"example/project")
        except ValueError: pass
        else: raise AssertionError("unsafe summary input accepted")
    try: build(status,readiness,trends,"invalid repo name")
    except ValueError: pass
    else: raise AssertionError("invalid repository accepted")
    result = {"scope":"Synthetic human-readable CI summary tests","passed":True,
              "cases":10,"productionReleaseAuthorized":False}
    Path("ci-review-summary-tests.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result))

if __name__ == "__main__":
    tests()
    report = [json.loads(Path(f).read_text()) for f in (
        "workflow-status.json","incident-readiness.json","ci-health-trends.json")]
    content, data = build(*report, os.environ.get("GITHUB_REPOSITORY",""))
    Path("ci-review-summary.md").write_text(content)
    Path("ci-review-summary.json").write_text(json.dumps(data,indent=2))
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary,"a",encoding="utf8") as f:
            f.write(content)
    print(json.dumps({"headRevision":data["headRevision"],"readyForHumanReview":data["readyForHumanReview"],
                      "productionReleaseAuthorized":False}))
