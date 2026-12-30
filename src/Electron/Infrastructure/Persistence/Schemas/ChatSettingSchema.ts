import { EntitySchema } from 'typeorm';
import { ChatSetting } from '#electron/Domain/Entities/ChatSetting';
import { BaseSchema } from './BaseSchema.js';

export const ChatSettingSchema = new EntitySchema<ChatSetting>({
    name: 'ChatSetting',
    target: ChatSetting,
    columns: {
        ...BaseSchema.columns,
        chatId: {
            type: 'text',
            primary: true,
        },
        muted: {
            type: 'boolean',
            default: false,
        },
    },
});
