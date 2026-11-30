import { ChatViewModel } from '@/React/Models/ChatViewModel.ts';
import { CreateChatCommand } from '@/Shared/Chat/CreateChat.ts';
import { DeleteChatCommand } from '@/Shared/Chat/DeleteChat.ts';
import { AddGroupMemberCommand } from '@/Shared/Groups/AddGroupMember.ts';
import { RenameGroupCommand } from '@/Shared/Groups/RenameGroup.ts';
import { SetGroupPictureCommand } from '@/Shared/Groups/SetGroupPicture.ts';
import { ChangeMemberPrivilegeCommand } from '@/Shared/Groups/ChangeMemberPrivilege.ts';
import { RemoveGroupMemberCommand } from '@/Shared/Groups/RemoveGroupMember.ts';
import { LeaveGroupCommand } from '@/Shared/Groups/LeaveGroup.ts';
import { DeleteGroupCommand } from '@/Shared/Groups/DeleteGroup.ts';
import { IsGroupDraftQuery } from '@/Shared/Groups/IsGroupDraft.ts';
import { v4 as uuid } from 'uuid';
import { ChatPrivileges } from '@/Shared/Enums/ChatPrivileges.ts';
import { ChatMemberViewModel } from '@/React/Models/ChatMemberViewModel.ts';
import { GetChatsQuery } from '@/Shared/Chat/GetChats.ts';
import { Contact } from '@/React/Models/Contact.ts';
import { User } from '@/React/Models/User.ts';
import { sha256 } from '@/Shared/HelperFunctions.ts';
import { MessageViewModel } from '@/React/Models/MessageViewModel.ts';
import { DeliveryStatus } from '@/Shared/Enums/DeliveryStatus.ts';
import { GetMessagesQuery } from '@/Shared/Chat/GetMessages.ts';
import { Media } from '@/React/Models/Media.ts';
import { SendMessageCommand } from '@/Shared/Chat/SendMessage.ts';
import { ResendMessageCommand } from '@/Shared/Chat/ResendMessage.ts';
import { UpdateDeliveryStatusCommand } from '@/Shared/Chat/UpdateDeliveryStatus.ts';

export class ChatService {
    public async sendMessage(
        user: User,
        connectionIds: string[],
        recipientTags: string[],
        chatId: string,
        text: string | null,
        media: Media[] = [],
    ): Promise<MessageViewModel | null> {
        if (!text && media.length === 0) return null;

        const messageResult = await window.electron.sendRequestAsync(
            new SendMessageCommand(
                chatId,
                uuid().toString(),
                user.connectionId,
                this.generateParticipantList(user.userTag, recipientTags),
                [...connectionIds, user.externalConnectionIds].flat(),
                text || '',
                media,
            ),
        );

        if (!messageResult.success) {
            console.error('Failed to send message:', messageResult.errorMessage);
            return null;
        }

        const message = MessageViewModel.mapFromContract(messageResult.data);

        return message;
    }

    public async resendMessage(chatId: string, messageId: string) {
        const result = await window.electron.sendRequestAsync(new ResendMessageCommand(chatId, messageId));

        if (!result.success) {
            console.error('Failed to resend message:', result.errorMessage);
        }
    }

    public async updateDeliveryStatus(
        user: User,
        chat: ChatViewModel,
        deliveryStatus: DeliveryStatus,
    ): Promise<string[]> {
        const messageIds = chat.messages
            .filter(
                (m) =>
                    m.deliveryStatus !== DeliveryStatus.Read &&
                    m.deliveryStatus === DeliveryStatus.Received &&
                    m.senderId !== user.connectionId &&
                    !user.externalConnectionIds.includes(m.senderId),
            )
            .map((m) => m.id);

        if (messageIds.length === 0) return [];

        await window.electron.sendRequestAsync(
            new UpdateDeliveryStatusCommand(
                chat.id,
                user.connectionId,
                messageIds,
                chat.chatMembers.map((m) => m.devices).flat(),
                chat.chatMembers.map((m) => m.userTag),
                deliveryStatus,
            ),
        );

        return messageIds;
    }

    public async deleteChat(chatId: string): Promise<void> {
        await window.electron.sendRequestAsync(new DeleteChatCommand(chatId));
    }

    public async addGroupMember(groupId: string, friendId: string): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new AddGroupMemberCommand(groupId, friendId));

        return result.success ? null : result.errorMessage.message;
    }

    public async renameGroup(groupId: string, name: string): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new RenameGroupCommand(groupId, name));

        return result.success ? null : result.errorMessage.message;
    }

    public async setGroupPicture(groupId: string, picture: string | null): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new SetGroupPictureCommand(groupId, picture));

        return result.success ? null : result.errorMessage.message;
    }

    public async changeMemberPrivilege(groupId: string, userTag: string, privilege: ChatPrivileges): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new ChangeMemberPrivilegeCommand(groupId, userTag, privilege));

        return result.success ? null : result.errorMessage.message;
    }

    public async removeGroupMember(groupId: string, userTag: string): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new RemoveGroupMemberCommand(groupId, userTag));

        return result.success ? null : result.errorMessage.message;
    }

    public async leaveGroup(groupId: string, successorTag: string | null): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new LeaveGroupCommand(groupId, successorTag));

        return result.success ? null : result.errorMessage.message;
    }

    public async deleteGroup(groupId: string): Promise<string | null> {
        const result = await window.electron.sendRequestAsync(new DeleteGroupCommand(groupId));

        return result.success ? null : result.errorMessage.message;
    }

    public async isGroupDraft(groupId: string): Promise<boolean> {
        const result = await window.electron.sendRequestAsync(new IsGroupDraftQuery(groupId));

        return result.success && result.data;
    }

    public async initializeChat(user: User, contact: Contact): Promise<ChatViewModel> {
        const chatId = await this.deriveChatId(user.userTag, contact.id);
        const result = await window.electron.sendRequestAsync(
            new CreateChatCommand(chatId, [contact.id],  ChatPrivileges.Admin),
        );

        if (!result.success) throw new Error('Failed to create chat');

        const memberDto = result.data.members[0];
        const chatMember = new ChatMemberViewModel(
            memberDto.id,
            memberDto.privelege,
            memberDto.displayName,
            memberDto.userTag,
            memberDto.connectionsIds ?? [],
            contact,
            memberDto.avatarKey,
        );

        return new ChatViewModel(result.data.id, [chatMember]);
    }

    public async createGroupChat(contacts: Contact[], groupName: string | null): Promise<ChatViewModel> {
        const chatId = uuid().toString();

        const result = await window.electron.sendRequestAsync(
            new CreateChatCommand(
                chatId,
                contacts.map((c) => c.id),
                ChatPrivileges.Member,
                groupName,
                true,
            ),
        );

        if (!result.success) throw new Error('Failed to create group chat');

        const members = result.data.members.map((memberDto) => {
            const contact = contacts.find((c) => c.id === memberDto.friendId) ?? null;

            return new ChatMemberViewModel(
                memberDto.id,
                memberDto.privelege,
                memberDto.displayName,
                memberDto.userTag,
                memberDto.connectionsIds ?? [],
                contact,
                memberDto.avatarKey,
            );
        });

        return new ChatViewModel(result.data.id, members, [], true, groupName);
    }

    public async getChats(contacts: Contact[]): Promise<ChatViewModel[]> {
        const chatsResult = await window.electron.sendRequestAsync(new GetChatsQuery(30, 20));

        if (!chatsResult.success) {
            throw new Error('Failed to get chats');
        }

        return chatsResult.data.map((chatDto) => {
            const members = chatDto.members.map((memberDto) => {
                const contact = contacts.find((c) => c.id === memberDto.friendId) ?? null;

                return new ChatMemberViewModel(
                    memberDto.id,
                    memberDto.privelege,
                    memberDto.displayName,
                    memberDto.userTag,
                    memberDto.connectionsIds ?? [],
                    contact,
                    memberDto.avatarKey,
                );
            });

            const messages = chatDto.messages.map((msgDto) => MessageViewModel.mapFromContract(msgDto));

            return new ChatViewModel(
                chatDto.id,
                members,
                messages,
                chatDto.isGroup,
                chatDto.groupName,
                chatDto.muted,
                chatDto.muteTimer ? new Date(chatDto.muteTimer) : null,
                chatDto.groupPicture,
            );
        });
    }

    public async getMessages(chatId: string, offset: number, take: number): Promise<MessageViewModel[]> {
        const messages = await window.electron.sendRequestAsync(
            new GetMessagesQuery(chatId, offset, take),
        );

        if (!messages.success) {
            throw new Error('Failed to get messages');
        }

        return messages.data.map((c) => MessageViewModel.mapFromContract(c));
    }

    public async deriveChatId(a: string, b: string): Promise<string> {
        const [sh, lo] = [a, b].sort();
        const input = `cendrite:dm:${sh}:${lo}`;
        return await sha256(input);
    }

    private generateParticipantList(userTag: string, friendIds: string[]): string[] {
        const participantIds = new Set<string>();
        friendIds.forEach((id) => {
            participantIds.add(id);
        });
        participantIds.add(userTag);
        return Array.from(participantIds);
    }
}
