import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { FriendRequestDto, GetFriendRequestsQuery } from '#shared/Friends/GetFriendRequests';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';

export class GetFriendRequestsQueryHandler implements Handler<GetFriendRequestsQuery, FriendRequestDto[]> {
    constructor(
        private readonly friendRequestRepository: IFriendRequestRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
    ) { }

    public async handle(_query: GetFriendRequestsQuery): Promise<Result<FriendRequestDto[]>> {
        const stored = await this.friendRequestRepository.getAll();

        const requests = stored.map((request) => ({ tag: request.tag, version: deriveProfileVersion(Buffer.from(request.profileKey, 'base64')) }));
        const profiles = await this.profileCacheRepository.getMany(requests.map((request) => request.version));

        return Result.success(
            requests.map(({ tag, version }): FriendRequestDto => {
                const profile = profiles.find((p) => p.version === version);
                return { userTag: tag, username: profile?.name ?? tag, displayName: null, avatarKey: profile?.avatarKey ?? null, isSeen: false };
            }),
        );
    }
}
