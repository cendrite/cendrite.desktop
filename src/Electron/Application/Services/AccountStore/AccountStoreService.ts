import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { IAccountStoreProvider } from '#electron/Application/Contracts/Providers/IAccountStoreProvider';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { deriveProfileVersion, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import {
    decryptStore,
    deriveStoreRecoveryKey,
    encryptStore,
    generateDataKey,
    generateProfileKey,
    hashStoreDocument,
    sealDataKey,
} from '#electron/Infrastructure/Crypto/AccountStoreCodec';

export interface PreparedProfileAccount {
    state: AccountStoreState;
    ciphertext: string;
    recoveryBox: string;
    profileVersion: string;
    profileCiphertext: string;
}

export interface IAccountStoreService {
    prepareProfileAccount(userId: string, words: string[], name: string): PreparedProfileAccount;
    readStore(): Promise<Result<AccountStoreDocument>>;
}

export class AccountStoreService implements IAccountStoreService {
    constructor(
        private readonly accountStoreProvider: IAccountStoreProvider,
        private readonly accountStoreStateRepository: IAccountStoreStateRepository,
    ) { }

    public async readStore(): Promise<Result<AccountStoreDocument>> {
        const state = await this.accountStoreStateRepository.get();
        if (!state) return Result.fail(new ErrorMessage(null, 'This device has no account store'));

        const response = await this.accountStoreProvider.getStore();
        if (!response.success) return Result.fail(response.errorMessage);

        const { version, ciphertext } = response.data;
        if (version < state.version) return Result.fail(new ErrorMessage(null, 'The account store is older than the last version this device saw'));

        const plaintext = decryptStore(Buffer.from(state.dataKey, 'base64'), state.id, version, Buffer.from(ciphertext, 'base64'));
        const documentHash = hashStoreDocument(plaintext);
        if (version === state.version && state.documentHash !== null && documentHash !== state.documentHash) {
            return Result.fail(new ErrorMessage(null, 'The account store changed without a new version'));
        }

        await this.accountStoreStateRepository.save(new AccountStoreState(state.id, state.dataKey, state.recoveryPublicKey, version, documentHash));

        return Result.success(JSON.parse(plaintext.toString('utf8')) as AccountStoreDocument);
    }

    public prepareProfileAccount(userId: string, words: string[], name: string): PreparedProfileAccount {
        const recoveryKey = deriveStoreRecoveryKey(words);
        const recoveryPublicKey = Buffer.from(recoveryKey.publicKey);
        recoveryKey.secretKey.fill(0);

        const dataKey = generateDataKey();
        const profileKey = generateProfileKey();
        const plaintext = Buffer.from(JSON.stringify(new AccountStoreDocument(profileKey.toString('base64'))));

        return {
            state: new AccountStoreState(userId, dataKey.toString('base64'), recoveryPublicKey.toString('base64'), 1, hashStoreDocument(plaintext)),
            ciphertext: encryptStore(dataKey, userId, 1, plaintext).toString('base64'),
            recoveryBox: sealDataKey(dataKey, recoveryPublicKey).toString('base64'),
            profileVersion: deriveProfileVersion(profileKey),
            profileCiphertext: encryptProfile(profileKey, Buffer.from(JSON.stringify(new ProfileDocument(name)))).toString('base64'),
        };
    }
}
