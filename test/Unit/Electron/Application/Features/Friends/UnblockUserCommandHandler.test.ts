import { describe, expect, test, vi } from 'vitest';
import { UnblockUserCommandHandler } from '#electron/Application/Features/Friends/Commands/UnblockUserCommandHandler';
import { GetBlockedUsersQueryHandler } from '#electron/Application/Features/Friends/Queries/GetBlockedUsersQueryHandler';
import { UnblockUserCommand } from '#shared/Friends/UnblockUser';
import { GetBlockedUsersQuery } from '#shared/Friends/GetBlockedUsers';
import { UnblockOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup(blocked: boolean) {
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ blocked: blocked ? { [TAG]: { blockedAt: 7 } } : {} })),
        applyOperations: vi.fn(async () => Result.success({})),
    };

    return { accountStoreService };
}

describe('unblocking a user', () => {
    test('removes them from the blocked list', async () => {
        const { accountStoreService } = setup(true);
        const sut = new UnblockUserCommandHandler(accountStoreService as never, { appendEvent: vi.fn(async () => undefined) } as never, { get: async () => ({ userTag: 'alice' }) } as never, { notify: vi.fn() } as never);

        const result = await sut.handle(new UnblockUserCommand(TAG));

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new UnblockOperation(TAG)]);
    });

    test('does nothing when they are not blocked', async () => {
        const { accountStoreService } = setup(false);
        const sut = new UnblockUserCommandHandler(accountStoreService as never, { appendEvent: vi.fn(async () => undefined) } as never, { get: async () => ({ userTag: 'alice' }) } as never, { notify: vi.fn() } as never);

        await sut.handle(new UnblockUserCommand(TAG));

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
    });
});

describe('listing blocked users', () => {
    test('returns the blocked tags from the store', async () => {
        const { accountStoreService } = setup(true);
        const sut = new GetBlockedUsersQueryHandler(accountStoreService as never);

        const result = await sut.handle(new GetBlockedUsersQuery());

        expect(result.success && result.data).toEqual([{ userTag: TAG, blockedAt: 7 }]);
    });
});
