import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { Handler } from '#electron/Application/Mediator/Handler';
import { PinnedAccountKey } from '#electron/Domain/Encryption/PinnedAccountKey';
import { approvedDevicesOf } from '#electron/Infrastructure/Crypto/DeviceChain';
import { IProtocolStore } from '#electron/Infrastructure/Interfaces/IProtocolStore';
import { LookupUserDto, LookupUserQuery } from '#shared/Friends/LookupUser';

const NOT_FOUND_CODE = 'entity.not.found';

export class LookupUserQueryHandler implements Handler<LookupUserQuery, LookupUserDto | null> {
    constructor(
        private readonly deviceProvider: IDeviceProvider,
        private readonly protocolStore: IProtocolStore,
    ) { }

    public async handle(query: LookupUserQuery): Promise<Result<LookupUserDto | null>> {
        const chain = await this.deviceProvider.lookupUser(query.tag);
        if (!chain.success) {
            if (chain.errorMessage.errorCode === NOT_FOUND_CODE) return Result.success(null);
            return Result.fail(chain.errorMessage);
        }

        const pinned = await this.protocolStore.getPinnedAccountKey(chain.data.userTag);
        if (approvedDevicesOf(chain.data, pinned?.accountPublicKey ?? null) === null) {
            return Result.fail(new ErrorMessage('Untrusted', "This user's devices couldn't be verified"));
        }

        if (pinned?.accountPublicKey !== chain.data.accountPublicKey) {
            await this.protocolStore.savePinnedAccountKey(new PinnedAccountKey(chain.data.userTag, chain.data.accountPublicKey, Date.now()));
        }

        return Result.success({ tag: chain.data.userTag });
    }
}
