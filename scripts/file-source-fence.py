#!/usr/bin/env python3
"""Control the shared CloudBase file dispatcher before an authorized writer handoff."""
import argparse
import hashlib
import json
import subprocess
import sys
import time
from decimal import Decimal
from pathlib import Path
from ssl import create_default_context
from urllib.request import urlopen
from uuid import UUID, uuid4
from file_source_package import verify_compat

TENANT = 'yunlefun-8g7ybcxc7345c490'
FUNCTION = 'user-storage-api'
TABLE = 'storage_migration_control'
RECORD = 'legacy-file-service'


class GateError(Exception):
    pass


def require(condition, message):
    if not condition:
        raise GateError(message)


def cloud(service, action, **args):
    command = ['tccli', service, action, '--region', 'ap-shanghai']
    for k, v in args.items():
        command.extend(['--' + k, v if isinstance(v, str) else json.dumps(v)])
    return json.loads(subprocess.check_output(command, timeout=30, stderr=subprocess.DEVNULL))


def wire_integer(v):
    if isinstance(v, dict) and len(v) == 1 and next(iter(v)) in ('$numberInt', '$numberLong', '$numberDouble'):
        value = Decimal(next(iter(v.values())))
        require(value.is_finite() and value == value.to_integral_value(), 'Invalid numeric gate field')
        return int(value)
    return v


def command(kind, cmd):
    packet = {'TableName': TABLE, 'CommandType': kind, 'Command': json.dumps(cmd)}
    response = cloud('tcb', 'RunCommands', EnvId=TENANT, MgoCommands=[packet])
    if kind == 'QUERY':
        require(len(response['Data']) == 1, 'Missing database acknowledgement')
        return json.loads(response['Data'][0])
    # Each write is immediately read back using a fresh random generation or
    # the exact expected state. RunCommands need not return a result document.
    require(isinstance(response.get('Data'), list), 'Missing database acknowledgement')


def read_state():
    rows = command('QUERY', {'find': TABLE, 'filter': {'_id': RECORD}, 'limit': 1})
    if not rows:
        return None
    row = json.loads(rows[0])
    if row.get('frozenConfig'):
        for k in ('timeout', 'uploadTtl'):
            row['frozenConfig'][k] = wire_integer(row['frozenConfig'][k])
    for k in ('protocol', 'admissions', 'priorTimeout', 'priorUploadTtl'):
        row[k] = wire_integer(row[k])
        require(type(row[k]) is int and row[k] >= 0, 'Invalid gate counter or interval')
    require(row['protocol'] == 1 and row['mode'] in ('open', 'frozen'), 'Unknown gate state')
    UUID(row['generation'])
    return row


def function_config(check_archive=False):
    target = {'Namespace': TENANT, 'FunctionName': FUNCTION}
    versions = cloud('scf', 'ListVersionByFunction', **target)
    aliases = cloud('scf', 'ListAliases', **target)
    require([v['Version'] for v in versions['Versions']] == ['$LATEST'], 'Audit additional callable function versions')
    for alias in aliases['Aliases']:
        require(alias['FunctionVersion'] == '$LATEST' and not any(alias['RoutingConfig'].values()), 'Mixed alias routing')
    fn = cloud('scf', 'GetFunction', **target)
    require(fn['Status'] == 'Active' and fn['Handler'] in ('index.main', 'source-entry.main') and fn['Type'] == 'Event', 'Unexpected function entry')
    env = {v['Key']: v['Value'] for v in fn['Environment']['Variables']}
    ttl = int(env.get('PRIVATE_COS_UPLOAD_URL_TTL_SECONDS') or 600)
    require(60 <= ttl <= 3600 and type(fn['Timeout']) is int and fn['Timeout'] > 0, 'Unknown source timeout or PUT lifetime')
    cfg = {'timeout': fn['Timeout'], 'uploadTtl': ttl, 'guard': env.get('FILE_STORAGE_SOURCE_FENCE', ''), 'modified': fn['ModTime']}
    if check_archive:
        require(fn['Handler'] == 'source-entry.main' and cfg['guard'] == 'required', 'Legacy function must use required admission')
        address = cloud('scf', 'GetFunctionAddress', **target)
        require(address['Url'].startswith('https://'), 'SCF package URL requires HTTPS')
        tls = create_default_context()
        system_roots = Path('/etc/ssl/cert.pem')
        if system_roots.is_file():
            tls.load_verify_locations(cafile=str(system_roots))
        with urlopen(address['Url'], timeout=30, context=tls) as r:
            contents = r.read(64_000_001)
        require(len(contents) <= 64_000_000, 'Function package exceeds size limit')
        digest = hashlib.sha256(contents).hexdigest()
        require(digest == address['CodeSha256'], 'SCF package digest differs')
        verify_compat(contents)
        cfg['package'] = digest
    return cfg


def update(gate, fields):
    expected = {'_id': RECORD, 'protocol': 1, 'generation': gate['generation'], 'mode': gate['mode']}
    if fields.get('mode') == 'open':
        receipt = gate.get('fileReplay')
        # Match the observed receipt even when absent. A newly started rollback
        # must conflict with this transition before the legacy writer can reopen.
        expected['fileReplay'] = {'$eq': receipt}
        if receipt is not None:
            require(isinstance(receipt, dict), 'Invalid file replay receipt')
            total = receipt.get('total')
            require(receipt.get('status') == 'verified' and isinstance(total, str) and total.isascii()
                    and total.isdigit() and receipt.get('completed') == total, 'File replay is incomplete')
        resume = gate.get('resumeReplay')
        expected['resumeReplay'] = {'$eq': resume}
        if resume is not None:
            require(isinstance(resume, dict) and resume.get('status') == 'verified', 'Resume directory replay is incomplete')
    command('UPDATE', {'update': TABLE, 'updates': [{'q': expected, 'u': {'$set': fields}, 'upsert': False, 'multi': False}]})
    after = read_state()
    require(after is not None and all(after.get(k) == v for k, v in fields.items()), 'Gate changed concurrently')
    return after


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['inspect', 'init', 'freeze', 'wait', 'reopen'])
    parser.add_argument('generation', nargs='?', help='Generation returned by inspect')
    args = parser.parse_args()
    require(bool(args.generation) == (args.action in ('freeze', 'wait', 'reopen')), 'Provide the expected generation only for transitions')
    cfg = function_config(args.action in ('freeze', 'wait', 'reopen'))
    acl = cloud('tcb', 'DescribeDatabaseACL', EnvId=TENANT, CollectionName=TABLE)
    require(acl['AclTag'] == 'ADMINONLY', 'Migration control must be admin-only')
    gate = read_state()
    if args.action == 'init':
        if gate is None:
            require(not cfg['guard'], 'Initialize before enabling the legacy gate')
            original = {'_id': RECORD, 'protocol': 1, 'mode': 'open', 'generation': str(uuid4()), 'admissions': 0,
                        'priorTimeout': cfg['timeout'], 'priorUploadTtl': cfg['uploadTtl']}
            command('INSERT', {'insert': TABLE, 'documents': [original]})
            gate = read_state()
            require(gate == original, 'Could not establish the initial gate')
    elif args.action != 'inspect':
        require(gate and gate['generation'] == args.generation, 'Gate generation changed')
        if args.action == 'wait':
            require(gate['mode'] == 'frozen' and gate.get('frozenConfig') == cfg, 'Source and function must remain frozen')
            # This full interval begins after observing closure. A local wall clock
            # jump or process restart cannot shorten a previous invocation or URL.
            seconds = max(cfg['timeout'], gate['priorTimeout']) + max(cfg['uploadTtl'], gate['priorUploadTtl'])
            print(f'Waiting {seconds}s for old invocations and signed PUT admission.', file=sys.stderr, flush=True)
            time.sleep(seconds)
            require(function_config(True) == cfg, 'Function changed during drain')
            require(read_state() == gate, 'Gate changed during drain')
            gate = update(gate, {'expiredGeneration': gate['generation']})
        else:
            freeze = args.action == 'freeze'
            require(gate['mode'] == ('open' if freeze else 'frozen'), 'Unexpected gate mode')
            gate = update(gate, {'mode': 'frozen' if freeze else 'open', 'generation': str(uuid4()), 'expiredGeneration': None,
                                 'frozenConfig': cfg if freeze else None})
    print(json.dumps({'function': cfg, 'gate': gate}))


if __name__ == '__main__':
    try:
        main()
    except GateError as error:
        sys.exit(str(error))
    except Exception as error:
        # Neither provider payloads nor presigned URLs belong in operator logs.
        sys.exit('File source control failed (' + type(error).__name__ + ').')
