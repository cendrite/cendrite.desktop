import { Result } from '#shared/Result/Result';
import { Chat } from '#electron/Domain/Aggregates/Chat';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { ChatContract } from '#shared/Models/ChatContract';
import { ChatMemberContract } from '#shared/Models/ChatMemberContract';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { Handler } from '#electron/Application/Mediator/Handler';
import { CreateChatCommand } from '#shared/Chat/CreateChat';
import { IGroupService } from '#electron/Application/Services/Group/GroupService';
import { v4 as uuid } from 'uuid';

export class CreateChatCommandHandler implements Handler<CreateChatCommand, ChatContract> {
    constructor(
        private readonly friendRepository: IFriendRepository,
        private readonly chatStore: IChatStore,
        private readonly groupService: IGroupService,
        private readonly profileCacheRepository: IProfileCacheRepository,
    ) { }

    public async handle(cmd: CreateChatCommand): Promise<Result<ChatContract>> {
        const friend = await this.friendRepository.getByIds(cmd.friendIds);

        if (!friend) {
            throw new Error('Friend not found');
        }

        const profiles = await this.profileCacheRepository.getMany(friend.map((f) => f.profileVersion));
        const chatMembers = friend.map((f) => ChatMember.create(uuid().toString(), cmd.chatMemberPrivilege, f, profiles.find((p) => p.version === f.profileVersion)?.name ?? f.id));

        const newChat = new Chat(cmd.chatId, chatMembers, [], cmd.groupName);

        const chat = await this.chatStore.create(newChat);

        if (cmd.isGroup) {
            await this.groupService.createGroup(chat.id);
        }

        const chatContract = this.mapToContract(chat, cmd.isGroup, profiles);

        return Result.success<ChatContract>(chatContract);
    }

    private mapToContract(chat: Chat, isGroup: boolean, profiles: ProfileCache[]): ChatContract {
        return new ChatContract(
            chat.id,
            isGroup,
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
            chat.muted,
            chat.muteTimer,
            [],
        );
    }
}
