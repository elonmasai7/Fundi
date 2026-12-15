//! Bounded format-v1 message reader and canonical encoder.

use super::{
    condition_code, decode_condition, decode_disposition, decode_hazard, decode_reason,
    disposition_code, hazard_code, reason_code, validate_record, ConfidenceBp,
    CustodyError, Digest32, Disposition, HazardCode, IssuedDay, MinorUnits, PassportRecord,
    PublicKey32, ReasonCode, RecordInputs, BASIS_POINTS_MAX, DIGEST_BYTES, DOMAIN_PREFIX,
    DOMAIN_TAG, MAX_ENVELOPE_BYTES, MAX_HAZARDS, MIN_MESSAGE_BYTES, PUBLIC_KEY_BYTES,
    CURRENCY_CODE_BYTES, MAX_CLASS_ID_BYTES, MAX_VERSION_STRING_BYTES, REGION_CODE_BYTES,
    SIGNATURE_BYTES,
};

struct Writer(Vec<u8>);

impl Writer {
    fn new() -> Self {
        Self(Vec::new())
    }

    fn push(&mut self, value: u8) {
        self.0.push(value);
    }

    fn extend(&mut self, value: &[u8]) {
        self.0.extend_from_slice(value);
    }

    fn string(&mut self, value: &str, maximum: usize) -> Result<(), CustodyError> {
        let bytes = value.as_bytes();
        if bytes.is_empty() || bytes.len() > maximum {
            return Err(CustodyError::FieldTooLong);
        }
        self.push(bytes.len() as u8);
        self.extend(bytes);
        Ok(())
    }

    fn finish(self) -> Vec<u8> {
        self.0
    }
}

struct Reader<'a> {
    bytes: &'a [u8],
    offset: usize,
}

impl<'a> Reader<'a> {
    fn new(bytes: &'a [u8]) -> Self {
        Self { bytes, offset: 0 }
    }

    fn read(&mut self, count: usize) -> Result<&'a [u8], CustodyError> {
        let end = self
            .offset
            .checked_add(count)
            .ok_or(CustodyError::MalformedEnvelope)?;
        let result = self
            .bytes
            .get(self.offset..end)
            .ok_or(CustodyError::MalformedEnvelope)?;
        self.offset = end;
        Ok(result)
    }

    fn u8(&mut self) -> Result<u8, CustodyError> {
        self.read(1)?
            .first()
            .copied()
            .ok_or(CustodyError::MalformedEnvelope)
    }

    fn u16(&mut self) -> Result<u16, CustodyError> {
        let bytes: [u8; 2] = self
            .read(2)?
            .try_into()
            .map_err(|_| CustodyError::MalformedEnvelope)?;
        Ok(u16::from_be_bytes(bytes))
    }

    fn u32(&mut self) -> Result<u32, CustodyError> {
        let bytes: [u8; 4] = self
            .read(4)?
            .try_into()
            .map_err(|_| CustodyError::MalformedEnvelope)?;
        Ok(u32::from_be_bytes(bytes))
    }

    fn i64(&mut self) -> Result<i64, CustodyError> {
        let bytes: [u8; 8] = self
            .read(8)?
            .try_into()
            .map_err(|_| CustodyError::MalformedEnvelope)?;
        Ok(i64::from_be_bytes(bytes))
    }

    fn string(&mut self, maximum: usize) -> Result<String, CustodyError> {
        let length = usize::from(self.u8()?);
        if length == 0 {
            return Err(CustodyError::InvalidCharset);
        }
        if length > maximum {
            return Err(CustodyError::FieldTooLong);
        }
        let value = std::str::from_utf8(self.read(length)?)
            .map_err(|_| CustodyError::InvalidCharset)?;
        if !value.is_ascii() {
            return Err(CustodyError::InvalidCharset);
        }
        Ok(value.to_owned())
    }
}

/// Encode a validated record using the exact format-v1 canonical field order.
///
/// # Inputs
/// `record` is constructed through `PassportRecord::new`.
/// # Outputs
/// Returns the exact canonical message bytes without the detached signature.
/// # Errors
/// Returns a typed error when a field violates its format-v1 invariant or size cap.
/// # Invariants
/// Integer fields are big-endian and the field sequence never varies.
pub fn encode_message(record: &PassportRecord) -> Result<Vec<u8>, CustodyError> {
    validate_record(record)?;
    let mut writer = Writer::new();
    writer.extend(DOMAIN_TAG);
    writer.extend(record.signer_public_key.as_bytes());
    writer.string(&record.engine_version, MAX_VERSION_STRING_BYTES)?;
    writer.extend(record.region.as_bytes());
    writer.string(&record.pack_version, MAX_VERSION_STRING_BYTES)?;
    writer.extend(record.pack_digest.as_bytes());
    writer.extend(&record.issued_day.0.to_be_bytes());
    writer.string(&record.class_id, MAX_CLASS_ID_BYTES)?;
    writer.push(condition_code(record.condition));
    writer.extend(&record.confidence_bp.0.to_be_bytes());
    encode_swelling(&mut writer, record.swollen_battery_bp);
    encode_decision(&mut writer, record);

    let message = writer.finish();
    if message.len() + SIGNATURE_BYTES > MAX_ENVELOPE_BYTES {
        return Err(CustodyError::FieldTooLong);
    }
    Ok(message)
}

fn encode_swelling(writer: &mut Writer, value: Option<ConfidenceBp>) {
    match value {
        None => writer.push(0),
        Some(score) => {
            writer.push(1);
            writer.extend(&score.0.to_be_bytes());
        }
    }
}

fn encode_decision(writer: &mut Writer, record: &PassportRecord) {
    writer.push(disposition_code(record.disposition));
    writer.extend(&record.value_minor.0.to_be_bytes());
    writer.extend(record.currency.as_bytes());
    writer.push(record.hazards.len() as u8);
    for hazard in &record.hazards {
        writer.push(hazard_code(*hazard));
    }
    writer.push(reason_code(record.reason));
}

/// Decode a message strictly, consume every byte, and enforce canonical re-encoding.
///
/// # Inputs
/// `message` contains only the signed message bytes, without its 64-byte signature.
/// # Outputs
/// Returns a validated record with no unconsumed bytes.
/// # Errors
/// Returns the matching typed error for malformed, non-canonical, or invalid fields.
/// # Invariants
/// Successful decoding always passes byte-for-byte canonical re-encoding.
pub fn decode_message(message: &[u8]) -> Result<PassportRecord, CustodyError> {
    if message.len() < MIN_MESSAGE_BYTES
        || message.len() + SIGNATURE_BYTES > MAX_ENVELOPE_BYTES
    {
        return Err(CustodyError::MalformedEnvelope);
    }
    let mut reader = Reader::new(message);
    decode_domain(&mut reader)?;
    let record = decode_record_fields(&mut reader)?;
    if reader.offset != message.len() {
        return Err(CustodyError::TrailingBytes);
    }
    if encode_message(&record)? != message {
        return Err(CustodyError::NonCanonical);
    }
    Ok(record)
}

fn decode_domain(reader: &mut Reader<'_>) -> Result<(), CustodyError> {
    let domain = reader.read(DOMAIN_TAG.len())?;
    if domain.starts_with(DOMAIN_PREFIX) && domain != DOMAIN_TAG {
        return Err(CustodyError::UnsupportedVersion);
    }
    if domain != DOMAIN_TAG {
        return Err(CustodyError::MalformedEnvelope);
    }
    Ok(())
}

fn decode_record_fields(reader: &mut Reader<'_>) -> Result<PassportRecord, CustodyError> {
    let public_key = PublicKey32::new(reader.read(PUBLIC_KEY_BYTES)?)?;
    let engine_version = reader.string(MAX_VERSION_STRING_BYTES)?;
    let region = decode_fixed_string(reader, REGION_CODE_BYTES)?;
    let pack_version = reader.string(MAX_VERSION_STRING_BYTES)?;
    let pack_digest = Digest32::new(reader.read(DIGEST_BYTES)?)?;
    let issued_day = IssuedDay(reader.u32()?);
    let class_id = reader.string(MAX_CLASS_ID_BYTES)?;
    let condition = decode_condition(reader.u8()?)?;
    let confidence_bp = decode_score(reader.u16()?)?;
    let swelling = decode_swelling(reader)?;
    let (disposition, value_minor, currency, hazards, reason) = decode_decision(reader)?;
    PassportRecord::new(
        public_key,
        RecordInputs {
            engine_version,
            region,
            pack_version,
            pack_digest,
            issued_day,
            class_id,
            condition,
            confidence_bp,
            swollen_battery_bp: swelling,
            disposition,
            value_minor,
            currency,
            hazards,
            reason,
        },
    )
}

fn decode_fixed_string(reader: &mut Reader<'_>, count: usize) -> Result<String, CustodyError> {
    std::str::from_utf8(reader.read(count)?)
        .map(str::to_owned)
        .map_err(|_| CustodyError::InvalidCharset)
}

fn decode_score(value: u16) -> Result<ConfidenceBp, CustodyError> {
    if value > BASIS_POINTS_MAX {
        return Err(CustodyError::ValueOutOfRange);
    }
    Ok(ConfidenceBp(value))
}

fn decode_swelling(reader: &mut Reader<'_>) -> Result<Option<ConfidenceBp>, CustodyError> {
    match reader.u8()? {
        0 => Ok(None),
        1 => decode_score(reader.u16()?).map(Some),
        _ => Err(CustodyError::InvalidFlag),
    }
}

fn decode_decision(
    reader: &mut Reader<'_>,
) -> Result<(Disposition, MinorUnits, String, Vec<HazardCode>, ReasonCode), CustodyError> {
    let disposition = decode_disposition(reader.u8()?)?;
    let value = reader.i64()?;
    if value < 0 {
        return Err(CustodyError::NegativeValue);
    }
    let currency = decode_fixed_string(reader, CURRENCY_CODE_BYTES)?;
    let hazards = decode_hazards(reader)?;
    let reason = decode_reason(reader.u8()?)?;
    Ok((disposition, MinorUnits(value), currency, hazards, reason))
}

fn decode_hazards(reader: &mut Reader<'_>) -> Result<Vec<HazardCode>, CustodyError> {
    let count = usize::from(reader.u8()?);
    if count > MAX_HAZARDS {
        return Err(CustodyError::ValueOutOfRange);
    }
    let mut hazards = Vec::with_capacity(count);
    let mut previous = 0;
    for _ in 0..count {
        let code = reader.u8()?;
        let hazard = decode_hazard(code)?;
        if code <= previous {
            return Err(CustodyError::HazardsNotCanonical);
        }
        hazards.push(hazard);
        previous = code;
    }
    Ok(hazards)
}
