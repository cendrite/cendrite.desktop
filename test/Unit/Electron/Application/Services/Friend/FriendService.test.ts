import { describe, expect, test, vi } from 'vitest';
import { FriendService } from '#electron/Application/Services/Friend/FriendService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup() {
    const friend = { id: TAG, username: TAG, profileKey: 'bob-key', avatarKey: null, connectionIds: [] };
    const friendRepository = { getById: vi.fn(async () => friend), update: vi.fn(async () => undefined) };
    const accountStoreService = { applyOperations: vi.fn(async () => Result.success({})) };
    const profileService = { readProfile: vi.fn(async () => Result.success({ version: 'bob-version', name: 'Bob', avatar: Buffer.from('bob-picture') })) };
    const avatarRepository = { save: vi.fn(async () => 'bob-avatar-key') };
    const send = vi.fn();

    const chain = { devices: [{ connectionId: 'bob-laptop', removed: false }, { connectionId: 'bob-old', removed: true }] };
    const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
    const sut = new FriendService(
        friendRepository as never,
        deviceProvider as never,
        accountStoreService as never,
        profileService as never,
        { dispatch: send } as never,
        avatarRepository as never,
    );

    return { sut, friendRepository, accountStoreService, deviceProvider, avatarRepository, send };
}

describe('adding a friend', () => {
    test('stores the friend with their profile key, name and devices, and shows them', async () => {
        const { sut, accountStoreService, friendRepository, avatarRepository, send } = setup();

        const result = await sut.addFriend(TAG, 'bob-key', ['bob-laptop']);

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddFriendOperation)]);
        expect(avatarRepository.save).toHaveBeenCalledWith('bob-version', Buffer.from('bob-picture'));
        expect(friendRepository.update).toHaveBeenCalledWith(
            expect.objectContaining({ username: 'Bob', avatarKey: 'bob-avatar-key', connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' })] }),
        );
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: TAG, username: 'Bob', avatarKey: 'bob-avatar-key' }) }));
    });
});

describe('showing every friend from the store', () => {
    test('fills each friend with their name and devices that are not removed', async () => {
        const { sut, friendRepository, deviceProvider } = setup();

        const result = await sut.syncFriends({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } } as never);

        expect(result.success).toBe(true);
        expect(deviceProvider.lookupUser).toHaveBeenCalledWith(TAG);
        expect(friendRepository.update).toHaveBeenCalledWith(
            expect.objectContaining({ username: 'Bob', connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' })] }),
        );
    });
});
