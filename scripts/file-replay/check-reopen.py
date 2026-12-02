"""Verify that losing admission to a new source replay cannot reopen old writes."""
import importlib.util
import sys
from pathlib import Path
from unittest.mock import Mock, patch

location = Path(__file__).resolve().parents[1] / 'file-source-fence.py'
sys.path.insert(0, str(location.parent))
spec = importlib.util.spec_from_file_location('file_source_fence', location)
fence = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fence)
old = {'mode': 'frozen', 'generation': 'current-generation'}
fields = {'mode': 'open', 'generation': 'new-generation'}
receipt = {'status': 'applying', 'generation': old['generation'], 'completed': '1', 'total': '2'}

with patch.object(fence, 'command') as write:
    try:
        fence.update({**old, 'fileReplay': receipt}, fields)
    except fence.GateError:
        pass
    else:
        raise AssertionError('An unfinished replay may not reopen the source')
    write.assert_not_called()

for previous in [None, {**receipt, 'status': 'verified', 'completed': '2'}]:
    state = {**old, 'fileReplay': previous} if previous is not None else old
    send = Mock()
    with patch.object(fence, 'command', send), patch.object(fence, 'read_state', return_value=fields):
        fence.update(state, fields)
    expected = send.call_args.args[1]['updates'][0]['q']
    assert expected['fileReplay'] == {'$eq': previous}
    assert expected['generation'] == old['generation'] and expected['mode'] == 'frozen'

print('Source reopen rejects pending replay and compares the exact observed receipt.')
