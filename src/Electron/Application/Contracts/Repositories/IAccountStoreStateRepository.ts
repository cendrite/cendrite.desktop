import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';

export interface IAccountStoreStateRepository {
    save(state: AccountStoreState): Promise<void>;
    get(): Promise<AccountStoreState | null>;
    delete(): Promise<void>;
}
