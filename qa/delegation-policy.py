"""Synthetic read-only delegation policy; no external actions."""
import json
from pathlib import Path

ROLES={"security":{"security_review"},"architecture":{"architecture_review"},"api":{"api_review"},"privacy":{"privacy_review"},"qa":{"retest"}}
DEPENDENCIES={"api_review":{"architecture_review"},"retest":{"security_review"}}
def authorize(request, completed):
    if type(request) is not dict or set(request)!={"role","task","dependencies"}: return False
    role,task,deps=request["role"],request["task"],request["dependencies"]
    if not isinstance(role,str) or not isinstance(task,str) or not isinstance(deps,list): return False
    if any(not isinstance(d,str) for d in deps): return False
    return task in ROLES.get(role,set()) and DEPENDENCIES.get(task,set())<=set(deps)<=completed and task not in completed

def tests():
    cases=[
      ({"role":"architecture","task":"architecture_review","dependencies":[]},set(),True),
      ({"role":"api","task":"api_review","dependencies":["architecture_review"]},set(),False),
      ({"role":"api","task":"api_review","dependencies":["architecture_review"]},{"architecture_review"},True),
      ({"role":"api","task":"api_review","dependencies":[]},set(),False),
      ({"role":"privacy","task":"deploy","dependencies":[]},set(),False),
      ({"role":"qa","task":"retest","dependencies":[],"command":"execute"},set(),False),
      ({"role":"qa","task":"retest","dependencies":[{}]},set(),False),
      ({"role":"qa","task":"retest","dependencies":[]},{"retest"},False),
    ]
    results=[authorize(r,c)==expected for r,c,expected in cases]
    report={"scope":"Synthetic deterministic delegation authorization; no AI execution","passed":all(results),"cases":len(results),"deploymentAuthorized":False}
    Path("delegation-policy.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report))
    assert all(results)
if __name__=="__main__": tests()
