# Decoder

> Rust WASM migration of Bitkarrot’s [Decoder](https://github.com/bitkarrot/decoder/tree/b436079f8f044160ba8a223888d23b0c39e22de5).

**Blocked for publication.** This local build handles BOLT11 and BOLT12 offer metadata. The original shows the full remote JSON for arbitrary LNURLs and Lightning Addresses. The current host only exposes selected LNURL-pay fields under a spending permission. Network inspection returns an explicit error until LNbits adds an appropriate read-only interface.

Paste an invoice with or without the Lightning URI prefix and press **Go** to inspect the amount in millisatoshis, expiry, payment hash, payee, description, signature, features and routing hints. A BOLT12 offer displays the normalized offer, amount, optional currency and description. Offer amounts use millisatoshis when no currency is present, otherwise the currency’s minor units. Values are rendered as text. No wallet access, storage grants or outbound requests are required. The initial storage migration is empty. Nothing is imported from Python installations.

![Light desktop layout](docs/desktop.png)
<img src="docs/mobile.png" alt="Dark mobile layout" width="300">

## Installation and development

The tested server is [LNbits dev d6c8ec177a5409874459ceaccc9b675a5bf65cfd](https://github.com/lnbits/lnbits/commit/d6c8ec177a5409874459ceaccc9b675a5bf65cfd). Its project version is 1.7.1. The released tag lacks the theme bridge. There is no supported stable minimum for the complete extension yet. Use a disposable development server only.

Install Rust 1.96.1, the wasm32-wasip2 target, Clippy, rustfmt, Node 24, Python 3.12 and uv. The Lightning invoice library uses secp256k1. Set CC_wasm32_wasip2 and AR_wasm32_wasip2 to a WASI-capable clang and llvm-ar. The pinned core lockfile supplies Vue’s compiler and Playwright.

```sh
export LNBITS_CORE_PATH=/absolute/path/to/lnbits
export LNBITS_REGISTRY_PATH=/absolute/path/to/lnbits-extensions-wasm
export PYTHON="$LNBITS_CORE_PATH/.venv/bin/python"
(cd "$LNBITS_CORE_PATH" && uv sync --locked && npm ci && npx playwright install chromium)
make check
make build
make package
make test-integration
```

Use [registry validator f8fc89e](https://github.com/lnbits/lnbits-extensions-wasm/tree/f8fc89e69dd1ee6c6a90f42f33405ddf7cf25687). The integration command installs the ZIP through the extension manager on an isolated FakeWallet server, activates and enables the extension, checks API access and compares decoded data with the original core endpoint. Set DECODER_SOURCE to an absolute path to the original Git clone to compare both UIs in Chromium. The app has no user configuration. The public version endpoint is GET /api/v1/ext/lndecode/version. The authenticated POST /api/v1/ext/lndecode/decode endpoint expects an object with a data string.

## Release

Keep publication on hold until the missing functionality and its tests are complete. After full verification use a matching version tag on a green main commit. The release workflow attaches the tested runtime ZIP and SHA256SUMS. Check the public download against the workflow artifact before submitting the development registry entry. Install the release through an approved WASM registry, then enable Decoder under Extensions.
