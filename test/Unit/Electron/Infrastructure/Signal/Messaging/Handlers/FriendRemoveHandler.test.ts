import { describe, expect, test, vi } from 'vitest';
import { FriendRemoveHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/FriendRemoveHandler';
import { RemoveFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

function setup(friend: boolean, verified = true) {
    const sessionManager = { getIdentityKey: vi.fn(async () => 'bob-identity') };
    const deviceVerifier = { verify: vi.fn(async () => (verified ? { userTag: 'bob', removed: false } : null)) };
    const friends = friend ? { bob: { addedAt: 1, profileKey: 'bob-key' } } : {};
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ friends })),
        applyOperations: vi.fn(async () => Result.success({})),
    };
    const send = vi.fn();

    const sut = new FriendRemoveHandler(
        sessionManager as never,
        deviceVerifier as never,
        accountStoreService as never,
        { isDestroyed: () => false, webContents: { send } } as never,
    );

    return { sut, accountStoreService, send };
}

describe('being removed as a friend', () => {
    test('removes the friend and takes them off the list', async () => {
        const { sut, accountStoreService, send } = setup(true);

        await sut.handlePayload('bob-laptop', new FriendRemovePayload());

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new RemoveFriendOperation('bob')]);
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: { tag: 'bob' } }));
    });

    test('does nothing for someone who is not a friend', async () => {
        const { sut, accountStoreService, send } = setup(false);

        await sut.handlePayload('bob-laptop', new FriendRemovePayload());

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });

    test('ignores a sender that does not verify', async () => {
        const { sut, accountStoreService } = setup(true, false);

        await sut.handlePayload('bob-laptop', new FriendRemovePayload());

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });
});
