import { Repository } from 'typeorm/repository/Repository.js';
import { getDbContext } from '../Context/DatabaseContext.js';
import { CryptographyService } from '../Encryption/CryptographyService.js';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';

export class AccountStoreStateRepository implements IAccountStoreStateRepository {
    private repository: Repository<AccountStoreState>;
    private readonly cryptoService = CryptographyService.getInstance();

    public constructor() {
        this.repository = getDbContext().getRepository(AccountStoreState);
    }

    public async save(state: AccountStoreState): Promise<void> {
        const encryptedDataKey = await this.cryptoService.encrypt(state.dataKey);
        await this.repository.save(new AccountStoreState(state.id, encryptedDataKey, state.recoveryPublicKey, state.version, state.documentHash));
    }

    public async get(): Promise<AccountStoreState | null> {
        const states = await this.repository.find({ take: 1 });
        if (states.length === 0) return null;

        const state = states[0];
        state.dataKey = await this.cryptoService.decrypt(state.dataKey);

        return state;
    }

    public async delete(): Promise<void> {
        await this.repository.clear();
    }
}
