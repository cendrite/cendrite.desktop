import { expect, test } from 'vitest';
import { GetFriendsQueryHandler } from '#electron/Application/Features/Friends/Queries/GetFriendsQueryHandler';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { GetFriendsQuery } from '#shared/Friends/GetFriends';

test('shows each friend with their cached name and avatar, or their tag before a profile is cached', async () => {
    const friendRepository = {
        getAll: async () => [
            { id: 'bob', profileVersion: 'bob-version', connectionIds: [{ connectionId: 'bob-laptop' }] },
            { id: 'carol', profileVersion: 'carol-version', connectionIds: [] },
        ],
    };
    const profileCacheRepository = { getMany: async () => [new ProfileCache('bob-version', 'Bob', null, 'bob-avatar', null, new Date())] };
    const sut = new GetFriendsQueryHandler(friendRepository as never, profileCacheRepository as never);

    const result = await sut.handle(new GetFriendsQuery());

    expect(result.success && result.data).toEqual([
        { id: 'bob', username: 'Bob', avatarKey: 'bob-avatar', connectionIds: ['bob-laptop'] },
        { id: 'carol', username: 'carol', avatarKey: null, connectionIds: [] },
    ]);
});
