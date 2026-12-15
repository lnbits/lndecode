# Decoder

> A Rust WASM migration of Bitkarrot’s [Decoder](https://github.com/bitkarrot/decoder/tree/b436079f8f044160ba8a223888d23b0c39e22de5) LNbits extension.

Paste an invoice, BOLT12 offer, Bech32 LNURL or Lightning Address and press **Go** or Enter. A `lightning:` prefix is optional.

- Inspect BOLT11 amounts in millisatoshis, expiry, payment hash, payee, description, signature, features and routing hints.
- Inspect a BOLT12 offer’s description, amount and optional currency. The amount is in millisatoshis or, for a named currency, its minor units.
- View the provider’s JSON for pay requests, withdrawals and other LNURL types, including custom fields and nested data. Addresses use the provider’s `/.well-known/lnurlp/` endpoint.

Decoder renders the fields as text. It never follows returned callbacks, signs requests, pays an invoice or saves submitted data. Invoice and offer decoding run locally on the LNbits server.

![Desktop invoice inspection](docs/desktop.png)
<img src="docs/mobile.png" alt="LNURL withdrawal metadata on a phone in dark mode" width="300">

## Compatibility and installation

Verified with [LNbits dev 2b9cbbbd4a6a179c1669b3efc7d209251c32fa5d](https://github.com/lnbits/lnbits/commit/2b9cbbbd4a6a179c1669b3efc7d209251c32fa5d). The development build identifies itself as 1.7.1, the manifest minimum. **Released LNbits v1.7.1 is incompatible.** It lacks the HTTP grant for arbitrary public HTTPS destinations. No stable minimum has been verified.

1. Use the specified LNbits development commit. Configure a trusted WASM registry entry referencing the [v0.1.0 runtime ZIP](https://github.com/lnbits/lndecode/releases/download/v0.1.0/lndecode-0.1.0.zip), the digest in [SHA256SUMS](https://github.com/lnbits/lndecode/releases/download/v0.1.0/SHA256SUMS) and [tagged config](https://raw.githubusercontent.com/lnbits/lndecode/v0.1.0/config.json). Development registry listing awaits a compatible core release.
2. Install Decoder under Extensions. Review **Connect to external websites**. Add individual HTTPS origins or explicitly enable **Allow any public HTTPS destination** for arbitrary LNURL and Lightning Address inspection.
3. Activate the extension and enable it for your account. Open Decoder from the side menu. No wallet configuration is needed.

## Permission and privacy

The only permission is `http.request`. Decoder requests `allow_any_https` because the provider is specified by the user. This grant applies to all users of the extension and requires explicit administrator approval. To limit it, use **Extensions → Installed → Manage → Extension Permissions**. Leaving the grant unchecked and the host list empty disables network inspection. Local invoice and offer decoding still work.

The receiving provider sees the LNbits server’s IP and the submitted URL path and query, which can include private tokens. Only submit trusted codes. Decoder makes one GET without credentials. LNbits blocks private destinations and redirects are never followed. The host limits URLs to 2,048 characters. Decoder accepts ASCII names with letters, digits, periods, hyphens, underscores or plus signs and DNS names in ASCII form. The empty initial storage migration creates no user tables. There is no import from Python installations.

The public version route is `GET /api/v1/ext/lndecode/version`. The authenticated `POST /api/v1/ext/lndecode/decode` route expects a JSON object with a `data` string. It returns local invoice or offer fields directly. Network results contain `type` (`address` or `lnurl`) and `response`, keeping provider fields separate from application errors.

## Development and verification

Install Rust 1.96.1, Node 24, Python 3.12 and uv. Use the core commit above and [registry validator f8fc89e](https://github.com/lnbits/lnbits-extensions-wasm/tree/f8fc89e69dd1ee6c6a90f42f33405ddf7cf25687). The Lightning invoice library uses secp256k1. Point `CC_wasm32_wasip2` and `AR_wasm32_wasip2` at a WASI-capable clang and llvm-ar, as in the CI workflow. Core’s npm lockfile supplies Vue’s compiler and Playwright.

```sh
export LNBITS_CORE_PATH=/absolute/path/to/lnbits
export LNBITS_REGISTRY_PATH=/absolute/path/to/lnbits-extensions-wasm
export PYTHON="$LNBITS_CORE_PATH/.venv/bin/python"
(cd "$LNBITS_CORE_PATH" && uv sync --locked && npm ci && npx playwright install chromium)
rustup target add wasm32-wasip2
rustup component add clippy rustfmt
make check
make build
make package
make test-integration
```

`make check` checks rustfmt and Clippy on the native and WASM targets and runs the Rust unit tests. `make test-integration` installs the generated ZIP on a temporary SQLite FakeWallet server and tests activation, grant changes, destination checks, two users and browser workflows. Fixtures replace external DNS and provider transport while LNbits performs permission and address checks. Set `DECODER_SOURCE` to an absolute path to the Python repository containing the linked commit for side-by-side Playwright captures in `dist`. The iframe bridge adapts the MIT-licensed LNbits Nostr Tipbot implementation.

## Release

Check versions in the manifest, Cargo files and release notes. Run the full checks above and inspect screenshots. Push a fresh matching tag after main CI succeeds. The release workflow attaches the tested runtime ZIP and SHA256SUMS from the tag workflow. Compare the public download with the workflow artifact, run `shasum -a 256 -c SHA256SUMS` and verify installation. Register only for a compatible core version.
