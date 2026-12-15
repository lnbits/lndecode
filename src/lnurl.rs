//! Read metadata once. The host enforces approved origins, DNS and public IPs.
//! Provider-supplied callbacks and invoices are just fields in the response.
use bech32::primitives::decode::CheckedHrpstring;
use lightning_invoice::Bolt11Bech32;
use serde_json::{Value, json};

pub(super) fn inspect(raw: &str, get: impl FnOnce(String) -> (u16, String)) -> Value {
    let (kind, url) = if let Some((name, domain)) = raw.split_once('@') {
        if !valid_name(name) || !valid_authority(domain) {
            return json!({"error":"Invalid Lightning Address."});
        }
        (
            "address",
            format!("https://{domain}/.well-known/lnurlp/{name}"),
        )
    } else {
        let Some(url) = decode_url(raw) else {
            return json!({"error":"Invalid LNURL. A public HTTPS URL is required."});
        };
        ("lnurl", url)
    };
    if url.len() > 2048 {
        return json!({"error":"Metadata URL exceeds the LNbits limit of 2048 bytes."});
    }
    let (status, body) = get(url);
    if !(200..300).contains(&status) {
        return json!({"error":format!("Metadata request failed (HTTP {status}).")});
    }
    let Ok(data) = serde_json::from_str::<Value>(&body) else {
        return json!({"error":"Provider did not return valid JSON."});
    };
    if !data.is_object() && !data.is_array() {
        return json!({"error":"Expected a JSON object or array."});
    }
    // Keep untrusted fields separate from the bridge's ok, error and data keys.
    json!({"type":kind, "response":data})
}

fn valid_name(name: &str) -> bool {
    !matches!(name, "" | "." | "..")
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"-_.+".contains(&c))
}

fn decode_url(raw: &str) -> Option<String> {
    // Bolt11Bech32 is standard Bech32 with room for URLs longer than 1023 bytes.
    let encoded = CheckedHrpstring::new::<Bolt11Bech32>(raw).ok()?;
    let bytes = encoded.byte_iter().collect::<Vec<_>>();
    // Reject non-canonical trailing bits, which byte_iter discards.
    let canonical =
        bech32::encode::<Bolt11Bech32>(bech32::Hrp::parse("lnurl").ok()?, &bytes).ok()?;
    if !raw.eq_ignore_ascii_case(&canonical) {
        return None;
    }
    let url = String::from_utf8(bytes).ok()?;
    if !url.get(..8)?.eq_ignore_ascii_case("https://")
        || url
            .bytes()
            .any(|c| !c.is_ascii_graphic() || matches!(c, b'\\' | b'#'))
        || !valid_authority(url[8..].split(['/', '?']).next()?)
    {
        return None;
    }
    Some(url)
}

// Only accept host[:port]. The HTTP import performs the network checks.
fn valid_authority(authority: &str) -> bool {
    let host = match authority.rsplit_once(':') {
        Some((host, port)) if !authority.ends_with(']') => {
            if !port.bytes().all(|c| c.is_ascii_digit()) || !matches!(port.parse::<u16>(), Ok(1..))
            {
                return false;
            }
            host
        }
        _ => authority,
    };
    if let Some(ip) = host.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
        return ip.parse::<std::net::Ipv6Addr>().is_ok();
    }
    host.len() <= 253
        && host.contains('.')
        && host.split('.').all(|label| {
            (1..=63).contains(&label.len())
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || c == b'-')
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use bech32::{Bech32m, Hrp};

    fn encode(url: &str) -> String {
        bech32::encode::<Bolt11Bech32>(Hrp::parse("lnurl").unwrap(), url.as_bytes()).unwrap()
    }

    fn input(data: &str) -> String {
        json!({"data":data}).to_string()
    }

    #[test]
    fn address_keeps_profile_and_untrusted_fields() {
        let fields = json!({"callback":"https://other.example.com/pay","error":"<script>","data":[{},null],"ok":true});
        let reply = crate::decode_with(
            &input("Lightning:Alice+test@wallet.example.com:8443"),
            |url| {
                assert_eq!(
                    url,
                    "https://wallet.example.com:8443/.well-known/lnurlp/Alice+test"
                );
                (200, fields.to_string())
            },
        );
        assert_eq!(reply, json!({"type":"address","response":fields}));
    }

    #[test]
    fn bech32_preserves_path_case_query_and_limit() {
        let base = "https://provider.example.com/a?user=A%20B&key=";
        let url = format!("{base}{}", "x".repeat(2048 - base.len()));
        let raw = encode(&url);
        for value in [raw.clone(), format!("LIGHTNING://{}", raw.to_uppercase())] {
            let reply = crate::decode_with(&input(&value), |target| {
                assert_eq!(target, url);
                (
                    200,
                    r#"{"tag":"withdrawRequest","maxWithdrawable":5000}"#.into(),
                )
            });
            assert_eq!(reply["type"], "lnurl");
            assert_eq!(reply["response"]["maxWithdrawable"], 5000);
        }
        assert!(crate::decode(&input(&encode(&(url + "x"))))["error"].is_string());
        assert!(
            crate::decode(&input(&format!("{}@example.org", "x".repeat(2020))))["error"]
                .is_string()
        );
    }

    #[test]
    fn invalid_encodings_never_connect() {
        let url = "https://wallet.example.org/lnurl";
        let value = encode(url);
        for raw in [
            value.replacen('l', "L", 1),
            value + "q",
            bech32::encode::<Bech32m>(Hrp::parse("lnurl").unwrap(), url.as_bytes()).unwrap(),
            encode("http://wallet.example.org/path"),
            encode("https://user:pass@wallet.example.org/"),
            encode("https://wallet.example.org/#secret"),
            encode("https://wallet.example.org/\n"),
            encode("https://wallet.example.org\\@another.example.org"),
            encode("https://wallet.example.org:65536/"),
            encode("https://localhost/"),
        ] {
            assert!(crate::decode(&input(&raw))["error"].is_string());
        }
    }

    #[test]
    fn invalid_addresses_never_connect() {
        for raw in [
            "@example.org",
            "alice@localhost",
            "alice@@a.test",
            "alice@a..test",
            "alice@wallet.test:0",
            "alice@wallet.test/x",
            "alice@wallet.test?x",
            "..@wallet.test",
            "bob%2F..@a.test",
            "x#frag@a.test",
            "alice@wallet.test:abc",
            "alice@-label.test",
            "a b@a.test",
        ] {
            assert!(crate::decode(&input(raw))["error"].is_string());
        }
    }

    #[test]
    fn errors_do_not_echo_remote_bodies_or_follow_redirects() {
        for (status, body) in [
            (302, r#"{"location":"sensitive"}"#),
            (500, "sensitive"),
            (200, "<p>sensitive</p>"),
            (200, "true"),
        ] {
            let reply = inspect("name@example.org", |_| (status, body.into()));
            assert!(reply["error"].is_string());
            assert!(!reply.to_string().contains("sensitive"));
        }
    }
}
