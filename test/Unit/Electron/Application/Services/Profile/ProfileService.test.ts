import { describe, expect, test, vi } from 'vitest';
import { ProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { decryptAvatar, decryptProfile, deriveProfileVersion, encryptAvatar, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { SaveProfileRequest } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const picture = Buffer.from('a picture of alice');

function setup(stored: { name: string; avatar: Buffer | null } = { name: 'Alice', avatar: picture }) {
    const profileKey = generateProfileKey();
    const user = { username: 'Alice', userTag: 'encrypted-tag', avatarKey: null as string | null };

    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ profileKey: profileKey.toString('base64') })) };
    const profileProvider = {
        getProfile: vi.fn(async (_version: string) => Result.success({
            ciphertext: encryptProfile(profileKey, Buffer.from(JSON.stringify({ name: stored.name }))).toString('base64'),
            avatar: stored.avatar ? encryptAvatar(profileKey, stored.avatar).toString('base64') : null,
        })),
        saveProfile: vi.fn(async (_req: SaveProfileRequest) => Result.success()),
    };
    const userRepository = { get: vi.fn(async () => user), update: vi.fn(async () => undefined) };
    const avatarRepository = { save: vi.fn(async (_tag: string, bytes: Buffer | null) => (bytes ? 'avatar-key' : null)) };

    const sut = new ProfileService(accountStoreService as never, profileProvider as never, userRepository as never, avatarRepository as never);

    return { sut, profileKey, user, profileProvider, userRepository, avatarRepository };
}

describe('reading a profile', () => {
    test('reads the name and avatar under the version the key derives', async () => {
        const { sut, profileKey, profileProvider } = setup();

        const result = await sut.readProfile(profileKey.toString('base64'));

        expect(profileProvider.getProfile).toHaveBeenCalledWith(deriveProfileVersion(profileKey));
        expect(result.success && result.data).toEqual({ version: deriveProfileVersion(profileKey), name: 'Alice', avatar: picture });
    });

    test('reads a profile without an avatar', async () => {
        const { sut, profileKey } = setup({ name: 'Alice', avatar: null });

        const result = await sut.readProfile(profileKey.toString('base64'));

        expect(result.success && result.data.avatar).toBeNull();
    });
});

describe('refreshing the own profile', () => {
    test('stores the avatar under the profile version and updates the user', async () => {
        const { sut, profileKey, user, avatarRepository, userRepository } = setup({ name: 'Alice B', avatar: picture });

        const result = await sut.refreshProfile();

        expect(result.success).toBe(true);
        expect(avatarRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), picture);
        expect(user).toMatchObject({ username: 'Alice B', avatarKey: 'avatar-key' });
        expect(userRepository.update).toHaveBeenCalledWith(user);
    });
});

describe('saving the avatar', () => {
    test('sends the avatar and name encrypted with the profile key, then stores the avatar', async () => {
        const { sut, profileKey, user, profileProvider, avatarRepository } = setup();

        const result = await sut.saveAvatar(picture);

        expect(result.success && result.data).toBe('avatar-key');
        const request = profileProvider.saveProfile.mock.calls[0][0];
        expect(request.version).toBe(deriveProfileVersion(profileKey));
        expect(decryptAvatar(profileKey, Buffer.from(request.avatar!, 'base64'))).toEqual(picture);
        expect(JSON.parse(decryptProfile(profileKey, Buffer.from(request.ciphertext, 'base64')).toString('utf8'))).toEqual({ name: 'Alice' });
        expect(avatarRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), picture);
        expect(user.avatarKey).toBe('avatar-key');
    });

    test('keeps the local avatar when the server refuses', async () => {
        const { sut, profileProvider, avatarRepository, userRepository } = setup();
        profileProvider.saveProfile.mockResolvedValueOnce(Result.fail(new ErrorMessage('ApiError', 'down')) as never);

        const result = await sut.saveAvatar(picture);

        expect(result.success).toBe(false);
        expect(avatarRepository.save).not.toHaveBeenCalled();
        expect(userRepository.update).not.toHaveBeenCalled();
    });
});

describe('removing the avatar', () => {
    test('saves the profile without an avatar and deletes the stored one', async () => {
        const { sut, profileKey, user, profileProvider, avatarRepository } = setup();
        user.avatarKey = 'avatar-key';

        const result = await sut.removeAvatar();

        expect(result.success).toBe(true);
        expect(profileProvider.saveProfile.mock.calls[0][0].avatar).toBeNull();
        expect(avatarRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), null);
        expect(user.avatarKey).toBeNull();
    });
});
