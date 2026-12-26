import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { AcceptFriendRequestCommand } from '#shared/Friends/AcceptFriendRequest';
import { FriendContract } from '#shared/Models/FriendContract';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IFriendListService } from '#electron/Application/Services/Friend/FriendListService';
import { FriendAcceptPayload } from '#electron/Domain/Protocol/Payload';

export class AcceptFriendRequestCommandHandler implements Handler<AcceptFriendRequestCommand, FriendContract> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly friendListService: IFriendListService,
    ) { }

    public async handle(cmd: AcceptFriendRequestCommand): Promise<Result<FriendContract>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const request = store.data.incomingRequests[cmd.friendTag];
        if (!request) return Result.fail(new ErrorMessage('NotFound', 'This friend request no longer exists.'));

        const sent = await this.friendService.sendToUser(cmd.friendTag, new FriendAcceptPayload(store.data.profileKey));
        if (!sent.success) return Result.fail(sent.errorMessage);

        const added = await this.friendListService.addFriend(cmd.friendTag, request.profileKey, sent.data);
        if (!added.success) return added;

        const notified = await this.friendService.notifyOwnDevices();
        if (!notified.success) return Result.fail(notified.errorMessage);

        return added;
    }
}
