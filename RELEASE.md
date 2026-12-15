## Decoder v0.1.0

A Rust WASM migration of [Bitkarrot’s Decoder](https://github.com/bitkarrot/decoder). Inspect BOLT11 invoices, BOLT12 offers, Bech32 LNURLs and Lightning Addresses. Provider fields and callbacks display as text. Decoder has no wallet permissions and never initiates a payment.

Requires [LNbits development commit 2b9cbbbd](https://github.com/lnbits/lnbits/commit/2b9cbbbd4a6a179c1669b3efc7d209251c32fa5d). Released v1.7.1 lacks the required HTTPS grant. Install the attached runtime ZIP and verify SHA256SUMS. For remote inspection approve individual providers or explicitly allow any public HTTPS destination. Invoice and offer inspection work without outbound access.
