import { EntitySchema } from 'typeorm';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { BaseSchema } from './BaseSchema.js';

export const ProfileCacheSchema = new EntitySchema<ProfileCache>({
    name: 'ProfileCache',
    target: ProfileCache,
    columns: {
        ...BaseSchema.columns,
        version: {
            type: 'varchar',
            primary: true,
        },
        name: {
            type: 'text',
        },
        avatar: {
            type: 'blob',
            nullable: true,
            select: false,
        },
        avatarKey: {
            type: 'varchar',
            nullable: true,
        },
        etag: {
            type: 'varchar',
            nullable: true,
        },
        fetchedAt: {
            type: 'datetime',
            transformer: {
                to: (value: Date) => value,
                from: (value: string) => new Date(value),
            },
        },
    },
    indices: [{ columns: ['avatarKey'] }],
});
