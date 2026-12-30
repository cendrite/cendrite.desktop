import { Result } from "#shared/Result/Result";
import { Chat } from "#electron/Domain/Aggregates/Chat";
import { Message } from "#electron/Domain/Entities/Message";
import { ChatContract } from "#shared/Models/ChatContract";
import { ChatMemberContract } from "#shared/Models/ChatMemberContract";
import { MediaContract } from "#shared/Models/MediaContract";
import { MessageContract } from "#shared/Models/MessageContract";
import { IChatStore } from "#electron/Application/Contracts/Repositories/IChatStore";
import { IGroupRepository } from "#electron/Application/Contracts/Repositories/IGroupRepository";
import { IMediaStore } from "#electron/Application/Contracts/Repositories/IMediaStore";
import { IProfileCacheRepository } from "#electron/Application/Contracts/Repositories/IProfileCacheRepository";
import { ProfileCache } from "#electron/Domain/Entities/ProfileCache";
import { IChatSettingRepository } from "#electron/Application/Contracts/Repositories/IChatSettingRepository";
import { Handler } from "#electron/Application/Mediator/Handler";
import { GetChatsQuery } from "#shared/Chat/GetChats";

export class GetChatsQueryHandler implements Handler<GetChatsQuery, ChatContract[]> {
    constructor(
        private readonly chatStore: IChatStore,
        private readonly mediaStore: IMediaStore,
        private readonly groupRepository: IGroupRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
        private readonly chatSettingRepository: IChatSettingRepository,
    ) { }
    public async handle(request: GetChatsQuery): Promise<Result<ChatContract[]>> {

        const chats = await this.chatStore.getChats(request.chatCount);

        await Promise.all(
            chats.map(async (chat) => {
                const messages = await this.chatStore.getMessages(chat.id, 0, request.msgCountPerChat);
                chat.messages = messages.slice().reverse();
            }),
        );

        const groupIds = new Set(await this.groupRepository.getIds());

        const friendVersions = chats.flatMap((chat) => chat.members.flatMap((member) => (member.friend ? [member.friend.profileVersion] : [])));
        const profiles = await this.profileCacheRepository.getMany(friendVersions);

        const muted = new Set((await this.chatSettingRepository.getAll()).filter((setting) => setting.muted).map((setting) => setting.chatId));

        const chatDtos = await this.mapToDto(chats, groupIds, profiles, muted);
        return Result.success<ChatContract[]>(chatDtos);
    }

    private async mapToDto(chats: Chat[], groupIds: Set<string>, profiles: ProfileCache[], muted: Set<string>): Promise<ChatContract[]> {
        return Promise.all(
            chats.map(
                async (chat) =>
                    new ChatContract(
                        chat.id,
                        groupIds.has(chat.id),
                        chat.groupName,
                        chat.members.map((member) => {
                            const profile = profiles.find((p) => p.version === member.friend?.profileVersion);
                            return new ChatMemberContract(
                                member.id,
                                member.friend?.id ?? null,
                                member.userTag,
                                member.privilege,
                                profile?.name ?? member.displayName ?? member.userTag,
                                member.devices,
                                profile?.avatarKey ?? member.avatarKey,
                            );
                        }),
                        chat.messageTtl,
                        muted.has(chat.id),
                        chat.muteTimer,
                        await Promise.all(chat.messages.map((m) => this.toMessageContracts(m))),
                    ),
            ),
        );
    }

    private async toMessageContracts(message: Message): Promise<MessageContract> {

        const mediaDtos: MediaContract[] = [];
        for (const m of message.messageMedia ?? []) {
            const mediaContent = await this.mediaStore.get(m.id);
            mediaDtos.push(new MediaContract(m.id, m.type, mediaContent));
        }

        return new MessageContract(
            message.id,
            message.chatId,
            message.senderId,
            message.content,
            message.timestamp,
            mediaDtos,
            message.deliveryStatus,
            message.messageToken,
            message.senderName,
        );
    }
}
