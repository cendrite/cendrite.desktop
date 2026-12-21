import { Result } from "#shared/Result/Result";

export interface AccountStoreResponse {
    version: number;
    ciphertext: string;
    recoveryBox: string;
}

export interface SaveAccountStoreRequest {
    expectedVersion: number;
    ciphertext: string;
    recoveryBox: string;
}

export interface SaveAccountStoreResponse {
    version: number;
}

export interface IAccountStoreProvider {
    getStore(): Promise<Result<AccountStoreResponse>>;
    saveStore(req: SaveAccountStoreRequest): Promise<Result<SaveAccountStoreResponse>>;
}
