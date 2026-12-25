import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { CancelFriendRequestCommand } from '#shared/Friends/CancelFriendRequest';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { CancelOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendCancelPayload } from '#electron/Domain/Protocol/Payload';

export class CancelFriendRequestCommandHandler implements Handler<CancelFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
    ) { }

    public async handle(cmd: CancelFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const sent = await this.friendService.sendToUser(cmd.friendTag, new FriendCancelPayload());
        if (!sent.success) return Result.fail(sent.errorMessage);

        const cancelled = await this.accountStoreService.applyOperations([new CancelOutgoingRequestOperation(cmd.friendTag)]);
        if (!cancelled.success) return Result.fail(cancelled.errorMessage);

        const notified = await this.friendService.notifyOwnDevices();
        if (!notified.success) return Result.fail(notified.errorMessage);

        return Result.success();
    }
}
