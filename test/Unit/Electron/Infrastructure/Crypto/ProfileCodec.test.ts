import { describe, expect, test } from 'vitest';
import { decryptAvatar, decryptProfile, encryptAvatar, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';

const picture = Buffer.from('a picture of alice');

describe('profile avatar', () => {
    test('decrypts with the profile key it was encrypted with', () => {
        const profileKey = generateProfileKey();

        expect(decryptAvatar(profileKey, encryptAvatar(profileKey, picture))).toEqual(picture);
    });

    test('does not decrypt with another profile key', () => {
        const encrypted = encryptAvatar(generateProfileKey(), picture);

        expect(() => decryptAvatar(generateProfileKey(), encrypted)).toThrow();
    });

    test('refuses a tampered avatar', () => {
        const profileKey = generateProfileKey();
        const encrypted = encryptAvatar(profileKey, picture);
        encrypted[20] ^= 1;

        expect(() => decryptAvatar(profileKey, encrypted)).toThrow();
    });

    test('an avatar and the name document cannot be read as each other', () => {
        const profileKey = generateProfileKey();
        const document = Buffer.from(JSON.stringify({ name: 'Alice' }));

        expect(() => decryptProfile(profileKey, encryptAvatar(profileKey, document))).toThrow();
        expect(() => decryptAvatar(profileKey, encryptProfile(profileKey, document))).toThrow();
    });
});
