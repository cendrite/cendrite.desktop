import { BrowserWindow } from 'electron';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { ILedgerSyncService } from '#electron/Application/Contracts/Services/ILedgerSyncService';
import { IGroupRepository } from '#electron/Application/Contracts/Repositories/IGroupRepository';
import { IMediaStore } from '#electron/Application/Contracts/Repositories/IMediaStore';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { INotificationService } from '#electron/Application/Contracts/Services/INotificationService';
import { IMediaService } from '#electron/Application/Services/Media/MediaService';
import { Chat } from '#electron/Domain/Aggregates/Chat';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { Group } from '#electron/Domain/Entities/Group';
import { Message } from '#electron/Domain/Entities/Message';
import { MessageMedia } from '#electron/Domain/Entities/MessageMedia';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { DirectMessagePayload, GroupMessagePayload, MessagePayload } from '#electron/Domain/Protocol/Payload';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { MediaContract } from '#shared/Models/MediaContract';
import { MessageContract } from '#shared/Models/MessageContract';
import { v4 as uuid } from 'uuid';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class ChatMessageHandler implements IPayloadHandler<MessagePayload> {
    constructor(
        private readonly chatStore: IChatStore,
        private readonly mediaStore: IMediaStore,
        private readonly mediaService: IMediaService,
        private readonly friendRepository: IFriendRepository,
        private readonly userRepository: IUserRepository,
        private readonly mainWindow: BrowserWindow,
        private readonly notificationService: INotificationService,
        private readonly groupRepository: IGroupRepository,
        private readonly ledgerSyncService: ILedgerSyncService,
    ) { }

    public async handlePayload(senderId: string, payload: MessagePayload): Promise<PayloadOutcome> {
        if (await this.chatStore.hasMessage(payload.messageId)) return PayloadOutcome.Handled;

        if (payload instanceof GroupMessagePayload) return this.handleGroupMessage(senderId, payload);
        if (payload instanceof DirectMessagePayload) return this.handleDirectMessage(senderId, payload);

        throw new Error(`ChatMessageHandler: unknown message payload type ${payload.type}`);
    }

    private async handleGroupMessage(senderId: string, payload: GroupMessagePayload): Promise<PayloadOutcome> {
        const group = await this.groupRepository.get(payload.chatId);
        if (!group) return PayloadOutcome.Waiting;
        if (group.lifecycle === GroupLifecycle.Left) return PayloadOutcome.Handled;

        const isOwnDevice = await this.isOwnDevice(senderId);

        if (!isOwnDevice && !(await this.isGroupMember(group, senderId))) {
            console.warn(`ChatMessageHandler: dropped a message from ${senderId}, not a member of ${payload.chatId}`);
            return PayloadOutcome.Handled;
        }

        const media = await this.downloadMedia(payload);
        const chat = await this.chatStore.getChatWithMembers(payload.chatId);

        return this.saveMessage(senderId, payload, chat, media, isOwnDevice);
    }

    private async handleDirectMessage(senderId: string, payload: DirectMessagePayload): Promise<PayloadOutcome> {
        const isOwnDevice = await this.isOwnDevice(senderId);
        const media = await this.downloadMedia(payload);
        const chat = await this.ensureChat(payload);

        return this.saveMessage(senderId, payload, chat, media, isOwnDevice);
    }

    private async downloadMedia(payload: MessagePayload): Promise<MediaContract[]> {
        const media = await this.mediaService.get(payload.media);

        for (const m of media) {
            await this.mediaStore.store(m.id, m.content);
        }

        return media;
    }

    private async saveMessage(
        senderId: string,
        payload: MessagePayload,
        chat: Chat,
        media: MediaContract[],
        isOwnDevice: boolean,
    ): Promise<PayloadOutcome> {
        await this.chatStore.markListed(payload.chatId);
        const senderName = this.senderNameFor(chat, senderId);

        await this.chatStore.storeMessage(
            new Message(
                payload.messageId,
                payload.chatId,
                senderId,
                payload.timestamp,
                payload.text,
                media.map((m) => new MessageMedia(m.id, m.type, payload.messageId)),
                DeliveryStatus.Received,
                payload.messageToken,
                senderName,
            ),
        );

        console.log(
            `ChatMessageHandler: received message ${payload.messageId} for chat ${payload.chatId} from ${senderId}`,
        );

        this.mainWindow.webContents.send('eventMessage', {
            kind: 'message',
            message: new MessageContract(
                payload.messageId,
                payload.chatId,
                senderId,
                payload.text,
                payload.timestamp,
                media,
                DeliveryStatus.Received,
                payload.messageToken,
                senderName,
            ),
        });

        if (!isOwnDevice) await this.notifyMessage(chat, senderId, payload, media.length);

        return PayloadOutcome.Handled;
    }

    private async isGroupMember(group: Group, senderId: string): Promise<boolean> {
        if (await this.chatStore.getChat(group.groupId)) {
            const chat = await this.chatStore.getChatWithMembers(group.groupId);
            if (chat.members.some((member) => member.devices.includes(senderId))) return true;
        }

        const syncResult = await this.ledgerSyncService.sync(group.groupId);
        if (!syncResult.success || syncResult.data.halted || syncResult.data.stalledAt !== null) return false;

        return [...syncResult.data.state.members.values()].some((member) => member.connectionIds.includes(senderId));
    }

    private async isOwnDevice(senderId: string): Promise<boolean> {
        const user = await this.userRepository.get(true);
        return user.connectionIds?.some((connection) => connection.connectionId === senderId) ?? false;
    }

    private async notifyMessage(chat: Chat, senderId: string, payload: MessagePayload, mediaCount: number): Promise<void> {
        if (chat.muted) return;

        const sender = chat.members.find((member) => member.devices.includes(senderId))?.displayName ?? 'New message';
        const title = chat.groupName ? `${sender} in ${chat.groupName}` : sender;
        const preview = payload.text || (mediaCount > 1 ? `Sent ${mediaCount} attachments` : 'Sent an attachment');

        await this.notificationService.notifyMessage(title, preview);
    }

    private senderNameFor(chat: Chat, senderId: string): string | null {
        const sender = chat.members.find((member) => member.devices.includes(senderId));

        return sender?.friend?.displayName ?? sender?.displayName ?? null;
    }

    private async ensureChat(payload: DirectMessagePayload): Promise<Chat> {
        const chatId = payload.chatId;
        const existing = await this.chatStore.getChat(chatId);
        if (existing) return this.chatStore.getChatWithMembers(chatId);

        const user = await this.userRepository.get(true);

        const friendTag = payload.userTags.find((tag) => tag !== user.userTag);
        if (!friendTag) {
            throw new Error(`Cannot resolve a friend tag for chat ${chatId}`);
        }

        const friend = await this.friendRepository.getById(friendTag);
        if (!friend) {
            throw new Error(`Friend ${friendTag} not found, cannot create chat ${chatId}`);
        }

        const member = ChatMember.create(uuid().toString(), ChatPrivileges.Member, friend);
        return this.chatStore.create(new Chat(chatId, [member], []));
    }
}
