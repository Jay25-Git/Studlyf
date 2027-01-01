"""Run the STUDLYF API in-process on an in-memory MongoDB (mongomock) — demo mode and tests without MongoDB.

Demo:  ./demo.sh  (repo root)
Tests: cd services/api && PYTHONPATH=scripts/demo python -m pytest -p mockmongo tests/flow -q
"""
import os
import socket
import sys
import threading
import time

import mongomock
import mongomock_motor
import motor.motor_asyncio
import pymongo

PORT = int(os.environ.get("MOCK_PORT", "8765"))
DB_NAME = "studlyf_flowtest_mock"

os.environ.update({
    "MONGO_URL": "mongodb://mock.local:27017",
    "DB_NAME": DB_NAME,
    "JWT_SECRET": "mock-jwt-secret-for-local-tests-only-0123456789",
    "EMAIL_MODE": "console",
    "EMAIL_CONSOLE_COUNTS_AS_SENT": os.environ.get("EMAIL_CONSOLE_COUNTS_AS_SENT", "1"),
    "ENVIRONMENT": "development",
    "REQUIRE_EMAIL_VERIFICATION": os.environ.get("REQUIRE_EMAIL_VERIFICATION", "on"),
    "REQUIRE_ORGANIZER_APPROVAL": "off",
    "ORGANIZER_PUBLISH_RESULTS": "on",
    "SUPER_ADMIN_EMAILS": "boss@flowtest.studlyf.dev",
    "FRONTEND_URL": "http://localhost:3000",
    "GITHUB_TOKEN": os.environ.get("GITHUB_TOKEN", ""),
    "RENDER_EXTERNAL_URL": f"http://127.0.0.1:{PORT}",
    "RUN_BACKGROUND_JOBS": "off",
    "FLOW_BASE_URL": f"http://127.0.0.1:{PORT}",
    "FLOW_DB_NAME": DB_NAME,
})


SHARED = mongomock.MongoClient("mongodb://mock.local:27017")


class _MockClient(mongomock_motor.AsyncMongoMockClient):
    def __init__(self, *args, **kwargs):
        super().__init__(mock_mongo_client=SHARED)


class _SyncClient:
    def __getattr__(self, name):
        return getattr(SHARED, name)

    def __getitem__(self, name):
        return SHARED[name]

    def close(self):
        pass

    def drop_database(self, name):
        SHARED.drop_database(name)


class _Stream:
    def __init__(self, data):
        self._data = data

    async def read(self):
        return self._data


class _FakeBucket:
    """Just enough of AsyncIOMotorGridFSBucket for file_store.py, files kept in the mock db."""
    BLOBS = {}

    def __init__(self, database, bucket_name="fs"):
        self._db = database
        self._name = bucket_name

    async def upload_from_stream(self, filename, data, metadata=None):
        from bson import ObjectId
        oid = ObjectId()
        if hasattr(data, "read"):
            data = data.read()
        self.BLOBS[oid] = bytes(data)
        await self._db[f"{self._name}.files"].insert_one(
            {"_id": oid, "filename": filename, "length": len(data), "metadata": metadata or {}})
        return oid

    async def open_download_stream(self, oid):
        return _Stream(self.BLOBS[oid])

    async def delete(self, oid):
        self.BLOBS.pop(oid, None)
        await self._db[f"{self._name}.files"].delete_one({"_id": oid})

    def find(self, *a, **k):
        return self._db[f"{self._name}.files"].find(*a, **k)


motor.motor_asyncio.AsyncIOMotorGridFSBucket = _FakeBucket
motor.motor_asyncio.AsyncIOMotorClient = _MockClient
pymongo.MongoClient = lambda *a, **k: _SyncClient()


def _port_open():
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", PORT)) == 0


def start_server():
    import uvicorn

    api_dir = os.getcwd()
    if api_dir not in sys.path:
        sys.path.insert(0, api_dir)
    import main  # noqa: F401

    config = uvicorn.Config("main:app", host="127.0.0.1", port=PORT, log_level="warning")
    server = uvicorn.Server(config)
    t = threading.Thread(target=server.run, daemon=True)
    t.start()
    deadline = time.time() + 90
    while time.time() < deadline and not _port_open():
        time.sleep(0.3)
    if not _port_open():
        raise RuntimeError("mock API did not start")
    return server


def pytest_configure(config):
    start_server()


if __name__ == "__main__":
    start_server()
    print(f"mock API on http://127.0.0.1:{PORT}", flush=True)
    while True:
        time.sleep(3600)
