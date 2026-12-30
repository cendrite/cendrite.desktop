import { describe, expect, test, vi } from 'vitest';
import { FriendService } from '#electron/Application/Services/Friend/FriendService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup() {
    const friend = { id: TAG, profileKey: 'bob-key', profileVersion: 'bob-version', connectionIds: [] };
    const friendRepository = { getById: vi.fn(async () => friend), update: vi.fn(async () => undefined) };
    const accountStoreService = { applyOperations: vi.fn(async () => Result.success({})) };
    const profileService = { readProfile: vi.fn(async () => Result.success({ version: 'bob-version', name: 'Bob', avatarKey: 'bob-avatar-key' })) as ReturnType<typeof vi.fn> };
    const profileCacheRepository = { get: vi.fn(async () => ({ version: 'bob-version', name: 'Cached Bob', avatarKey: 'cached-key' })) };
    const send = vi.fn();

    const chain = { devices: [{ connectionId: 'bob-laptop', removed: false }, { connectionId: 'bob-old', removed: true }] };
    const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
    const sut = new FriendService(
        friendRepository as never,
        deviceProvider as never,
        accountStoreService as never,
        profileService as never,
        { dispatch: send } as never,
        profileCacheRepository as never,
    );

    return { sut, friendRepository, accountStoreService, deviceProvider, profileService, profileCacheRepository, send };
}

describe('adding a friend', () => {
    test('stores the friend with their profile key, name and devices, and shows them', async () => {
        const { sut, accountStoreService, friendRepository, send } = setup();

        const result = await sut.addFriend(TAG, 'bob-key', ['bob-laptop']);

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddFriendOperation)]);
        expect(friendRepository.update).toHaveBeenCalledWith(expect.objectContaining({ connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' })] }));
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: TAG, username: 'Bob', avatarKey: 'bob-avatar-key' }) }));
    });

    test('shows the cached name and avatar when the profile cannot be read', async () => {
        const { sut, profileService, profileCacheRepository, send } = setup();
        profileService.readProfile.mockResolvedValueOnce(Result.fail(new ErrorMessage('ApiError', 'down')));

        const result = await sut.syncFriend(TAG, 'bob-key', ['bob-laptop']);

        expect(profileCacheRepository.get).toHaveBeenCalledWith('bob-version');
        expect(result.success && result.data).toMatchObject({ username: 'Cached Bob', avatarKey: 'cached-key' });
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ username: 'Cached Bob', avatarKey: 'cached-key' }) }));
    });

    test('shows the tag when nothing is cached and the profile cannot be read', async () => {
        const { sut, profileService, profileCacheRepository } = setup();
        profileService.readProfile.mockResolvedValueOnce(Result.fail(new ErrorMessage('ApiError', 'down')));
        profileCacheRepository.get.mockResolvedValueOnce(null as never);

        const result = await sut.syncFriend(TAG, 'bob-key', ['bob-laptop']);

        expect(result.success && result.data).toMatchObject({ username: TAG, avatarKey: null });
    });
});

describe('showing every friend from the store', () => {
    test('fills each friend with their name and devices that are not removed', async () => {
        const { sut, friendRepository, deviceProvider, profileService } = setup();

        const result = await sut.syncFriends({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } } as never);

        expect(result.success).toBe(true);
        expect(deviceProvider.lookupUser).toHaveBeenCalledWith(TAG);
        expect(profileService.readProfile).toHaveBeenCalledWith('bob-key');
        expect(friendRepository.update).toHaveBeenCalledWith(expect.objectContaining({ connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' })] }));
    });
});
