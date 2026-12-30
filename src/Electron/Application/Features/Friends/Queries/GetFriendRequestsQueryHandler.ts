import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { FriendRequestDto, GetFriendRequestsQuery } from '#shared/Friends/GetFriendRequests';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';

export class GetFriendRequestsQueryHandler implements Handler<GetFriendRequestsQuery, FriendRequestDto[]> {
    constructor(
        private readonly friendRequestRepository: IFriendRequestRepository,
    ) { }

    public async handle(_query: GetFriendRequestsQuery): Promise<Result<FriendRequestDto[]>> {
        const requests = await this.friendRequestRepository.getAll();

        return Result.success(
            requests.map(({ tag, profile }): FriendRequestDto => ({ userTag: tag, username: profile?.name ?? tag, displayName: null, avatarKey: profile?.avatarKey ?? null, isSeen: false })),
        );
    }
}
