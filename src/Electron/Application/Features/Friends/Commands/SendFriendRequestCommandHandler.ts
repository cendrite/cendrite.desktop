import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { AddOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';

export class SendFriendRequestCommandHandler implements Handler<SendFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
    ) { }

    public async handle(cmd: SendFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (store.data.friends[cmd.friendTag] || store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const sent = await this.friendService.sendToUser(cmd.friendTag, new FriendRequestPayload(store.data.profileKey));
        if (!sent.success) return Result.fail(sent.errorMessage);

        const recorded = await this.accountStoreService.applyOperations([new AddOutgoingRequestOperation(cmd.friendTag)]);
        if (!recorded.success) return Result.fail(recorded.errorMessage);

        const notified = await this.friendService.notifyOwnDevices();
        if (!notified.success) return Result.fail(notified.errorMessage);

        return Result.success();
    }
}
