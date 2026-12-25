import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeclineFriendRequestCommand } from '#shared/Friends/DeclineFriendRequest';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IgnoreRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';

export class DeclineFriendRequestCommandHandler implements Handler<DeclineFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: DeclineFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.applyOperations([new IgnoreRequestOperation(cmd.friendTag)]);
        if (!store.success) return Result.fail(store.errorMessage);

        await this.friendService.queueStoreChanged();
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
