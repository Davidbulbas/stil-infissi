"""Offline project-scoped evidence gate; never authorizes production."""
import hashlib
import json
import re
import tempfile
from pathlib import Path

SOURCES = frozenset('fixture-evidence database-review repair-review constrained-repair repair-isolation parallel-benchmark delegation-policy specialist-contracts project-memory specialist-ai task-planner orchestrator-dry-run compliance-inventory dependency-inventory'.split())
PROJECTS = {'stil-infissi', 'shopinternat', 'republicanshop'}

def inspect(index, directory):
    if type(index) is not dict or set(index) != {'project', 'revision', 'approvalRequired', 'retentionDays', 'records'}:
        raise ValueError('invalid evidence index')
    project = index['project']
    if type(project) is not str or project not in PROJECTS:
        raise ValueError('unknown project')
    if type(index['revision']) is not str or re.fullmatch('[a-f0-9]{40}', index['revision']) is None:
        raise ValueError('invalid revision')
    if index['approvalRequired'] is not True or type(index['retentionDays']) is not int or not 1 <= index['retentionDays'] <= 30:
        raise ValueError('unsafe approval/retention')
    records = index['records']
    if type(records) is not list or len(records) != len(SOURCES):
        raise ValueError('incomplete evidence index')
    seen = set()
    errors = []
    failures = []
    for row in records:
        if type(row) is not dict or not {'source', 'project', 'status'} <= set(row):
            raise ValueError('invalid evidence row')
        name = row['source']
        if type(name) is not str or not name.endswith('.json') or name[:-5] not in SOURCES or name in seen:
            raise ValueError('invalid or duplicate evidence source')
        seen.add(name)
        if row['project'] != project:
            raise ValueError('mixed-project evidence')
        status = row['status']
        if status in {'missing', 'invalid_contract'}:
            errors.append({'source': name, 'reason': status})
            continue
        if status not in {'observed', 'unverified'} or set(row) != {'source', 'project', 'status', 'scope', 'sha256'}:
            raise ValueError('invalid evidence contract')
        if status == 'observed' and name != 'fixture-evidence.json':
            raise ValueError('unverified result promoted to observed')
        digest, scope = row['sha256'], row['scope']
        if type(digest) is not str or not re.fullmatch('[a-f0-9]{64}', digest) or type(scope) is not str or not scope.strip():
            raise ValueError('invalid evidence metadata')
        path = Path(directory) / name
        if path.is_symlink() or not path.is_file():
            errors.append({'source': name, 'reason': 'missing_file'})
            continue
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            errors.append({'source': name, 'reason': 'hash_mismatch'})
            continue
        try:
            doc = json.loads(raw)
        except (ValueError, UnicodeError):
            errors.append({'source': name, 'reason': 'invalid_json'})
            continue
        if type(doc) is not dict or doc.get('scope') != scope:
            errors.append({'source': name, 'reason': 'scope_mismatch'})
            continue
        if doc.get('passed') is False:
            failures.append(name)
        if name == 'dependency-inventory.json':
            if doc.get('needsHumanReview') is not True or doc.get('securityCompliant', 'missing') is not None or doc.get('productionReleaseAuthorized') is not False:
                errors.append({'source': name, 'reason': 'invalid_dependency_review_contract'})
        if name == 'compliance-inventory.json':
            projects = doc.get('projects')
            if type(projects) is not list or not projects or any(
                type(p) is not dict or p.get('needsHumanLegalReview') is not True or p.get('legallyCompliant', 'missing') is not None
                for p in projects
            ):
                errors.append({'source': name, 'reason': 'illegal_auto_certification'})
    if seen != {name + '.json' for name in SOURCES}:
        raise ValueError('missing source')
    valid = not errors and not failures
    return {'scope': 'Synthetic report integrity only; no legal or security certification',
            'project': project, 'revision': index['revision'], 'evidenceValid': valid,
            'errors': errors, 'failedReports': sorted(failures), 'reviewEligible': valid,
            'decision': 'hold_for_human_review', 'humanApprovalRequired': True,
            'productionReleaseAuthorized': False, 'agentExecutionPerformed': False}

def tests():
    import copy
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        records = []
        for source in sorted(SOURCES):
            name = source + '.json'
            doc = {'scope': 'synthetic-only', 'passed': True}
            if source == 'dependency-inventory':
                doc.update({'needsHumanReview': True, 'securityCompliant': None, 'productionReleaseAuthorized': False})
            if source == 'compliance-inventory':
                doc['projects'] = [{'needsHumanLegalReview': True, 'legallyCompliant': None}]
            data = json.dumps(doc).encode()
            (root / name).write_bytes(data)
            records.append({'source': name, 'project': 'stil-infissi', 'scope': doc['scope'],
                            'sha256': hashlib.sha256(data).hexdigest(),
                            'status': 'observed' if source == 'fixture-evidence' else 'unverified'})
        index = {'project': 'stil-infissi', 'revision': 'a' * 40, 'approvalRequired': True, 'retentionDays': 14, 'records': records}
        assert inspect(index, root)['reviewEligible']
        assert inspect(index, root)['productionReleaseAuthorized'] is False
        (root / 'specialist-ai.json').write_text('{}')
        assert inspect(index, root)['errors'][0]['reason'] == 'hash_mismatch'
        original = next(x for x in records if x['source'] == 'specialist-ai.json')
        bad = json.dumps({'scope': 'synthetic-only', 'passed': False}).encode()
        (root / 'specialist-ai.json').write_bytes(bad)
        original['sha256'] = hashlib.sha256(bad).hexdigest()
        assert inspect(index, root)['failedReports'] == ['specialist-ai.json']
        mutants = []
        for key, val in [('approvalRequired', False), ('project', 'other'), ('retentionDays', 99)]:
            m = copy.deepcopy(index); m[key] = val; mutants.append(m)
        for key, val in [('source', '../bad.json'), ('project', 'republicanshop'), ('status', 'approved')]:
            m = copy.deepcopy(index); m['records'][0][key] = val; mutants.append(m)
        m = copy.deepcopy(index); m['records'][1]['source'] = m['records'][0]['source']; mutants.append(m)
        m = copy.deepcopy(index); m['records'][1]['status'] = 'observed'; mutants.append(m)
        m = copy.deepcopy(index); m['records'].pop(); mutants.append(m)
        for m in mutants:
            try: inspect(m, root)
            except ValueError: pass
            else: raise AssertionError('unsafe index accepted')
        report = {'scope': 'Offline synthetic evidence gate tests', 'passed': True, 'negativeCases': len(mutants) + 2,
                  'productionReleaseAuthorized': False}
        Path('evidence-gate-tests.json').write_text(json.dumps(report, indent=2))
        print(json.dumps(report))

def main():
    tests()
    file = Path('shared-evidence-index.json')
    if not file.is_file():
        raise ValueError('shared evidence index missing')
    result = inspect(json.loads(file.read_text()), Path.cwd())
    Path('evidence-gate.json').write_text(json.dumps(result, indent=2))
    print(json.dumps(result))
    assert result['evidenceValid'], 'Evidence invalid or failed; no deployment authorized'

if __name__ == '__main__':
    main()
