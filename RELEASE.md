## Decoder v0.1.1

A Rust WASM migration of [Bitkarrot’s Decoder](https://github.com/bitkarrot/decoder). Inspect BOLT11 invoices, BOLT12 offers, Bech32 LNURLs and Lightning Addresses. Provider fields and callbacks display as text. Decoder has no wallet permissions and never initiates a payment.

This patch raises the minimum LNbits version to **1.8.0-rc1** for inspecting LNURLs and Lightning addresses on administrator-approved public HTTPS origins. Tested against core [b8e160f74](https://github.com/lnbits/lnbits/commit/b8e160f74de0118bc2e0e25f7b905000c059d0a8). Install the attached runtime ZIP and verify SHA256SUMS. For remote inspection approve individual providers or explicitly allow any public HTTPS destination. Invoice and offer inspection work without outbound access.
