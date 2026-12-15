import { Result } from '#shared/Result/Result';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { MessageContract } from '#shared/Models/MessageContract';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IMessageHubHandler, ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { DirectMessagePayload, GroupMessagePayload, MediaPointer, MessagePayload, Payload } from '#electron/Domain/Protocol/Payload';
import { Handler } from '#electron/Application/Mediator/Handler';
import { IMediaService } from '#electron/Application/Services/Media/MediaService';
import { v4 as uuid } from 'uuid';
import { UnreachableDeviceError } from '#electron/Application/Errors';

export class MessageSentCommand implements MediatorRequest<DeliveryStatus> {
    declare readonly _response?: DeliveryStatus;
    type = MessageSentCommand.name;
    public readonly message: MessageContract;
    public readonly connectionIds: string[];
    public readonly participants: string[];
    public readonly payloads: Record<string, Payload[]>;
    public readonly isGroup: boolean;

    public constructor(
        message: MessageContract,
        connectionIds: string[],
        participants: string[],
        payloads: Record<string, Payload[]>,
        isGroup: boolean,
    ) {
        this.message = message;
        this.connectionIds = connectionIds;
        this.participants = participants;
        this.payloads = payloads;
        this.isGroup = isGroup;
    }
}

export class MessageSentCommandHandler implements Handler<MessageSentCommand, DeliveryStatus> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly messageHubHandler: IMessageHubHandler,
        private readonly mediaService: IMediaService,
    ) { }

    async handle(cmd: MessageSentCommand): Promise<Result<DeliveryStatus>> {
        if (!cmd.message.messageToken) {
            throw new Error('Cannot send chat message without a token');
        }

        const upload = await this.mediaService.upload(cmd.message.media);
        if (!upload.success) return Result.fail<DeliveryStatus>(upload.errorMessage);

        const message = this.createMessagePayload(cmd, upload.data, cmd.message.messageToken);
        const messages: ServerMessage[] = [];

        for (const conId of cmd.connectionIds) {
            const payloads: Payload[] = [...(cmd.payloads[conId] ?? []), message];

            for (const payload of payloads) {
                const cipher = await this.encryptOrSkip(payload, conId);
                if (cipher === null) continue;

                messages.push(new ServerMessage(uuid().toString(), cmd.message.senderId, conId, cipher));
            }
        }

        if (messages.length === 0) return Result.success(DeliveryStatus.Failed);

        const receipt = await this.messageHubHandler.sendMessage(messages);

        return Result.success(receipt);
    }

    private createMessagePayload(cmd: MessageSentCommand, media: MediaPointer[], messageToken: string): MessagePayload {
        const { id, chatId, text, date } = cmd.message;

        return cmd.isGroup
            ? new GroupMessagePayload(id, chatId, text, media, messageToken, date)
            : new DirectMessagePayload(id, chatId, cmd.participants, text, media, messageToken, date);
    }

    private async encryptOrSkip(payload: Payload, connectionId: string): Promise<string | null> {
        try {
            return await this.sessionManager.encrypt(payload, connectionId);
        } catch (error) {
            if (error instanceof UnreachableDeviceError) return null;
            throw error;
        }
    }
}
