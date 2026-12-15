"""Exercise the actual LNbits extension manager in a disposable FakeWallet server."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import secrets
import socket
import sys
import tempfile
from unittest.mock import patch
from zipfile import ZipFile

import httpx
import uvicorn

ROOT = Path(__file__).resolve().parents[1]
CORE = Path(os.environ["LNBITS_CORE_PATH"]).resolve()
CONFIG = json.loads((ROOT / "config.json").read_text())
EXT, VERSION = CONFIG["id"], CONFIG["version"]
ZIP = ROOT / "dist" / f"{EXT}-{VERSION}.zip"
REGISTRY = "https://raw.githubusercontent.com/lnbits/lnbits-extensions-wasm/main/extensions-dev.json"
PUBLISHED = os.getenv("TEST_PUBLISHED") == "1"
SOURCE = REGISTRY if PUBLISHED else "https://fixtures.invalid/extensions-dev.json"


ORIGINAL = os.getenv("DECODER_SOURCE")
ORIGINAL_MANIFEST = "https://fixtures.invalid/python.json"


def local_artifacts():
    """Only substitute external fixture bytes. The installer checks the digest."""
    from lnbits.core.models import extensions
    from wasmtime import Engine
    from wasmtime.component import Component

    with ZipFile(ZIP) as archive:
        engine = Engine()
        module = Component(engine, archive.read(f"{EXT}/" + CONFIG["wasm"]["module"]))
        exports = module.type.exports(engine)
        for export in CONFIG["wasm"]["exports"]:
            assert export["name"] in exports, export
    archive_url = f"https://fixtures.invalid/{ZIP.name}"
    details_url = "https://fixtures.invalid/config.json"
    release = dict(CONFIG, archive=archive_url, details_link=details_url,
                   hash=hashlib.sha256(ZIP.read_bytes()).hexdigest(),
                   repo=f"https://github.com/lnbits/{EXT}")

    metadata = {SOURCE: {"extensions": [release]}, details_url: CONFIG}
    archives = {archive_url: ZIP}
    if ORIGINAL:
        import subprocess
        upstream = Path(ORIGINAL)
        rev = "b436079f8f044160ba8a223888d23b0c39e22de5"
        original_zip = Path(os.environ["LNBITS_DATA_FOLDER"]) / "decoder.zip"
        subprocess.run(["git", "-C", str(upstream), "archive", "--format=zip", "--prefix=decoder/",
                        "-o", str(original_zip), rev], check=True)
        with ZipFile(original_zip) as archive:
            original = json.loads(archive.read("decoder/config.json"))
        remote = "https://fixtures.invalid/decoder.zip"
        archives[remote] = original_zip
        metadata[ORIGINAL_MANIFEST] = {"extensions": [
            dict(original, id="decoder", repo="https://github.com/bitkarrot/decoder",
                 archive=remote, hash=hashlib.sha256(original_zip.read_bytes()).hexdigest())
        ]}

    async def fetch(url, error_msg):
        return metadata[url]

    async def download(url, save_path):
        save_path.write_bytes(archives[url].read_bytes())

    extensions.extension_metadata_get = fetch
    extensions.download_url_async = download


async def run_tests(base):
    manager = "/api/v1/extension"
    endpoint = f"{manager}/{EXT}"
    async with httpx.AsyncClient(base_url=base, timeout=90, trust_env=False) as api:
        password = secrets.token_hex(18)
        login = await api.put("/api/v1/auth/first_install", json={
            "username": "extension_admin", "password": password,
            "password_repeat": password, "first_install_token": "",
        })
        token = login.raise_for_status().json()["access_token"]
        api.headers["Authorization"] = f"Bearer {token}"
        releases = (await api.get(endpoint + "/releases")).raise_for_status().json()
        matches = [r for r in releases if r["version"] == VERSION and r["source_repo"] == SOURCE]
        assert len(matches) == 1, releases
        release = matches[0]
        assert release["hash"] == hashlib.sha256(ZIP.read_bytes()).hexdigest()
        assert CONFIG["permissions"] == [{"id": "http.request", "allow_any_https": True}]
        assert [p["id"] for p in release["permissions"]] == ["http.request"]
        assert release["permissions"][0]["allow_any_https"] is True
        response = await api.post(manager, json={
            "ext_id": EXT, "archive": release["archive"], "source_repo": SOURCE,
            "version": VERSION, "permissions": [{"id": "http.request"}],
        })
        if response.is_error:
            raise RuntimeError(f"Install failed ({response.status_code}) {response.text[:400]}")
        for action in ("deactivate", "activate", "enable"):
            result = await api.put(f"{endpoint}/{action}")
            assert result.raise_for_status().json()["success"], action
        print("Verified installation, permissions and reactivation", EXT, flush=True)
        if ORIGINAL:
            original = (await api.get(manager + "/decoder/releases")).raise_for_status().json()[0]
            (await api.post(manager, json=dict(ext_id="decoder", source_repo=ORIGINAL_MANIFEST,
                version=original["version"], archive=original["archive"]))).raise_for_status()
            (await api.put(manager + "/decoder/enable")).raise_for_status()
        # Substitute only DNS and the transport after the host has checked
        # permissions, origin and resolved addresses. No provider goes online.
        from lnbits.utils.safe_http import SafeHttpClient
        providers = json.loads((ROOT / "dev/providers.json").read_text())
        loop = asyncio.get_running_loop()
        lookup = loop.getaddrinfo
        calls = []

        async def dns(name, port, *args, **kwargs):
            if name in ("provider.example.org", "wallet.example.org", "private.example.org"):
                ip = "127.0.0.1" if name == "private.example.org" else "93.184.216.34"
                return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]
            return await lookup(name, port, *args, **kwargs)

        async def send(client, request, addresses):
            url = str(request.url)
            calls.append(url)
            assert request.method == "GET" and not request.content
            assert addresses == ["93.184.216.34"]
            assert request.headers["accept"] == "application/json"
            assert not {"authorization", "cookie", "x-api-key"}.intersection(request.headers)
            if url.endswith("/redirect"):
                return httpx.Response(302, headers={"Location": "https://wallet.example.org/callback"})
            if url.endswith("/broken"):
                return httpx.Response(200, text="invalid provider response")
            return httpx.Response(200, json=providers[url])

        with patch.object(loop, "getaddrinfo", dns), patch.object(SafeHttpClient, "_send", send):
            path = f"/api/v1/ext/{EXT}/decode"
            async def inspect(address):
                return await api.post(path, json={"data": address})

            async def grant(permission):
                response = await api.put(endpoint + "/permissions", json={"permissions": [permission]})
                return response.raise_for_status().json()["extension_permissions"][0]

            address = "Alice@wallet.example.org"
            assert (await inspect(address)).status_code == 403
            assert calls == []
            await grant({"id": "http.request", "policies": [{"host": "https://wallet.example.org"}]})
            assert (await inspect(address)).raise_for_status().json()["type"] == "address"
            assert (await inspect("Alice@provider.example.org")).status_code == 403
            permission = await grant(CONFIG["permissions"][0])
            assert permission["allow_any_https"]
            assert (await inspect("Alice@private.example.org")).status_code == 403
            assert len(calls) == 1
            print("Verified restricted grant, explicit HTTPS approval and private DNS rejection", flush=True)
            process = await asyncio.create_subprocess_exec(
                "node", "dev/test.mjs", cwd=ROOT, env=dict(
                    os.environ, LNBITS_CORE_PATH=str(CORE), BASE_URL=base, ADMIN_TOKEN=token
                )
            )
            if await process.wait():
                raise RuntimeError("Integration or Playwright test failed")
            await grant({"id": "http.request"})
            assert (await inspect(address)).status_code == 403
            assert all(url in providers or url.endswith(("/broken", "/redirect")) for url in calls)
            print("Verified revocation and no callback requests", flush=True)


async def test_server(data):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        base = f"http://127.0.0.1:{port}"
        os.environ.update(
            HOST="127.0.0.1", PORT=str(port), LNBITS_BASEURL=base,
            LNBITS_BACKEND_WALLET_CLASS="FakeWallet", LNBITS_ADMIN_UI="true", LNBITS_ALLOW_NEW_ACCOUNTS="true",
            LNBITS_DATA_FOLDER=data, LNBITS_DATABASE_URL="", LNBITS_EXTENSIONS_PATH=data,
            LNBITS_WASM_EXTENSIONS_PATH=f"{data}/wasm_extensions",
            LNBITS_EXTENSIONS_MANIFESTS=json.dumps([ORIGINAL_MANIFEST] if ORIGINAL else []), LNBITS_EXTENSIONS_DEFAULT_INSTALL="[]",
            LNBITS_WASM_EXTENSIONS_MANIFESTS=json.dumps([SOURCE]),
            AUTH_HTTPS_ONLY="false", DEBUG="false", LNBITS_ENABLE_LOG_TO_FILE="false",
        )
        os.chdir(CORE)
        sys.path.insert(0, str(CORE))
        from lnbits.app import create_app
        from lnbits.settings import settings

        assert Path(settings.lnbits_path).resolve() == CORE / "lnbits"
        assert settings.lnbits_backend_wallet_class == "FakeWallet"
        if not PUBLISHED:
            local_artifacts()
        server = uvicorn.Server(uvicorn.Config(create_app(), log_level="warning"))
        serving = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            async with asyncio.timeout(90):
                while not server.started:
                    if serving.done():
                        raise RuntimeError("Core failed to start")
                    await asyncio.sleep(.05)
            settings.lnbits_allow_new_accounts = True
            await run_tests(base)
        finally:
            server.should_exit = True
            await asyncio.wait_for(serving, 15)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as data:
        asyncio.run(test_server(data))
