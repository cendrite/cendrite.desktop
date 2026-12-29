import { ErrorCode, LibSignalErrorBase } from '@signalapp/libsignal-client';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import {
    DeliveryStatusPayload,
    DevicesChangedPayload,
    ProfileChangedPayload,
    FriendAcceptPayload,
    FriendCancelPayload,
    FriendDeclinePayload,
    FriendRemovePayload,
    FriendRequestPayload,
    StoreChangedPayload,
    GroupMessagePayload,
    GroupStrapPayload,
    GroupUpdatedPayload,
    MessagePayload,
    Payload,
} from '#electron/Domain/Protocol/Payload';
import { parsePayload } from '#electron/Domain/Protocol/PayloadParser';
import { IInboxRepository } from '../Interfaces/IInboxRepository.js';
import { InboxMessage } from '../Models/InboxMessage.js';
import { IPayloadHandler, PayloadOutcome } from '../Signal/Messaging/Handlers/IPayloadHandler.js';
import { Pump } from './Pump.js';

const FIRST_RETRY_DELAY_MS = 5_000;
const MAX_RETRY_DELAY_MS = 300_000;
const MESSAGE_EXPIRY_MS = 86_400_000;
const EMPTY_INBOX_SLEEP_MS = 1_000;

export class InboxPump extends Pump {
    constructor(
        private readonly inboxRepository: IInboxRepository,
        private readonly sessionManager: ISessionManager,
        private readonly groupStrapHandler: IPayloadHandler<GroupStrapPayload>,
        private readonly chatMessageHandler: IPayloadHandler<MessagePayload>,
        private readonly deliveryStatusHandler: IPayloadHandler<DeliveryStatusPayload>,
        private readonly friendRequestHandler: IPayloadHandler<FriendRequestPayload>,
        private readonly friendAcceptHandler: IPayloadHandler<FriendAcceptPayload>,
        private readonly friendCancelHandler: IPayloadHandler<FriendCancelPayload>,
        private readonly friendDeclineHandler: IPayloadHandler<FriendDeclinePayload>,
        private readonly friendRemoveHandler: IPayloadHandler<FriendRemovePayload>,
        private readonly storeChangedHandler: IPayloadHandler<StoreChangedPayload>,
        private readonly devicesChangedHandler: IPayloadHandler<DevicesChangedPayload>,
        private readonly profileChangedHandler: IPayloadHandler<ProfileChangedPayload>,
        private readonly writeKeySwapPump: IPump,
    ) {
        super();
    }

    protected async process(): Promise<void> {
        while (this.isRunning) {
            const message = await this.inboxRepository.getMessage(new Date());

            if (!message) {
                await this.sleep(EMPTY_INBOX_SLEEP_MS);
                continue;
            }

            try {
                await this.processMessage(message);
            } catch (error) {
                console.error(`InboxPump: could not process message ${message.messageId}`, error);
                await this.sleep(EMPTY_INBOX_SLEEP_MS);
            }
        }
    }

    public async processMessage(message: InboxMessage): Promise<void> {
        if (Date.now() - message.receivedAt.getTime() > MESSAGE_EXPIRY_MS) {
            await this.discardMessage(message, 'it waited longer than 24 hours');
            return;
        }

        let plaintext: string;

        try {
            plaintext = await this.getPlaintext(message);
        } catch (error) {
            if (this.isGenericSignalError(error)) {
                await this.scheduleRetry(message, error);
            } else {
                await this.discardMessage(message, error);
            }
            return;
        }

        const payload = parsePayload(plaintext);

        if (payload === null) {
            await this.discardMessage(message, 'its payload is not valid');
            return;
        }

        try {
            if ((await this.handlePayload(message.senderId, payload)) === PayloadOutcome.Handled) {
                await this.inboxRepository.deleteMessage(message.sequence);
            } else {
                await this.scheduleRetry(message, 'the payload is waiting', payload instanceof GroupMessagePayload ? payload.chatId : null);
            }
        } catch (error) {
            await this.scheduleRetry(message, error);
        }
    }

    private async getPlaintext(message: InboxMessage): Promise<string> {
        if (message.isDecrypted) return message.content;

        const plaintext = await this.sessionManager.decrypt(message.content, message.senderId);
        await this.inboxRepository.saveDecryptedContent(message.sequence, plaintext);

        return plaintext;
    }

    private async handlePayload(senderId: string, payload: Payload): Promise<PayloadOutcome> {
        if (payload instanceof GroupStrapPayload) return this.handleGroupStrap(senderId, payload);
        if (payload instanceof MessagePayload) return this.chatMessageHandler.handlePayload(senderId, payload);
        if (payload instanceof DeliveryStatusPayload) return this.deliveryStatusHandler.handlePayload(senderId, payload);
        if (payload instanceof FriendRequestPayload) return this.friendRequestHandler.handlePayload(senderId, payload);
        if (payload instanceof FriendAcceptPayload) return this.friendAcceptHandler.handlePayload(senderId, payload);
        if (payload instanceof FriendCancelPayload) return this.friendCancelHandler.handlePayload(senderId, payload);
        if (payload instanceof FriendDeclinePayload) return this.friendDeclineHandler.handlePayload(senderId, payload);
        if (payload instanceof FriendRemovePayload) return this.friendRemoveHandler.handlePayload(senderId, payload);
        if (payload instanceof StoreChangedPayload) return this.storeChangedHandler.handlePayload(senderId, payload);
        if (payload instanceof DevicesChangedPayload) return this.devicesChangedHandler.handlePayload(senderId, payload);
        if (payload instanceof ProfileChangedPayload) return this.profileChangedHandler.handlePayload(senderId, payload);

        if (payload instanceof GroupUpdatedPayload) {
            this.writeKeySwapPump.notify();
            return PayloadOutcome.Handled;
        }

        console.warn(`Unhandled payload type ${payload.type}`);
        return PayloadOutcome.Handled;
    }

    private async handleGroupStrap(senderId: string, payload: GroupStrapPayload): Promise<PayloadOutcome> {
        const outcome = await this.groupStrapHandler.handlePayload(senderId, payload);
        await this.inboxRepository.makeMessagesReady(payload.groupId, new Date());

        return outcome;
    }

    private isGenericSignalError(error: unknown): boolean {
        return error instanceof LibSignalErrorBase && error.is(ErrorCode.Generic);
    }

    private async scheduleRetry(message: InboxMessage, reason: unknown, groupId: string | null = null): Promise<void> {
        const delay = Math.min(FIRST_RETRY_DELAY_MS * 2 ** message.attempts, MAX_RETRY_DELAY_MS);

        console.warn(`InboxPump: message ${message.messageId} from ${message.senderId} retries in ${delay} ms`, reason);
        await this.inboxRepository.scheduleRetry(message.sequence, new Date(Date.now() + delay), groupId);
    }

    private async discardMessage(message: InboxMessage, reason: unknown): Promise<void> {
        if (reason instanceof UntrustedDeviceError) {
            console.warn(`InboxPump: dropped a message from untrusted device ${message.senderId}`);
        } else {
            console.warn(`InboxPump: discarded message ${message.messageId} from ${message.senderId}`, reason);
        }

        await this.inboxRepository.deleteMessage(message.sequence);
    }
}
