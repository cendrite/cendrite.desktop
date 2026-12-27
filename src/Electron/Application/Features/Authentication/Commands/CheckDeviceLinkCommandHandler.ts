import { v4 as uuid } from 'uuid';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IPendingFlowStore } from '#electron/Application/Contracts/Services/IPendingFlowStore';
import { IDeviceSessionService } from '#electron/Application/Services/Device/DeviceSessionService';
import { CheckDeviceLinkCommand, DeviceLinkProgress } from '#shared/Devices/CheckDeviceLink';
import { Device } from '#electron/Domain/Entities/Device';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';
import { openStoreKeysFromLink } from '#electron/Infrastructure/Crypto/AccountStoreCodec';

export class CheckDeviceLinkCommandHandler implements Handler<CheckDeviceLinkCommand, DeviceLinkProgress> {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly pendingFlowStore: IPendingFlowStore,
        private readonly deviceSessionService: IDeviceSessionService,
        private readonly accountStoreStateRepository: IAccountStoreStateRepository,
        private readonly accountStoreService: IAccountStoreService,
        private readonly eventRepository: IEventRepository,
        private readonly userRepository: IUserRepository,
        private readonly friendPayloadPump: IPump,
        private readonly friendService: IFriendService,
        private readonly profileService: IProfileService,
    ) { }

    public async handle(_cmd: CheckDeviceLinkCommand): Promise<Result<DeviceLinkProgress>> {
        const pending = this.pendingFlowStore.get('deviceLink');
        if (!pending) return Result.success({ status: 'expired', user: null });

        const status = await this.deviceProvider.getLinkStatus(pending.pendingLinkId, pending.pollSecret);
        if (!status.success) return Result.success({ status: 'pending', user: null });

        switch (status.data.status) {
            case 'Approved': {
                const { userId, deviceId, deviceConnectionId, sealedAccountStoreKey } = status.data;
                if (!userId || !deviceId || !deviceConnectionId || !sealedAccountStoreKey) return Result.success({ status: 'pending', user: null });

                const storeKeys = openStoreKeysFromLink(Buffer.from(sealedAccountStoreKey, 'base64'), Buffer.from(pending.linkSecretKey, 'base64'));

                const session = await this.deviceSessionService.start(
                    userId,
                    new Device(deviceId, deviceConnectionId, pending.devicePrivateKey, pending.devicePublicKey),
                    pending.signalIdentity,
                );
                if (!session.success) return session;

                await this.accountStoreStateRepository.save(
                    new AccountStoreState(userId, storeKeys.dataKey.toString('base64'), storeKeys.recoveryPublicKey.toString('base64'), 0, null),
                );

                const profile = await this.profileService.refreshProfile();
                if (!profile.success) return Result.fail<DeviceLinkProgress>(profile.errorMessage);
                session.data.username = profile.data.name;

                const store = await this.accountStoreService.syncStore();
                if (!store.success) return Result.fail<DeviceLinkProgress>(store.errorMessage);

                const shown = await this.friendService.syncFriends(store.data);
                if (!shown.success) return Result.fail<DeviceLinkProgress>(shown.errorMessage);

                const { userTag } = await this.userRepository.get(true);
                for (const tag of [...Object.keys(store.data.friends), userTag]) {
                    await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), tag, new DevicesChangedPayload(), new Date()));
                }
                this.friendPayloadPump.notify();

                this.pendingFlowStore.clear('deviceLink');
                return Result.success({ status: 'approved', user: session.data });
            }
            case 'Rejected':
                this.pendingFlowStore.clear('deviceLink');
                return Result.success({ status: 'rejected', user: null });
            case 'Expired':
                this.pendingFlowStore.clear('deviceLink');
                return Result.success({ status: 'expired', user: null });
            default:
                return Result.success({ status: 'pending', user: null });
        }
    }
}
