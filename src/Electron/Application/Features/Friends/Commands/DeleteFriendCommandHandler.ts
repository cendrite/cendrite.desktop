import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeleteFriendCommand } from '#shared/Friends/DeleteFriend';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IFriendListService } from '#electron/Application/Services/Friend/FriendListService';
import { RemoveFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';

export class DeleteFriendCommandHandler implements Handler<DeleteFriendCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly friendListService: IFriendListService,
    ) { }

    public async handle(cmd: DeleteFriendCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.friends[cmd.id]) return Result.success();

        const sent = await this.friendService.sendToUser(cmd.id, new FriendRemovePayload());
        if (!sent.success) return Result.fail(sent.errorMessage);

        const removed = await this.accountStoreService.applyOperations([new RemoveFriendOperation(cmd.id)]);
        if (!removed.success) return Result.fail(removed.errorMessage);

        if (store.data.friends[cmd.id]) this.friendListService.announceRemoved(cmd.id);

        const notified = await this.friendService.notifyOwnDevices();
        if (!notified.success) return Result.fail(notified.errorMessage);

        return Result.success();
    }
}
