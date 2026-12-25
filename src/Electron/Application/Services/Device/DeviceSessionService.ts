import { Result } from '#shared/Result/Result';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { UserContract } from '#shared/Models/UserContract';
import { Device } from '#electron/Domain/Entities/Device';
import { User } from '#electron/Domain/Aggregates/User';
import { UserConnectionId } from '#electron/Domain/Entities/UserConnectionId';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IUserProvider } from '#electron/Application/Contracts/Providers/IUserProvider';
import { ITokenManager } from '#electron/Application/Contracts/Services/ITokenManager';
import { IKeyGenerator, SignalIdentity } from '#electron/Application/Contracts/Services/IKeyGenerator';
import { ISignalManager } from '#electron/Application/Contracts/Services/ISignalManager';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IPurgeLocalData } from '#electron/Application/Contracts/Services/IPurgeLocalData';

export interface IDeviceSessionService {
    start(userId: string, device: Device, signalIdentity: SignalIdentity): Promise<Result<UserContract>>;
}

export class DeviceSessionService implements IDeviceSessionService {
    constructor(
        private readonly deviceRepository: IDeviceRepository,
        private readonly userRepository: IUserRepository,
        private readonly userProvider: IUserProvider,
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
    ) { }

    public async start(userId: string, device: Device, signalIdentity: SignalIdentity): Promise<Result<UserContract>> {
        try {
            return Result.success(await this.establish(userId, device, signalIdentity));
        } catch (error) {
            console.error('DeviceSessionService.start: setting up the device failed, rolling back', error);
            await this.rollback();
            return Result.fail<UserContract>(new ErrorMessage('Unauthorized', 'Setting up this device failed. Please try again.'));
        }
    }

    private async establish(userId: string, device: Device, signalIdentity: SignalIdentity): Promise<UserContract> {
        await this.userRepository.delete();
        await this.deviceRepository.delete();
        await this.deviceRepository.create(device);

        await this.tokenManager.init(userId, device.id);
        await this.signalManager.connect();

        const profile = await this.userProvider.getUserProfile({ exclusiveConnectionId: device.connectionId });
        if (!profile.success || !profile.data) {
            throw new Error('Failed to retrieve the user profile');
        }

        const user = new User(
            profile.data.id,
            profile.data.username,
            profile.data.userTag,
            profile.data.avatarKey,
        );
        user.connectionIds = profile.data.connectionIds.map((connectionId) => new UserConnectionId(connectionId, user));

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
