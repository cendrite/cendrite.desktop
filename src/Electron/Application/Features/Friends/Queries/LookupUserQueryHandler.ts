import { Result } from '#shared/Result/Result';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { Handler } from '#electron/Application/Mediator/Handler';
import { LookupUserDto, LookupUserQuery } from '#shared/Friends/LookupUser';

const NOT_FOUND_CODE = 'entity.not.found';

export class LookupUserQueryHandler implements Handler<LookupUserQuery, LookupUserDto | null> {
    constructor(private readonly deviceProvider: IDeviceProvider) { }

    public async handle(query: LookupUserQuery): Promise<Result<LookupUserDto | null>> {
        const lookup = await this.deviceProvider.lookupUser(query.tag);
        if (!lookup.success) {
            if (lookup.errorMessage.errorCode === NOT_FOUND_CODE) return Result.success(null);
            return Result.fail(lookup.errorMessage);
        }

        return Result.success({ tag: lookup.data.userTag });
    }
}
