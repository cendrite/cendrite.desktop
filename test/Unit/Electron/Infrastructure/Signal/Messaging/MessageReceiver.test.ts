import { describe, expect, test, vi } from 'vitest';
import { MessageReceiver } from '#electron/Infrastructure/Signal/Messaging/MessageReceiver';
import { ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';

describe('receiving a message', () => {
    test('saves the encrypted message, then wakes the inbox pump', async () => {
        const order: string[] = [];
        const inboxRepository = { saveMessage: vi.fn(async () => void order.push('save')) };
        const inboxPump = { notify: vi.fn(() => void order.push('notify')) };
        const sut = new MessageReceiver(inboxRepository as never, inboxPump as never);

        await sut.handle(new ServerMessage('server-1', 'bob-laptop', 'alice-laptop', 'cipher'));

        expect(inboxRepository.saveMessage).toHaveBeenCalledWith(
            expect.objectContaining({ messageId: 'server-1', senderId: 'bob-laptop', content: 'cipher', isDecrypted: false }),
        );
        expect(order).toEqual(['save', 'notify']);
    });
});
