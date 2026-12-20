import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { IAuthenticationProvider } from '#electron/Application/Contracts/Providers/IAuthenticationProvider';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { IGroupService } from '#electron/Application/Services/Group/GroupService';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeleteAccountCommand } from '#shared/Authentication/DeleteAccount';

const LEAVE_GROUPS_TIMEOUT_MS = 60_000;
const LEAVE_GROUPS_POLL_MS = 1_000;

export class DeleteAccountCommandHandler implements Handler<DeleteAccountCommand> {
    constructor(
        private readonly authenticationProvider: IAuthenticationProvider,
        private readonly groupService: IGroupService,
        private readonly messagePump: IPump,
    ) { }

    public async handle(_cmd: DeleteAccountCommand): Promise<Result> {
        await this.groupService.leaveAllGroups();

        if (!(await this.waitForGroupChanges())) return Result.fail(new ErrorMessage(null, 'Could not leave every group'));

        const result = await this.authenticationProvider.deleteAccount();

        if (result.success === false) return Result.fail(new ErrorMessage(null, 'Failed to delete account'));

        return Result.success();
    }

    private async waitForGroupChanges(): Promise<boolean> {
        const deadline = Date.now() + LEAVE_GROUPS_TIMEOUT_MS;
        let pending = await this.groupService.hasPendingChanges();

        while (pending && Date.now() < deadline) {
            this.messagePump.notify();
            await new Promise((resolve) => setTimeout(resolve, LEAVE_GROUPS_POLL_MS));
            pending = await this.groupService.hasPendingChanges();
        }

        return !pending;
    }
}
