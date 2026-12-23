import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { IFriendProvider } from '#electron/Application/Contracts/Providers/IFriendProvider';
import { Handler } from '#electron/Application/Mediator/Handler';
import { AcceptFriendRequestCommand } from '#shared/Friends/AcceptFriendRequest';
import { FriendContract } from '#shared/Models/FriendContract';

export class AcceptFriendRequestCommandHandler implements Handler<AcceptFriendRequestCommand, FriendContract> {
    constructor(private readonly friendProvider: IFriendProvider) { }

    public async handle(cmd: AcceptFriendRequestCommand): Promise<Result<FriendContract>> {
        const acceptResult = await this.friendProvider.acceptFriendRequest(cmd.friendTag);

        if (acceptResult.success === false || !acceptResult.data)
            return Result.fail<FriendContract>(new ErrorMessage(null, 'Failed to accept friend request'));

        return Result.success(
            new FriendContract(
                acceptResult.data.tag,
                acceptResult.data.username,
                acceptResult.data.avatarKey ?? null,
                acceptResult.data.connectionIds,
            ),
        );
    }
}
