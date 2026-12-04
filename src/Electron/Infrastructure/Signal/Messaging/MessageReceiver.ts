import { ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IInboxRepository } from '#electron/Infrastructure/Interfaces/IInboxRepository';
import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';

export interface IMessageReceiver {
    handle(message: ServerMessage): void;
}

export class MessageReceiver implements IMessageReceiver {
    constructor(
        private readonly inboxRepository: IInboxRepository,
        private readonly inboxPump: IPump,
    ) { }

    public async handle(message: ServerMessage): Promise<void> {
        await this.inboxRepository.saveMessage(new InboxMessage(message.id, message.senderId, message.payload, new Date()));
        this.inboxPump.notify();
    }
}
