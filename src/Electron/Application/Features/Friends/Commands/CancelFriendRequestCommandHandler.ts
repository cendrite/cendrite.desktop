import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { CancelFriendRequestCommand } from '#shared/Friends/CancelFriendRequest';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { CancelOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendCancelPayload } from '#electron/Domain/Protocol/Payload';

export class CancelFriendRequestCommandHandler implements Handler<CancelFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: CancelFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const cancelled = await this.accountStoreService.applyOperations([new CancelOutgoingRequestOperation(cmd.friendTag)]);
        if (!cancelled.success) return Result.fail(cancelled.errorMessage);

        await this.friendService.queuePayload(cmd.friendTag, new FriendCancelPayload());
        await this.friendService.queueStoreChanged();
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
