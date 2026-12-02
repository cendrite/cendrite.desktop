import { describe, expect, test, vi } from 'vitest';
import { MessageReceiver } from '#electron/Infrastructure/Signal/Messaging/MessageReceiver';
import { ChatMessageHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/ChatMessageHandler';
import { ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { Message } from '#electron/Domain/Entities/Message';
import { Envelope, MessagePayload } from '#electron/Domain/Protocol/Payload';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';

const CHAT_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';

async function receive(senderId: string, members: unknown[]) {
    const payload = new MessagePayload('msg-1', CHAT_ID, 'hi', [], ['alice', 'bob'], DeliveryStatus.Pending, 'token', new Date(1));
    const storeMessage = vi.fn(async (_message: Message) => undefined);
    const send = vi.fn();

    const chatStore = {
        getChat: async () => ({ id: CHAT_ID }),
        getChatWithMembers: async () => ({ id: CHAT_ID, members }),
        markListed: async () => undefined,
        storeMessage,
    };
    const userRepository = { get: async () => ({ userTag: 'alice', connectionIds: [] }) };

    const sut = new MessageReceiver(
        { decrypt: async () => new Envelope([payload]) } as never,
        {} as never,
        new ChatMessageHandler(
            chatStore as never,
            {} as never,
            { get: async () => [] } as never,
            {} as never,
            userRepository as never,
            { webContents: { send } } as never,
            { notifyMessage: async () => undefined } as never,
            { get: async () => null } as never,
            {} as never,
        ),
        {} as never,
        {} as never,
    );

    await sut.handle(new ServerMessage('server-1', senderId, 'alice-laptop', 'cipher'));

    return { stored: storeMessage.mock.calls[0][0].senderName, shown: send.mock.calls[0][1].message.senderName };
}

describe('saving the sender name with a message', () => {
    test.each([
        ['a member who is not a friend', { devices: ['bob-laptop'], displayName: 'Bob', friend: null }, 'Bob'],
        ['a friend with a newer name', { devices: ['bob-laptop'], displayName: 'Bob', friend: { displayName: 'Bobby' } }, 'Bobby'],
        ['a friend without a display name', { devices: ['bob-laptop'], displayName: 'bob', friend: { displayName: null } }, 'bob'],
    ])('stores and shows the name of %s', async (_name, member, expected) => {
        expect(await receive('bob-laptop', [member])).toEqual({ stored: expected, shown: expected });
    });

    test('saves no name for a device that belongs to no member', async () => {
        const result = await receive('alice-phone', [{ devices: ['bob-laptop'], displayName: 'Bob', friend: null }]);

        expect(result).toEqual({ stored: null, shown: null });
    });
});
