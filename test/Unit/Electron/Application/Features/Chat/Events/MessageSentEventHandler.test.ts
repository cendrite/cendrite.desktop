import { describe, expect, test, vi } from 'vitest';
import { MessageSentCommand, MessageSentCommandHandler } from '#electron/Application/Features/Chat/Events/MessageSentEventHandler';
import { ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { MessageContract } from '#shared/Models/MessageContract';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Result } from '#shared/Result/Result';
import { DeviceGoneError, UntrustedDeviceError } from '#electron/Application/Errors';
import { GroupStrapPayload, Payload, PayloadType } from '#electron/Domain/Protocol/Payload';

function setup(untrusted: string[], gone: string[] = []) {
    const sessionManager = {
        encrypt: vi.fn(async (_payload: Payload, connectionId: string) => {
            if (untrusted.includes(connectionId)) throw new UntrustedDeviceError(connectionId);
            if (gone.includes(connectionId)) throw new DeviceGoneError(connectionId);
            return `cipher-for-${connectionId}`;
        }),
    };
    const messageHubHandler = { sendMessage: vi.fn(async (_messages: ServerMessage[]) => DeliveryStatus.Sent) };
    const mediaService = { upload: vi.fn(async () => Result.success([])) };

    const sut = new MessageSentCommandHandler(sessionManager as never, messageHubHandler as never, mediaService as never);
    const message = new MessageContract('message-1', 'chat-1', 'me', 'hi', new Date(), [], DeliveryStatus.Pending, 'token');

    return { sut, sessionManager, messageHubHandler, message };
}

describe('MessageSentCommandHandler', () => {
    test('skips an untrusted device and still sends to the others', async () => {
        const { sut, messageHubHandler, message } = setup(['bad-device']);

        const result = await sut.handle(new MessageSentCommand(message, ['good-device', 'bad-device'], [], {}, false));

        expect(result.success && result.data).toBe(DeliveryStatus.Sent);
        const sent = messageHubHandler.sendMessage.mock.calls[0][0];
        expect(sent.map((m) => m.recipientId)).toEqual(['good-device']);
    });

    test('skips a device that has logged out and still sends to the others', async () => {
        const { sut, messageHubHandler, message } = setup([], ['gone-device']);

        const result = await sut.handle(new MessageSentCommand(message, ['good-device', 'gone-device'], [], {}, false));

        expect(result.success && result.data).toBe(DeliveryStatus.Sent);
        const sent = messageHubHandler.sendMessage.mock.calls[0][0];
        expect(sent.map((m) => m.recipientId)).toEqual(['good-device']);
    });

    test('fails without sending when every device is untrusted', async () => {
        const { sut, messageHubHandler, message } = setup(['bad-device']);

        const result = await sut.handle(new MessageSentCommand(message, ['bad-device'], [], {}, false));

        expect(result.success && result.data).toBe(DeliveryStatus.Failed);
        expect(messageHubHandler.sendMessage).not.toHaveBeenCalled();
    });

    test('sends a strap as its own message, in the same batch and before the message', async () => {
        const { sut, sessionManager, messageHubHandler, message } = setup([]);
        const strap = new GroupStrapPayload('chat-1', 'Group', 1, 'head', ['epoch'], 'invite', []);

        await sut.handle(new MessageSentCommand(message, ['invited-device', 'other-device'], [], { 'invited-device': [strap] }, true));

        const encrypted = sessionManager.encrypt.mock.calls.map(([payload, connectionId]) => [connectionId, payload.type]);
        expect(encrypted).toEqual([
            ['invited-device', PayloadType.GroupCreated],
            ['invited-device', PayloadType.GroupMessage],
            ['other-device', PayloadType.GroupMessage],
        ]);
        expect(messageHubHandler.sendMessage).toHaveBeenCalledOnce();
        expect(messageHubHandler.sendMessage.mock.calls[0][0].map((m) => m.recipientId)).toEqual(['invited-device', 'invited-device', 'other-device']);
    });
});
