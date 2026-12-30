import { ChatSetting } from '#electron/Domain/Entities/ChatSetting';

export interface IChatSettingRepository {
    get(chatId: string): Promise<ChatSetting | null>;
    getAll(): Promise<ChatSetting[]>;
    save(setting: ChatSetting): Promise<void>;
    delete(chatId: string): Promise<void>;
    deleteAll(): Promise<void>;
}
