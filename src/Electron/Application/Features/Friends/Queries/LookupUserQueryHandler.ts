import { Result } from '#shared/Result/Result';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { Handler } from '#electron/Application/Mediator/Handler';
import { LookupUserDto, LookupUserQuery } from '#shared/Friends/LookupUser';
import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { FriendshipStatus } from '#shared/Enums/FriendshipStatus';
import { FriendshipDirection } from '#shared/Enums/FriendshipDirection';

const NOT_FOUND_CODE = 'entity.not.found';

export class LookupUserQueryHandler implements Handler<LookupUserQuery, LookupUserDto | null> {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly accountStoreService: IAccountStoreService,
    ) { }

    public async handle(query: LookupUserQuery): Promise<Result<LookupUserDto | null>> {
        const lookup = await this.deviceProvider.lookupUser(query.tag);
        if (!lookup.success) {
            if (lookup.errorMessage.errorCode === NOT_FOUND_CODE) return Result.success(null);
            return Result.fail(lookup.errorMessage);
        }

        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        return Result.success(friendshipOf(lookup.data.userTag, store.data));
    }
}

function friendshipOf(tag: string, store: AccountStoreDocument): LookupUserDto {
    if (store.friends[tag]) return { tag, friendshipStatus: FriendshipStatus.Accepted, friendshipDirection: FriendshipDirection.None };
    if (store.outgoingRequests[tag]) return { tag, friendshipStatus: FriendshipStatus.Pending, friendshipDirection: FriendshipDirection.Sent };
    if (store.incomingRequests[tag]) return { tag, friendshipStatus: FriendshipStatus.Pending, friendshipDirection: FriendshipDirection.Received };

    return { tag, friendshipStatus: null, friendshipDirection: FriendshipDirection.None };
}
