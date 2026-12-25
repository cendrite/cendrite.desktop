import { describe, expect, test, vi } from 'vitest';
import { FriendService } from '#electron/Application/Services/Friend/FriendService';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(untrusted: string[] = [], ownConnectionId = 'alice-laptop') {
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
    const deviceRepository = { get: async () => ({ connectionId: ownConnectionId }) };
    const sessionManager = {
        encrypt: vi.fn(async (_payload: unknown, connectionId: string) => {
            if (untrusted.includes(connectionId)) throw new UntrustedDeviceError(connectionId);
            return `cipher-${connectionId}`;
        }),
    };
    const messageHubHandler = { sendMessage: vi.fn(async () => DeliveryStatus.Sent) };

    const sut = new FriendService(
        deviceProvider as never,
        deviceRepository as never,
        { get: async () => ({ userTag: 'alice' }) } as never,
        sessionManager as never,
        messageHubHandler as never,
    );

    return { sut, sessionManager, messageHubHandler };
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

describe('telling the other devices of the account', () => {
    test('sends to every other device that is not removed, never to itself', async () => {
        const { sut, messageHubHandler } = setup([], 'bob-laptop');

        const result = await sut.notifyOwnDevices();

        expect(result.success).toBe(true);
        const [messages] = messageHubHandler.sendMessage.mock.calls[0] as unknown as [{ recipientId: string }[]];
        expect(messages.map((m) => m.recipientId)).toEqual(['bob-phone']);
    });
});

