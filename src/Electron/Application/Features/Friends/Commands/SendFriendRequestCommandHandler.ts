import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { Handler } from '#electron/Application/Mediator/Handler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IMessageHubHandler, ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { AddOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { UnreachableDeviceError } from '#electron/Application/Errors';

export class SendFriendRequestCommandHandler implements Handler<SendFriendRequestCommand> {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly deviceRepository: IDeviceRepository,
        private readonly sessionManager: ISessionManager,
        private readonly messageHubHandler: IMessageHubHandler,
        private readonly accountStoreService: IAccountStoreService,
    ) { }

    public async handle(cmd: SendFriendRequestCommand): Promise<Result> {
        const device = await this.deviceRepository.get();
        if (!device) return Result.fail(new ErrorMessage('Unauthorized', 'This device is not registered.'));

        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (store.data.friends[cmd.friendTag] || store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const chain = await this.deviceProvider.lookupUser(cmd.friendTag);
        if (!chain.success) return Result.fail(chain.errorMessage);

        const payload = new FriendRequestPayload(store.data.profileKey);
        const messages: ServerMessage[] = [];

        for (const target of chain.data.devices.filter((d) => !d.removed)) {
            const cipher = await this.encryptOrSkip(payload, target.connectionId);
            if (cipher !== null) messages.push(new ServerMessage(uuid(), device.connectionId, target.connectionId, cipher));
        }

        if (messages.length === 0) return Result.fail(new ErrorMessage('Unreachable', "This user can't be reached right now."));

        const receipt = await this.messageHubHandler.sendMessage(messages);
        if (receipt === DeliveryStatus.Failed) return Result.fail(new ErrorMessage('SendFailed', "The friend request couldn't be sent."));

        const recorded = await this.accountStoreService.applyOperations([new AddOutgoingRequestOperation(cmd.friendTag)]);
        if (!recorded.success) return Result.fail(recorded.errorMessage);

        return Result.success();
    }

    private async encryptOrSkip(payload: FriendRequestPayload, connectionId: string): Promise<string | null> {
        try {
            return await this.sessionManager.encrypt(payload, connectionId);
        } catch (error) {
            if (error instanceof UnreachableDeviceError) return null;
            throw error;
        }
    }
}
