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
        await sut.saveMessageIfNew(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(1)));
        const [saved] = await inbox().find();
        await sut.saveDecryptedContent(saved.sequence, 'decrypted');

        await sut.saveMessageIfNew(new InboxMessage('msg-1', 'bob-laptop', 'encrypted', new Date(2)));

        const messages = await inbox().find();
        expect(messages).toHaveLength(1);
        expect(messages[0]).toMatchObject({ content: 'decrypted', isDecrypted: true, receivedAt: new Date(1) });
    });
});
