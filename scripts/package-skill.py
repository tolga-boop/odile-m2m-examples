"""Build and check the minimal Claude.ai skill archive."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
skill = root / 'skills/odile-m2m'
files = ['SKILL.md', 'scripts/direct.py', 'scripts/daily-audit.mjs', 'scripts/daily_audit.py']
target = root / 'dist/odile-m2m.zip'
target.parent.mkdir(exist_ok=True)
with ZipFile(target, 'w', ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(skill / name, 'odile-m2m/' + name)
with ZipFile(target) as archive:
    assert archive.testzip() is None
    assert archive.namelist() == ['odile-m2m/' + name for name in files]
    for name in files:
        assert archive.read('odile-m2m/' + name) == (skill / name).read_bytes()
print('Verified skill zip: ' + str(target))
