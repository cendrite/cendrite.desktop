import { v4 as uuid } from 'uuid';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeleteDeviceCommand } from '#shared/Devices/DeleteDevice';

export class DeleteDeviceCommandHandler implements Handler<DeleteDeviceCommand> {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
    ) { }

    public async handle(cmd: DeleteDeviceCommand): Promise<Result> {
        const result = await this.deviceProvider.deleteDevice(cmd.deviceId);

        if (result.success === false) return Result.fail(new ErrorMessage(null, 'Failed to delete device'));

        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        const { userTag } = await this.userRepository.get(true);
        for (const tag of [...Object.keys(store.data.friends), userTag]) {
            await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), tag, new DevicesChangedPayload(), new Date()));
        }
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
