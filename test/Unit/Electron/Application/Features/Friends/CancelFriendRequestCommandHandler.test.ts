import { describe, expect, test, vi } from 'vitest';
import { CancelFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/CancelFriendRequestCommandHandler';
import { DeclineFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/DeclineFriendRequestCommandHandler';
import { CancelFriendRequestCommand } from '#shared/Friends/CancelFriendRequest';
import { DeclineFriendRequestCommand } from '#shared/Friends/DeclineFriendRequest';
import { CancelOutgoingRequestOperation, IgnoreRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendCancelPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(outgoing: boolean) {
    const outgoingRequests = outgoing ? { [TAG]: { sentAt: 1 } } : {};
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ outgoingRequests })),
        applyOperations: vi.fn(async () => Result.success({})),
    };
    const friendService = {
        notifyOwnDevices: vi.fn(async () => Result.success()),
        sendToUser: vi.fn(async () => Result.success(['bob-laptop'])),
    };

    return { accountStoreService, friendService };
}

describe('cancelling a friend request', () => {
    test('tells the requested user and removes the request from the store', async () => {
        const { accountStoreService, friendService } = setup(true);
        const sut = new CancelFriendRequestCommandHandler(accountStoreService as never, friendService as never);

        const result = await sut.handle(new CancelFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.sendToUser).toHaveBeenCalledWith(TAG, expect.any(FriendCancelPayload));
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new CancelOutgoingRequestOperation(TAG)]);
    });

    test('sends nothing when there is no request to cancel', async () => {
        const { accountStoreService, friendService } = setup(false);
        const sut = new CancelFriendRequestCommandHandler(accountStoreService as never, friendService as never);

        await sut.handle(new CancelFriendRequestCommand(TAG));

        expect(friendService.sendToUser).not.toHaveBeenCalled();
    });
});

describe('declining a friend request', () => {
    test('ignores the request without telling the requester', async () => {
        const { accountStoreService, friendService } = setup(false);
        const sut = new DeclineFriendRequestCommandHandler(accountStoreService as never, friendService as never);

        const result = await sut.handle(new DeclineFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new IgnoreRequestOperation(TAG, expect.any(Number))]);
    });
});
