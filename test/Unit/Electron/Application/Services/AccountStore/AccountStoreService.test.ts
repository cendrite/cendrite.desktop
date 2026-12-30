import { describe, expect, test, vi } from 'vitest';
import { AccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { encryptStore, generateDataKey, generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { Result } from '#shared/Result/Result';

const userId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

function setup(storedRequests: (keys: { carol: string; dave: string }) => FriendRequest[] = () => []) {
    const dataKey = generateDataKey();
    const [own, bob, carol, dave] = [generateProfileKey(), generateProfileKey(), generateProfileKey(), generateProfileKey()];
    const keys = { carol: carol.toString('base64'), dave: dave.toString('base64') };
    const document = {
        profileKey: own.toString('base64'),
        friends: { bob: { addedAt: 1, profileKey: bob.toString('base64') } },
        incomingRequests: { carol: { receivedAt: 1, profileKey: keys.carol }, dave: { receivedAt: 2, profileKey: keys.dave } },
    };
    const ciphertext = encryptStore(dataKey, userId, 2, Buffer.from(JSON.stringify(document))).toString('base64');

    const accountStoreProvider = { getStore: vi.fn(async () => Result.success({ version: 2, ciphertext, recoveryBox: '' })) };
    const accountStoreStateRepository = {
        get: vi.fn(async () => new AccountStoreState(userId, dataKey.toString('base64'), 'recovery-public', 1, null)),
        save: vi.fn(async () => undefined),
    };
    const friendRepository = { getAll: vi.fn(async () => []), create: vi.fn(async () => undefined) };
    const avatarRepository = { deleteExcept: vi.fn(async () => undefined) };
    const friendRequestRepository = {
        getAll: vi.fn(async () => storedRequests(keys)),
        save: vi.fn(async () => undefined),
        delete: vi.fn(async () => undefined),
    };

    const sut = new AccountStoreService(
        accountStoreProvider as never,
        accountStoreStateRepository as never,
        friendRepository as never,
        { deleteByFriendId: vi.fn() } as never,
        avatarRepository as never,
        friendRequestRepository as never,
    );

    return { sut, avatarRepository, friendRequestRepository, keys, versions: [own, bob, carol, dave].map(deriveProfileVersion) };
}

describe('syncing the account store', () => {
    test('keeps only the avatars of the account, its friends and its incoming requests', async () => {
        const { sut, avatarRepository, versions } = setup();

        const result = await sut.syncStore();

        expect(result.success).toBe(true);
        expect(avatarRepository.deleteExcept).toHaveBeenCalledWith(versions);
    });

    test('adds the incoming requests this device does not have yet', async () => {
        const { sut, friendRequestRepository, keys } = setup();

        await sut.syncStore();

        expect(friendRequestRepository.save).toHaveBeenCalledWith(new FriendRequest('carol', keys.carol, 1));
        expect(friendRequestRepository.save).toHaveBeenCalledWith(new FriendRequest('dave', keys.dave, 2));
    });

    test('removes the requests that are no longer in the store', async () => {
        const { sut, friendRequestRepository } = setup(() => [new FriendRequest('erin', 'erin-key', 3)]);

        await sut.syncStore();

        expect(friendRequestRepository.delete).toHaveBeenCalledWith('erin');
    });

    test('leaves unchanged requests alone and updates a changed profile key', async () => {
        const { sut, friendRequestRepository, keys } = setup((stored) => [new FriendRequest('carol', stored.carol, 1), new FriendRequest('dave', 'old-key', 2)]);

        await sut.syncStore();

        expect(friendRequestRepository.delete).not.toHaveBeenCalled();
        expect(friendRequestRepository.save).toHaveBeenCalledOnce();
        expect(friendRequestRepository.save).toHaveBeenCalledWith(new FriendRequest('dave', keys.dave, 2));
    });
});
