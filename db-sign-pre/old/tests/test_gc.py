import json
import time

import pytest

from scripts.gc_idempotency import load, run
from scripts import gc_idempotency


def test_gc_archives_expired_entries_before_updating_store(tmp_path):
    data_file = tmp_path / 'idempotency.json'
    archive_dir = tmp_path / 'archive'
    data_file.write_text(json.dumps({
        'keys': [
            {'key': 'expired', 'ts': time.time() - 7200},
            {'key': 'current', 'ts': time.time()},
        ]
    }), encoding='utf-8')

    assert run(data_file, archive_dir, retention_hours=1) == 1

    updated = json.loads(data_file.read_text(encoding='utf-8'))
    assert [entry['key'] for entry in updated['keys']] == ['current']
    archived = list(archive_dir.glob('removed_*.json'))
    assert len(archived) == 1
    archived_entries = json.loads(archived[0].read_text(encoding='utf-8'))
    assert [entry['key'] for entry in archived_entries] == ['expired']


def test_gc_does_not_replace_corrupt_store_with_empty_data(tmp_path):
    data_file = tmp_path / 'idempotency.json'
    archive_dir = tmp_path / 'archive'
    corrupt = '{broken json'
    data_file.write_text(corrupt, encoding='utf-8')

    with pytest.raises(json.JSONDecodeError):
        run(data_file, archive_dir, retention_hours=1)

    assert data_file.read_text(encoding='utf-8') == corrupt
    assert list(archive_dir.glob('removed_*.json')) == []


def test_gc_keeps_store_when_archive_write_fails(tmp_path, monkeypatch):
    data_file = tmp_path / 'idempotency.json'
    archive_dir = tmp_path / 'archive'
    original = {'keys': [{'key': 'expired', 'ts': time.time() - 7200}]}
    original_text = json.dumps(original)
    data_file.write_text(original_text, encoding='utf-8')
    actual_atomic_write = gc_idempotency.atomic_write

    def fail_archive_write(path, data, **kwargs):
        if str(path).startswith(str(archive_dir)):
            raise OSError('simulated archive disk failure')
        return actual_atomic_write(path, data, **kwargs)

    monkeypatch.setattr(gc_idempotency, 'atomic_write', fail_archive_write)

    with pytest.raises(OSError, match='simulated archive disk failure'):
        run(data_file, archive_dir, retention_hours=1)

    assert data_file.read_text(encoding='utf-8') == original_text


def test_load_initializes_only_missing_store(tmp_path):
    data_file = tmp_path / 'missing.json'
    assert load(data_file) == {'keys': []}


def test_load_rejects_invalid_store_shape(tmp_path):
    data_file = tmp_path / 'idempotency.json'
    data_file.write_text(json.dumps({'unexpected': []}), encoding='utf-8')

    with pytest.raises(ValueError, match='invalid idempotency store format'):
        load(data_file)
