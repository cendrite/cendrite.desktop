import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { UnblockUserCommand } from '#shared/Friends/UnblockUser';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { StoreChangedPayload } from '#electron/Domain/Protocol/Payload';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { UnblockOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';

export class UnblockUserCommandHandler implements Handler<UnblockUserCommand> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: UnblockUserCommand): Promise<Result> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);
        if (!store.data.blocked[cmd.tag]) return Result.success();

        const unblocked = await this.accountStoreService.applyOperations([new UnblockOperation(cmd.tag)]);
        if (!unblocked.success) return Result.fail(unblocked.errorMessage);

        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
