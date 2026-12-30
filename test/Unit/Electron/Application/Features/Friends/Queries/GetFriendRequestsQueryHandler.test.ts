import { describe, expect, test, vi } from 'vitest';
import { GetFriendRequestsQueryHandler } from '#electron/Application/Features/Friends/Queries/GetFriendRequestsQueryHandler';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { GetFriendRequestsQuery } from '#shared/Friends/GetFriendRequests';

function setup() {
    const bobKey = generateProfileKey();
    const carolKey = generateProfileKey();
    const friendRequestRepository = {
        getAll: vi.fn(async () => [new FriendRequest('bob', bobKey.toString('base64'), 1), new FriendRequest('carol', carolKey.toString('base64'), 2)]),
    };
    const profileCacheRepository = {
        getMany: vi.fn(async () => [new ProfileCache(deriveProfileVersion(bobKey), 'Bob', null, 'bob-avatar-key', null, new Date())]),
    };

    const sut = new GetFriendRequestsQueryHandler(friendRequestRepository as never, profileCacheRepository as never);

    return { sut, profileCacheRepository, bobKey, carolKey };
}

describe('listing friend requests', () => {
    test('shows each stored requester with their cached name and avatar, or their tag before a profile is cached', async () => {
        const { sut, profileCacheRepository, bobKey, carolKey } = setup();

        const result = await sut.handle(new GetFriendRequestsQuery());

        expect(profileCacheRepository.getMany).toHaveBeenCalledWith([deriveProfileVersion(bobKey), deriveProfileVersion(carolKey)]);
        expect(result.success && result.data).toEqual([
            { userTag: 'bob', username: 'Bob', displayName: null, avatarKey: 'bob-avatar-key', isSeen: false },
            { userTag: 'carol', username: 'carol', displayName: null, avatarKey: null, isSeen: false },
        ]);
    });
});
