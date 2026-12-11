import { BrowserWindow } from 'electron';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { ILedgerSyncService } from '#electron/Application/Contracts/Services/ILedgerSyncService';
import { IGroupRepository } from '#electron/Application/Contracts/Repositories/IGroupRepository';
import { Group } from '#electron/Domain/Entities/Group';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { DeliveryStatusPayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class DeliveryStatusHandler implements IPayloadHandler<DeliveryStatusPayload> {
    constructor(
        private readonly chatStore: IChatStore,
        private readonly mainWindow: BrowserWindow,
        private readonly groupRepository: IGroupRepository,
        private readonly ledgerSyncService: ILedgerSyncService,
        private readonly userRepository: IUserRepository,
    ) { }

    public async handlePayload(senderId: string, payload: DeliveryStatusPayload): Promise<PayloadOutcome> {
        const group = await this.groupRepository.get(payload.chatId);
        if (group?.lifecycle === GroupLifecycle.Left) return PayloadOutcome.Handled;

        const isOwnDevice = await this.isOwnDevice(senderId);

        if (!(await this.isAllowedSender(group, senderId, isOwnDevice))) {
            console.warn(`DeliveryStatusHandler: dropped a delivery status from ${senderId}, not a member of ${payload.chatId}`);
            return PayloadOutcome.Handled;
        }

        await this.chatStore.updateDeliveryStatus(payload.chatId, payload.messageIds, payload.deliveryStatus);

        console.log(
            `DeliveryStatusHandler: received delivery status update for chat ${payload.chatId} from ${senderId}`,
        );

        this.mainWindow.webContents.send('eventMessage', {
            kind: 'deliveryStatus',
            chatId: payload.chatId,
            messageIds: payload.messageIds,
            status: payload.deliveryStatus,
        });

        return PayloadOutcome.Handled;
    }

    private async isAllowedSender(group: Group | null, senderId: string, isOwnDevice: boolean): Promise<boolean> {
        return !group || isOwnDevice || (await this.isGroupMember(group, senderId));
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
}
