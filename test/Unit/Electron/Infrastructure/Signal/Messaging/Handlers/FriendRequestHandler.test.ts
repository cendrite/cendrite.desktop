import { describe, expect, test, vi } from 'vitest';
import { FriendRequestHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/FriendRequestHandler';
import { PayloadOutcome } from '#electron/Infrastructure/Signal/Messaging/Handlers/IPayloadHandler';
import { AddIncomingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

const PROFILE_KEY = Buffer.alloc(32, 7).toString('base64');

function setup(options: { verified?: boolean; recorded?: boolean } = {}) {
    const { verified = true, recorded = true } = options;
    const sessionManager = { getIdentityKey: vi.fn(async () => 'bob-identity') };
    const deviceVerifier = { verify: vi.fn(async () => (verified ? { userTag: 'bob', removed: false } : null)) };
    const incomingRequests = recorded ? { bob: { receivedAt: 1, profileKey: PROFILE_KEY } } : {};
    const accountStoreService = { applyOperations: vi.fn(async () => Result.success({ incomingRequests })) };
    const profileService = { readProfile: vi.fn(async () => Result.success({ version: 'bob-version', name: 'Bob', avatar: Buffer.from('bob-picture') })) };
    const avatarRepository = { save: vi.fn(async () => 'bob-avatar-key') };
    const send = vi.fn();
    const rendererEventDispatcher = { dispatch: send };

    const sut = new FriendRequestHandler(
        sessionManager as never,
        deviceVerifier as never,
        accountStoreService as never,
        profileService as never,
        rendererEventDispatcher as never,
        avatarRepository as never,
    );

    return { sut, accountStoreService, avatarRepository, send };
}

describe('receiving a friend request', () => {
    test('records the request under the verified sender and shows it with their profile name and avatar', async () => {
        const { sut, accountStoreService, avatarRepository, send } = setup();

        const outcome = await sut.handlePayload('bob-laptop', new FriendRequestPayload(PROFILE_KEY));

        expect(outcome).toBe(PayloadOutcome.Handled);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new AddIncomingRequestOperation('bob', PROFILE_KEY, expect.any(Number))]);
        expect(avatarRepository.save).toHaveBeenCalledWith('bob-version', Buffer.from('bob-picture'));
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: 'bob', username: 'Bob', avatarKey: 'bob-avatar-key' }) }));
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
