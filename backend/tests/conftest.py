"""Pytest fixtures using an isolated temporary SQLite database."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.db import create_db_engine, init_db
from backend.main import create_app


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_accountable.db"
    engine = create_db_engine(db_file)
    init_db(engine, auto_seed=True)
    app = create_app(engine=engine, auto_seed=False)
    with TestClient(app) as test_client:
        yield test_client
