import { describe, expect, test, vi } from 'vitest';
import { FriendAcceptHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/FriendAcceptHandler';
import { FriendAcceptPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

const PROFILE_KEY = Buffer.alloc(32, 9).toString('base64');

function setup(options: { requested?: boolean } = {}) {
    const { requested = true } = options;
    const sessionManager = { getIdentityKey: vi.fn(async () => 'bob-identity') };
    const deviceVerifier = { verify: vi.fn(async () => ({ userTag: 'bob', removed: false })) };
    const chain = { devices: [{ connectionId: 'bob-laptop', removed: false }, { connectionId: 'bob-old', removed: true }] };
    const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
    const outgoingRequests = requested ? { bob: { sentAt: 1 } } : {};
    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ friends: {}, outgoingRequests })) };
    const friendListService = { addFriend: vi.fn(async () => Result.success({})) };

    const sut = new FriendAcceptHandler(
        sessionManager as never,
        deviceVerifier as never,
        deviceProvider as never,
        accountStoreService as never,
        friendListService as never,
    );

    return { sut, friendListService };
}

describe('receiving a friend accept', () => {
    test('adds the friend with their profile key and devices', async () => {
        const { sut, friendListService } = setup();

        await sut.handlePayload('bob-laptop', new FriendAcceptPayload(PROFILE_KEY));

        expect(friendListService.addFriend).toHaveBeenCalledWith('bob', PROFILE_KEY, ['bob-laptop']);
    });

    test('ignores an accept for a request that was never sent', async () => {
        const { sut, friendListService } = setup({ requested: false });

        await sut.handlePayload('bob-laptop', new FriendAcceptPayload(PROFILE_KEY));

        expect(friendListService.addFriend).not.toHaveBeenCalled();
    });
});
