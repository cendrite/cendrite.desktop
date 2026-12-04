import { ErrorCode, LibSignalErrorBase } from '@signalapp/libsignal-client';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import {
    DeliveryStatusPayload,
    Envelope,
    GroupStrapPayload,
    MessagePayload,
    Payload,
    PayloadType,
} from '#electron/Domain/Protocol/Payload';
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

    private async processMessage(message: InboxMessage): Promise<void> {
        if (Date.now() - message.receivedAt.getTime() > MESSAGE_EXPIRY_MS) {
            await this.discardMessage(message, 'it waited longer than 24 hours');
            return;
        }

        let envelope: Envelope<Payload>;

        try {
            envelope = await this.getDecryptedEnvelope(message);
        } catch (error) {
            if (this.isGenericSignalError(error)) {
                await this.scheduleRetry(message, error);
            } else {
                await this.discardMessage(message, error);
            }
            return;
        }

        try {
            if ((await this.handlePayloads(message.senderId, envelope)) === PayloadOutcome.Handled) {
                await this.inboxRepository.deleteMessage(message.sequence);
            } else {
                await this.scheduleRetry(message, 'a payload is waiting');
            }
        } catch (error) {
            await this.scheduleRetry(message, error);
        }
    }

    private async getDecryptedEnvelope(message: InboxMessage): Promise<Envelope<Payload>> {
        if (message.isDecrypted) return JSON.parse(message.content);

        const envelope = await this.sessionManager.decrypt(message.content, message.senderId);
        await this.inboxRepository.saveDecryptedContent(message.sequence, JSON.stringify(envelope));

        return envelope;
    }

    private async handlePayloads(senderId: string, envelope: Envelope<Payload>): Promise<PayloadOutcome> {
        let outcome = PayloadOutcome.Handled;

        for (const payload of envelope.payloads) {
            if ((await this.handlePayload(senderId, payload)) === PayloadOutcome.Waiting) {
                outcome = PayloadOutcome.Waiting;
            }
        }

        return outcome;
    }

    private async handlePayload(senderId: string, payload: Payload): Promise<PayloadOutcome> {
        switch (payload.type) {
            case PayloadType.GroupCreated:
                return this.handleGroupStrapAndMakeWaitingMessagesReady(senderId, payload as GroupStrapPayload);
            case PayloadType.GroupUpdated:
                this.writeKeySwapPump.notify();
                return PayloadOutcome.Handled;
            case PayloadType.ChatMessage:
                return this.chatMessageHandler.handlePayload(senderId, payload as MessagePayload);
            case PayloadType.DeliveryStatus:
                return this.deliveryStatusHandler.handlePayload(senderId, payload as DeliveryStatusPayload);
            default:
                console.warn(`Unhandled payload type ${payload.type}`);
                return PayloadOutcome.Handled;
        }
    }

    private async handleGroupStrapAndMakeWaitingMessagesReady(senderId: string, payload: GroupStrapPayload): Promise<PayloadOutcome> {
        const outcome = await this.groupStrapHandler.handlePayload(senderId, payload);
        await this.inboxRepository.makeWaitingMessagesReady(new Date());

        return outcome;
    }

    private isGenericSignalError(error: unknown): boolean {
        return error instanceof LibSignalErrorBase && error.is(ErrorCode.Generic);
    }

    private async scheduleRetry(message: InboxMessage, reason: unknown): Promise<void> {
        const delay = Math.min(FIRST_RETRY_DELAY_MS * 2 ** message.attempts, MAX_RETRY_DELAY_MS);

        console.warn(`InboxPump: message ${message.messageId} from ${message.senderId} retries in ${delay} ms`, reason);
        await this.inboxRepository.scheduleRetry(message.sequence, new Date(Date.now() + delay));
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
