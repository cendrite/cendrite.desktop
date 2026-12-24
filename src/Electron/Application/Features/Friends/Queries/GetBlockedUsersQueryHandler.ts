import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { BlockedUserDto, GetBlockedUsersQuery } from '#shared/Friends/GetBlockedUsers';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';

export class GetBlockedUsersQueryHandler implements Handler<GetBlockedUsersQuery, BlockedUserDto[]> {
    constructor(private readonly accountStoreService: IAccountStoreService) { }

    public async handle(_query: GetBlockedUsersQuery): Promise<Result<BlockedUserDto[]>> {
        const store = await this.accountStoreService.syncStore();
        if (!store.success) return Result.fail(store.errorMessage);

        return Result.success(Object.entries(store.data.blocked).map(([tag, entry]) => ({ userTag: tag, blockedAt: entry.blockedAt })));
    }
}
