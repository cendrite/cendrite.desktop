import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IMessageHubHandler, ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { Payload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';
import { Device } from '#electron/Domain/Entities/Device';
import { UnreachableDeviceError } from '#electron/Application/Errors';

export interface IFriendService {
    sendToUser(tag: string, payload: Payload): Promise<Result<string[]>>;
    notifyOwnDevices(): Promise<Result>;
}

export class FriendService implements IFriendService {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly deviceRepository: IDeviceRepository,
        private readonly userRepository: IUserRepository,
        private readonly sessionManager: ISessionManager,
        private readonly messageHubHandler: IMessageHubHandler,
    ) { }

    public async sendToUser(tag: string, payload: Payload): Promise<Result<string[]>> {
        const device = await this.deviceRepository.get();
        if (!device) return Result.fail(new ErrorMessage('Unauthorized', 'This device is not registered.'));

        const chain = await this.deviceProvider.lookupUser(tag);
        if (!chain.success) return Result.fail(chain.errorMessage);

        const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);
        const sent = await this.sendToDevices(device, connectionIds, payload);
        if (!sent.success) return Result.fail(sent.errorMessage);
        if (sent.data === 0) return Result.fail(new ErrorMessage('Unreachable', "This user can't be reached right now."));

        return Result.success(connectionIds);
    }

    public async notifyOwnDevices(): Promise<Result> {
        const device = await this.deviceRepository.get();
        if (!device) return Result.fail(new ErrorMessage('Unauthorized', 'This device is not registered.'));

        const { userTag } = await this.userRepository.get(true);
        const chain = await this.deviceProvider.lookupUser(userTag);
        if (!chain.success) return Result.fail(chain.errorMessage);

        const connectionIds = chain.data.devices.filter((d) => !d.removed && d.connectionId !== device.connectionId).map((d) => d.connectionId);
        const sent = await this.sendToDevices(device, connectionIds, new StoreChangedPayload());
        if (!sent.success) return Result.fail(sent.errorMessage);

        return Result.success();
    }

    private async sendToDevices(device: Device, connectionIds: string[], payload: Payload): Promise<Result<number>> {
        const messages: ServerMessage[] = [];

        for (const connectionId of connectionIds) {
            const cipher = await this.encryptOrSkip(payload, connectionId);
            if (cipher !== null) messages.push(new ServerMessage(uuid(), device.connectionId, connectionId, cipher));
        }

        if (messages.length === 0) return Result.success(0);

        const receipt = await this.messageHubHandler.sendMessage(messages);
        if (receipt === DeliveryStatus.Failed) return Result.fail(new ErrorMessage('SendFailed', "The message couldn't be sent."));

        return Result.success(messages.length);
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
