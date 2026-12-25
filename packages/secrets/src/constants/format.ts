/** Prefix of every stored ciphertext; a new format gets a new prefix. */
export const FORMAT_VERSION = "v1";
export const ALGORITHM = "aes-256-gcm";
export const KEY_BYTES = 32;
/** 96-bit IV, the size GCM is designed for. */
export const IV_BYTES = 12;
export const TAG_BYTES = 16;
/** Key ids appear in stored values, so keep them short and plain. */
export const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
