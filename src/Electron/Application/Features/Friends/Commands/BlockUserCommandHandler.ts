import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { BlockUserCommand } from '#shared/Friends/BlockUser';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { BlockOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export class BlockUserCommandHandler implements Handler<BlockUserCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: BlockUserCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (store.data.blocked[cmd.tag]) return Result.success();

        const blocked = await this.accountStoreService.applyOperations([new BlockOperation(cmd.tag)]);
        if (!blocked.success) return Result.fail(blocked.errorMessage);

        if (store.data.friends[cmd.tag]) {
            this.friendService.announceRemoved(cmd.tag);
            await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), cmd.tag, new FriendRemovePayload(), new Date()));
        }

        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
