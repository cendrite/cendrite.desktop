import { describe, expect, test, vi } from 'vitest';
import { FriendRequestHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/FriendRequestHandler';
import { PayloadOutcome } from '#electron/Infrastructure/Signal/Messaging/Handlers/IPayloadHandler';
import { AddIncomingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

const PROFILE_KEY = Buffer.alloc(32, 7).toString('base64');

function setup(options: { trusted?: boolean; verified?: boolean; recorded?: boolean } = {}) {
    const { trusted = true, verified = true, recorded = true } = options;
    const protocolStore = { getIdentityCache: vi.fn(async () => ({ identityKeyPublic: Buffer.from('bob-identity'), trusted })) };
    const deviceVerifier = { verify: vi.fn(async () => (verified ? { userTag: 'bob', removed: false } : null)) };
    const incomingRequests = recorded ? { bob: { receivedAt: 1, profileKey: PROFILE_KEY } } : {};
    const accountStoreService = { applyOperations: vi.fn(async () => Result.success({ incomingRequests })) };
    const profileService = { readProfile: vi.fn(async () => Result.success({ name: 'Bob' })) };
    const send = vi.fn();
    const mainWindow = { isDestroyed: () => false, webContents: { send } };

    const sut = new FriendRequestHandler(
        protocolStore as never,
        deviceVerifier as never,
        accountStoreService as never,
        profileService as never,
        mainWindow as never,
    );

    return { sut, accountStoreService, send };
}

describe('receiving a friend request', () => {
    test('records the request under the verified sender and shows it with their profile name', async () => {
        const { sut, accountStoreService, send } = setup();

        const outcome = await sut.handlePayload('bob-laptop', new FriendRequestPayload(PROFILE_KEY));

        expect(outcome).toBe(PayloadOutcome.Handled);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new AddIncomingRequestOperation('bob', PROFILE_KEY, expect.any(Number))]);
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: 'bob', username: 'Bob' }) }));
    });

    test('ignores a sender that does not verify', async () => {
        const { sut, accountStoreService } = setup({ verified: false });

        await sut.handlePayload('mallory-laptop', new FriendRequestPayload(PROFILE_KEY));

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });

    test('shows nothing when the store refused the request', async () => {
        const { sut, send } = setup({ recorded: false });

        await sut.handlePayload('bob-laptop', new FriendRequestPayload(PROFILE_KEY));

        expect(send).not.toHaveBeenCalled();
    });
});
