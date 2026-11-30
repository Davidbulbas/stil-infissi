"""Offline, read-only inventory of GitHub Actions and container image references."""
import json
import re
import tempfile
from pathlib import Path

ACTION = re.compile(r'^\s*(?:-\s*)?uses:\s*[\'"]?([^\s\'"#]+)', re.IGNORECASE)
IMAGE = re.compile(r'(?<![\w./-])((?:[A-Za-z0-9._-]+/)+[A-Za-z0-9._-]+(?:@sha256:[a-f0-9]{64}|:[A-Za-z0-9._-]+)?)')
DOCKER = re.compile(r'\bdocker\s+(?:run|pull)\s', re.IGNORECASE)
SHA = re.compile(r'[a-f0-9]{40}\Z')
DIGEST = re.compile(r'@sha256:[a-f0-9]{64}\Z')


def image_record(file, line, image):
    if DIGEST.search(image):
        finding, severity = 'pinned_digest', 'none'
    elif image.split(':')[-1] in ('stable', 'latest') or ':' not in image:
        finding, severity = 'floating_image_tag', 'high'
    else:
        finding, severity = 'mutable_image_version_tag', 'medium'
    return {'file': file, 'line': line, 'kind': 'container_image', 'reference': image,
            'finding': finding, 'severity': severity}


def inspect(root):
    directory = Path(root) / '.github' / 'workflows'
    if not directory.is_dir() or directory.is_symlink():
        raise ValueError('workflow directory missing or symlinked')
    files = sorted(p for p in directory.iterdir()
                   if p.suffix in ('.yml', '.yaml') and p.is_file() and not p.is_symlink())
    if not files:
        raise ValueError('no workflow files')
    records = []
    for file in files:
        raw = file.read_bytes()
        if len(raw) > 512000:
            raise ValueError('workflow exceeds inventory limit')
        try:
            content = raw.decode('utf8')
        except UnicodeDecodeError as exc:
            raise ValueError('workflow not UTF-8') from exc
        for number, line in enumerate(content.splitlines(), 1):
            match = ACTION.match(line)
            if match:
                ref = match.group(1)
                if ref.startswith('./'):
                    continue
                if ref.startswith('docker://'):
                    records.append(image_record(file.name, number, ref[9:]))
                elif '@' in ref:
                    pinned = SHA.fullmatch(ref.rsplit('@', 1)[1]) is not None
                    records.append({'file': file.name, 'line': number, 'kind': 'github_action',
                                    'reference': ref, 'finding': 'pinned_sha' if pinned else 'mutable_action_ref',
                                    'severity': 'none' if pinned else 'high'})
                else:
                    records.append({'file': file.name, 'line': number, 'kind': 'github_action',
                                    'reference': ref, 'finding': 'missing_action_ref', 'severity': 'high'})
            if DOCKER.search(line):
                segment = line.split('docker ', 1)[-1]
                for match in IMAGE.finditer(segment):
                    image = match.group(1)
                    if not image.endswith('.json'):
                        records.append(image_record(file.name, number, image))
    return {
        'scope': 'Workflow references only; no full SBOM, vulnerability scan or security certification',
        'project': 'stil-infissi', 'filesChecked': [p.name for p in files],
        'dependencyRecords': records,
        'summary': {
            'pinned': sum(x['severity'] == 'none' for x in records),
            'manualReview': sum(x['severity'] != 'none' for x in records),
            'highRiskSignals': sum(x['severity'] == 'high' for x in records)
        },
        'passed': True, 'needsHumanReview': True,
        'securityCompliant': None, 'productionReleaseAuthorized': False
    }


def tests():
    with tempfile.TemporaryDirectory() as d:
        root = Path(d) / '.github' / 'workflows'
        root.mkdir(parents=True)
        pin, digest = 'a' * 40, 'b' * 64
        (root / 'a.yml').write_text(
            'steps:\n  - uses: actions/checkout@' + pin +
            '\n  - uses: example/tool@v2\n  - uses: ./local'
            '\n  - run: docker pull ghcr.io/example/tool:stable'
            '\n  - run: docker run --rm ollama/ollama:0.6.8'
            '\n  - run: docker pull ghcr.io/example/tool@sha256:' + digest + '\n'
        )
        report = inspect(d)
        rows = report['dependencyRecords']
        assert [x['finding'] for x in rows] == [
            'pinned_sha', 'mutable_action_ref', 'floating_image_tag',
            'mutable_image_version_tag', 'pinned_digest'
        ], rows
        assert report['summary'] == {'pinned': 2, 'manualReview': 3, 'highRiskSignals': 2}
        assert report['securityCompliant'] is None and report['productionReleaseAuthorized'] is False
        assert report['filesChecked'] == ['a.yml']
        assert inspect(d) == report
        (root / 'a.yml').write_text('  - uses: vendor/unknown\n')
        assert inspect(d)['dependencyRecords'][0]['finding'] == 'missing_action_ref'
        (root / 'a.yml').unlink()
        try:
            inspect(d)
        except ValueError:
            pass
        else:
            raise AssertionError('empty workflows accepted')
        target = Path(d) / 'outside'
        target.write_text('uses: example/tool@v1')
        (root / 'link.yml').symlink_to(target)
        try:
            inspect(d)
        except ValueError:
            pass
        else:
            raise AssertionError('symlink-only workflow accepted')
    result = {'scope': 'Synthetic dependency inventory tests only', 'passed': True,
              'cases': 10, 'productionReleaseAuthorized': False}
    Path('dependency-inventory-tests.json').write_text(json.dumps(result, indent=2))
    print(json.dumps(result))


if __name__ == '__main__':
    tests()
    report = inspect('.')
    Path('dependency-inventory.json').write_text(json.dumps(report, indent=2))
    print(json.dumps({'scope': report['scope'], 'summary': report['summary'],
                      'filesChecked': len(report['filesChecked'])}))
