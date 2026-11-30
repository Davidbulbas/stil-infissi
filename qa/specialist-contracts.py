"""Offline synthetic specialist evidence contracts, not autonomous agents."""
import json
from pathlib import Path

def architecture(e):
    return {"finding":"boundary_violation" if e["frontendDirectDatabaseAdmin"] else "no_fixture_violation"}
def api(e):
    return {"finding":"missing_auth" if e["protected"] and not e["authRequired"] else "no_fixture_violation"}
def privacy(e):
    return {"finding":"sensitive_logging" if set(e["loggedFields"]) & {"password","access_token"} else "no_fixture_violation"}
def tests():
    cases=[
      ("architecture",architecture,{"frontendDirectDatabaseAdmin":True},"boundary_violation"),
      ("architecture",architecture,{"frontendDirectDatabaseAdmin":False},"no_fixture_violation"),
      ("api",api,{"protected":True,"authRequired":False},"missing_auth"),
      ("api",api,{"protected":True,"authRequired":True},"no_fixture_violation"),
      ("privacy",privacy,{"loggedFields":["password"]},"sensitive_logging"),
      ("privacy",privacy,{"loggedFields":["request_id"]},"no_fixture_violation"),
    ]
    results=[{"role":role,"expected":expected,"passed":fn(e)=={"finding":expected}} for role,fn,e,expected in cases]
    report={"scope":"Deterministic synthetic specialist contracts only; no live API or personal data","results":results,"passed":all(r["passed"] for r in results)}
    Path("specialist-contracts.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report))
    assert report["passed"]
if __name__=="__main__": tests()
