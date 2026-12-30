import { EntitySchema } from 'typeorm';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { BaseSchema } from './BaseSchema.js';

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
        receivedAt: {
            type: 'integer',
        },
    },
});
