import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { CancelFriendRequestCommand } from '#shared/Friends/CancelFriendRequest';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { CancelOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendCancelPayload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export class CancelFriendRequestCommandHandler implements Handler<CancelFriendRequestCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: CancelFriendRequestCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.outgoingRequests[cmd.friendTag]) return Result.success();

        const cancelled = await this.accountStoreService.applyOperations([new CancelOutgoingRequestOperation(cmd.friendTag)]);
        if (!cancelled.success) return Result.fail(cancelled.errorMessage);

        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), cmd.friendTag, new FriendCancelPayload(), new Date()));
        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
