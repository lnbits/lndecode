mod lnurl;
mod offer;

#[cfg(target_arch = "wasm32")]
mod component {
    use serde_json::json;
    wit_bindgen::generate!({path:"wasm/lnbits-extension.wit",world:"lndecode"});
    struct Decoder;
    impl Guest for Decoder {
        fn version(_: String) -> String {
            json!({"version":env!("CARGO_PKG_VERSION")}).to_string()
        }
        fn decode(input: String) -> String {
            use lnbits::extension::host;
            super::decode_with(&input, |url| {
                let result = host::http_request(&host::HttpRequestOptions {
                    method: "GET".into(),
                    url,
                    headers: vec![("Accept".into(), "application/json".into())],
                    body: None,
                });
                (result.status_code, result.body)
            })
            .to_string()
        }
    }
    export!(Decoder);
}

pub fn decode_with(input: &str, get: impl FnOnce(String) -> (u16, String)) -> serde_json::Value {
    use lightning_invoice::Bolt11Invoice;
    use serde_json::{Value, json};
    let Ok(data) = serde_json::from_str::<Value>(input) else {
        return json!({"error":"Invalid request."});
    };
    let raw = data["data"].as_str().unwrap_or("").trim();
    let wrapped = raw
        .get(..10)
        .is_some_and(|p| p.eq_ignore_ascii_case("lightning:"));
    let raw = if wrapped { &raw[10..] } else { raw };
    if raw.len() > 8192 || !raw.is_ascii() {
        return json!({"error":"Invalid input."});
    }
    let raw = if wrapped {
        raw.strip_prefix("//").unwrap_or(raw)
    } else {
        raw
    };
    if raw.contains('@')
        || raw
            .get(..5)
            .is_some_and(|s| s.eq_ignore_ascii_case("lnurl"))
    {
        return lnurl::inspect(raw, get);
    }
    let candidate = if wrapped {
        raw.split(['?', '#']).next().unwrap_or("").trim()
    } else {
        raw
    };
    if candidate
        .get(..3)
        .is_some_and(|prefix| prefix.eq_ignore_ascii_case("lno"))
    {
        return offer::decode(candidate)
            .unwrap_or_else(|| json!({"error":"Invalid BOLT12 offer."}));
    }
    match candidate.parse::<Bolt11Invoice>() {
        Ok(invoice) => fields(invoice),
        Err(_) => json!({"error":"Failed to decode Lightning invoice."}),
    }
}

#[cfg(test)]
fn decode(input: &str) -> serde_json::Value {
    decode_with(input, |_| panic!("Unexpected external lookup"))
}

fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(output, "{byte:02x}");
    }
    output
}

fn fields(invoice: lightning_invoice::Bolt11Invoice) -> serde_json::Value {
    use lightning_invoice::Bolt11InvoiceDescriptionRef;
    use serde_json::{Value, json};
    let mut data = json!({
        "currency":invoice.currency().to_string(),
        "amount_msat":invoice.amount_milli_satoshis().unwrap_or_default(),
        "date":invoice.duration_since_epoch().as_secs(),
        "expiry":invoice.expiry_time().as_secs(),
        "payment_hash":invoice.payment_hash().to_string(),
        "payment_secret":hex(&invoice.payment_secret().0),
        "min_final_cltv_expiry":invoice.min_final_cltv_expiry_delta(),
        "payee":invoice.get_payee_pub_key().to_string()
    });
    let key = match invoice.description() {
        Bolt11InvoiceDescriptionRef::Hash(_) => "description_hash",
        Bolt11InvoiceDescriptionRef::Direct(_) => "description",
    };
    data[key] = json!(invoice.description().to_string());
    if let Some(value) = invoice.payment_metadata() {
        data["metadata"] = json!(hex(value));
    }
    if let Some(address) = invoice.fallback_addresses().first() {
        data["fallback"] = json!(address.to_string());
    }
    if let Some(features) = invoice.features() {
        data["features"] = feature_names(features.le_flags());
    }
    let hints = invoice.route_hints();
    if !hints.is_empty() {
        data["route_hints"] = Value::Array(
            hints
                .into_iter()
                .map(|route| {
                    Value::Array(
                        route
                            .0
                            .into_iter()
                            .map(|hop| {
                                let scid = hop.short_channel_id;
                                json!({"public_key":hop.src_node_id.to_string(),
                   "short_channel_id":format!("{}x{}x{}",scid>>40,(scid>>16)&0xffffff,scid&0xffff),
                   "base_fee":hop.fees.base_msat,"ppm_fee":hop.fees.proportional_millionths,
                   "cltv_expiry_delta":hop.cltv_expiry_delta})
                            })
                            .collect(),
                    )
                })
                .collect(),
        );
    }
    data["signature"] = json!(hex(&invoice
        .into_signed_raw()
        .signature()
        .0
        .serialize_compact()
        .1));
    data
}

fn feature_names(flags: &[u8]) -> serde_json::Value {
    use serde_json::json;
    // Keep the original decoder's feature names and even/odd bit convention.
    const NAMES: [&str; 18] = [
        "option_data_loss_protect",
        "initial_routing_sync",
        "option_upfront_shutdown_script",
        "gossip_queries",
        "var_onion_optin",
        "gossip_queries_ex",
        "option_static_remotekey",
        "payment_secret",
        "basic_mpp",
        "option_support_large_channel",
        "option_anchor_outputs",
        "option_anchors_zero_fee_htlc_tx",
        "option_route_blinding",
        "option_shutdown_anysegwit",
        "option_channel_type",
        "option_scid_alias",
        "option_payment_metadata",
        "option_zeroconf",
    ];
    let mut result = json!({});
    for i in 0..flags.len() * 8 {
        if flags[i / 8] & (1 << (i % 8)) == 0 {
            continue;
        }
        let key = NAMES
            .get(i / 2)
            .map(|name| name.to_string())
            .unwrap_or_else(|| format!("extra_{}", i / 2));
        result[key] = json!(if i % 2 == 0 { "required" } else { "supported" });
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    const INVOICE: &str = include_str!("../dev/invoice.txt");

    #[test]
    fn original_fixture() {
        let value = decode(&json!({"data":format!("  LiGhTnInG:{INVOICE}")}).to_string());
        assert_eq!(value["amount_msat"], 222000);
        assert_eq!(value["currency"], "bc");
        assert_eq!(value["description"], "LNbits");
        assert_eq!(value["route_hints"][0][0]["ppm_fee"], 1000);
        assert_eq!(value["features"]["payment_secret"], "required");
        assert_eq!(value["signature"].as_str().unwrap().len(), 128);
        assert_eq!(
            value["payment_hash"],
            "3fba2edda6f06e02feec21eee108b8f3ad1db95f61ad23f776cc7b762cd967f3"
        );
    }
    #[test]
    fn invalid_or_malformed() {
        for value in ["{", "{}", "[]", r#"{"data":true}"#, r#"{"data":""}"#] {
            assert!(decode(value)["error"].is_string());
        }
        for input in [
            "x".repeat(8193),
            INVOICE.trim().to_owned() + "x",
            "bad🥝".into(),
            "LIGHTNING:".into(),
        ] {
            assert!(decode(&json!({"data":input}).to_string())["error"].is_string());
        }
    }
    #[test]
    fn feature_bit_order() {
        let flags = feature_names(&[2, 1, 0, 0, 0, 1]);
        assert_eq!(
            flags,
            json!({"option_data_loss_protect":"supported","var_onion_optin":"required","extra_20":"required"})
        );
    }
}
