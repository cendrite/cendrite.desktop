import { describe, expect, test, vi } from 'vitest';
import {
    SendFriendPayloadCommand,
    SendFriendPayloadCommandHandler,
    UNREACHABLE_CODE,
} from '#electron/Application/Features/Friends/Commands/SendFriendPayloadCommandHandler';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(options: { untrusted?: string[]; lookup?: Result<unknown>; receipt?: DeliveryStatus } = {}) {
    const { untrusted = [], receipt = DeliveryStatus.Sent } = options;
    const chain = {
        devices: [
            { connectionId: 'alice-laptop', removed: false },
            { connectionId: 'bob-laptop', removed: false },
            { connectionId: 'bob-phone', removed: false },
            { connectionId: 'bob-old', removed: true },
        ],
    };
    const deviceProvider = { lookupUser: vi.fn(async () => options.lookup ?? Result.success(chain)) };
    const deviceRepository = { get: async () => ({ connectionId: 'alice-laptop' }) };
    const sessionManager = {
        encrypt: vi.fn(async (_payload: unknown, connectionId: string) => {
            if (untrusted.includes(connectionId)) throw new UntrustedDeviceError(connectionId);
            return `cipher-${connectionId}`;
        }),
    };
    const messageHubHandler = { sendMessage: vi.fn(async () => receipt) };

    const sut = new SendFriendPayloadCommandHandler(deviceProvider as never, deviceRepository as never, sessionManager as never, messageHubHandler as never);

    return { sut, messageHubHandler };
}

const command = () => new SendFriendPayloadCommand(TAG, new FriendRequestPayload('alice-key'));

describe('sending a queued friend payload', () => {
    test('sends to every device that is not removed, never to this device', async () => {
        const { sut, messageHubHandler } = setup();

        const result = await sut.handle(command());

        expect(result.success).toBe(true);
        const [messages] = messageHubHandler.sendMessage.mock.calls[0] as unknown as [{ recipientId: string }[]];
        expect(messages.map((m) => m.recipientId)).toEqual(['bob-laptop', 'bob-phone']);
    });

    test('gives up when no device can be reached', async () => {
        const { sut, messageHubHandler } = setup({ untrusted: ['bob-laptop', 'bob-phone'] });

        const result = await sut.handle(command());

        expect(!result.success && result.errorMessage.code).toBe(UNREACHABLE_CODE);
        expect(messageHubHandler.sendMessage).not.toHaveBeenCalled();
    });

    test('gives up when the user no longer exists', async () => {
        const { sut } = setup({ lookup: Result.fail(new ErrorMessage('Not Found', 'gone', 'entity.not.found')) });

        const result = await sut.handle(command());

        expect(!result.success && result.errorMessage.code).toBe(UNREACHABLE_CODE);
    });

    test('a relay failure is not final', async () => {
        const { sut } = setup({ receipt: DeliveryStatus.Failed });

        const result = await sut.handle(command());

        expect(result.success).toBe(false);
        expect(!result.success && result.errorMessage.code).not.toBe(UNREACHABLE_CODE);
    });
});
