import { v4 as uuid } from 'uuid';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { AcceptFriendRequestCommand } from '#shared/Friends/AcceptFriendRequest';
import { FriendContract } from '#shared/Models/FriendContract';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { FriendAcceptPayload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export class AcceptFriendRequestCommandHandler implements Handler<AcceptFriendRequestCommand, FriendContract> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly deviceProvider: IDeviceProvider,
        private readonly friendService: IFriendService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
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

        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), cmd.friendTag, new FriendAcceptPayload(store.data.profileKey), new Date()));
        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return added;
    }
}
