import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { IChatSettingRepository } from '#electron/Application/Contracts/Repositories/IChatSettingRepository';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { AccountStoreOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { Friend } from '#electron/Domain/Aggregates/Friend';
import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { IAccountStoreProvider } from '#electron/Application/Contracts/Providers/IAccountStoreProvider';
import { IAccountStoreStateRepository } from '#electron/Application/Contracts/Repositories/IAccountStoreStateRepository';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { ChatSetting } from '#electron/Domain/Entities/ChatSetting';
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

const MAX_WRITE_ATTEMPTS = 5;
const CONFLICT_CODE = 'conflict';

export interface PreparedProfileAccount {
    state: AccountStoreState;
    ciphertext: string;
    recoveryBox: string;
    profileVersion: string;
    profileCiphertext: string;
}

export interface IAccountStoreService {
    prepareProfileAccount(userId: string, words: string[], name: string): PreparedProfileAccount;
    syncStore(): Promise<Result<AccountStoreDocument>>;
    applyOperations(operations: AccountStoreOperation[]): Promise<Result<AccountStoreDocument>>;
}

export class AccountStoreService implements IAccountStoreService {
    constructor(
        private readonly accountStoreProvider: IAccountStoreProvider,
        private readonly accountStoreStateRepository: IAccountStoreStateRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly chatStore: IChatStore,
        private readonly friendRequestRepository: IFriendRequestRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
        private readonly chatSettingRepository: IChatSettingRepository,
    ) { }

    public async syncStore(): Promise<Result<AccountStoreDocument>> {
        const latest = await this.readLatestStore();
        if (!latest.success) return Result.fail(latest.errorMessage);

        const { state, version, document, documentHash } = latest.data;
        await this.accountStoreStateRepository.save(new AccountStoreState(state.id, state.dataKey, state.recoveryPublicKey, version, documentHash));
        await this.writeLocalTables(document);

        return Result.success(document);
    }

    public async applyOperations(operations: AccountStoreOperation[]): Promise<Result<AccountStoreDocument>> {
        let attempts = 0;

        while (attempts < MAX_WRITE_ATTEMPTS) {
            attempts++;

            const latest = await this.readLatestStore();
            if (!latest.success) return Result.fail(latest.errorMessage);

            const { state, version, document } = latest.data;
            for (const operation of operations) operation.apply(document);

            const dataKey = Buffer.from(state.dataKey, 'base64');
            const plaintext = Buffer.from(JSON.stringify(document));
            const saved = await this.accountStoreProvider.saveStore({
                expectedVersion: version,
                ciphertext: encryptStore(dataKey, state.id, version + 1, plaintext).toString('base64'),
                recoveryBox: sealDataKey(dataKey, Buffer.from(state.recoveryPublicKey, 'base64')).toString('base64'),
            });

            if (saved.success) {
                await this.accountStoreStateRepository.save(
                    new AccountStoreState(state.id, state.dataKey, state.recoveryPublicKey, saved.data.version, hashStoreDocument(plaintext)),
                );
                await this.writeLocalTables(document);

                return Result.success(document);
            }

            if (saved.errorMessage.errorCode !== CONFLICT_CODE) return Result.fail(saved.errorMessage);
        }

        return Result.fail(new ErrorMessage(null, 'The account store kept changing while saving'));
    }

    private async readLatestStore(): Promise<Result<{ state: AccountStoreState; version: number; document: AccountStoreDocument; documentHash: string }>> {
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

        return Result.success({ state, version, document: JSON.parse(plaintext.toString('utf8')) as AccountStoreDocument, documentHash });
    }

    private async writeLocalTables(document: AccountStoreDocument): Promise<void> {
        const rows = await this.friendRepository.getAll();

        for (const row of rows) {
            if (document.friends[row.id]) continue;

            await this.chatStore.deleteByFriendId(row.id);
            await this.friendRepository.delete(row.id);
        }

        for (const [tag, entry] of Object.entries(document.friends)) {
            const row = rows.find((friend) => friend.id === tag);
            const profileVersion = deriveProfileVersion(Buffer.from(entry.profileKey, 'base64'));

            if (!row) {
                const friend = new Friend();
                friend.id = tag;
                friend.profileKey = entry.profileKey;
                friend.profileVersion = profileVersion;
                friend.connectionIds = [];
                await this.friendRepository.create(friend);
                continue;
            }

            if (row.profileVersion !== profileVersion) {
                row.profileKey = entry.profileKey;
                row.profileVersion = profileVersion;
                await this.friendRepository.update(row);
            }
        }

        const requests = await this.friendRequestRepository.getAll();

        for (const request of requests) {
            if (!document.incomingRequests[request.tag]) await this.friendRequestRepository.delete(request.tag);
        }

        for (const [tag, entry] of Object.entries(document.incomingRequests)) {
            const request = requests.find((row) => row.tag === tag);
            if (request?.profileKey === entry.profileKey) continue;

            await this.friendRequestRepository.save(new FriendRequest(tag, entry.profileKey, entry.receivedAt));
        }

        const settings = await this.chatSettingRepository.getAll();

        for (const setting of settings) {
            if (!document.chats[setting.chatId]) await this.chatSettingRepository.delete(setting.chatId);
        }

        for (const [chatId, entry] of Object.entries(document.chats)) {
            const setting = settings.find((row) => row.chatId === chatId);
            if (setting?.muted === entry.muted) continue;

            await this.chatSettingRepository.save(new ChatSetting(chatId, entry.muted));
        }

        const profileKeys = [document.profileKey, ...Object.values(document.friends).map((friend) => friend.profileKey), ...Object.values(document.incomingRequests).map((request) => request.profileKey)];
        await this.profileCacheRepository.deleteExcept(profileKeys.map((profileKey) => deriveProfileVersion(Buffer.from(profileKey, 'base64'))));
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
