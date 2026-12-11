#!/usr/bin/env python3
"""Export immutable bindings to a consumer repository; never depend on siblings."""

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('destination', type=Path)
args = parser.parse_args()
if subprocess.check_output(['git', 'status', '--porcelain'], cwd=root, text=True).strip():
    raise SystemExit('Commit the Protocol repository before exporting bindings')
revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
for language in ['rust', 'typescript']:
    source = root / 'bindings' / language
    target = args.destination / f'armillaryProtocol{language.capitalize()}'
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        # Only replace this explicitly named generated artifact, not the consumer vendor tree.
        shutil.rmtree(target)
    # Refresh mtimes so Cargo cannot reuse code built before this artifact was exported.
    shutil.copytree(source, target, dirs_exist_ok=True, copy_function=shutil.copy)
    files = {
        str(p.relative_to(source)): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in sorted(source.rglob('*'))
        if p.is_file()
    }
    (target / 'provenance.json').write_text(
        json.dumps(
            {
                'repository': 'Armillary Protocol',
                'revision': revision,
                'protocolVersion': json.loads((root / 'registries/protocol.json').read_text())['Version'],
                'schemaSha256': hashlib.sha256((root / 'schema/protocol.json').read_bytes()).hexdigest(),
                'files': files,
            },
            indent=2,
        )
        + '\n'
    )
print(f'Exported Protocol {revision} to {args.destination}')
