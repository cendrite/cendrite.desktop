import { Repository } from 'typeorm/repository/Repository.js';
import { IChatSettingRepository } from '#electron/Application/Contracts/Repositories/IChatSettingRepository';
import { ChatSetting } from '#electron/Domain/Entities/ChatSetting';
import { getDbContext } from '../Context/DatabaseContext.js';

export class ChatSettingRepository implements IChatSettingRepository {
    private readonly settings: Repository<ChatSetting>;

    public constructor() {
        this.settings = getDbContext().getRepository(ChatSetting);
    }

    public async get(chatId: string): Promise<ChatSetting | null> {
        return await this.settings.findOneBy({ chatId });
    }

    public async getAll(): Promise<ChatSetting[]> {
        return await this.settings.find();
    }

    public async save(setting: ChatSetting): Promise<void> {
        await this.settings.save(setting);
    }

    public async delete(chatId: string): Promise<void> {
        await this.settings.delete({ chatId });
    }

    public async deleteAll(): Promise<void> {
        await this.settings.clear();
    }
}
