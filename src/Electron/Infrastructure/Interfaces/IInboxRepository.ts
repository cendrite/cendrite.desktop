import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';

export interface IInboxRepository {
    saveMessage(message: InboxMessage): Promise<void>;
    getMessage(now: Date): Promise<InboxMessage | null>;
    saveDecryptedContent(sequence: number, content: string): Promise<void>;
    scheduleRetry(sequence: number, nextAttemptAt: Date, groupId: string | null): Promise<void>;
    makeMessagesReady(groupId: string, now: Date): Promise<void>;
    deleteMessage(sequence: number): Promise<void>;
    deleteAll(): Promise<void>;
}
