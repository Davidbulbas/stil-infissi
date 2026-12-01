"""Read-only recent CI health trends. Observations, not production incidents."""
import json
import os
import re
import urllib.request
from pathlib import Path
from copy import deepcopy

NAMES = (
    "Experimental Browser Use",
    "Experimental validated browser agent",
    "Isolated browser audit",
    "Experimental ecosystem fixtures",
)
SHA = re.compile(r"[0-9a-f]{40}\Z")

def analyze(runs, branch, sha, limit=5):
    if type(runs) is not list or type(branch) is not str or not branch or type(sha) is not str or not SHA.fullmatch(sha):
        raise ValueError("invalid history input")
    if type(limit) is not int or not 1 <= limit <= 20:
        raise ValueError("invalid history limit")
    grouped = {name: {} for name in NAMES}
    for item in runs:
        if type(item) is not dict:
            raise ValueError("invalid GitHub history item")
        required = ("id", "name", "head_sha", "head_branch", "event", "status", "conclusion")
        if not all(k in item for k in required):
            raise ValueError("incomplete GitHub history item")
        if item["event"] != "pull_request" or item["head_branch"] != branch or item["name"] not in grouped:
            continue
        if type(item["id"]) is not int or item["id"] <= 0 or type(item["head_sha"]) is not str or not SHA.fullmatch(item["head_sha"]):
            raise ValueError("invalid run metadata")
        if item["status"] not in ("completed", "queued", "in_progress", "pending", "waiting", "requested"):
            raise ValueError("unexpected workflow status")
        if item["status"] != "completed" and item["conclusion"] is not None:
            raise ValueError("unfinished workflow has conclusion")
        if item["status"] == "completed" and item["conclusion"] not in (
            "success", "failure", "cancelled", "skipped", "timed_out", "neutral", "action_required", "startup_failure"
        ):
            raise ValueError("unknown workflow conclusion")
        previous = grouped[item["name"]].get(item["head_sha"])
        if previous is None or item["id"] > previous["id"]:
            grouped[item["name"]][item["head_sha"]] = {
                "id": item["id"], "sha": item["head_sha"],
                "status": item["status"], "conclusion": item["conclusion"]
            }
    trends = {}
    for name, revisions in grouped.items():
        rows = sorted(revisions.values(), key=lambda x: x["id"], reverse=True)
        observed = rows[:limit]
        measured = [x for x in rows if x["status"] == "completed" and x["conclusion"] not in ("cancelled", "skipped")][:limit]
        streak = 0
        for x in measured:
            if x["conclusion"] != "success":
                streak += 1
            else:
                break
        trends[name] = {
            "recentDistinctRevisions": len(observed),
            "measuredCompleted": len(measured),
            "successes": sum(x["conclusion"] == "success" for x in measured),
            "nonSuccesses": sum(x["conclusion"] != "success" for x in measured),
            "consecutiveNonSuccesses": streak,
            "currentRevision": next((
                {"runId": x["id"], "status": x["status"], "conclusion": x["conclusion"]}
                for x in rows if x["sha"] == sha
            ), None),
            "sample": [{"sha": x["sha"][:8], "status": x["status"], "conclusion": x["conclusion"]} for x in measured],
        }
    current_observed = all(trends[n]["currentRevision"] is not None for n in NAMES)
    repeated = [name for name, row in trends.items() if row["consecutiveNonSuccesses"] >= 2]
    return {
        "scope": "Recent GitHub PR workflow history sampled by branch, ignoring cancellations and skipped runs; no complete repository history",
        "headRevision": sha, "branch": branch,
        "recentWindow": limit, "currentRevisionObservedForAll": current_observed,
        "repeatedFailureSignals": repeated, "workflows": trends,
        "needsHumanReview": True, "productionReleaseAuthorized": False,
        "agentExecutionPerformed": False
    }


def tests():
    sha = "a" * 40
    sha2 = "b" * 40
    sha3 = "c" * 40
    branch = "test/quality-security-audit-2026-11"
    entries = []
    for name in NAMES:
        for i, (rev, conclusion) in enumerate(((sha, "failure" if name == NAMES[0] else "success"),
                                                (sha2, "failure" if name == NAMES[0] else "success"),
                                                (sha3, "success"))):
            entries.append({"id": 1000 + (2 - i) * 10 + NAMES.index(name), "name": name,
                            "head_sha": rev, "head_branch": branch, "event": "pull_request",
                            "status": "completed", "conclusion": conclusion})
    report = analyze(entries, branch, sha)
    assert report["currentRevisionObservedForAll"]
    assert report["repeatedFailureSignals"] == [NAMES[0]]
    assert report["workflows"][NAMES[0]]["consecutiveNonSuccesses"] == 2
    assert report["workflows"][NAMES[1]]["successes"] == 3
    assert report["productionReleaseAuthorized"] is False
    m = deepcopy(entries)
    m.append({"id": 2000, "name": NAMES[0], "head_sha": "d"*40, "head_branch": branch,
              "event": "pull_request", "status": "completed", "conclusion": "cancelled"})
    assert analyze(m, branch, sha)["workflows"][NAMES[0]]["consecutiveNonSuccesses"] == 2
    m = deepcopy(entries)
    m.append({"id": 2000, "name": NAMES[0], "head_sha": "d"*40, "head_branch": "other",
              "event": "pull_request", "status": "completed", "conclusion": "success"})
    assert analyze(m, branch, sha)["workflows"][NAMES[0]]["consecutiveNonSuccesses"] == 2
    m = deepcopy(entries)
    m.append({"id": 2000, "name": NAMES[0], "head_sha": sha2, "head_branch": branch,
              "event": "pull_request", "status": "completed", "conclusion": "success"})
    assert analyze(m, branch, sha)["workflows"][NAMES[0]]["consecutiveNonSuccesses"] == 0
    m = [x for x in entries if x["head_sha"] != sha]
    assert not analyze(m, branch, sha)["currentRevisionObservedForAll"]
    for bad in (None, "rows", [{"name": NAMES[0]}]):
        try: analyze(bad, branch, sha)
        except ValueError: pass
        else: raise AssertionError("invalid run history accepted")
    result = {"scope": "Synthetic, offline CI history trend tests", "passed": True,
              "checks": 10, "productionReleaseAuthorized": False}
    Path("ci-health-trends-tests.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result))


def main():
    tests()
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    token = os.environ.get("GH_TOKEN", "")
    sha = os.environ.get("HEAD_SHA", "")
    branch = os.environ.get("HEAD_BRANCH", "")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo) or not token or not branch or not SHA.fullmatch(sha):
        raise ValueError("missing or invalid read-only GitHub CI metadata")
    url = "https://api.github.com/repos/" + repo + "/actions/runs?per_page=100&event=pull_request"
    req = urllib.request.Request(url, headers={
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    })
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.load(resp)
    if type(data) is not dict or type(data.get("workflow_runs")) is not list:
        raise ValueError("GitHub API did not return workflow runs")
    report = analyze(data["workflow_runs"], branch, sha)
    report["sampledRunsFromAPI"] = len(data["workflow_runs"])
    report["repositoryRunHistoryTruncated"] = data.get("total_count", 0) > len(data["workflow_runs"])
    Path("ci-health-trends.json").write_text(json.dumps(report, indent=2))
    print(json.dumps({"headRevision": sha, "scope": report["scope"],
                      "currentRevisionObservedForAll": report["currentRevisionObservedForAll"],
                      "repeatedFailureSignals": report["repeatedFailureSignals"]}))
    assert report["currentRevisionObservedForAll"], "Recent API sample lacks current revision; fail closed"


if __name__ == "__main__":
    main()
