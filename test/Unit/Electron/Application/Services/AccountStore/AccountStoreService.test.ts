import { describe, expect, test, vi } from 'vitest';
import { AccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { ChatSetting } from '#electron/Domain/Entities/ChatSetting';
import { encryptStore, generateDataKey, generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

const userId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

function setup(rows: object[] = [], storedRequests: (keys: { carol: string; dave: string }) => FriendRequest[] = () => [], storedSettings: ChatSetting[] = []) {
    const dataKey = generateDataKey();
    const [own, bob, carol, dave] = [generateProfileKey(), generateProfileKey(), generateProfileKey(), generateProfileKey()];
    const keys = { carol: carol.toString('base64'), dave: dave.toString('base64') };
    const document = {
        profileKey: own.toString('base64'),
        friends: { bob: { addedAt: 1, profileKey: bob.toString('base64') } },
        incomingRequests: { carol: { receivedAt: 1, profileKey: keys.carol }, dave: { receivedAt: 2, profileKey: keys.dave } },
        chats: { 'chat-1': { muted: true, archived: false }, 'chat-2': { muted: true, archived: false } },
    };
    const ciphertext = encryptStore(dataKey, userId, 2, Buffer.from(JSON.stringify(document))).toString('base64');

    const accountStoreProvider = { getStore: vi.fn(async () => Result.success({ version: 2, ciphertext, recoveryBox: '' })) };
    const accountStoreStateRepository = {
        get: vi.fn(async () => new AccountStoreState(userId, dataKey.toString('base64'), 'recovery-public', 1, null)),
        save: vi.fn(async () => undefined),
    };
    const friendRepository = { getAll: vi.fn(async () => rows), create: vi.fn(async () => undefined), update: vi.fn(async () => undefined) };
    const friendRequestRepository = {
        getAll: vi.fn(async () => storedRequests(keys)),
        save: vi.fn(async () => undefined),
        delete: vi.fn(async () => undefined),
    };
    const profileCacheRepository = { deleteExcept: vi.fn(async () => undefined) };
    const chatSettingRepository = {
        getAll: vi.fn(async () => storedSettings),
        save: vi.fn(async () => undefined),
        delete: vi.fn(async () => undefined),
    };

    const sut = new AccountStoreService(
        accountStoreProvider as never,
        accountStoreStateRepository as never,
        friendRepository as never,
        { deleteByFriendId: vi.fn() } as never,
        friendRequestRepository as never,
        profileCacheRepository as never,
        chatSettingRepository as never,
    );

    return { sut, friendRepository, friendRequestRepository, profileCacheRepository, chatSettingRepository, keys, bobKey: bob.toString('base64'), versions: [own, bob, carol, dave].map(deriveProfileVersion) };
}

describe('syncing the account store', () => {
    test('keeps only the cached profiles of the account, its friends and its incoming requests', async () => {
        const { sut, profileCacheRepository, versions } = setup();

        const result = await sut.syncStore();

        expect(result.success).toBe(true);
        expect(profileCacheRepository.deleteExcept).toHaveBeenCalledWith(versions);
    });

    test('stores a new friend with the profile version their key derives', async () => {
        const { sut, friendRepository, bobKey, versions } = setup();

        await sut.syncStore();

        expect(friendRepository.create).toHaveBeenCalledWith(expect.objectContaining({ id: 'bob', profileKey: bobKey, profileVersion: versions[1] }));
    });

    test('updates the profile key and version of a friend whose key changed', async () => {
        const row = { id: 'bob', profileKey: 'old-key', profileVersion: 'old-version', connectionIds: [] };
        const { sut, friendRepository, bobKey, versions } = setup([row]);

        await sut.syncStore();

        expect(friendRepository.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'bob', profileKey: bobKey, profileVersion: versions[1] }));
    });

    test('adds the incoming requests this device does not have yet', async () => {
        const { sut, friendRequestRepository, keys } = setup();

        await sut.syncStore();

        expect(friendRequestRepository.save).toHaveBeenCalledWith(new FriendRequest('carol', keys.carol, 1));
        expect(friendRequestRepository.save).toHaveBeenCalledWith(new FriendRequest('dave', keys.dave, 2));
    });

    test('removes the requests that are no longer in the store', async () => {
        const { sut, friendRequestRepository } = setup([], () => [new FriendRequest('erin', 'erin-key', 3)]);

        await sut.syncStore();

        expect(friendRequestRepository.delete).toHaveBeenCalledWith('erin');
    });

    test('leaves unchanged requests alone and updates a changed profile key', async () => {
        const { sut, friendRequestRepository, keys } = setup([], (stored) => [new FriendRequest('carol', stored.carol, 1), new FriendRequest('dave', 'old-key', 2)]);

        await sut.syncStore();

        expect(friendRequestRepository.delete).not.toHaveBeenCalled();
        expect(friendRequestRepository.save).toHaveBeenCalledOnce();
        expect(friendRequestRepository.save).toHaveBeenCalledWith(new FriendRequest('dave', keys.dave, 2));
    });
});

describe('mirroring the chat settings', () => {
    test('stores the muted chats this device does not have yet', async () => {
        const { sut, chatSettingRepository } = setup([], () => [], [new ChatSetting('chat-1', true)]);

        await sut.syncStore();

        expect(chatSettingRepository.save).toHaveBeenCalledExactlyOnceWith(new ChatSetting('chat-2', true));
    });

    test('removes the settings of chats that are no longer in the store', async () => {
        const { sut, chatSettingRepository } = setup([], () => [], [new ChatSetting('chat-1', true), new ChatSetting('chat-3', true)]);

        await sut.syncStore();

        expect(chatSettingRepository.delete).toHaveBeenCalledExactlyOnceWith('chat-3');
    });
});
