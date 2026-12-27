import { describe, expect, test, vi } from 'vitest';
import { FriendDeclineHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/FriendDeclineHandler';
import { CancelOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendDeclinePayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

function setup(sent: boolean, verified = true) {
    const sessionManager = { getIdentityKey: vi.fn(async () => 'bob-identity') };
    const deviceVerifier = { verify: vi.fn(async () => (verified ? { userTag: 'bob', removed: false } : null)) };
    const outgoingRequests = sent ? { bob: { sentAt: 1 } } : {};
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ outgoingRequests })),
        applyOperations: vi.fn(async () => Result.success({})),
    };

    const sut = new FriendDeclineHandler(sessionManager as never, deviceVerifier as never, accountStoreService as never);

    return { sut, accountStoreService };
}

describe('receiving a declined friend request', () => {
    test('removes the request that was sent', async () => {
        const { sut, accountStoreService } = setup(true);

        await sut.handlePayload('bob-laptop', new FriendDeclinePayload());

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new CancelOutgoingRequestOperation('bob')]);
    });

    test('does nothing when no request was sent', async () => {
        const { sut, accountStoreService } = setup(false);

        await sut.handlePayload('bob-laptop', new FriendDeclinePayload());

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });

    test('ignores a sender that does not verify', async () => {
        const { sut, accountStoreService } = setup(true, false);

        await sut.handlePayload('mallory-laptop', new FriendDeclinePayload());

        expect(accountStoreService.syncStore).not.toHaveBeenCalled();
    });
});
