import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import {
    DeliveryStatusPayload,
    Envelope,
    GroupStrapPayload,
    MessagePayload,
    Payload,
    PayloadType,
} from '#electron/Domain/Protocol/Payload';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { UntrustedDeviceError } from '#electron/Application/Errors';
import { IPayloadHandler } from './Handlers/IPayloadHandler.js';

export interface IMessageReceiver {
    handle(message: ServerMessage): void;
}

export class MessageReceiver implements IMessageReceiver {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly groupStrapHandler: IPayloadHandler<GroupStrapPayload>,
        private readonly chatMessageHandler: IPayloadHandler<MessagePayload>,
        private readonly deliveryStatusHandler: IPayloadHandler<DeliveryStatusPayload>,
        private readonly writeKeySwapPump: IPump,
    ) { }

    public async handle(message: ServerMessage): Promise<void> {
        const envelope = await this.decryptOrDrop(message);
        if (envelope === null) return;

        for (const payload of envelope.payloads) {
            switch (payload.type) {
                case PayloadType.GroupCreated:
                    await this.groupStrapHandler.handlePayload(message.senderId, payload as GroupStrapPayload);
                    break;
                case PayloadType.GroupUpdated:
                    this.writeKeySwapPump.notify();
                    break;
                case PayloadType.ChatMessage:
                    await this.chatMessageHandler.handlePayload(message.senderId, payload as MessagePayload);
                    break;
                case PayloadType.DeliveryStatus:
                    await this.deliveryStatusHandler.handlePayload(message.senderId, payload as DeliveryStatusPayload);
                    break;
                default:
                    console.warn(`Unhandled payload type ${payload.type}`);
                    break;
            }
        }
    }

    private async decryptOrDrop(message: ServerMessage): Promise<Envelope<Payload> | null> {
        try {
            return await this.sessionManager.decrypt(message.payload, message.senderId);
        } catch (error) {
            if (!(error instanceof UntrustedDeviceError)) throw error;

            console.warn(`MessageReceiver: dropped a message from untrusted device ${message.senderId}`);
            return null;
        }
    }
}
