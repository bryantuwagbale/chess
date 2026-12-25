"""check() and done(): each test file records results with check() and ends with done(), which exits 1 on any failure."""
import sys
_fails, _count = [], [0]

def check(ok, what, got=None):
    """Record one result. A failed check doesn't stop the script, so one run shows every failure."""
    _count[0] += 1; ok = bool(ok)
    print(('  ok    ' if ok else '  FAIL  ') + what + ('' if ok or got is None else f'  (got: {got})'), flush=True)
    if not ok: _fails.append(what)
    return ok

def done():
    print(f'{_count[0] - len(_fails)}/{_count[0]} checks passed' + (f'; failed: {"; ".join(_fails)}' if _fails else ''))
    sys.exit(1 if _fails or not _count[0] else 0)  # a script that checked nothing has not passed
