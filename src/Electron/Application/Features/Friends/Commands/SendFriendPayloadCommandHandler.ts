import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Handler } from '#electron/Application/Mediator/Handler';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IMessageHubHandler, ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { Payload } from '#electron/Domain/Protocol/Payload';
import { UnreachableDeviceError } from '#electron/Application/Errors';

export const UNREACHABLE_CODE = 'Unreachable';
const NOT_FOUND_CODE = 'entity.not.found';

export class SendFriendPayloadCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'SendFriendPayloadCommand';
    constructor(
        public readonly recipientTag: string,
        public readonly payload: Payload,
    ) { }
}

export class SendFriendPayloadCommandHandler implements Handler<SendFriendPayloadCommand> {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly deviceRepository: IDeviceRepository,
        private readonly sessionManager: ISessionManager,
        private readonly messageHubHandler: IMessageHubHandler,
    ) { }

    public async handle(cmd: SendFriendPayloadCommand): Promise<Result> {
        const device = await this.deviceRepository.get();
        if (!device) return Result.fail(new ErrorMessage('Unauthorized', 'This device is not registered.'));

        const chain = await this.deviceProvider.lookupUser(cmd.recipientTag);
        if (!chain.success) {
            if (chain.errorMessage.errorCode === NOT_FOUND_CODE) return Result.fail(new ErrorMessage(UNREACHABLE_CODE, `${cmd.recipientTag} no longer exists`));
            return Result.fail(chain.errorMessage);
        }

        const targets = chain.data.devices.filter((d) => !d.removed && d.connectionId !== device.connectionId).map((d) => d.connectionId);
        if (targets.length === 0) return Result.success();

        const messages: ServerMessage[] = [];
        for (const connectionId of targets) {
            const cipher = await this.encryptOrSkip(cmd.payload, connectionId);
            if (cipher !== null) messages.push(new ServerMessage(uuid(), device.connectionId, connectionId, cipher));
        }

        if (messages.length === 0) return Result.fail(new ErrorMessage(UNREACHABLE_CODE, `No device of ${cmd.recipientTag} can be reached`));

        const receipt = await this.messageHubHandler.sendMessage(messages);
        if (receipt === DeliveryStatus.Failed) return Result.fail(new ErrorMessage('SendFailed', 'The relay did not accept the payload'));

        return Result.success();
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
