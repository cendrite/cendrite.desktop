import 'reflect-metadata';
import { DataSource, IsNull, Not } from 'typeorm';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { OutboxEvent } from '#electron/Infrastructure/Models/OutboxEvent';
import { FriendSchema } from '../Schemas/FriendSchema.js';
import { FriendConnectionIdSchema } from '../Schemas/FriendConnectionIdSchema.js';
import { DeviceSchema } from '../Schemas/DeviceSchema.js';
import { UserSchema } from '../Schemas/UserSchema.js';
import { ChatSchema } from '../Schemas/ChatSchema.js';
import { ChatMemberSchema } from '../Schemas/ChatMemberSchema.js';
import { MessageSchema } from '../Schemas/MessageSchema.js';
import { UserConnectionIdSchema } from '../Schemas/UserConnectionIdSchema.js';
import { EcPreKeySchema } from '../Schemas/EcPreKeySchema.js';
import { IdentityKeysSchema } from '../Schemas/IdentityKeysSchema.js';
import { IdentityCacheSchema } from '../Schemas/IdentityCacheSchema.js';
import { PinnedAccountKeySchema } from '../Schemas/PinnedAccountKeySchema.js';
import { SignedPreKeySchema } from '../Schemas/SignedPreKeySchema.js';
import { SessionRecordSchema } from '../Schemas/SessionRecordSchema.js';
import { GroupEpochKeySchema } from '../Schemas/GroupEpochKeySchema.js';
import { GroupWriteKeySchema } from '../Schemas/GroupWriteKeySchema.js';
import { PendingGroupWriteKeySchema } from '../Schemas/PendingGroupWriteKeySchema.js';
import { LedgerEventRecordSchema } from '../Schemas/LedgerEventRecordSchema.js';
import { GroupRecordSchema } from '../Schemas/GroupRecordSchema.js';
import { PrivateTokenSchema } from '../Schemas/PrivateTokenSchema.js';
import { AccountStoreStateSchema } from '../Schemas/AccountStoreStateSchema.js';
import { FriendRequestSchema } from '../Schemas/FriendRequestSchema.js';
import { ChatSettingSchema } from '../Schemas/ChatSettingSchema.js';
import { ProfileCacheSchema } from '../Schemas/ProfileCacheSchema.js';
import { MessageMediaSchema } from '../Schemas/MessageMediaSchema.js';
import { OutboxEventSchema } from '../Schemas/OutboxEventSchema.js';
import { InboxMessageSchema } from '../Schemas/InboxMessageSchema.js';
import { KyberPreKeySchema } from '../Schemas/KyberPreKeySchema.js';
import { AppearanceSettingsSchema } from '../Schemas/AppearanceSettingsSchema.js';
import { EmojiSettingsSchema } from '../Schemas/EmojiSettingsSchema.js';
import { NotificationSettingsSchema } from '../Schemas/NotificationSettingsSchema.js';

let dbContext: DataSource;

export async function initializeDatabase(dbPath: string | null = null): Promise<DataSource> {
    const finalDbPath = dbPath ? dbPath : './src/Electron/Persistence/Context/msg.db';

    const newDbContext = new DataSource({
        type: 'sqlite',
        database: finalDbPath,
        logging: false,
        entities: [
            UserSchema,
            UserConnectionIdSchema,
            DeviceSchema,
            FriendSchema,
            FriendConnectionIdSchema,
            ChatSchema,
            ChatMemberSchema,
            MessageSchema,
            MessageMediaSchema,
            EcPreKeySchema,
            SessionRecordSchema,
            IdentityKeysSchema,
            IdentityCacheSchema,
            PinnedAccountKeySchema,
            SignedPreKeySchema,
            KyberPreKeySchema,
            OutboxEventSchema,
            InboxMessageSchema,
            AppearanceSettingsSchema,
            EmojiSettingsSchema,
            NotificationSettingsSchema,
            GroupEpochKeySchema,
            GroupWriteKeySchema,
            PendingGroupWriteKeySchema,
            LedgerEventRecordSchema,
            GroupRecordSchema,
            PrivateTokenSchema,
            AccountStoreStateSchema,
            FriendRequestSchema,
            ProfileCacheSchema,
            ChatSettingSchema,
        ],
        migrations: [],
        synchronize: true,
    });
    try {
        await newDbContext.initialize();
        dbContext = newDbContext;
        await backfillChatMemberUserTags(newDbContext);
        await removeLegacyData(newDbContext);
        console.log('Connected to the database at:', finalDbPath);
        return dbContext;
    } catch (error) {
        console.error('Error connecting to the database', error);
        throw error;
    }
}

/**
 * userTag arrived after chat members already existed, and synchronize cannot add a non-null column to a
 * populated table. Existing rows take the tag from the friend they were created against.
 */
async function backfillChatMemberUserTags(ctx: DataSource): Promise<void> {
    const metadata = ctx.getMetadata(ChatMember);
    const table = metadata.tableName;
    const userTag = metadata.findColumnWithPropertyName('userTag')!.databaseName;
    const friendId = metadata.findRelationWithPropertyPath('friend')!.joinColumns[0].databaseName;

    await ctx.query(
        `UPDATE "${table}" SET "${userTag}" = "${friendId}" WHERE "${userTag}" IS NULL AND "${friendId}" IS NOT NULL`,
    );
}

async function removeLegacyData(ctx: DataSource): Promise<void> {
    await ctx.getRepository(OutboxEvent).delete({ processedOn: Not(IsNull()) });
    await ctx.query('DROP TABLE IF EXISTS "refresh_token"');
    await ctx.query('DROP TABLE IF EXISTS "avatar"');
}

export function getDbContext(): DataSource {
    if (!dbContext) {
        throw new Error('Database context not initialized');
    }
    return dbContext;
}
