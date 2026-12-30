import { In, IsNull, Not, Repository } from 'typeorm';
import { Chat } from '#electron/Domain/Aggregates/Chat';
import { getDbContext } from '../Context/DatabaseContext.js';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { ChatSetting } from '#electron/Domain/Entities/ChatSetting';
import { Message } from '#electron/Domain/Entities/Message';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';

export class ChatStore implements IChatStore {
    private readonly chatRepository: Repository<Chat>;
    private readonly memberRepository: Repository<ChatMember>;
    private readonly messageRepository: Repository<Message>;
    private readonly settingRepository: Repository<ChatSetting>;

    public constructor() {
        const dbContext = getDbContext();
        this.chatRepository = dbContext.getRepository(Chat);
        this.memberRepository = dbContext.getRepository(ChatMember);
        this.messageRepository = dbContext.getRepository(Message);
        this.settingRepository = dbContext.getRepository(ChatSetting);
    }

    public async hasMessage(messageId: string): Promise<boolean> {
        return this.messageRepository.existsBy({ id: messageId });
    }

    public async getMessage(chatId: string, messageId: string): Promise<Message | null> {
        return this.messageRepository.findOne({
            where: { id: messageId, chat: { id: chatId } },
            relations: { messageMedia: true },
        });
    }

    public async markMessage(messageId: string, status: DeliveryStatus): Promise<void> {
        await this.messageRepository
            .createQueryBuilder()
            .update(Message)
            .set({ deliveryStatus: status })
            .where('id = :messageId', { messageId })
            .execute();
    }

    public async getNextPendingMessage(): Promise<Message | null> {
        return this.messageRepository.findOne({
            where: { deliveryStatus: DeliveryStatus.Pending },
            order: { timestamp: 'ASC' },
        });
    }

    public async storeMessage(message: Message) {
        await this.messageRepository.save(message);
    }

    public async getChat(chatId: string): Promise<Chat | null> {
        return this.chatRepository.findOne({
            where: { id: chatId },
        });
    }

    public async getChatWithMembers(chatId: string): Promise<Chat> {
        const chat = await this.chatRepository.findOne({
            where: { id: chatId },
            relations: { setting: true, members: { profile: true, friend: { connectionIds: true, profile: true } } },
        });
        if (!chat) {
            throw new Error(`Chat with ID ${chatId} not found`);
        }
        return chat;
    }

    public async deleteChat(chatId: string): Promise<void> {
        await this.chatRepository.delete(chatId);
    }

    public async getChats(limit: number): Promise<Chat[]> {
        return this.chatRepository
            .createQueryBuilder('chat')
            .leftJoinAndSelect('chat.setting', 'setting')
            .leftJoinAndSelect('chat.members', 'members')
            .leftJoinAndSelect('members.friend', 'friend')
            .leftJoinAndSelect('friend.connectionIds', 'connectionIds')
            .leftJoinAndSelect('friend.profile', 'profile')
            .leftJoinAndSelect('members.profile', 'memberProfile')
            .leftJoinAndSelect('chat.messages', 'messages')
            .where('chat.listed = :listed', { listed: true })
            .addSelect('MAX(messages.timestamp)', 'latestMessage')
            .groupBy('chat.id')
            .addGroupBy('setting.chatId')
            .addGroupBy('members.id')
            .addGroupBy('friend.id')
            .addGroupBy('connectionIds.id')
            .addGroupBy('profile.version')
            .addGroupBy('memberProfile.version')
            .orderBy('latestMessage', 'DESC')
            .limit(limit)
            .getMany();
    }

    public async getMessages(chatId: string, skip: number, take: number): Promise<Message[]> {
        return this.messageRepository.find({
            where: { chat: { id: chatId } },
            relations: { messageMedia: true },
            skip: skip,
            order: { timestamp: 'DESC' },
            take: take,
        });
    }

    public async updateDeliveryStatus(chatId: string, messageIds: string[], status: DeliveryStatus): Promise<void> {
        await this.messageRepository
            .createQueryBuilder()
            .update(Message)
            .set({ deliveryStatus: status })
            .where('chatId = :chatId', { chatId })
            .andWhere('id IN (:...messageIds)', { messageIds })
            .execute();
    }

    // A group outlives any single membership, so only the one to one chat with that friend goes.
    public async deleteByFriendId(friendId: string): Promise<void> {
        await this.chatRepository
            .createQueryBuilder()
            .delete()
            .where('id IN (SELECT chatId FROM chat_member WHERE friendId = :friendId)', { friendId })
            .andWhere('NOT EXISTS (SELECT 1 FROM "group" WHERE "group".groupId = Chat.id)')
            .execute();
    }

    public async create(chat: Chat): Promise<Chat> {
        return await this.chatRepository.save(chat);
    }

    public async addMembers(chatId: string, members: ChatMember[]): Promise<void> {
        for (const member of members) member.chat = { id: chatId } as Chat;

        await this.memberRepository.save(members);
    }

    public async removeMembers(memberIds: string[]): Promise<void> {
        if (memberIds.length > 0) await this.memberRepository.delete(memberIds);
    }

    public async getMediaIds(chatId: string): Promise<string[]> {
        const messages = await this.messageRepository.find({
            where: { chat: { id: chatId } },
            relations: { messageMedia: true },
        });

        return messages.flatMap((message) => (message.messageMedia ?? []).map((media) => media.id));
    }

    public async setGroupName(chatId: string, name: string | null): Promise<void> {
        await this.chatRepository.update({ id: chatId }, { groupName: name });
    }

    public async setMemberPrivilege(memberId: string, privilege: ChatPrivileges): Promise<void> {
        await this.memberRepository.update({ id: memberId }, { privilege });
    }

    public async setMemberDevices(memberId: string, connectionIds: string[]): Promise<void> {
        await this.memberRepository.update({ id: memberId }, { connectionIds });
    }

    public async setMemberKey(memberId: string, profileKey: string, profileVersion: string): Promise<void> {
        await this.memberRepository.update({ id: memberId }, { profileKey, profileVersion });
    }

    public async getMembers(userTags?: string[]): Promise<ChatMember[]> {
        return this.memberRepository.findBy({ userTag: userTags ? In(userTags) : undefined, profileKey: Not(IsNull()) });
    }

    public async markListed(chatId: string): Promise<void> {
        await this.chatRepository.update({ id: chatId, listed: false }, { listed: true });
    }

    public async setMuted(chatIds: string[]): Promise<void> {
        await this.settingRepository.clear();
        await this.settingRepository.save(chatIds.map((chatId) => new ChatSetting(chatId, true)));
    }

    public async clear(): Promise<void> {
        await this.settingRepository.clear();
        await this.chatRepository.clear();
        await this.memberRepository.clear();
        await this.messageRepository.clear();
    }
}
