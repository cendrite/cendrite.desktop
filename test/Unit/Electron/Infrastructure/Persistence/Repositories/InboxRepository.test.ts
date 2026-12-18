import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { getDbContext, initializeDatabase } from '../../../../../../src/Electron/Infrastructure/Persistence/Context/DatabaseContext.js';
import { InboxRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/InboxRepository.js';
import { InboxMessage } from '../../../../../../src/Electron/Infrastructure/Models/InboxMessage.js';

let sut: InboxRepository;

beforeAll(async () => {
    await initializeDatabase(':memory:');
    sut = new InboxRepository();
});

beforeEach(async () => {
    await sut.deleteAll();
});

const inbox = () => getDbContext().getRepository(InboxMessage);

describe('saving a received message', () => {
    test('ignores a redelivered message and keeps its decrypted content', async () => {
        await sut.saveMessage(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(1)));
        const [saved] = await inbox().find();
        await sut.saveDecryptedContent(saved.sequence, 'decrypted');

        await sut.saveMessage(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(2)));

        const messages = await inbox().find();
        expect(messages).toHaveLength(1);
        expect(messages[0]).toMatchObject({ content: 'decrypted', isDecrypted: true, receivedAt: new Date(1) });
    });
});

describe('picking the next message', () => {
    test('returns the oldest ready message and skips one that waits', async () => {
        await sut.saveMessage(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(1_000)));
        await sut.saveMessage(new InboxMessage('msg-2', 'bob-laptop', 'encrypted', new Date(2_000)));
        const first = await sut.getMessage(new Date(3_000));
        await sut.scheduleRetry(first!.sequence, new Date(10_000), null);

        const next = await sut.getMessage(new Date(3_000));

        expect(next).toMatchObject({ messageId: 'msg-2', attempts: 0 });
    });

    test('counts attempts and returns a waiting message once its retry time has come', async () => {
        await sut.saveMessage(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(1_000)));
        const message = await sut.getMessage(new Date(1_000));
        await sut.scheduleRetry(message!.sequence, new Date(10_000), null);

        expect(await sut.getMessage(new Date(9_999))).toBeNull();
        expect(await sut.getMessage(new Date(10_000))).toMatchObject({ messageId: 'msg-1', attempts: 1 });
    });

    test('makes the messages waiting for a group ready and leaves the others waiting', async () => {
        await sut.saveMessage(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(1_000)));
        await sut.saveMessage(new InboxMessage('msg-2', 'bob-laptop', 'encrypted', new Date(1_000)));
        await sut.saveMessage(new InboxMessage('msg-3', 'bob-laptop', 'encrypted', new Date(1_000)));
        const [first, second, third] = await inbox().find({ order: { sequence: 'ASC' } });
        await sut.scheduleRetry(first.sequence, new Date(10_000), 'group-a');
        await sut.scheduleRetry(second.sequence, new Date(10_000), 'group-b');
        await sut.scheduleRetry(third.sequence, new Date(10_000), null);

        await sut.makeMessagesReady('group-a', new Date(2_000));

        const ready = await inbox().find({ where: { nextAttemptAt: new Date(2_000) } });
        expect(ready.map((m) => m.messageId)).toEqual(['msg-1']);
    });

    test('a retry for another reason forgets the group it waited for', async () => {
        await sut.saveMessage(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(1_000)));
        const message = await sut.getMessage(new Date(1_000));
        await sut.scheduleRetry(message!.sequence, new Date(10_000), 'group-a');
        await sut.scheduleRetry(message!.sequence, new Date(20_000), null);

        await sut.makeMessagesReady('group-a', new Date(2_000));

        expect(await sut.getMessage(new Date(2_000))).toBeNull();
    });
});
