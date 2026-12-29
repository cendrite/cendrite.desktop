import { EntitySchema } from 'typeorm';
import { Avatar } from '#electron/Domain/Entities/Avatar';
import { BaseSchema } from './BaseSchema.js';

export const AvatarSchema = new EntitySchema<Avatar>({
    name: 'Avatar',
    target: Avatar,
    columns: {
        ...BaseSchema.columns,
        profileVersion: {
            type: 'varchar',
            primary: true,
        },
        key: {
            type: 'varchar',
        },
        bytes: {
            type: 'blob',
        },
    },
    indices: [{ columns: ['key'] }],
});
