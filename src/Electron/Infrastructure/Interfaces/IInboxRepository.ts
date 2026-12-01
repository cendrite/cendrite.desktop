import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';

export interface IInboxRepository {
    saveMessageIfNew(message: InboxMessage): Promise<void>;
    saveDecryptedContent(sequence: number, content: string): Promise<void>;
    deleteMessage(sequence: number): Promise<void>;
    deleteAll(): Promise<void>;
}
