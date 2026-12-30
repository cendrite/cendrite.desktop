import { describe, expect, test, vi } from 'vitest';
import { GetFriendRequestsQueryHandler } from '#electron/Application/Features/Friends/Queries/GetFriendRequestsQueryHandler';
import { GetFriendRequestsQuery } from '#shared/Friends/GetFriendRequests';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

function setup() {
    const friendRequestRepository = {
        getAll: vi.fn(async () => [new FriendRequest('bob', 'bob-key', 1), new FriendRequest('carol', 'carol-key', 2)]),
    };
    const profileService = {
        readProfile: vi.fn(async (profileKey: string) => profileKey === 'bob-key'
            ? Result.success({ version: 'bob-version', name: 'Bob', avatar: Buffer.from('bob-picture') })
            : Result.fail(new ErrorMessage('ApiError', 'down'))),
    };
    const avatarRepository = { save: vi.fn(async () => 'bob-avatar-key') };

    const sut = new GetFriendRequestsQueryHandler(friendRequestRepository as never, profileService as never, avatarRepository as never);

    return { sut, avatarRepository };
}

describe('listing friend requests', () => {
    test('shows each stored requester with their profile name and avatar', async () => {
        const { sut, avatarRepository } = setup();

        const result = await sut.handle(new GetFriendRequestsQuery());

        expect(avatarRepository.save).toHaveBeenCalledWith('bob-version', Buffer.from('bob-picture'));
        expect(result.success && result.data).toEqual([
            { userTag: 'bob', username: 'Bob', displayName: null, avatarKey: 'bob-avatar-key', isSeen: false },
            { userTag: 'carol', username: 'carol', displayName: null, avatarKey: null, isSeen: false },
        ]);
    });
});
