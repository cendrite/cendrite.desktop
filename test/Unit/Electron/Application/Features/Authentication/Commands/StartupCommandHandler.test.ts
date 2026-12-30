import { describe, expect, test, vi } from 'vitest';
import { StartupCommandHandler } from '#electron/Application/Features/Authentication/Commands/StartupCommandHandler';
import { StartupCommand } from '#shared/Authentication/Startup';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const store = { friends: { bob: {} } };

function setup(syncFriends: () => Promise<Result>) {
    const pump = { start: vi.fn() };
    const accountStoreService = { syncStore: vi.fn(async () => Result.success(store)) };
    const friendService = { syncFriends: vi.fn(syncFriends) };

    const sut = new StartupCommandHandler(
        { get: async () => ({ id: 'device-1', connectionId: 'conn-1' }) } as never,
        { get: async () => ({ id: 'user-1', username: 'Alice', userTag: 'alice', connectionIds: [], avatarKey: null }) } as never,
        { init: vi.fn(async () => undefined) } as never,
        { connect: vi.fn(async () => undefined) } as never,
        pump as never,
        pump as never,
        pump as never,
        pump as never,
        pump as never,
        pump as never,
        {} as never,
        { refreshProfile: vi.fn(async () => Result.success({ username: 'Alice', avatarKey: null })) } as never,
        accountStoreService as never,
        friendService as never,
    );

    return { sut, friendService };
}

describe('startup', () => {
    test('returns the user without waiting for the friends to sync', async () => {
        let finish = () => {};
        const { sut, friendService } = setup(() => new Promise<Result>((resolve) => { finish = () => resolve(Result.success()); }));

        const result = await sut.handle(new StartupCommand());

        expect(result.success && result.data.user?.username).toBe('Alice');
        await vi.waitFor(() => expect(friendService.syncFriends).toHaveBeenCalledWith(store));
        finish();
    });

    test('a failed friend sync does not fail startup', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { sut } = setup(async () => Result.fail(new ErrorMessage(null, 'nope')));

        const result = await sut.handle(new StartupCommand());
        await vi.waitFor(() => expect(error).toHaveBeenCalled());

        expect(result.success && result.data.user?.username).toBe('Alice');
        error.mockRestore();
    });
});
