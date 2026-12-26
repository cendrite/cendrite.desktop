import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeclineFriendRequestCommand } from '#shared/Friends/DeclineFriendRequest';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IgnoreRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';

export class DeclineFriendRequestCommandHandler implements Handler<DeclineFriendRequestCommand> {
    constructor(private readonly accountStoreService: IAccountStoreService) { }

    public async handle(cmd: DeclineFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.applyOperations([new IgnoreRequestOperation(cmd.friendTag)]);
        if (!store.success) return Result.fail(store.errorMessage);

        return Result.success();
    }
}
