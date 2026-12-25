import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { FriendRequestDto, GetFriendRequestsQuery } from '#shared/Friends/GetFriendRequests';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';

export class GetFriendRequestsQueryHandler implements Handler<GetFriendRequestsQuery, FriendRequestDto[]> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
    ) { }

    public async handle(_query: GetFriendRequestsQuery): Promise<Result<FriendRequestDto[]>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const requests = await Promise.all(
            Object.entries(store.data.incomingRequests).map(async ([tag, request]): Promise<FriendRequestDto> => {
                const profile = await this.profileService.readProfile(request.profileKey);
                return { userTag: tag, username: profile.success ? profile.data.name : tag, displayName: null, avatarKey: null, isSeen: false };
            }),
        );

        return Result.success(requests);
    }
}
