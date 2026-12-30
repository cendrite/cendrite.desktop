import { Result } from '#shared/Result/Result';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { Handler } from '#electron/Application/Mediator/Handler';
import { GetFriendsQuery } from '#shared/Friends/GetFriends';
import { FriendContract } from '#shared/Models/FriendContract';

export class GetFriendsQueryHandler implements Handler<GetFriendsQuery, FriendContract[]> {
    constructor(
        private readonly friendRepository: IFriendRepository,
    ) { }

    public async handle(_query: GetFriendsQuery): Promise<Result<FriendContract[]>> {
        const friends = await this.friendRepository.getAll();

        return Result.success(
            friends.map((friend) => new FriendContract(friend.id, friend.profile?.name ?? friend.id, friend.profile?.avatarKey ?? null, friend.connectionIds.map((c) => c.connectionId))),
        );
    }
}
