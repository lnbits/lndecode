//! BOLT12 metadata, matching LNbits' utils/bolt12.py. The decoder only
//! inspects offers. It never requests an invoice or initiates a payment.
use serde_json::{Value, json};

pub(super) fn decode(raw: &str) -> Option<Value> {
    let offer = raw.split('+').map(str::trim_start).collect::<String>();
    if offer.len() < 10
        || (offer.bytes().any(|c| c.is_ascii_lowercase())
            && offer.bytes().any(|c| c.is_ascii_uppercase()))
    {
        return None;
    }
    let offer = offer.to_ascii_lowercase();
    let data = unpack(offer.strip_prefix("lno1")?)?;
    let mut fields = metadata(&data)?;
    fields["type"] = json!("bolt12_offer");
    fields["offer"] = json!(offer);
    Some(fields)
}

// Offers use the Bech32 alphabet without a checksum. The final partial
// byte must contain fewer than five unconsumed bits, all zero.
fn unpack(data: &str) -> Option<Vec<u8>> {
    const ALPHABET: &[u8] = b"qpzry9x8gf2tvdw0s3jn54khce6mua7l";
    let mut bytes = Vec::with_capacity(data.len() * 5 / 8);
    let mut bits = 0;
    let mut acc = 0u16;
    for c in data.bytes() {
        let value = ALPHABET.iter().position(|v| *v == c)?;
        acc = (acc << 5) | value as u16;
        bits += 5;
        if bits >= 8 {
            bits -= 8;
            bytes.push((acc >> bits) as u8);
            acc &= (1 << bits) - 1;
        }
    }
    (bits < 5 && acc == 0).then_some(bytes)
}

fn metadata(mut data: &[u8]) -> Option<Value> {
    let mut result = json!({"currency":null,"amount":null,"description":null});
    let mut previous = None;
    while !data.is_empty() {
        let kind = bigsize(&mut data)?;
        if previous.is_some_and(|last| kind <= last) {
            return None;
        }
        previous = Some(kind);
        let len = usize::try_from(bigsize(&mut data)?).ok()?;
        let (field, remaining) = data.split_at_checked(len)?;
        data = remaining;
        match kind {
            6 if len == 3 && field.iter().all(u8::is_ascii_uppercase) => {
                result["currency"] = json!(std::str::from_utf8(field).ok()?)
            }
            8 if (1..=8).contains(&len) && field[0] != 0 => {
                result["amount"] = json!(integer(field))
            }
            6 | 8 => return None,
            10 => result["description"] = json!(std::str::from_utf8(field).ok()?),
            _ => (),
        }
    }
    Some(result)
}

fn bigsize(data: &mut &[u8]) -> Option<u64> {
    let (&prefix, rest) = data.split_first()?;
    let (size, min) = match prefix {
        253 => (2, 253),
        254 => (4, 65_536),
        255 => (8, 1u64 << 32),
        _ => {
            *data = rest;
            return Some(u64::from(prefix));
        }
    };
    let (encoded, rest) = rest.split_at_checked(size)?;
    *data = rest;
    let n = integer(encoded);
    (n >= min).then_some(n)
}

fn integer(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0, |acc, &b| acc << 8 | u64::from(b))
}

#[cfg(test)]
mod tests {
    use super::*;
    // From the BOLT12 test vectors used by LNbits tests/helpers.py.
    const OFFER: &str = "lno1qcp4256ypqpzwyq2p32x2um5ypmx2cm5dae8x93pqthvwfzadd7jejes8q9lhc4rvjxd022zv5l44g6qah82ru5rdpnpj";

    #[test]
    fn wrapped_currency_offer() {
        let wrapped = format!("{}+\n  {}", &OFFER[..20], &OFFER[20..]).to_uppercase();
        let data =
            crate::decode(&json!({"data":format!("lightning://{wrapped}?foo=bar")}).to_string());
        assert_eq!(
            data,
            json!({"type":"bolt12_offer","offer":OFFER,"amount":10000,"currency":"USD","description":"Test vectors"})
        );
    }
    #[test]
    fn malformed_offers() {
        for invalid in [
            OFFER.to_owned() + "p",
            OFFER.replacen("lno", "LNO", 1),
            "lno1qcp!256y".into(),
        ] {
            assert!(decode(&invalid).is_none());
        }
        for bytes in [
            &[8, 1, 1, 8, 1, 2][..],
            &[8, 2, 0, 1],
            &[6, 3, b'u', b's', b'd'],
            &[10, 1, 255],
            &[10, 2, 42],
            &[253, 0, 8, 1, 7],
            &[10, 255, 255, 255, 255, 255, 255, 255, 255, 255],
            &[254, 0, 1],
        ] {
            assert!(metadata(bytes).is_none());
        }
    }
    #[test]
    fn unknown_tags_and_unsigned_amount_limit() {
        let value = metadata(&[
            8, 8, 255, 255, 255, 255, 255, 255, 255, 255, 253, 1, 0, 1, 35,
        ])
        .unwrap();
        assert_eq!(value["amount"], u64::MAX);
        assert!(value["description"].is_null());
        assert!(value["currency"].is_null());
    }
}
