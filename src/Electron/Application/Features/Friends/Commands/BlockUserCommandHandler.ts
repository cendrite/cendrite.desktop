import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { BlockUserCommand } from '#shared/Friends/BlockUser';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IFriendListService } from '#electron/Application/Services/Friend/FriendListService';
import { BlockOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';

export class BlockUserCommandHandler implements Handler<BlockUserCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly friendListService: IFriendListService,
    ) { }

    public async handle(cmd: BlockUserCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (store.data.blocked[cmd.tag]) return Result.success();

        if (store.data.friends[cmd.tag]) {
            const sent = await this.friendService.sendToUser(cmd.tag, new FriendRemovePayload());
            if (!sent.success) return Result.fail(sent.errorMessage);
        }

        const blocked = await this.accountStoreService.applyOperations([new BlockOperation(cmd.tag)]);
        if (!blocked.success) return Result.fail(blocked.errorMessage);

        if (store.data.friends[cmd.tag]) this.friendListService.announceRemoved(cmd.tag);

        const notified = await this.friendService.notifyOwnDevices();
        if (!notified.success) return Result.fail(notified.errorMessage);

        return Result.success();
    }
}
