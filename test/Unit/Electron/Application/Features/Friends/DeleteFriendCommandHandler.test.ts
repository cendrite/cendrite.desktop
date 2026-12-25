import { describe, expect, test, vi } from 'vitest';
import { DeleteFriendCommandHandler } from '#electron/Application/Features/Friends/Commands/DeleteFriendCommandHandler';
import { DeleteFriendCommand } from '#shared/Friends/DeleteFriend';
import { RemoveFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(friend: boolean, delivered = true) {
    const friends = friend ? { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } : {};
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ friends })),
        applyOperations: vi.fn(async () => Result.success({})),
    };
    const friendService = {
        notifyOwnDevices: vi.fn(async () => Result.success()),
        sendToUser: vi.fn(async () => (delivered ? Result.success(['bob-laptop']) : Result.fail(new ErrorMessage('Unreachable', 'unreachable')))),
    };
    const friendListService = { announceRemoved: vi.fn() };
    const sut = new DeleteFriendCommandHandler(accountStoreService as never, friendService as never, friendListService as never);

    return { sut, accountStoreService, friendService, friendListService };
}

describe('removing a friend', () => {
    test('tells the friend and removes them from the store', async () => {
        const { sut, accountStoreService, friendService } = setup(true);

        const result = await sut.handle(new DeleteFriendCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.sendToUser).toHaveBeenCalledWith(TAG, expect.any(FriendRemovePayload));
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new RemoveFriendOperation(TAG)]);
    });

    test('sends nothing when they are not a friend', async () => {
        const { sut, accountStoreService, friendService } = setup(false);

        await sut.handle(new DeleteFriendCommand(TAG));

        expect(friendService.sendToUser).not.toHaveBeenCalled();
        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });

    test('keeps the friend when the friend could not be told', async () => {
        const { sut, accountStoreService } = setup(true, false);

        const result = await sut.handle(new DeleteFriendCommand(TAG));

        expect(result.success).toBe(false);
        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });
});
