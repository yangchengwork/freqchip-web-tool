use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourcePackage {
    pub format_version: u32,
    pub chip_id: String,
    pub chip_name: String,
    pub ramcode: RamcodeData,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RamcodeData {
    pub handshake: String,
    pub bps_index: u8,
    pub max_packet_size: u32,
    pub flash_start_address: u32,
    pub flash_support_chip_erase: bool,
    pub flash_unprotect: RamcodeEntry,
    pub flash_protect: RamcodeEntry,
    pub use_ramcode_crc32: bool,
    pub crc32_ramcode: Option<RamcodeEntry>,
    pub crc32_ramcode_load_size_address: u32,
    pub crc32_result_address: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RamcodeEntry {
    #[serde(with = "serde_bytes")]
    pub bytes: Vec<u8>,
    pub download_address: u32,
    pub execution_address: u32,
    pub crc32: u32,
}

impl ResourcePackage {
    pub fn validate(&self) -> Result<(), Vec<String>> {
        let mut errors = Vec::new();

        if !crate::crc32::verify(&self.ramcode.flash_unprotect.bytes, self.ramcode.flash_unprotect.crc32) {
            errors.push("flash_unprotect CRC32 mismatch".into());
        }
        if !crate::crc32::verify(&self.ramcode.flash_protect.bytes, self.ramcode.flash_protect.crc32) {
            errors.push("flash_protect CRC32 mismatch".into());
        }
        if let Some(ref crc_rc) = self.ramcode.crc32_ramcode {
            if !crate::crc32::verify(&crc_rc.bytes, crc_rc.crc32) {
                errors.push("crc32_ramcode CRC32 mismatch".into());
            }
        }

        if errors.is_empty() { Ok(()) } else { Err(errors) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_entry(data: &[u8]) -> RamcodeEntry {
        RamcodeEntry {
            bytes: data.to_vec(),
            download_address: 0x2000_0000,
            execution_address: 0x2000_0000,
            crc32: crate::crc32::crc32(data),
        }
    }

    fn make_package() -> ResourcePackage {
        ResourcePackage {
            format_version: 1,
            chip_id: "FR303x".into(),
            chip_name: "FR303x Test".into(),
            ramcode: RamcodeData {
                handshake: "freqchip".into(),
                bps_index: 11,
                max_packet_size: 256,
                flash_start_address: 0,
                flash_support_chip_erase: true,
                flash_unprotect: make_entry(&[0x01, 0x02, 0x03]),
                flash_protect: make_entry(&[0x04, 0x05]),
                use_ramcode_crc32: false,
                crc32_ramcode: None,
                crc32_ramcode_load_size_address: 0x2000_1000,
                crc32_result_address: 0x2000_2000,
            },
            created_at: "2026-01-01T00:00:00Z".into(),
        }
    }

    #[test]
    fn test_validate_ok() {
        let pkg = make_package();
        assert!(pkg.validate().is_ok());
    }

    #[test]
    fn test_validate_bad_crc() {
        let mut pkg = make_package();
        pkg.ramcode.flash_unprotect.crc32 = 0xDEADBEEF;
        let errors = pkg.validate().unwrap_err();
        assert_eq!(errors.len(), 1);
        assert!(errors[0].contains("flash_unprotect"));
    }

    #[test]
    fn test_validate_with_crc32_ramcode() {
        let mut pkg = make_package();
        pkg.ramcode.use_ramcode_crc32 = true;
        pkg.ramcode.crc32_ramcode = Some(make_entry(&[0xAA, 0xBB]));
        assert!(pkg.validate().is_ok());
    }

    #[test]
    fn test_validate_crc32_ramcode_bad() {
        let mut pkg = make_package();
        pkg.ramcode.use_ramcode_crc32 = true;
        let mut entry = make_entry(&[0xAA, 0xBB]);
        entry.crc32 = 0;
        pkg.ramcode.crc32_ramcode = Some(entry);
        let errors = pkg.validate().unwrap_err();
        assert!(errors[0].contains("crc32_ramcode"));
    }
}
