import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { FriendContract } from '#shared/Models/FriendContract';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendDeletedEvent, FriendRequestAcceptedEvent } from '#shared/Events/EventData';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IAvatarRepository } from '#electron/Application/Contracts/Repositories/IAvatarRepository';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendConnectionId } from '#electron/Domain/Entities/FriendConnectionId';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export interface IFriendService {
    addFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>>;
    syncFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>>;
    syncFriends(store: AccountStoreDocument): Promise<Result>;
    announceRemoved(tag: string): void;
}

export class FriendService implements IFriendService {
    constructor(
        private readonly friendRepository: IFriendRepository,
        private readonly deviceProvider: IDeviceProvider,
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
        private readonly avatarRepository: IAvatarRepository,
    ) { }

    public async addFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>> {
        const store = await this.accountStoreService.applyOperations([new AddFriendOperation(tag, profileKey)]);
        if (!store.success) return Result.fail(store.errorMessage);

        return this.syncFriend(tag, profileKey, connectionIds);
    }

    public async syncFriend(tag: string, profileKey: string, connectionIds: string[]): Promise<Result<FriendContract>> {
        const friend = await this.friendRepository.getById(tag);
        if (!friend) return Result.fail(new ErrorMessage(null, `${tag} could not be added as a friend`));

        const profile = await this.profileService.readProfile(profileKey);
        friend.username = profile.success ? profile.data.name : tag;
        if (profile.success) friend.avatarKey = await this.avatarRepository.save(profile.data.version, profile.data.avatar);
        friend.connectionIds = connectionIds.map((connectionId) => new FriendConnectionId(connectionId, friend));
        await this.friendRepository.update(friend);

        const contract = new FriendContract(friend.id, friend.username, friend.avatarKey, connectionIds);
        this.announceFriend(contract);

        return Result.success(contract);
    }

    public announceRemoved(tag: string): void {
        const event: ChangeEvent<FriendDeletedEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRemoved,
            title: 'Friend removed',
            description: `${tag} is no longer a friend`,
            occurredOn: new Date().toISOString(),
            data: { tag },
        };
        this.rendererEventDispatcher.dispatch('changeEvent', event);
    }

    private announceFriend(friend: FriendContract): void {
        const event: ChangeEvent<FriendRequestAcceptedEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRequestAccepted,
            title: 'Friend added',
            description: `${friend.username} is now your friend`,
            occurredOn: new Date().toISOString(),
            data: { tag: friend.id, username: friend.username, displayName: null, avatarKey: friend.avatarKey, connectionIds: friend.connectionIds },
        };
        this.rendererEventDispatcher.dispatch('changeEvent', event);
    }

    public async syncFriends(store: AccountStoreDocument): Promise<Result> {
        for (const [tag, entry] of Object.entries(store.friends)) {
            const chain = await this.deviceProvider.lookupUser(tag);
            if (!chain.success) return Result.fail(chain.errorMessage);

            const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);
            const shown = await this.syncFriend(tag, entry.profileKey, connectionIds);
            if (!shown.success) return Result.fail(shown.errorMessage);
        }

        return Result.success();
    }
}
