"""Offline compliance inventory: flags missing evidence, not legal conclusions."""
import json
from pathlib import Path

REQUIRED=("privacy_notice","contact_details","data_retention","user_rights_process","cookie_inventory","terms_review")

def review(project):
    if type(project) is not dict or set(project)!={"project","evidence"}:
        raise ValueError("invalid project")
    if type(project["project"]) is not str or not project["project"].strip():
        raise ValueError("invalid project name")
    evidence=project["evidence"]
    if type(evidence) is not dict or set(evidence)!=set(REQUIRED):
        raise ValueError("invalid evidence inventory")
    if any(type(v) is not bool for v in evidence.values()):
        raise ValueError("evidence must be boolean")
    missing=sorted(k for k,v in evidence.items() if not v)
    return {"project":project["project"],"missingEvidence":missing,
            "needsHumanLegalReview":True,"legallyCompliant":None,
            "scope":"Evidence checklist only; no legal certification"}

def tests():
    clean={"project":"synthetic","evidence":{k:True for k in REQUIRED}}
    assert review(clean)["missingEvidence"]==[]
    assert review(clean)["legallyCompliant"] is None
    sample={"project":"synthetic_missing","evidence":{k:(k!="privacy_notice") for k in REQUIRED}}
    assert review(sample)["missingEvidence"]==["privacy_notice"]
    for bad in (
        {"project":"x","evidence":{}},
        {"project":"x","evidence":{**clean["evidence"],"cookie_inventory":"yes"}},
        {"project":"","evidence":clean["evidence"]},
    ):
        try: review(bad)
        except ValueError: pass
        else: raise AssertionError("invalid inventory accepted")
    result={"scope":"Synthetic compliance evidence inventory only; no real projects or legal certification","passed":True,"syntheticCases":5,"projects":[review(clean),review(sample)]}
    Path("compliance-inventory.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result))
if __name__=="__main__": tests()
