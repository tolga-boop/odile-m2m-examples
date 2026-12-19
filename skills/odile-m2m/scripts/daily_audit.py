"""One trusted step in a buyer's existing job. No background process or wallet keys."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import sqlite3
import stat
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path

URL = 'https://api.odilelabs.com/a2a/v1/x402/audit'
BASE = 'eip155:8453'
USD = os.environ.get('ODILE_AUDIT_PRICE_USDC', '0.25')
if USD not in ('0.05', '0.25'):
    raise ValueError('Invalid audit unit price')
CENTS = 5 if USD == '0.05' else 25
TERMS = dict(scheme='exact', network=BASE, amount=str(CENTS*10000), maxTimeoutSeconds=300,
             asset='0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
             payTo='0x7EDDA47eBbA72189D0c26B75728DAECb72cD10fF',
             extra={'name': 'USD Coin', 'version': '2'})
BASICS = ('https', 'title', 'meta_description', 'structured_data', 'llms_txt', 'tel_link')
BOOKING = ('online_booking', 'request_form', 'phone_only')
DAY = 86_400_000



def _now():
    return int(time.time() * 1000)


def _day(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).date()


def _check(ok, reason='Unexpected audit response'):
    if not ok:
        raise ValueError(reason)


def _hex(s, size):
    return isinstance(s, str) and re.fullmatch('0x[0-9a-fA-F]{%d}' % size, s)


def _home(site):
    _check(isinstance(site, str) and len(site) <= 200 and re.fullmatch(
        r'https://(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}/?', site)
        and not re.search(r'\.(localhost|local|internal|onion|invalid|test|example|lan)/?$', site),
        'Use a public HTTPS homepage without a path, user details, port or query')
    return site.rstrip('/') + '/'


def _plan(site, payer, firstDay, days, capCents, mode, unitPrice="0.25"):
    _check(unitPrice == USD, "A new price requires new approval")
    _check(_hex(payer, 40) and int(payer, 16), 'Expected buyer public Base address')
    _check(date.fromisoformat(firstDay).isoformat() == firstDay and type(days) is int
           and 1 <= days <= 30, 'Use a fixed UTC date and 1 to 30 days')
    _check(type(capCents) is int and CENTS <= capCents <= days*CENTS and capCents % CENTS == 0,
           'Total cap must be a multiple of the selected unit price within the window')
    _check(mode in ('daily', 'changed', 'company', 'sitecheck'), 'Choose daily, changed, company or sitecheck explicitly')
    return dict(site=_home(site), payer=payer.lower(), firstDay=firstDay, days=days, capCents=capCents, mode=mode, **({"unitPrice": USD} if CENTS == 5 else {}))


@contextmanager
def _db(file, create=False):
    file = Path(file)
    _check(file.is_absolute() and file.parent.resolve() == file.parent and
           file.parent.stat().st_uid == os.getuid() and not file.parent.stat().st_mode & 0o077,
           'Use an absolute path in a private local directory (0700)')
    if create:
        os.close(os.open(file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
    s = file.lstat()
    _check(stat.S_ISREG(s.st_mode) and s.st_nlink == 1 and s.st_uid == os.getuid()
           and not s.st_mode & 0o077, 'Use an owner-only 0600 approval file')
    db = sqlite3.connect(file.as_uri() + '?mode=rw', uri=True, timeout=3)
    try:
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('PRAGMA synchronous=FULL')
        db.execute('BEGIN IMMEDIATE')
        yield db
        db.commit()
    finally:
        db.close()


def approve_audit(*, file, site, payer, first_day, days, cap_cents, mode, unitPrice="0.25"):
    """One-time owner setup. Never expose to an agent or call from its job."""
    p = _plan(site, payer, first_day, days, cap_cents, mode, unitPrice)
    with _db(file, create=True) as db:
        db.execute('CREATE TABLE authorization (id INTEGER PRIMARY KEY CHECK(id=1), plan TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0)')
        db.execute('CREATE TABLE runs (started INTEGER PRIMARY KEY, day TEXT UNIQUE NOT NULL, page_hash TEXT, tx TEXT UNIQUE, snapshot TEXT)')
        db.execute('INSERT INTO authorization (id,plan) VALUES (1,?)', (json.dumps(p),))
    return dict(p, cost_usdc=USD, automatic_renewal=False)


def revoke_audit(file):
    with _db(file) as db:
        _check(db.execute('UPDATE authorization SET revoked=1 WHERE id=1').rowcount == 1)
    return {'status': 'revoked'}


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _reference(ref):
    _check(isinstance(ref, str) and re.fullmatch(r'v1[.][a-f0-9]{16}[.][a-f0-9]{32}', ref))
    return ref


def _request(site, payment=None, previous=None):
    headers = {'Content-Type': 'application/json', 'User-Agent': 'Odile-Audit-Workflow/1'}
    if payment:
        headers['PAYMENT-SIGNATURE'] = base64.b64encode(json.dumps(payment).encode()).decode()
    request_body = {'site': site}
    if previous is not None:
        request_body['previous'] = _reference(previous)
    req = urllib.request.Request(URL, json.dumps(request_body).encode(), headers)
    try:
        response = urllib.request.build_opener(_NoRedirect).open(req, timeout=90 if payment else 15)
    except urllib.error.HTTPError as e:
        response = e
    with response:
        _check(response.status == (200 if payment else 402))
        h = response.headers.get('payment-response' if payment else 'payment-required', '')
        data = response.read(131073)
        _check(len(data) <= 131072 and 0 < len(h) < 65536)
        return json.loads(data), json.loads(base64.b64decode(h, validate=True))


def _quote(site, previous=None):
    q, h = _request(site, previous=previous)
    choices = [a for a in q['accepts'] if a['network'] == BASE]
    _check(q == h and q['x402Version'] == 2 and q['resource']['url'] == URL
           and choices == [dict(TERMS, maxAmountRequired=TERMS['amount'])],
           'Price or payment terms changed. No signature requested')
    return dict(x402Version=2, resource=dict(url=URL, description='Website audit', mimeType='application/json'),
                accepts=[json.loads(json.dumps(TERMS))])


def preview_audit(site):
    site = _home(site)
    _quote(site)
    return dict(status='quote_only', site=site, network=BASE, cost_usdc=USD, paid=False, scheduled=False)


def _payment(p, payer):
    a = p['payload']['authorization']
    now = _now() // 1000
    _check(p['x402Version'] == 2 and p['resource']['url'] == URL and p['accepted'] == TERMS
           and a['from'].lower() == payer and a['to'].lower() == TERMS['payTo'].lower()
           and a['value'] == TERMS['amount'] and _hex(a['nonce'], 64)
           # Tested 65-byte and deployed contract 71-byte encodings. The facilitator verifies them.
           and (_hex(p['payload']['signature'], 130) or _hex(p['payload']['signature'], 142))
           and all(re.fullmatch('[0-9]+', a[k]) for k in ['validAfter', 'validBefore'])
           and int(a['validAfter']) <= now < int(a['validBefore']) <= now + 300)
    auth = {k: a[k] for k in ('from', 'to', 'value', 'validAfter', 'validBefore', 'nonce')}
    return dict(x402Version=2, resource={'url': URL}, accepted=TERMS,
                payload=dict(authorization=auth, signature=p['payload']['signature']))


def _snapshot(body, receipt, plan, started):
    tx = receipt['transaction']
    _check(receipt['success'] is True and not receipt.get('settlement_pending') and receipt['network'] == BASE
           and receipt.get('payer', plan['payer']).lower() == plan['payer']
           and receipt.get('amount', TERMS['amount']) == TERMS['amount'] and _hex(tx, 64)
           and body['settlement']['transaction'] == tx and body['settlement']['network'] == BASE)
    checked = body['checked_at']
    stamp = datetime.strptime(checked, '%Y-%m-%dT%H:%M:%S.%fZ').replace(tzinfo=timezone.utc)
    basics, speed = body['basics'], body['mobile_speed']
    _check(body['site'] == plan['site'] and started - 60000 <= stamp.timestamp()*1000 <= _now() + 60000
           and body['ai_booking'] in BOOKING and all(type(basics[k]) is bool for k in BASICS))
    score = None if speed is None else speed['score']
    _check(speed is None or type(score) in (int, float) and 0 <= score <= 100)
    return dict(checked_at=checked, ai_booking=body['ai_booking'], mobile_score=score,
                **{k: basics[k] for k in BASICS})


def compare_snapshots(previous, current):
    previous = previous or {}
    return {k: dict(before=previous[k], after=current[k]) for k in ('ai_booking', *BASICS, 'mobile_score')
            if previous.get(k) is not None and current.get(k) is not None and previous[k] != current[k]}


def _source_json(value):
    try:
        return json.loads(value)
    except (ValueError, RecursionError):
        raise ValueError('Expected a complete JSON result. No audit requested') from None


def _fingerprint(page, site):
    if isinstance(page, str):
        _check(len(page) <= 2_000_000)
        if page.startswith('{'):
            page = _source_json(page)
        else:
            m = re.fullmatch(r'# [^\r\n]*\nURL: ([^\r\n]+)\n\n(.+)', page, re.S)
            _check(m, 'Expected ClawFetch page text or a fetch result')
            page = dict(url=m[1], title=page.split('\n', 1)[0][2:], text=m[2])
    _check(isinstance(page, dict) and _home(page.get('url')) == site and page.get('status', 200) == 200
           and isinstance(page.get('text'), str) and 0 < len(page['text']) <= 2_000_000 and page['text'].strip(),
           'Pass a successful fetch of the approved homepage')
    denial = (r'^(?:(?:error|http)\s*)?(?:40[13]|429|50[0234]|access denied|request (?:was )?blocked|forbidden'
              r"|just a moment|attention required|(?:please )?verify (?:that )?you(?: are|'re) (?:a )?human"
              r'|checking your browser|captcha|security check|unusual traffic)\b')
    _check(page.get('error') is None and all(v is None or isinstance(v, str) and
           not re.match(denial, re.sub(r'^[#*_\s]+', '', v[:512]), re.I)
           for v in (page.get('title'), page['text'])), 'Blocked or failed page. No audit requested')
    return hashlib.sha256(' '.join(page['text'].split()).encode()).hexdigest()


def _contact_hash(page, plan, now):
    # Compare presence only. No contact value, suggested URL or response copy reaches the wallet.
    reason = 'Pass a complete, recent result for the approved homepage and source'
    if isinstance(page, str):
        _check(len(page) <= 2_000_000, reason)
        page = _source_json(page)
    _check(isinstance(page, dict), reason)
    mode, site = plan['mode'], plan['site']
    company = mode == 'company'
    when = page.get('fetchedAt' if company else 'checked_at')
    _check(isinstance(when, str) and re.fullmatch(
        r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{3})?Z', when), reason)
    stamp = round(datetime.fromisoformat(when.replace('Z', '+00:00')).timestamp()*1000)
    _check(now-stamp < DAY and stamp <= now, reason)
    phones = page.get('phones' if company else 'phone_numbers_found')
    _check(isinstance(phones, list) and len(phones) <= (200 if company else 5) and all(
        isinstance(x, str) and len(x) <= 200 and re.search('[0-9]', x) for x in phones), reason)
    if company:
        fetched, pages = page.get('fetchedPages'), page.get('pages')
        _check(_home(page.get('url')) == site and
               page.get('domain') == site[8:-1].removeprefix('www.') and page.get('status', 200) == 200 and
               isinstance(fetched, list) and 1 <= len(fetched) <= 3 and page['url'] in fetched and
               isinstance(pages, dict) and 'contact' in pages, reason)
        path = pages['contact']
        _check(path is None or (isinstance(path, str) and len(site) < len(path) <= 2048 and
                                path.startswith(site) and not re.search(r'[\\\s]', path)), reason)
        link = path is not None
    else:
        receipt = page.get('settlement')
        link = page.get('booking_link_present')
        _check(_home(page.get('site')) == site and _home(page.get('final_url')) == site and
               page.get('status') == 200 and page.get('redirected') is False and isinstance(receipt, dict) and
               receipt.get('network') == BASE and _hex(receipt.get('transaction'), 64) and type(link) is bool, reason)
    return hashlib.sha256(f'{mode}:{int(bool(phones))}:{int(link)}'.encode()).hexdigest()


def _read(db):
    row = db.execute('SELECT * FROM authorization WHERE id=1').fetchone()
    return _plan(**json.loads(row['plan'])), row['revoked']


def _in_window(plan, now):
    return 0 <= (_day(now) - date.fromisoformat(plan['firstDay'])).days < plan['days']


def _eligible(file, page, reserve_for=None):
    with _db(file) as db:
        plan, revoked = _read(db)
        now = _now()
        if revoked:
            return dict(status='revoked', charged=False)
        _check(reserve_for is None or plan == reserve_for)
        prior = db.execute('SELECT * FROM runs ORDER BY started DESC').fetchall()
        if any(not r['tx'] or not r['snapshot'] for r in prior):
            return dict(status='review_required')
        if not _in_window(plan, now):
            return dict(status='outside_window', charged=False)
        cost = (len(prior)+1)*CENTS
        if cost > plan['capCents']:
            return dict(status='budget_exhausted', charged=False)
        if prior and now - prior[0]['started'] < DAY:
            return dict(status='too_soon', charged=False)
        digest = None
        if plan['mode'] == 'changed':
            digest = _fingerprint(page, plan['site'])
        elif plan['mode'] in ('company', 'sitecheck'):
            digest = _contact_hash(page, plan, now)
        if digest and prior and prior[0]['page_hash'] == digest:
            return dict(status='unchanged', charged=False)
        if reserve_for:
            db.execute('INSERT INTO runs (started,day,page_hash) VALUES (?,?,?)',
                       (now, _day(now).isoformat(), digest))
        return dict(plan=plan, started=now, previous=json.loads(prior[0]['snapshot']) if prior else None,
                    spent_cents=cost)


def run_audit(*, file, client, page=None):
    """Use an existing x402ClientSync outside the model. Give the model only the returned facts."""
    initial = _eligible(file, page)
    if 'status' in initial:
        return initial
    from x402.schemas import PaymentRequired
    _check(callable(getattr(client, 'create_payment_payload', None)), 'Supply a configured x402ClientSync')
    ref = (initial['previous'] or {}).get('_previous')
    if ref is not None:
        _reference(ref)
    offer = PaymentRequired.model_validate(_quote(initial['plan']['site'], ref))
    reserved = _eligible(file, page, initial['plan'])
    if 'status' in reserved:
        return reserved
    plan, started = reserved['plan'], reserved['started']

    def active():
        with _db(file) as db:
            p, revoked = _read(db)
            now = _now()
            _check(p == plan and not revoked and _in_window(plan, now) and _day(now) == _day(started)
                   and 0 <= now - started <= 300000 and db.execute(
                       'SELECT day FROM runs WHERE started=? AND tx IS NULL', (started,)).fetchone())

    try:
        active()
        payload = client.create_payment_payload(offer).model_dump(mode='json', by_alias=True, exclude_none=True)
        payment = _payment(payload, plan['payer'])
        active()
        _check((reserved['previous'] or {}).get('_previous') == ref)
        body, receipt = _request(plan['site'], payment, previous=ref)
        current = _snapshot(body, receipt, plan, started)
        tx = receipt['transaction'].lower()
        changes = compare_snapshots(reserved['previous'], current)
        if ref is not None:
            _check(body['comparison']['previous_checked_at'] == reserved['previous']['checked_at']
                   and body['comparison']['changes'] == changes)
        saved, followup = current.copy(), body.get('optional_audit', {}).get('body', {})
        if 'previous' in followup:
            _check(followup['site'] == plan['site'])
            saved['_previous'] = _reference(followup['previous'])
        with _db(file) as db:
            _check(db.execute('UPDATE runs SET tx=?,snapshot=? WHERE started=? AND tx IS NULL',
                              (tx, json.dumps(saved), started)).rowcount == 1)
        return dict(status=('baseline' if not reserved['previous'] else 'changed' if changes else 'stable'),
                    site=plan['site'], snapshot=current, changes=changes, transaction=tx,
                    review='ai_booking' in changes or changes.get('tel_link', {}).get('after') is False,
                    cost_usdc=USD, spent_cents=reserved['spent_cents'])
    except Exception:
        # The reservation survives process death, a refusal or an ambiguous payment. Never sign a replacement.
        return dict(status='review_required', instruction='Reconcile the original attempt in your wallet. Do not sign again.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='No wallet, payments or schedule in either mode.')
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--demo', action='store_true', help='Compare two offline example snapshots')
    group.add_argument('--preview', metavar='SITE', help='Request a free live quote for a public homepage')
    args = parser.parse_args()
    if args.demo:
        example = compare_snapshots(dict(ai_booking='online_booking'), dict(ai_booking='phone_only'))
        print(json.dumps(dict(mode='offline example', paid=False, scheduled=False,
                              changes=example, review='ai_booking' in example), indent=2))
    else:
        try:
            print(json.dumps(preview_audit(args.preview), indent=2))
        except Exception:
            parser.error('Could not validate this site or the selected USDC quote. Nothing signed.')
