import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeleteFriendCommand } from '#shared/Friends/DeleteFriend';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { RemoveFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export class DeleteFriendCommandHandler implements Handler<DeleteFriendCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: DeleteFriendCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.friends[cmd.id]) return Result.success();

        const removed = await this.accountStoreService.applyOperations([new RemoveFriendOperation(cmd.id)]);
        if (!removed.success) return Result.fail(removed.errorMessage);

        this.friendService.announceRemoved(cmd.id);

        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), cmd.id, new FriendRemovePayload(), new Date()));
        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
