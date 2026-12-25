import { describe, expect, test, vi } from 'vitest';
import { BlockUserCommandHandler } from '#electron/Application/Features/Friends/Commands/BlockUserCommandHandler';
import { BlockUserCommand } from '#shared/Friends/BlockUser';
import { BlockOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(document: { friends?: object; blocked?: object; incomingRequests?: object }, delivered = true) {
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ friends: {}, blocked: {}, incomingRequests: {}, ...document })),
        applyOperations: vi.fn(async () => Result.success({})),
    };
    const friendService = {
        notifyOwnDevices: vi.fn(async () => Result.success()),
        sendToUser: vi.fn(async () => (delivered ? Result.success(['bob-laptop']) : Result.fail(new ErrorMessage('Unreachable', 'unreachable')))),
    };
    const friendListService = { announceRemoved: vi.fn() };
    const sut = new BlockUserCommandHandler(accountStoreService as never, friendService as never, friendListService as never);

    return { sut, accountStoreService, friendService, friendListService };
}

describe('blocking a user', () => {
    test('removes a friend on their side too, then blocks them', async () => {
        const { sut, accountStoreService, friendService } = setup({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } });

        const result = await sut.handle(new BlockUserCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.sendToUser).toHaveBeenCalledWith(TAG, expect.any(FriendRemovePayload));
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new BlockOperation(TAG, expect.any(Number))]);
    });

    test('blocks a requester without telling them', async () => {
        const { sut, accountStoreService, friendService } = setup({ incomingRequests: { [TAG]: { receivedAt: 1, profileKey: 'bob-key' } } });

        const result = await sut.handle(new BlockUserCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.sendToUser).not.toHaveBeenCalled();
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new BlockOperation(TAG, expect.any(Number))]);
    });

    test('does nothing when they are already blocked', async () => {
        const { sut, accountStoreService, friendService } = setup({ blocked: { [TAG]: { blockedAt: 1 } } });

        await sut.handle(new BlockUserCommand(TAG));

        expect(friendService.sendToUser).not.toHaveBeenCalled();
        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });

    test('keeps the friend when the friend could not be told', async () => {
        const { sut, accountStoreService } = setup({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } }, false);

        const result = await sut.handle(new BlockUserCommand(TAG));

        expect(result.success).toBe(false);
        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });
});
