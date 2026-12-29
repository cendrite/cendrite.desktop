import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';

export const PROFILE_PADDED_BYTES = 512;

const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const LENGTH_HEADER_BYTES = 4;
const KEY_BYTES = 32;

const VERSION_INFO = 'cendrite-profile-version-v1';
const ENCRYPTION_INFO = 'cendrite-profile-encryption-v1';
const AVATAR_ENCRYPTION_INFO = 'cendrite-profile-avatar-v1';
const DOMAIN_PREFIX = Buffer.from('profile-v1', 'ascii');
const AVATAR_DOMAIN_PREFIX = Buffer.from('profile-avatar-v1', 'ascii');

export function deriveProfileVersion(profileKey: Buffer): string {
    return Buffer.from(hkdfSync('sha256', profileKey, new Uint8Array(0), VERSION_INFO, KEY_BYTES)).toString('hex');
}

export function encryptProfile(profileKey: Buffer, plaintext: Buffer): Buffer {
    if (plaintext.length + LENGTH_HEADER_BYTES > PROFILE_PADDED_BYTES) throw new Error('The profile is too large');

    const padded = Buffer.alloc(PROFILE_PADDED_BYTES);
    padded.writeUInt32BE(plaintext.length, 0);
    plaintext.copy(padded, LENGTH_HEADER_BYTES);

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey(profileKey), iv);
    cipher.setAAD(additionalData(profileKey));

    const ciphertext = Buffer.concat([cipher.update(padded), cipher.final()]);

    return Buffer.concat([iv, ciphertext, cipher.getAuthTag()]);
}

export function decryptProfile(profileKey: Buffer, payload: Buffer): Buffer {
    if (payload.length < IV_BYTES + GCM_TAG_BYTES + LENGTH_HEADER_BYTES) throw new Error('Malformed profile');

    const iv = payload.subarray(0, IV_BYTES);
    const tag = payload.subarray(payload.length - GCM_TAG_BYTES);
    const ciphertext = payload.subarray(IV_BYTES, payload.length - GCM_TAG_BYTES);

    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(profileKey), iv);
    decipher.setAAD(additionalData(profileKey));
    decipher.setAuthTag(tag);

    const padded = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const length = padded.readUInt32BE(0);
    if (length > padded.length - LENGTH_HEADER_BYTES) throw new Error('Malformed profile');

    return padded.subarray(LENGTH_HEADER_BYTES, LENGTH_HEADER_BYTES + length);
}

export function encryptAvatar(profileKey: Buffer, avatar: Buffer): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', avatarKey(profileKey), iv);
    cipher.setAAD(avatarAdditionalData(profileKey));

    const ciphertext = Buffer.concat([cipher.update(avatar), cipher.final()]);

    return Buffer.concat([iv, ciphertext, cipher.getAuthTag()]);
}

export function decryptAvatar(profileKey: Buffer, payload: Buffer): Buffer {
    if (payload.length <= IV_BYTES + GCM_TAG_BYTES) throw new Error('Malformed avatar');

    const iv = payload.subarray(0, IV_BYTES);
    const tag = payload.subarray(payload.length - GCM_TAG_BYTES);
    const ciphertext = payload.subarray(IV_BYTES, payload.length - GCM_TAG_BYTES);

    const decipher = createDecipheriv('aes-256-gcm', avatarKey(profileKey), iv);
    decipher.setAAD(avatarAdditionalData(profileKey));
    decipher.setAuthTag(tag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function encryptionKey(profileKey: Buffer): Buffer {
    return Buffer.from(hkdfSync('sha256', profileKey, new Uint8Array(0), ENCRYPTION_INFO, KEY_BYTES));
}

function additionalData(profileKey: Buffer): Buffer {
    return Buffer.concat([DOMAIN_PREFIX, Buffer.from(deriveProfileVersion(profileKey), 'hex')]);
}


function avatarKey(profileKey: Buffer): Buffer {
    return Buffer.from(hkdfSync('sha256', profileKey, new Uint8Array(0), AVATAR_ENCRYPTION_INFO, KEY_BYTES));
}

function avatarAdditionalData(profileKey: Buffer): Buffer {
    return Buffer.concat([AVATAR_DOMAIN_PREFIX, Buffer.from(deriveProfileVersion(profileKey), 'hex')]);
}
