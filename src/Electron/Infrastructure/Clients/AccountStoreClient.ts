import { Result } from '#shared/Result/Result';
import {
    AccountStoreResponse,
    IAccountStoreProvider,
    SaveAccountStoreRequest,
    SaveAccountStoreResponse,
} from '#electron/Application/Contracts/Providers/IAccountStoreProvider';
import { ApiClient } from './Base/ApiClient.js';

export class AccountStoreClient implements IAccountStoreProvider {
    private readonly client: ApiClient;

    constructor(accountStoreApiClient: ApiClient) {
        this.client = accountStoreApiClient;
    }

    public async getStore(): Promise<Result<AccountStoreResponse>> {
        return this.client.handleConduit<AccountStoreResponse>({
            method: 'GET',
        });
    }

    public async saveStore(req: SaveAccountStoreRequest): Promise<Result<SaveAccountStoreResponse>> {
        return this.client.handleConduit<SaveAccountStoreResponse>({
            method: 'POST',
            data: req,
        });
    }
}
