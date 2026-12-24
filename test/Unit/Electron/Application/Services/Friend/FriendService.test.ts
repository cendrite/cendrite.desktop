import { describe, expect, test, vi } from 'vitest';
import { FriendService } from '#electron/Application/Services/Friend/FriendService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(untrusted: string[] = []) {
    const chain = {
        userTag: TAG,
        accountPublicKey: 'account',
        rotations: [],
        devices: [
            { connectionId: 'bob-laptop', removed: false },
            { connectionId: 'bob-phone', removed: false },
            { connectionId: 'bob-old', removed: true },
        ],
    };
    const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
    const deviceRepository = { get: async () => ({ connectionId: 'alice-laptop' }) };
    const friend = { id: TAG, username: TAG, profileKey: 'bob-key', avatarKey: null, connectionIds: [] };
    const friendRepository = { getById: vi.fn(async () => friend), update: vi.fn(async () => undefined) };
    const sessionManager = {
        encrypt: vi.fn(async (_payload: unknown, connectionId: string) => {
            if (untrusted.includes(connectionId)) throw new UntrustedDeviceError(connectionId);
            return `cipher-${connectionId}`;
        }),
    };
    const messageHubHandler = { sendMessage: vi.fn(async () => DeliveryStatus.Sent) };
    const accountStoreService = { applyOperations: vi.fn(async () => Result.success({})) };
    const profileService = { readProfile: vi.fn(async () => Result.success({ name: 'Bob' })) };
    const send = vi.fn();

    const sut = new FriendService(
        deviceProvider as never,
        deviceRepository as never,
        friendRepository as never,
        sessionManager as never,
        messageHubHandler as never,
        accountStoreService as never,
        profileService as never,
        { isDestroyed: () => false, webContents: { send } } as never,
    );

    return { sut, friendRepository, sessionManager, messageHubHandler, accountStoreService, send };
}

describe('sending to a user', () => {
    test('encrypts to every device that is not removed', async () => {
        const { sut, sessionManager, messageHubHandler } = setup();

        const result = await sut.sendToUser(TAG, new FriendRequestPayload('alice-key'));

        expect(result.success && result.data).toEqual(['bob-laptop', 'bob-phone']);
        expect(sessionManager.encrypt.mock.calls.map(([, connectionId]) => connectionId)).toEqual(['bob-laptop', 'bob-phone']);
        expect(messageHubHandler.sendMessage).toHaveBeenCalledOnce();
    });

    test('skips a device that fails verification', async () => {
        const { sut, messageHubHandler } = setup(['bob-phone']);

        await sut.sendToUser(TAG, new FriendRequestPayload('alice-key'));

        const [messages] = messageHubHandler.sendMessage.mock.calls[0] as unknown as [{ recipientId: string }[]];
        expect(messages.map((m) => m.recipientId)).toEqual(['bob-laptop']);
    });

    test('fails when no device can be reached', async () => {
        const { sut, messageHubHandler } = setup(['bob-laptop', 'bob-phone']);

        const result = await sut.sendToUser(TAG, new FriendRequestPayload('alice-key'));

        expect(result.success).toBe(false);
        expect(messageHubHandler.sendMessage).not.toHaveBeenCalled();
    });
});

describe('adding a friend', () => {
    test('stores the friend with their profile key, name and devices, and shows them', async () => {
        const { sut, accountStoreService, friendRepository, send } = setup();

        const result = await sut.addFriend(TAG, 'bob-key', ['bob-laptop']);

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddFriendOperation)]);
        expect(friendRepository.update).toHaveBeenCalledWith(
            expect.objectContaining({ username: 'Bob', connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' })] }),
        );
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: TAG, username: 'Bob' }) }));
    });
});
