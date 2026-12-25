import { BrowserWindow } from 'electron';
import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { FriendContract } from '#shared/Models/FriendContract';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendDeletedEvent, FriendRequestAcceptedEvent } from '#shared/Events/EventData';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendConnectionId } from '#electron/Domain/Entities/FriendConnectionId';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { Payload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export interface IFriendService {
    queuePayload(tag: string, payload: Payload): Promise<void>;
    queueStoreChanged(): Promise<void>;
    addFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>>;
    showFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>>;
    announceRemoved(tag: string): void;
}

export class FriendService implements IFriendService {
    constructor(
        private readonly eventRepository: IEventRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly userRepository: IUserRepository,
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
        private readonly mainWindow: BrowserWindow,
    ) { }

    public async queuePayload(tag: string, payload: Payload): Promise<void> {
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid(), tag, payload, new Date()));
    }

    public async queueStoreChanged(): Promise<void> {
        const { userTag } = await this.userRepository.get(true);
        await this.queuePayload(userTag, new StoreChangedPayload());
    }

    public async addFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>> {
        const store = await this.accountStoreService.applyOperations([new AddFriendOperation(tag, profileKey)]);
        if (!store.success) return Result.fail(store.errorMessage);

        return this.showFriend(tag, profileKey, connectionIds);
    }

    public async showFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>> {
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

    public announceRemoved(tag: string): void {
        if (this.mainWindow.isDestroyed()) return;

        const event: ChangeEvent<FriendDeletedEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRemoved,
            title: 'Friend removed',
            description: `${tag} is no longer a friend`,
            occurredOn: new Date().toISOString(),
            data: { tag },
        };
        this.mainWindow.webContents.send('changeEvent', event);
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
}
