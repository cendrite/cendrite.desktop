import { Result } from '#shared/Result/Result';
import { ITokenManager } from '#electron/Application/Contracts/Services/ITokenManager';
import { IPurgeLocalData } from '#electron/Application/Contracts/Services/IPurgeLocalData';
import { ISignalManager } from '#electron/Application/Contracts/Services/ISignalManager';
import { UserContract } from '#shared/Models/UserContract';
import { IDeviceRepository } from '#electron/Application/Contracts/Repositories/IDeviceRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { Handler } from '#electron/Application/Mediator/Handler';
import { StartupCommand, StartupDto } from '#shared/Authentication/Startup';
import { DeviceRevokedError } from '#electron/Application/Errors';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';

export class StartupCommandHandler implements Handler<StartupCommand, StartupDto> {
    constructor(
        private readonly deviceRepository: IDeviceRepository,
        private readonly userRepository: IUserRepository,
        private readonly tokenManager: ITokenManager,
        private readonly signalManager: ISignalManager,
        private readonly messagePump: IPump,
        private readonly deliveryStatusUpdatePump: IPump,
        private readonly friendPayloadPump: IPump,
        private readonly preKeyPump: IPump,
        private readonly writeKeySwapPump: IPump,
        private readonly inboxPump: IPump,
        private readonly purgeLocalDataService: IPurgeLocalData,
        private readonly profileService: IProfileService,
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
    ) { }

    public async handle(_cmd: StartupCommand): Promise<Result<StartupDto>> {
        const device = await this.deviceRepository.get();
        if (!device) {
            return Result.success({
                user: null,
            });
        }

        const user = await this.userRepository.get(true);
        if (!user) {
            throw new Error('THIS IS A CRITICAL STATE. DEVICE EXISTS BUT USER DOES NOT. THIS SHOULD NEVER HAPPEN.');
        }

        try {
            await this.tokenManager.init(user.id, device.id);
        } catch (error) {
            if (!(error instanceof DeviceRevokedError)) throw error;

            console.warn('StartupCommandHandler.handle: Device has been revoked, purging local data');
            this.tokenManager.disableAndClear();
            await this.purgeLocalDataService.purgeLocalData();

            return Result.success({
                user: null,
            });
        }
        const profile = await this.profileService.refreshProfile();
        if (!profile.success) console.error('StartupCommandHandler.handle: could not refresh the profile', profile.errorMessage);

        const returnUsr = new UserContract(
            user.id,
            profile.success ? profile.data.username : user.username,
            user.userTag,
            device.id,
            device.connectionId,
            user.connectionIds.map((c) => c.connectionId),
            profile.success ? profile.data.avatarKey : user.avatarKey,
        );

        await this.signalManager.connect();
        this.messagePump.start();
        this.deliveryStatusUpdatePump.start();
        this.friendPayloadPump.start();
        this.preKeyPump.start();
        this.writeKeySwapPump.start();
        this.inboxPump.start();
        this.syncFriends().catch((error: unknown) => console.error('StartupCommandHandler.handle: could not sync the friends', error));

        return Result.success({
            user: returnUsr,
        });
    }

    private async syncFriends(): Promise<void> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) {
            console.error('StartupCommandHandler.handle: could not sync the store', store.errorMessage);
            return;
        }

        const synced = await this.friendService.syncFriends(store.data);
        if (!synced.success) console.error('StartupCommandHandler.handle: could not sync the friends', synced.errorMessage);
    }
}
