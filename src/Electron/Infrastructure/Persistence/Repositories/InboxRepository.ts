import { Repository } from 'typeorm/repository/Repository.js';
import { IInboxRepository } from '#electron/Infrastructure/Interfaces/IInboxRepository';
import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';
import { getDbContext } from '../Context/DatabaseContext.js';

export class InboxRepository implements IInboxRepository {
    private readonly messages: Repository<InboxMessage>;

    public constructor() {
        this.messages = getDbContext().getRepository(InboxMessage);
    }

    public async saveMessageIfNew(message: InboxMessage): Promise<void> {
        await this.messages.createQueryBuilder().insert().values(message).orIgnore().updateEntity(false).execute();
    }

    public async saveDecryptedContent(sequence: number, content: string): Promise<void> {
        await this.messages.update({ sequence }, { content, isDecrypted: true });
    }

    public async deleteMessage(sequence: number): Promise<void> {
        await this.messages.delete({ sequence });
    }

    public async deleteAll(): Promise<void> {
        await this.messages.clear();
    }
}
