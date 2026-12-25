import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { AcceptFriendRequestCommand } from '#shared/Friends/AcceptFriendRequest';
import { FriendContract } from '#shared/Models/FriendContract';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { FriendAcceptPayload } from '#electron/Domain/Protocol/Payload';

export class AcceptFriendRequestCommandHandler implements Handler<AcceptFriendRequestCommand, FriendContract> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly deviceProvider: IDeviceProvider,
        private readonly friendService: IFriendService,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: AcceptFriendRequestCommand): Promise<Result<FriendContract>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const request = store.data.incomingRequests[cmd.friendTag];
        if (!request) return Result.fail(new ErrorMessage('NotFound', 'This friend request no longer exists.'));

        const chain = await this.deviceProvider.lookupUser(cmd.friendTag);
        if (!chain.success) return Result.fail(chain.errorMessage);

        const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);
        const added = await this.friendService.addFriend(cmd.friendTag, request.profileKey, connectionIds);
        if (!added.success) return added;

        await this.friendService.queuePayload(cmd.friendTag, new FriendAcceptPayload(store.data.profileKey));
        await this.friendService.queueStoreChanged();
        this.friendPayloadPump.notify();

        return added;
    }
}
