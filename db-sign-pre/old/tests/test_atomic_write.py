import json
import math

import pytest

from scripts import atomic_write as atomic_write_module


def test_atomic_write_cleans_temp_file_when_replace_fails(tmp_path, monkeypatch):
    target = tmp_path / 'orders.json'
    attempts = 0

    def fail_replace(source, destination):
        nonlocal attempts
        attempts += 1
        raise PermissionError('simulated sharing violation')

    monkeypatch.setattr(atomic_write_module.os, 'replace', fail_replace)

    with pytest.raises(PermissionError, match='simulated sharing violation'):
        atomic_write_module.atomic_write(
            str(target),
            json.dumps({'orders': []}).encode('utf-8'),
            retry_count=3,
            initial_backoff=0,
            max_backoff=0,
        )

    assert list(tmp_path.glob('.orders.json.tmp.*')) == []
    assert not target.exists()
    assert attempts == 3


def test_atomic_write_cleans_temp_file_when_temp_write_fails(tmp_path, monkeypatch):
    target = tmp_path / 'orders.json'
    original_open = open

    class FailingWriter:
        def __init__(self, file_handle):
            self.file_handle = file_handle

        def __enter__(self):
            self.file_handle.__enter__()
            return self

        def __exit__(self, *args):
            return self.file_handle.__exit__(*args)

        def write(self, data):
            self.file_handle.write(data)
            raise OSError('simulated temp write failure')

        def __getattr__(self, name):
            return getattr(self.file_handle, name)

    def fail_temp_write(path, *args, **kwargs):
        file_handle = original_open(path, *args, **kwargs)
        if str(path).startswith(str(tmp_path / '.orders.json.tmp.')):
            return FailingWriter(file_handle)
        return file_handle

    monkeypatch.setattr(atomic_write_module, 'open', fail_temp_write, raising=False)

    with pytest.raises(OSError, match='simulated temp write failure'):
        atomic_write_module.atomic_write(str(target), b'{"orders": []}')

    assert list(tmp_path.glob('.orders.json.tmp.*')) == []
    assert not target.exists()


@pytest.mark.parametrize(
    ('kwargs', 'message'),
    [
        ({'retry_count': 0}, 'retry_count'),
        ({'retry_count': True}, 'retry_count'),
        ({'initial_backoff': -0.1}, 'initial_backoff'),
        ({'backoff_factor': 0}, 'backoff_factor'),
        ({'max_backoff': -1}, 'max_backoff'),
        ({'lock_timeout': -1}, 'lock_timeout'),
        ({'initial_backoff': math.inf}, 'initial_backoff'),
        ({'backoff_factor': math.nan}, 'backoff_factor'),
    ],
)
def test_atomic_write_rejects_invalid_retry_configuration_before_io(tmp_path, kwargs, message):
    target = tmp_path / 'orders.json'

    with pytest.raises(ValueError, match=message):
        atomic_write_module.atomic_write(str(target), b'{"orders": []}', **kwargs)

    assert list(tmp_path.iterdir()) == []


@pytest.mark.parametrize(
    ('path', 'data', 'kwargs', 'exception', 'message'),
    [
        (None, b'data', {}, TypeError, 'path'),
        ('orders.json', 'not-bytes', {}, TypeError, 'data'),
        ('orders.json', b'data', {'use_lock': 1}, TypeError, 'use_lock'),
    ],
)
def test_atomic_write_rejects_invalid_api_arguments_before_io(
    tmp_path, path, data, kwargs, exception, message
):
    actual_path = str(tmp_path / path) if path else path

    with pytest.raises(exception, match=message):
        atomic_write_module.atomic_write(actual_path, data, **kwargs)

    assert list(tmp_path.iterdir()) == []
