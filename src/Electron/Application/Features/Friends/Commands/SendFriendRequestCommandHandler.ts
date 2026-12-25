import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { AddOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export class SendFriendRequestCommandHandler implements Handler<SendFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: SendFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (store.data.friends[cmd.friendTag] || store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const recorded = await this.accountStoreService.applyOperations([new AddOutgoingRequestOperation(cmd.friendTag)]);
        if (!recorded.success) return Result.fail(recorded.errorMessage);

        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), cmd.friendTag, new FriendRequestPayload(store.data.profileKey), new Date()));
        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
