import { LessThanOrEqual, MoreThan } from 'typeorm';
import { Repository } from 'typeorm/repository/Repository.js';
import { IInboxRepository } from '#electron/Infrastructure/Interfaces/IInboxRepository';
import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';
import { getDbContext } from '../Context/DatabaseContext.js';

export class InboxRepository implements IInboxRepository {
    private readonly messages: Repository<InboxMessage>;

    public constructor() {
        this.messages = getDbContext().getRepository(InboxMessage);
    }

    public async saveMessage(message: InboxMessage): Promise<void> {
        await this.messages.createQueryBuilder().insert().values(message).orIgnore().updateEntity(false).execute();
    }

    public async getMessage(now: Date): Promise<InboxMessage | null> {
        return this.messages.findOne({
            where: { nextAttemptAt: LessThanOrEqual(now) },
            order: { sequence: 'ASC' },
        });
    }

    public async saveDecryptedContent(sequence: number, content: string): Promise<void> {
        await this.messages.update({ sequence }, { content, isDecrypted: true });
    }

    public async scheduleRetry(sequence: number, nextAttemptAt: Date, groupId: string | null): Promise<void> {
        await this.messages.update({ sequence }, { nextAttemptAt, groupId, attempts: () => 'attempts + 1' });
    }

    public async makeMessagesReady(groupId: string, now: Date): Promise<void> {
        await this.messages.update({ groupId, nextAttemptAt: MoreThan(now) }, { nextAttemptAt: now });
    }

    public async deleteMessage(sequence: number): Promise<void> {
        await this.messages.delete({ sequence });
    }

    public async deleteAll(): Promise<void> {
        await this.messages.clear();
    }
}
