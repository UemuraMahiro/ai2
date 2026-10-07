import json
import subprocess
import sys
from pathlib import Path

import pytest

from scripts.harness_writer import safe_read_json


def test_safe_read_json_initializes_only_missing_file(tmp_path):
    target = tmp_path / 'orders.json'

    assert safe_read_json(target) == []

    target.write_text('{invalid json', encoding='utf-8')
    with pytest.raises(json.JSONDecodeError):
        safe_read_json(target)


def test_harness_writer_processes_do_not_lose_updates(tmp_path):
    project_root = Path(__file__).resolve().parents[1]
    target = tmp_path / 'orders.json'
    iterations = 25
    worker_count = 4
    log_paths = [tmp_path / f'worker_{index}.log' for index in range(worker_count)]
    processes = []

    try:
        for log_path in log_paths:
            processes.append(
                subprocess.Popen(
                    [
                        sys.executable,
                        str(project_root / 'scripts' / 'harness_writer.py'),
                        '--target', str(target),
                        '--iterations', str(iterations),
                        '--max-attempts', '100',
                        '--log', str(log_path),
                    ],
                    cwd=project_root,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                )
            )

        for process in processes:
            stdout, stderr = process.communicate(timeout=90)
            assert process.returncode == 0, f'{stdout}\n{stderr}'

        final_data = json.loads(target.read_text(encoding='utf-8'))
        orders = final_data
        assert len(orders) == worker_count * iterations
        assert len({(order['pid'], order['seq']) for order in orders}) == len(orders)
        assert [sum(' wrote' in line for line in log.read_text(encoding='utf-8').splitlines()) for log in log_paths] == [iterations] * worker_count
    finally:
        for process in processes:
            if process.poll() is None:
                process.kill()
                process.wait(timeout=10)
