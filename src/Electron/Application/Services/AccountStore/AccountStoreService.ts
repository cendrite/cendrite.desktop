import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import {
    deriveStoreRecoveryKey,
    encryptStore,
    generateDataKey,
    generateProfileKey,
    hashStoreDocument,
    sealDataKey,
} from '#electron/Infrastructure/Crypto/AccountStoreCodec';

export interface PreparedAccountStore {
    state: AccountStoreState;
    ciphertext: string;
    recoveryBox: string;
}

export interface IAccountStoreService {
    prepareFirstStoreVersion(userId: string, words: string[]): PreparedAccountStore;
}

export class AccountStoreService implements IAccountStoreService {
    public prepareFirstStoreVersion(userId: string, words: string[]): PreparedAccountStore {
        const recoveryKey = deriveStoreRecoveryKey(words);
        const recoveryPublicKey = Buffer.from(recoveryKey.publicKey);
        recoveryKey.secretKey.fill(0);

        const dataKey = generateDataKey();
        const plaintext = Buffer.from(JSON.stringify(new AccountStoreDocument(generateProfileKey().toString('base64'))));

        return {
            state: new AccountStoreState(userId, dataKey.toString('base64'), recoveryPublicKey.toString('base64'), 1, hashStoreDocument(plaintext)),
            ciphertext: encryptStore(dataKey, userId, 1, plaintext).toString('base64'),
            recoveryBox: sealDataKey(dataKey, recoveryPublicKey).toString('base64'),
        };
    }
}
