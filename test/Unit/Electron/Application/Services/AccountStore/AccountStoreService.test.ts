import { describe, expect, test, vi } from 'vitest';
import { AccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { AccountStoreState } from '#electron/Domain/Entities/AccountStoreState';
import { Avatar } from '#electron/Domain/Entities/Avatar';
import { encryptStore, generateDataKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { Result } from '#shared/Result/Result';

const userId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

function setup() {
    const dataKey = generateDataKey();
    const document = {
        profileKey: 'own-key',
        friends: { bob: { addedAt: 1, profileKey: 'bob-key' } },
        incomingRequests: { carol: { receivedAt: 1, profileKey: 'carol-key' } },
    };
    const ciphertext = encryptStore(dataKey, userId, 2, Buffer.from(JSON.stringify(document))).toString('base64');

    const accountStoreProvider = { getStore: vi.fn(async () => Result.success({ version: 2, ciphertext, recoveryBox: '' })) };
    const accountStoreStateRepository = {
        get: vi.fn(async () => new AccountStoreState(userId, dataKey.toString('base64'), 'recovery-public', 1, null)),
        save: vi.fn(async () => undefined),
    };
    const friendRepository = { getAll: vi.fn(async () => []), create: vi.fn(async () => undefined) };
    const avatarRepository = { deleteExcept: vi.fn(async () => undefined) };

    const sut = new AccountStoreService(
        accountStoreProvider as never,
        accountStoreStateRepository as never,
        friendRepository as never,
        { deleteByFriendId: vi.fn() } as never,
        avatarRepository as never,
    );

    return { sut, avatarRepository };
}

describe('syncing the account store', () => {
    test('keeps only the avatars of friends, incoming requests and the own account', async () => {
        const { sut, avatarRepository } = setup();

        const result = await sut.syncStore();

        expect(result.success).toBe(true);
        expect(avatarRepository.deleteExcept).toHaveBeenCalledWith(['bob', 'carol', Avatar.ownTag]);
    });
});
