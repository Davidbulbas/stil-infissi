"""Isolated benchmark: compare sequential and bounded parallel review, no production access."""
import concurrent.futures, json, time, urllib.request

CASES=[("security","pending","pending"),("performance",0.82,0.82),("accessibility",3,3),("visual","baseline_missing","baseline_missing")]
def review(case):
    role, observed, expected=case
    start=time.monotonic()
    payload={"model":"qwen2.5:1.5b","stream":False,"format":{"type":"object","properties":{"observed":{"type":"string"}},"required":["observed"],"additionalProperties":False},"prompt":"Return exactly this JSON object, preserving the string type: "+json.dumps({"observed":str(observed)}),"options":{"temperature":0,"num_predict":60}}
    req=urllib.request.Request("http://127.0.0.1:11434/api/generate",data=json.dumps(payload).encode(),headers={"Content-Type":"application/json"})
    answer=None
    try:
        with urllib.request.urlopen(req,timeout=90) as r: answer=json.loads(json.load(r)["response"])
        passed=answer=={"observed":str(expected)}
    except Exception:
        passed=False
    return {"role":role,"passed":passed,"answer":answer,"seconds":round(time.monotonic()-start,3)}
def run(workers):
    start=time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        results=list(pool.map(review,CASES))
    return {"workers":workers,"seconds":round(time.monotonic()-start,3),"results":results}
if __name__=="__main__":
    review(CASES[0]) # warm-up excluded from timing
    pairs=[(run(1),run(2)),(run(2),run(1))]
    sequential,parallel=pairs[0]
    report={"scope":"Synthetic exact-value benchmark only; not semantic quality","sequential":sequential,"parallel":parallel,"repeatedRuns":[r for pair in pairs for r in pair],"eligibleForFurtherTesting":all(x["passed"] for pair in pairs for r in pair for x in r["results"]) and parallel["seconds"]+pairs[1][0]["seconds"]<sequential["seconds"]+pairs[1][1]["seconds"]}
    print(json.dumps(report,indent=2))
    with open("parallel-benchmark.json","w") as f: json.dump(report,f,indent=2)
