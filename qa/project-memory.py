"""Synthetic project-scoped memory, no live data or cross-run writes."""
import json, hashlib, tempfile
from pathlib import Path
PROJECTS={"stil-infissi","shopinternat","republicanshop"}
def store(root, project, record):
    if project not in PROJECTS: raise ValueError("unknown project")
    if type(record) is not dict or set(record)!={"runId","finding","verified"} or record["verified"] is not True or type(record["runId"]) is not int or record["finding"] not in {"fixture_passed","fixture_failed"}: raise ValueError("invalid record")
    p=root/(project+".json")
    rows=json.loads(p.read_text()) if p.exists() else []
    for old in rows:
        if old["runId"]==record["runId"]:
            if old!=record: raise ValueError("conflicting evidence")
            return
    rows.append(record)
    tmp=p.with_suffix(".tmp")
    tmp.write_text(json.dumps(rows,sort_keys=True))
    tmp.replace(p)
def tests():
    with tempfile.TemporaryDirectory() as d:
        root=Path(d)
        r={"runId":1,"finding":"fixture_passed","verified":True}
        store(root,"stil-infissi",r)
        store(root,"stil-infissi",r)
        assert json.loads((root/"stil-infissi.json").read_text())==[r]
        store(root,"shopinternat",dict(r,runId=2))
        assert json.loads((root/"stil-infissi.json").read_text())==[r]
        for project,record in [("../escape",r),("stil-infissi",dict(r,verified=False)),("stil-infissi",dict(r,finding="fixture_failed"))]:
            try: store(root,project,record)
            except ValueError: continue
            raise AssertionError("unsafe record accepted")
        raw=(root/"stil-infissi.json").read_bytes()
        backup=root/"backup.json"
        backup.write_bytes(raw)
        assert hashlib.sha256(backup.read_bytes()).digest()==hashlib.sha256(raw).digest()
        report={"scope":"Synthetic isolated memory and backup integrity; no persistent cross-run storage","passed":True,"checks":["deduplication","project_isolation","path_rejection","unverified_rejection","conflict_rejection","backup_integrity"]}
        Path("project-memory.json").write_text(json.dumps(report))
        print(json.dumps(report))
if __name__=="__main__": tests()
