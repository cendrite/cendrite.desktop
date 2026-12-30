import { Result } from '#shared/Result/Result';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { Handler } from '#electron/Application/Mediator/Handler';
import { GetFriendsQuery } from '#shared/Friends/GetFriends';
import { FriendContract } from '#shared/Models/FriendContract';

export class GetFriendsQueryHandler implements Handler<GetFriendsQuery, FriendContract[]> {
    constructor(
        private readonly friendRepository: IFriendRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
    ) { }

    public async handle(_query: GetFriendsQuery): Promise<Result<FriendContract[]>> {
        const friends = await this.friendRepository.getAll();
        const profiles = await this.profileCacheRepository.getMany(friends.map((friend) => friend.profileVersion));

        return Result.success(
            friends.map((friend) => {
                const profile = profiles.find((p) => p.version === friend.profileVersion);
                return new FriendContract(friend.id, profile?.name ?? friend.id, profile?.avatarKey ?? null, friend.connectionIds.map((c) => c.connectionId));
            }),
        );
    }
}
