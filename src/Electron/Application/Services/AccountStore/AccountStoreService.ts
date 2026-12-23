import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { ProfileDocument } from '#electron/Domain/Profile/ProfileDocument';
import { deriveProfileVersion, encryptProfile } from '#electron/Infrastructure/Crypto/ProfileCodec';
import {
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
}

export class AccountStoreService implements IAccountStoreService {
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
