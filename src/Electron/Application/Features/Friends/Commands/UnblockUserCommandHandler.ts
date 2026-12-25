import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { UnblockUserCommand } from '#shared/Friends/UnblockUser';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { UnblockOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';

export class UnblockUserCommandHandler implements Handler<UnblockUserCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
    ) { }

    public async handle(cmd: UnblockUserCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.blocked[cmd.tag]) return Result.success();

        const unblocked = await this.accountStoreService.applyOperations([new UnblockOperation(cmd.tag)]);
        if (!unblocked.success) return Result.fail(unblocked.errorMessage);

        const notified = await this.friendService.notifyOwnDevices();
        if (!notified.success) return Result.fail(notified.errorMessage);

        return Result.success();
    }
}
