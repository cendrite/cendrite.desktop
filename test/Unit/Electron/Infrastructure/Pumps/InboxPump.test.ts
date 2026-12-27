import { describe, expect, test, vi } from 'vitest';
import { InboxPump } from '#electron/Infrastructure/Pumps/InboxPump';
import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';
import { PayloadOutcome } from '#electron/Infrastructure/Signal/Messaging/Handlers/IPayloadHandler';
import { DeliveryStatusPayload, GroupMessagePayload, GroupStrapPayload } from '#electron/Domain/Protocol/Payload';
import { GroupMemberRef } from '#electron/Domain/Protocol/LedgerOperation';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';

const GROUP_ID = '0199673a-3c1e-7c2b-9f2e-5d8b1a4c7e10';
const member = new GroupMemberRef('alice', 'Alice', ChatPrivileges.Owner, null, ['write'], [], ['alice-laptop']);

function received(payload: object): InboxMessage {
    return new InboxMessage('msg-1', 'bob-laptop', JSON.stringify(payload), new Date(), true);
}

function setup(handle: () => Promise<PayloadOutcome> = async () => PayloadOutcome.Handled) {
    const inboxRepository = {
        scheduleRetry: vi.fn(async () => undefined),
        makeMessagesReady: vi.fn(async () => undefined),
        deleteMessage: vi.fn(async () => undefined),
    };
    const handler = { handlePayload: vi.fn(handle) };

    const sut = new InboxPump(inboxRepository as never, {} as never, handler as never, handler as never, handler as never, handler as never, handler as never, handler as never, handler as never, handler as never, handler as never, handler as never, { notify: vi.fn() } as never);

    return { sut, inboxRepository };
}

describe('a payload that has to wait', () => {
    test('a group message waits for its group', async () => {
        const { sut, inboxRepository } = setup(async () => PayloadOutcome.Waiting);

        await sut.processMessage(received(new GroupMessagePayload('msg-1', GROUP_ID, 'hi', [], 'token', new Date(1_000))));

        expect(inboxRepository.scheduleRetry).toHaveBeenCalledWith(undefined, expect.any(Date), GROUP_ID);
    });

    test('another payload waits for no group', async () => {
        const { sut, inboxRepository } = setup(async () => PayloadOutcome.Waiting);

        await sut.processMessage(received(new DeliveryStatusPayload(GROUP_ID, ['msg-1'], DeliveryStatus.Read)));

        expect(inboxRepository.scheduleRetry).toHaveBeenCalledWith(undefined, expect.any(Date), null);
    });

    test('a payload that fails waits for no group', async () => {
        const { sut, inboxRepository } = setup(async () => {
            throw new Error('offline');
        });

        await sut.processMessage(received(new GroupMessagePayload('msg-1', GROUP_ID, 'hi', [], 'token', new Date(1_000))));

        expect(inboxRepository.scheduleRetry).toHaveBeenCalledWith(undefined, expect.any(Date), null);
    });
});

describe('a strap', () => {
    test('wakes only the messages waiting for its group', async () => {
        const { sut, inboxRepository } = setup();

        await sut.processMessage(received(new GroupStrapPayload(GROUP_ID, 'Group', 1, 'head', ['epoch'], 'invite', [member])));

        expect(inboxRepository.makeMessagesReady).toHaveBeenCalledWith(GROUP_ID, expect.any(Date));
        expect(inboxRepository.deleteMessage).toHaveBeenCalledOnce();
    });
});
