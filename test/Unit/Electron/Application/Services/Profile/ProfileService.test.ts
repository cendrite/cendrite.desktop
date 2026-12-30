import { describe, expect, test, vi } from 'vitest';
import { ProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { decryptAvatar, decryptProfile, deriveProfileVersion, encryptAvatar, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { ProfileResponse, SaveProfileRequest } from '#electron/Application/Contracts/Providers/IProfileProvider';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const picture = Buffer.from('a picture of alice');

function setup(stored: { name: string; avatar: Buffer | null } = { name: 'Alice', avatar: picture }) {
    const profileKey = generateProfileKey();
    const user = { username: 'Alice', userTag: 'encrypted-tag', avatarKey: null as string | null, profileKey: null as string | null };

    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ profileKey: profileKey.toString('base64') })) };
    const profileProvider = {
        getProfile: vi.fn(async (_version: string, _etag: string | null) => Result.success(new ProfileResponse(
            encryptProfile(profileKey, Buffer.from(JSON.stringify({ name: stored.name }))).toString('base64'),
            stored.avatar ? encryptAvatar(profileKey, stored.avatar).toString('base64') : null,
            'new-etag',
            false,
        ))),
        saveProfile: vi.fn(async (_req: SaveProfileRequest) => Result.success()),
    };
    const userRepository = { get: vi.fn(async () => user), update: vi.fn(async () => undefined) };
    const profileCacheRepository = {
        get: vi.fn(async (_version: string): Promise<ProfileCache | null> => null),
        save: vi.fn(async (version: string, name: string, avatar: Buffer | null, etag: string | null) =>
            new ProfileCache(version, name, avatar, avatar ? 'avatar-key' : null, etag, new Date())),
        touch: vi.fn(async () => undefined),
    };

    const sut = new ProfileService(accountStoreService as never, profileProvider as never, userRepository as never, profileCacheRepository as never);

    return { sut, profileKey, user, profileProvider, userRepository, profileCacheRepository };
}

describe('reading a profile', () => {
    test('reads the name and avatar under the version the key derives and caches them with the etag', async () => {
        const { sut, profileKey, profileProvider, profileCacheRepository } = setup();

        const result = await sut.readProfile(profileKey.toString('base64'));

        expect(profileProvider.getProfile).toHaveBeenCalledWith(deriveProfileVersion(profileKey), null);
        expect(profileCacheRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), 'Alice', picture, 'new-etag');
        expect(result.success && result.data).toMatchObject({ name: 'Alice', avatarKey: 'avatar-key' });
    });

    test('reads a profile without an avatar', async () => {
        const { sut, profileKey } = setup({ name: 'Alice', avatar: null });

        const result = await sut.readProfile(profileKey.toString('base64'));

        expect(result.success && result.data.avatarKey).toBeNull();
    });

    test('asks with the cached etag and keeps the cached profile when it has not changed', async () => {
        const { sut, profileKey, profileProvider, profileCacheRepository } = setup();
        const version = deriveProfileVersion(profileKey);
        const cached = new ProfileCache(version, 'Alice', null, 'cached-key', 'cached-etag', new Date(0));
        profileCacheRepository.get.mockResolvedValueOnce(cached);
        profileProvider.getProfile.mockResolvedValueOnce(Result.success(new ProfileResponse('', null, 'cached-etag', true)));

        const result = await sut.readProfile(profileKey.toString('base64'));

        expect(profileProvider.getProfile).toHaveBeenCalledWith(version, 'cached-etag');
        expect(profileCacheRepository.touch).toHaveBeenCalledWith(version);
        expect(profileCacheRepository.save).not.toHaveBeenCalled();
        expect(result.success && result.data).toBe(cached);
    });
});

describe('refreshing the own profile', () => {
    test('stores the avatar under the profile version and updates the user with the profile key', async () => {
        const { sut, profileKey, user, profileCacheRepository, userRepository } = setup({ name: 'Alice B', avatar: picture });

        const result = await sut.refreshProfile();

        expect(result.success).toBe(true);
        expect(profileCacheRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), 'Alice B', picture, 'new-etag');
        expect(user).toMatchObject({ username: 'Alice B', avatarKey: 'avatar-key', profileKey: profileKey.toString('base64') });
        expect(userRepository.update).toHaveBeenCalledWith(user);
    });
});

describe('saving the avatar', () => {
    test('sends the avatar and name encrypted with the profile key, then stores the avatar', async () => {
        const { sut, profileKey, user, profileProvider, profileCacheRepository } = setup();

        const result = await sut.saveAvatar(picture);

        expect(result.success && result.data).toBe('avatar-key');
        const request = profileProvider.saveProfile.mock.calls[0][0];
        expect(request.version).toBe(deriveProfileVersion(profileKey));
        expect(decryptAvatar(profileKey, Buffer.from(request.avatar!, 'base64'))).toEqual(picture);
        expect(JSON.parse(decryptProfile(profileKey, Buffer.from(request.ciphertext, 'base64')).toString('utf8'))).toEqual({ name: 'Alice' });
        expect(profileCacheRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), 'Alice', picture, null);
        expect(user.avatarKey).toBe('avatar-key');
    });

    test('keeps the local avatar when the server refuses', async () => {
        const { sut, profileProvider, profileCacheRepository, userRepository } = setup();
        profileProvider.saveProfile.mockResolvedValueOnce(Result.fail(new ErrorMessage('ApiError', 'down')) as never);

        const result = await sut.saveAvatar(picture);

        expect(result.success).toBe(false);
        expect(profileCacheRepository.save).not.toHaveBeenCalled();
        expect(userRepository.update).not.toHaveBeenCalled();
    });
});

describe('removing the avatar', () => {
    test('saves the profile without an avatar and deletes the stored one', async () => {
        const { sut, profileKey, user, profileProvider, profileCacheRepository } = setup();
        user.avatarKey = 'avatar-key';

        const result = await sut.removeAvatar();

        expect(result.success).toBe(true);
        expect(profileProvider.saveProfile.mock.calls[0][0].avatar).toBeNull();
        expect(profileCacheRepository.save).toHaveBeenCalledWith(deriveProfileVersion(profileKey), 'Alice', null, null);
        expect(user.avatarKey).toBeNull();
    });
});
