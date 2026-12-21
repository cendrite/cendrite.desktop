import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'crypto';
import nacl from 'tweetnacl';
import { mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { uuidToBytes } from './LedgerCodec.js';

export const STORE_SIZES = [16 * 1024, 32 * 1024, 64 * 1024, 128 * 1024, 256 * 1024, 512 * 1024, 1024 * 1024];
export const DATA_KEY_BYTES = 32;
export const PROFILE_KEY_BYTES = 32;

const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const LENGTH_HEADER_BYTES = 4;
const OVERHEAD_BYTES = IV_BYTES + GCM_TAG_BYTES + LENGTH_HEADER_BYTES;

const DOMAIN_PREFIX = Buffer.from('store-v1', 'ascii');
const RECOVERY_KEY_INFO = 'cendrite-store-recovery-v1';

export function generateDataKey(): Buffer {
    return randomBytes(DATA_KEY_BYTES);
}

export function generateProfileKey(): Buffer {
    return randomBytes(PROFILE_KEY_BYTES);
}

export function hashStoreDocument(plaintext: Buffer): string {
    return createHash('sha256').update(plaintext).digest('hex');
}

export function deriveStoreRecoveryKey(words: string[]): nacl.BoxKeyPair {
    const entropy = mnemonicToEntropy(words.join(' '), wordlist);
    const seed = new Uint8Array(hkdfSync('sha256', entropy, new Uint8Array(0), RECOVERY_KEY_INFO, nacl.box.secretKeyLength));
    const keyPair = nacl.box.keyPair.fromSecretKey(seed);
    seed.fill(0);
    entropy.fill(0);
    return keyPair;
}

export function sealDataKey(dataKey: Buffer, recoveryPublicKey: Buffer): Buffer {
    if (dataKey.length !== DATA_KEY_BYTES) throw new Error('Invalid data key length');

    const ephemeral = nacl.box.keyPair();
    const nonce = randomBytes(nacl.box.nonceLength);
    const sealed = nacl.box(dataKey, nonce, recoveryPublicKey, ephemeral.secretKey);
    ephemeral.secretKey.fill(0);

    return Buffer.concat([Buffer.from(ephemeral.publicKey), nonce, Buffer.from(sealed)]);
}

export function openDataKey(recoveryBox: Buffer, recoveryKey: nacl.BoxKeyPair): Buffer {
    const ephemeralPublicKey = recoveryBox.subarray(0, nacl.box.publicKeyLength);
    const nonce = recoveryBox.subarray(nacl.box.publicKeyLength, nacl.box.publicKeyLength + nacl.box.nonceLength);
    const sealed = recoveryBox.subarray(nacl.box.publicKeyLength + nacl.box.nonceLength);

    const dataKey = nacl.box.open(sealed, nonce, ephemeralPublicKey, recoveryKey.secretKey);
    if (!dataKey) throw new Error('Could not open the recovery box');

    return Buffer.from(dataKey);
}

export function encryptStore(dataKey: Buffer, userId: string, version: number, plaintext: Buffer): Buffer {
    if (dataKey.length !== DATA_KEY_BYTES) throw new Error('Invalid data key length');

    const size = STORE_SIZES.find((s) => plaintext.length + OVERHEAD_BYTES <= s);
    if (size === undefined) throw new Error('The account store is too large');

    const padded = Buffer.alloc(size - IV_BYTES - GCM_TAG_BYTES);
    padded.writeUInt32BE(plaintext.length, 0);
    plaintext.copy(padded, LENGTH_HEADER_BYTES);

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', dataKey, iv);
    cipher.setAAD(additionalData(userId, version));

    const ciphertext = Buffer.concat([cipher.update(padded), cipher.final()]);

    return Buffer.concat([iv, ciphertext, cipher.getAuthTag()]);
}

export function decryptStore(dataKey: Buffer, userId: string, version: number, payload: Buffer): Buffer {
    if (dataKey.length !== DATA_KEY_BYTES) throw new Error('Invalid data key length');
    if (payload.length < OVERHEAD_BYTES) throw new Error('Malformed account store');

    const iv = payload.subarray(0, IV_BYTES);
    const tag = payload.subarray(payload.length - GCM_TAG_BYTES);
    const ciphertext = payload.subarray(IV_BYTES, payload.length - GCM_TAG_BYTES);

    const decipher = createDecipheriv('aes-256-gcm', dataKey, iv);
    decipher.setAAD(additionalData(userId, version));
    decipher.setAuthTag(tag);

    const padded = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const length = padded.readUInt32BE(0);
    if (length > padded.length - LENGTH_HEADER_BYTES) throw new Error('Malformed account store');

    return padded.subarray(LENGTH_HEADER_BYTES, LENGTH_HEADER_BYTES + length);
}

function additionalData(userId: string, version: number): Buffer {
    const versionBytes = Buffer.alloc(4);
    versionBytes.writeInt32BE(version, 0);

    return Buffer.concat([DOMAIN_PREFIX, uuidToBytes(userId), versionBytes]);
}
