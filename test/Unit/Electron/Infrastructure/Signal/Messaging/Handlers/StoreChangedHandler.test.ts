import { describe, expect, test, vi } from 'vitest';
import { StoreChangedHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/StoreChangedHandler';
import { StoreChangedPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

function setup(options: { senderTag?: string } = {}) {
    const { senderTag = 'alice' } = options;
    const sessionManager = { getIdentityKey: vi.fn(async () => 'alice-phone-identity') };
    const deviceVerifier = { verify: vi.fn(async () => ({ userTag: senderTag, removed: false })) };
    const chain = { devices: [{ connectionId: 'carol-laptop', removed: false }, { connectionId: 'carol-old', removed: true }] };
    const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
    const userRepository = { get: async () => ({ userTag: 'alice' }) };
    const friendRepository = { getAll: vi.fn(async () => [{ id: 'bob' }]) };
    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ friends: { carol: { addedAt: 1, profileKey: 'carol-key' } } })) };
    const friendListService = { showFriend: vi.fn(async () => Result.success({})), announceRemoved: vi.fn() };
    const send = vi.fn();

    const sut = new StoreChangedHandler(
        sessionManager as never,
        deviceVerifier as never,
        deviceProvider as never,
        userRepository as never,
        friendRepository as never,
        accountStoreService as never,
        friendListService as never,
        { isDestroyed: () => false, webContents: { send } } as never,
    );

    return { sut, accountStoreService, friendListService, send };
}

describe('another of the account devices changed the store', () => {
    test('shows new friends, removes gone ones and reloads the requests', async () => {
        const { sut, friendListService, send } = setup();

        await sut.handlePayload('alice-phone', new StoreChangedPayload());

        expect(friendListService.showFriend).toHaveBeenCalledWith('carol', 'carol-key', ['carol-laptop']);
        expect(friendListService.announceRemoved).toHaveBeenCalledWith('bob');
        expect(send).toHaveBeenCalledWith('eventMessage', { kind: 'friendRequestsChanged' });
    });

    test('ignores a device of another account', async () => {
        const { sut, accountStoreService } = setup({ senderTag: 'mallory' });

        await sut.handlePayload('mallory-laptop', new StoreChangedPayload());

        expect(accountStoreService.syncStore).not.toHaveBeenCalled();
    });
});
