import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { IChatSettingRepository } from '#electron/Application/Contracts/Repositories/IChatSettingRepository';
import { ILedgerSyncService } from '#electron/Application/Contracts/Services/ILedgerSyncService';
import { IGroupRepository } from '#electron/Application/Contracts/Repositories/IGroupRepository';
import { IMediaStore } from '#electron/Application/Contracts/Repositories/IMediaStore';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { INotificationService } from '#electron/Application/Contracts/Services/INotificationService';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { Friend } from '#electron/Domain/Aggregates/Friend';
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
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export class ChatMessageHandler implements IPayloadHandler<MessagePayload> {
    constructor(
        private readonly chatStore: IChatStore,
        private readonly mediaStore: IMediaStore,
        private readonly mediaService: IMediaService,
        private readonly friendRepository: IFriendRepository,
        private readonly userRepository: IUserRepository,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
        private readonly notificationService: INotificationService,
        private readonly groupRepository: IGroupRepository,
        private readonly ledgerSyncService: ILedgerSyncService,
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly profileCacheRepository: IProfileCacheRepository,
        private readonly chatSettingRepository: IChatSettingRepository,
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
        const user = await this.userRepository.get(true);
        const friendTag = payload.userTags.find((tag) => tag !== user.userTag);
        const friend = friendTag ? await this.friendRepository.getById(friendTag) : null;
        if (!friend) {
            console.warn(`ChatMessageHandler: dropped a direct message from ${senderId}, ${friendTag ?? 'nobody'} is not a friend`);
            return PayloadOutcome.Handled;
        }

        const isOwnDevice = user.connectionIds?.some((connection) => connection.connectionId === senderId) ?? false;
        if (!isOwnDevice && !(await this.isFriendDevice(friend, senderId))) {
            console.warn(`ChatMessageHandler: dropped a direct message from ${senderId}, not a device of ${friend.id}`);
            return PayloadOutcome.Handled;
        }

        const existing = await this.chatStore.getChat(payload.chatId);
        const profile = existing ? null : await this.profileCacheRepository.get(friend.profileVersion);
        const chat = existing
            ? await this.chatStore.getChatWithMembers(payload.chatId)
            : await this.chatStore.create(new Chat(payload.chatId, [ChatMember.create(uuid().toString(), ChatPrivileges.Member, friend, profile?.name ?? friend.id)], []));
        if (!chat.members.some((member) => member.userTag === friend.id)) {
            console.warn(`ChatMessageHandler: dropped a direct message from ${senderId}, chat ${payload.chatId} is not with ${friend.id}`);
            return PayloadOutcome.Handled;
        }

        const media = await this.downloadMedia(payload);

        return this.saveMessage(senderId, payload, chat, media, isOwnDevice);
    }

    private async isFriendDevice(friend: Friend, senderId: string): Promise<boolean> {
        if (friend.connectionIds.some((connection) => connection.connectionId === senderId)) return true;

        const sender = await this.deviceVerifier.verify(senderId, await this.sessionManager.getIdentityKey(senderId));
        return sender !== null && !sender.removed && sender.userTag === friend.id;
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
        const senderName = await this.senderNameFor(chat, senderId);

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

        this.rendererEventDispatcher.dispatch('eventMessage', {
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

        if (!isOwnDevice) await this.notifyMessage(chat, senderName, payload, media.length);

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

    private async notifyMessage(chat: Chat, senderName: string | null, payload: MessagePayload, mediaCount: number): Promise<void> {
        const setting = await this.chatSettingRepository.get(chat.id);
        if (setting?.muted) return;

        const sender = senderName ?? 'New message';
        const title = chat.groupName ? `${sender} in ${chat.groupName}` : sender;
        const preview = payload.text || (mediaCount > 1 ? `Sent ${mediaCount} attachments` : 'Sent an attachment');

        await this.notificationService.notifyMessage(title, preview);
    }

    private async senderNameFor(chat: Chat, senderId: string): Promise<string | null> {
        const sender = chat.members.find((member) => member.devices.includes(senderId));
        const profile = sender?.friend ? await this.profileCacheRepository.get(sender.friend.profileVersion) : null;

        return profile?.name ?? sender?.displayName ?? null;
    }
}
