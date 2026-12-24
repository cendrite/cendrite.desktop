import { BrowserWindow } from 'electron';
import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';
import { FriendContract } from '#shared/Models/FriendContract';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendRequestAcceptedEvent } from '#shared/Events/EventData';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IMessageHubHandler, ServerMessage } from '#electron/Application/Contracts/Services/IMessageHubHandler';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendConnectionId } from '#electron/Domain/Entities/FriendConnectionId';
import { Payload } from '#electron/Domain/Protocol/Payload';
import { UnreachableDeviceError } from '#electron/Application/Errors';

export interface IFriendService {
    sendToUser(tag: string, payload: Payload): Promise<Result<string[]>>;
    addFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>>;
}

export class FriendService implements IFriendService {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly deviceRepository: IDeviceRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly sessionManager: ISessionManager,
        private readonly messageHubHandler: IMessageHubHandler,
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
        private readonly mainWindow: BrowserWindow,
    ) { }

    public async sendToUser(tag: string, payload: Payload): Promise<Result<string[]>> {
        const device = await this.deviceRepository.get();
        if (!device) return Result.fail(new ErrorMessage('Unauthorized', 'This device is not registered.'));

        const chain = await this.deviceProvider.lookupUser(tag);
        if (!chain.success) return Result.fail(chain.errorMessage);

        const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);
        const messages: ServerMessage[] = [];

        for (const connectionId of connectionIds) {
            const cipher = await this.encryptOrSkip(payload, connectionId);
            if (cipher !== null) messages.push(new ServerMessage(uuid(), device.connectionId, connectionId, cipher));
        }

        if (messages.length === 0) return Result.fail(new ErrorMessage('Unreachable', "This user can't be reached right now."));

        const receipt = await this.messageHubHandler.sendMessage(messages);
        if (receipt === DeliveryStatus.Failed) return Result.fail(new ErrorMessage('SendFailed', "The message couldn't be sent."));

        return Result.success(connectionIds);
    }

    public async addFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>> {
        const store = await this.accountStoreService.applyOperations([new AddFriendOperation(tag, profileKey)]);
        if (!store.success) return Result.fail(store.errorMessage);

        const friend = await this.friendRepository.getById(tag);
        if (!friend) return Result.fail(new ErrorMessage(null, `${tag} could not be added as a friend`));

        const profile = await this.profileService.readProfile(profileKey);
        friend.username = profile.success ? profile.data.name : tag;
        friend.connectionIds = connectionIds.map((connectionId) => new FriendConnectionId(connectionId, friend));
        await this.friendRepository.update(friend);

        const contract = new FriendContract(friend.id, friend.username, friend.avatarKey, connectionIds);
        this.announceFriend(contract);

        return Result.success(contract);
    }

    private announceFriend(friend: FriendContract): void {
        if (this.mainWindow.isDestroyed()) return;

        const event: ChangeEvent<FriendRequestAcceptedEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRequestAccepted,
            title: 'Friend added',
            description: `${friend.username} is now your friend`,
            occurredOn: new Date().toISOString(),
            data: { tag: friend.id, username: friend.username, displayName: null, avatarKey: friend.avatarKey, connectionIds: friend.connectionIds },
        };
        this.mainWindow.webContents.send('changeEvent', event);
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
