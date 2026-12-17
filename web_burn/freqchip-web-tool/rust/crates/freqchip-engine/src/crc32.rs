const CRC32_POLY: u32 = 0xEDB88320;

const CRC32_TABLE: [u32; 256] = {
    let mut table = [0u32; 256];
    let mut i = 0usize;
    while i < 256 {
        let mut c = i as u32;
        let mut j = 0;
        while j < 8 {
            c = if c & 1 != 0 {
                CRC32_POLY ^ (c >> 1)
            } else {
                c >> 1
            };
            j += 1;
        }
        table[i] = c;
        i += 1;
    }
    table
};

pub fn crc32(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFFFFFF;
    for &byte in data {
        let index = ((crc ^ byte as u32) & 0xFF) as usize;
        crc = CRC32_TABLE[index] ^ (crc >> 8);
    }
    crc ^ 0xFFFFFFFF
}

pub fn verify(data: &[u8], expected: u32) -> bool {
    crc32(data) == expected
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_empty_input() {
        assert_eq!(crc32(&[]), 0x00000000);
    }

    #[test]
    fn test_known_vector() {
        assert_eq!(crc32(b"123456789"), 0xCBF43926);
    }

    #[test]
    fn test_single_byte() {
        let result = crc32(&[0x00]);
        assert_ne!(result, 0);
    }

    #[test]
    fn test_verify_pass() {
        let data = b"hello";
        let c = crc32(data);
        assert!(verify(data, c));
    }

    #[test]
    fn test_verify_fail() {
        assert!(!verify(b"hello", 0xDEADBEEF));
    }
}
