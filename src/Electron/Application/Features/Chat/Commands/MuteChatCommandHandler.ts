import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { MuteChatCommand } from '#shared/Chat/MuteChat';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { MuteChatOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { mutedChats } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { StoreChangedPayload } from '#electron/Domain/Protocol/Payload';

export class MuteChatCommandHandler implements Handler<MuteChatCommand, string[]> {
    constructor(
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: MuteChatCommand): Promise<Result<string[]>> {
        const store = await this.accountStoreService.applyOperations([new MuteChatOperation(cmd.chatId, cmd.muted)]);
        if (!store.success) return Result.fail(store.errorMessage);

        const { userTag } = await this.userRepository.get(true);
        await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), userTag, new StoreChangedPayload(), new Date()));
        this.friendPayloadPump.notify();

        return Result.success(mutedChats(store.data));
    }
}
