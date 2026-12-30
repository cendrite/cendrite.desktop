import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { FriendRequestDto, GetFriendRequestsQuery } from '#shared/Friends/GetFriendRequests';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { IAvatarRepository } from '#electron/Application/Contracts/Repositories/IAvatarRepository';

export class GetFriendRequestsQueryHandler implements Handler<GetFriendRequestsQuery, FriendRequestDto[]> {
    constructor(
        private readonly friendRequestRepository: IFriendRequestRepository,
        private readonly profileService: IProfileService,
        private readonly avatarRepository: IAvatarRepository,
    ) { }

    public async handle(_query: GetFriendRequestsQuery): Promise<Result<FriendRequestDto[]>> {
        const stored = await this.friendRequestRepository.getAll();

        const requests = await Promise.all(
            stored.map(async (request): Promise<FriendRequestDto> => {
                const profile = await this.profileService.readProfile(request.profileKey);
                if (!profile.success) return { userTag: request.tag, username: request.tag, displayName: null, avatarKey: null, isSeen: false };

                const avatarKey = await this.avatarRepository.save(profile.data.version, profile.data.avatar);
                return { userTag: request.tag, username: profile.data.name, displayName: null, avatarKey, isSeen: false };
            }),
        );

        return Result.success(requests);
    }
}
