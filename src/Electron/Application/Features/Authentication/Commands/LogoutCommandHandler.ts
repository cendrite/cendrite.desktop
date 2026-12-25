import { Result } from '#shared/Result/Result';
import { ITokenManager } from '#electron/Application/Contracts/Services/ITokenManager';
import { ISignalManager } from '#electron/Application/Contracts/Services/ISignalManager';
import { IAuthenticationProvider } from '#electron/Application/Contracts/Providers/IAuthenticationProvider';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { Handler } from '#electron/Application/Mediator/Handler';
import { IPurgeLocalData } from '#electron/Application/Contracts/Services/IPurgeLocalData';
import { IPendingFlowStore } from '#electron/Application/Contracts/Services/IPendingFlowStore';
import { LogoutManager } from '#electron/Application/Services/LogoutManager/LogoutManager';
import { LogoutCommand } from '#shared/Authentication/Logout';

export class LogoutCommandHandler implements Handler<LogoutCommand, void> {
    constructor(
        private readonly authenticationProvider: IAuthenticationProvider,
        private readonly tokenManager: ITokenManager,
        private readonly logoutManager: LogoutManager,
        private readonly purgeLocalDataService: IPurgeLocalData,
        private readonly messagePump: IPump,
        private readonly deliveryStatusUpdatePump: IPump,
        private readonly friendPayloadPump: IPump,
        private readonly preKeyPump: IPump,
        private readonly writeKeySwapPump: IPump,
        private readonly inboxPump: IPump,
        private readonly signalManager: ISignalManager,
        private readonly pendingFlowStore: IPendingFlowStore,
    ) { }

    public async handle(_cmd: LogoutCommand): Promise<Result<void>> {
        if (this.logoutManager.IsLoggingOut) {
            return Result.success();
        }

        this.messagePump.stop();
        this.deliveryStatusUpdatePump.stop();
        this.friendPayloadPump.stop();
        this.preKeyPump.stop();
        this.writeKeySwapPump.stop();
        this.inboxPump.stop();

        this.logoutManager.startLogout();

        try {
            const remoteResult = await this.authenticationProvider.logout();
            if (remoteResult.success === false)
                console.error('LogoutCommandHandler.handle: Remote logout failed', remoteResult.errorMessage);
        } finally {
            this.pendingFlowStore.clearAll();
            await this.purgeLocalDataService.purgeLocalData();

            this.signalManager.disconnect();
            this.tokenManager.disableAndClear();
            this.logoutManager.endLogout();
        }

        return Result.success();
    }
}
