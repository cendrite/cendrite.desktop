import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { IAuthenticationProvider } from '#electron/Application/Contracts/Providers/IAuthenticationProvider';
import { Handler } from '#electron/Application/Mediator/Handler';
import { DeleteAccountCommand } from '#shared/Authentication/DeleteAccount';

export class DeleteAccountCommandHandler implements Handler<DeleteAccountCommand> {
    constructor(private readonly authenticationProvider: IAuthenticationProvider) { }

    public async handle(_cmd: DeleteAccountCommand): Promise<Result> {
        const result = await this.authenticationProvider.deleteAccount();

        if (result.success === false) return Result.fail(new ErrorMessage(null, 'Failed to delete account'));

        return Result.success();
    }
}
