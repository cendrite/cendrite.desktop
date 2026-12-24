import { describe, expect, test, vi } from 'vitest';
import { SendFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/SendFriendRequestCommandHandler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { AddOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(untrusted: string[] = [], outgoingRequests: Record<string, { sentAt: number }> = {}) {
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
    const sessionManager = {
        encrypt: vi.fn(async (_payload: unknown, connectionId: string) => {
            if (untrusted.includes(connectionId)) throw new UntrustedDeviceError(connectionId);
            return `cipher-${connectionId}`;
        }),
    };
    const messageHubHandler = { sendMessage: vi.fn(async () => DeliveryStatus.Sent) };
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ profileKey: 'alice-profile-key', friends: {}, outgoingRequests })),
        applyOperations: vi.fn(async () => Result.success({})),
    };

    const sut = new SendFriendRequestCommandHandler(
        deviceProvider as never,
        deviceRepository as never,
        sessionManager as never,
        messageHubHandler as never,
        accountStoreService as never,
    );

    return { sut, deviceProvider, sessionManager, messageHubHandler, accountStoreService };
}

describe('sending a friend request', () => {
    test('sends the profile key to every device that is not removed and records the request', async () => {
        const { sut, sessionManager, messageHubHandler, accountStoreService } = setup();

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(sessionManager.encrypt.mock.calls.map(([payload, connectionId]) => [payload, connectionId])).toEqual([
            [expect.objectContaining({ profileKey: 'alice-profile-key' }), 'bob-laptop'],
            [expect.objectContaining({ profileKey: 'alice-profile-key' }), 'bob-phone'],
        ]);
        expect(messageHubHandler.sendMessage).toHaveBeenCalledOnce();
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddOutgoingRequestOperation)]);
    });

    test('skips a device that fails verification', async () => {
        const { sut, messageHubHandler } = setup(['bob-phone']);

        await sut.handle(new SendFriendRequestCommand(TAG));

        const [messages] = messageHubHandler.sendMessage.mock.calls[0] as unknown as [{ recipientId: string }[]];
        expect(messages.map((m) => m.recipientId)).toEqual(['bob-laptop']);
    });

    test('fails without recording when no device can be reached', async () => {
        const { sut, messageHubHandler, accountStoreService } = setup(['bob-laptop', 'bob-phone']);

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(false);
        expect(messageHubHandler.sendMessage).not.toHaveBeenCalled();
        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });

    test('sends nothing again to a user who already has the request', async () => {
        const { sut, deviceProvider, messageHubHandler } = setup([], { [TAG]: { sentAt: 1 } });

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(deviceProvider.lookupUser).not.toHaveBeenCalled();
        expect(messageHubHandler.sendMessage).not.toHaveBeenCalled();
    });
});
