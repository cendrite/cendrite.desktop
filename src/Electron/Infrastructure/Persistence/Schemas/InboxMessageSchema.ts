import { EntitySchema } from 'typeorm';
import { InboxMessage } from '#electron/Infrastructure/Models/InboxMessage';

export const InboxMessageSchema = new EntitySchema<InboxMessage>({
    name: 'inbox_message',
    target: InboxMessage,
    columns: {
        sequence: {
            type: 'integer',
            primary: true,
            generated: 'increment',
        },
        messageId: {
            type: 'varchar',
            nullable: false,
        },
        senderId: {
            type: 'varchar',
            nullable: false,
        },
        content: {
            type: 'text',
            nullable: false,
        },
        isDecrypted: {
            type: 'boolean',
            nullable: false,
        },
        receivedAt: {
            type: 'datetime',
            nullable: false,
        },
        nextAttemptAt: {
            type: 'datetime',
            nullable: false,
        },
        attempts: {
            type: 'integer',
            nullable: false,
            default: 0,
        },
        groupId: {
            type: 'varchar',
            nullable: true,
        },
    },
    uniques: [{ columns: ['messageId'] }],
});
