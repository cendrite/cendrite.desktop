import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { UserContract } from '#shared/Models/UserContract';
import { Device } from '#electron/Domain/Entities/Device';
import { User } from '#electron/Domain/Aggregates/User';
import { Avatar } from '#electron/Domain/Entities/Avatar';
import { UserConnectionId } from '#electron/Domain/Entities/UserConnectionId';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAvatarRepository } from '#electron/Application/Contracts/Repositories/IAvatarRepository';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { ITokenManager } from '#electron/Application/Contracts/Services/ITokenManager';
import { IKeyGenerator, SignalIdentity } from '#electron/Application/Contracts/Services/IKeyGenerator';
import { ISignalManager } from '#electron/Application/Contracts/Services/ISignalManager';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IPurgeLocalData } from '#electron/Application/Contracts/Services/IPurgeLocalData';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';

export interface IDeviceSessionService {
    start(userId: string, device: Device, signalIdentity: SignalIdentity, accountStoreState: AccountStoreState): Promise<Result<UserContract>>;
}

export class DeviceSessionService implements IDeviceSessionService {
    constructor(
        private readonly deviceRepository: IDeviceRepository,
        private readonly userRepository: IUserRepository,
        private readonly deviceProvider: IDeviceProvider,
        private readonly tokenManager: ITokenManager,
        private readonly keyGenerator: IKeyGenerator,
        private readonly signalManager: ISignalManager,
        private readonly messagePump: IPump,
        private readonly deliveryStatusUpdatePump: IPump,
        private readonly friendPayloadPump: IPump,
        private readonly preKeyPump: IPump,
        private readonly writeKeySwapPump: IPump,
        private readonly inboxPump: IPump,
        private readonly purgeLocalDataService: IPurgeLocalData,
        private readonly accountStoreStateRepository: IAccountStoreStateRepository,
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
        private readonly avatarRepository: IAvatarRepository,
    ) { }

    public async start(userId: string, device: Device, signalIdentity: SignalIdentity, accountStoreState: AccountStoreState): Promise<Result<UserContract>> {
        try {
            return Result.success(await this.establish(userId, device, signalIdentity, accountStoreState));
        } catch (error) {
            console.error('DeviceSessionService.start: setting up the device failed, rolling back', error);
            await this.rollback();
            return Result.fail<UserContract>(new ErrorMessage('Unauthorized', 'Setting up this device failed. Please try again.'));
        }
    }

    private async establish(userId: string, device: Device, signalIdentity: SignalIdentity, accountStoreState: AccountStoreState): Promise<UserContract> {
        await this.userRepository.delete();
        await this.deviceRepository.delete();
        await this.deviceRepository.create(device);

        await this.tokenManager.init(userId, device.id);
        await this.signalManager.connect();

        await this.accountStoreStateRepository.save(accountStoreState);

        const store = await this.accountStoreService.syncStore();
        if (!store.success) {
            throw new Error('Failed to sync the account store');
        }

        const profile = await this.profileService.readProfile(store.data.profileKey);
        if (!profile.success) {
            throw new Error('Failed to read the profile');
        }

        const chain = await this.deviceProvider.getDeviceChain(device.connectionId);
        if (!chain.success) {
            throw new Error('Failed to retrieve the device chain');
        }

        const avatarKey = await this.avatarRepository.save(Avatar.ownTag, profile.data.avatar);
        const user = new User(userId, profile.data.name, chain.data.userTag, avatarKey);
        user.connectionIds = chain.data.devices
            .filter((chainDevice) => !chainDevice.removed && chainDevice.connectionId !== device.connectionId)
            .map((chainDevice) => new UserConnectionId(chainDevice.connectionId, user));

        const savedUser = await this.userRepository.create(user);

        await this.keyGenerator.generateKeyBundle(device.connectionId, signalIdentity);

        this.messagePump.start();
        this.deliveryStatusUpdatePump.start();
        this.friendPayloadPump.start();
        this.preKeyPump.start();
        this.writeKeySwapPump.start();
        this.inboxPump.start();

        return new UserContract(
            savedUser.id,
            savedUser.username,
            savedUser.userTag,
            device.id,
            device.connectionId,
            savedUser.connectionIds.map((connection) => connection.connectionId),
            savedUser.avatarKey,
        );
    }

    private async rollback(): Promise<void> {
        try {
            await this.signalManager.disconnect();
            this.tokenManager.disableAndClear();
            await this.purgeLocalDataService.purgeLocalData();
        } catch (error) {
            console.error('DeviceSessionService.rollback: cleanup failed', error);
        }
    }
}
