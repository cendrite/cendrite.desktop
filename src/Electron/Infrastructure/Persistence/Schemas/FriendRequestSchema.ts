import { EntitySchema } from 'typeorm';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { BaseSchema } from './BaseSchema.js';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';

export const FriendRequestSchema = new EntitySchema<FriendRequest>({
    name: 'FriendRequest',
    target: FriendRequest,
    columns: {
        ...BaseSchema.columns,
        tag: {
            type: 'text',
            primary: true,
        },
        profileKey: {
            type: 'text',
        },
        profileVersion: {
            type: 'text',
            default: '',
        },
        receivedAt: {
            type: 'integer',
        },
    },
    relations: {
        profile: {
            target: () => ProfileCache,
            type: 'many-to-one',
            joinColumn: { name: 'profileVersion', referencedColumnName: 'version' },
            createForeignKeyConstraints: false,
            persistence: false,
            nullable: true,
            eager: true,
        },
    },
});
