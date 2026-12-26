import { describe, expect, test, vi } from 'vitest';
import { SendFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/SendFriendRequestCommandHandler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { AddOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(options: { outgoing?: boolean; reachable?: boolean } = {}) {
    const { outgoing = false, reachable = true } = options;
    const outgoingRequests = outgoing ? { [TAG]: { sentAt: 1 } } : {};
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ profileKey: 'alice-profile-key', friends: {}, outgoingRequests })),
        applyOperations: vi.fn(async () => Result.success({})),
    };
    const friendService = {
        notifyOwnDevices: vi.fn(async () => Result.success()),
        sendToUser: vi.fn(async () => (reachable ? Result.success(['bob-laptop']) : Result.fail<string[]>(new ErrorMessage('Unreachable', 'no')))),
    };

    const sut = new SendFriendRequestCommandHandler(accountStoreService as never, friendService as never);

    return { sut, accountStoreService, friendService };
}

describe('sending a friend request', () => {
    test('sends the profile key and records the request', async () => {
        const { sut, accountStoreService, friendService } = setup();

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.sendToUser).toHaveBeenCalledWith(TAG, expect.objectContaining({ profileKey: 'alice-profile-key' }));
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddOutgoingRequestOperation)]);
    });

    test('fails without recording when the user cannot be reached', async () => {
        const { sut, accountStoreService } = setup({ reachable: false });

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(false);
        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });

    test('sends nothing again to a user who already has the request', async () => {
        const { sut, friendService } = setup({ outgoing: true });

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.sendToUser).not.toHaveBeenCalled();
    });
});
