import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { AddOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';

export class SendFriendRequestCommandHandler implements Handler<SendFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: SendFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (store.data.friends[cmd.friendTag] || store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const recorded = await this.accountStoreService.applyOperations([new AddOutgoingRequestOperation(cmd.friendTag)]);
        if (!recorded.success) return Result.fail(recorded.errorMessage);

        await this.friendService.queuePayload(cmd.friendTag, new FriendRequestPayload(store.data.profileKey));
        await this.friendService.queueStoreChanged();
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
