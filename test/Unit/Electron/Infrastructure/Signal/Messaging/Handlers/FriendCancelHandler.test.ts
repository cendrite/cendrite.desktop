import { describe, expect, test, vi } from 'vitest';
import { FriendCancelHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/FriendCancelHandler';
import { RemoveIncomingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendCancelPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

function setup(received: boolean) {
    const sessionManager = { getIdentityKey: vi.fn(async () => 'bob-identity') };
    const deviceVerifier = { verify: vi.fn(async () => ({ userTag: 'bob', removed: false })) };
    const incomingRequests = received ? { bob: { receivedAt: 1, profileKey: 'bob-key' } } : {};
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ incomingRequests })),
        applyOperations: vi.fn(async () => Result.success({})),
    };
    const send = vi.fn();

    const sut = new FriendCancelHandler(
        sessionManager as never,
        deviceVerifier as never,
        accountStoreService as never,
        { isDestroyed: () => false, webContents: { send } } as never,
    );

    return { sut, accountStoreService, send };
}

describe('receiving a cancelled friend request', () => {
    test('removes the request and takes it off the list', async () => {
        const { sut, accountStoreService, send } = setup(true);

        await sut.handlePayload('bob-laptop', new FriendCancelPayload());

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new RemoveIncomingRequestOperation('bob')]);
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: 'bob' }) }));
    });

    test('does nothing for a request it never had', async () => {
        const { sut, accountStoreService, send } = setup(false);

        await sut.handlePayload('bob-laptop', new FriendCancelPayload());

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });
});
