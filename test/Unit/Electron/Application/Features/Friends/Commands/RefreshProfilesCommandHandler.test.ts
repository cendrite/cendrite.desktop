import { describe, expect, test, vi } from 'vitest';
import { RefreshProfilesCommandHandler } from '#electron/Application/Features/Friends/Commands/RefreshProfilesCommandHandler';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { generateProfileKey } from '#electron/Infrastructure/Crypto/AccountStoreCodec';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { RefreshProfilesCommand } from '#shared/Friends/RefreshProfiles';
import { ProfileContract } from '#shared/Models/ProfileContract';
import { Result } from '#shared/Result/Result';

const DAY_MS = 24 * 60 * 60 * 1000;

function person(tag: string) {
    const key = generateProfileKey();
    return { tag, profileKey: key.toString('base64'), version: deriveProfileVersion(key) };
}

function setup(friends: ReturnType<typeof person>[], cached: ProfileCache[] = [], requesters: ReturnType<typeof person>[] = []) {
    const friendRepository = {
        getByIds: vi.fn(async (ids: string[]) => friends.filter((f) => ids.includes(f.tag)).map((f) => ({ id: f.tag, profileKey: f.profileKey }))),
    };
    const accountStoreService = {
        syncStore: vi.fn(async () => Result.success({ incomingRequests: Object.fromEntries(requesters.map((r) => [r.tag, { receivedAt: 1, profileKey: r.profileKey }])) })),
    };
    const profileCacheRepository = { getMany: vi.fn(async (versions: string[]) => cached.filter((c) => versions.includes(c.version))) };
    const everyone = [...friends, ...requesters];
    const profileService = {
        readProfile: vi.fn(async (profileKey: string) => {
            const found = everyone.find((p) => p.profileKey === profileKey)!;
            return Result.success(new ProfileCache(found.version, `${found.tag} name`, null, null, null, new Date()));
        }),
    };
    const dispatch = vi.fn();

    const sut = new RefreshProfilesCommandHandler(
        friendRepository as never,
        accountStoreService as never,
        profileCacheRepository as never,
        profileService as never,
        { dispatch } as never,
    );

    return { sut, accountStoreService, profileService, dispatch };
}

describe('refreshing shown profiles', () => {
    test('reads only the profiles that are missing or older than a day', async () => {
        const [fresh, stale, missing] = [person('fresh'), person('stale'), person('missing')];
        const { sut, profileService } = setup([fresh, stale, missing], [
            new ProfileCache(fresh.version, 'fresh name', null, null, null, new Date()),
            new ProfileCache(stale.version, 'stale name', null, null, null, new Date(Date.now() - DAY_MS - 1000)),
        ]);

        await sut.handle(new RefreshProfilesCommand(['fresh', 'stale', 'missing']));

        expect(profileService.readProfile.mock.calls.map(([key]) => key).sort()).toEqual([stale.profileKey, missing.profileKey].sort());
    });

    test('tells the renderer only about people whose name or avatar changed', async () => {
        const [same, renamed, missing] = [person('same'), person('renamed'), person('missing')];
        const old = new Date(Date.now() - 2 * DAY_MS);
        const { sut, dispatch } = setup([same, renamed, missing], [
            new ProfileCache(same.version, 'same name', null, null, 'etag', old),
            new ProfileCache(renamed.version, 'old name', null, null, null, old),
        ]);

        await sut.handle(new RefreshProfilesCommand(['same', 'renamed', 'missing']));

        expect(dispatch).toHaveBeenCalledOnce();
        expect(dispatch.mock.calls[0][1].profiles).toEqual(
            expect.arrayContaining([new ProfileContract('renamed', 'renamed name', null), new ProfileContract('missing', 'missing name', null)]),
        );
        expect(dispatch.mock.calls[0][1].profiles).toHaveLength(2);
    });

    test('tells the renderer nothing when every profile is unchanged', async () => {
        const bob = person('bob');
        const { sut, dispatch } = setup([bob], [new ProfileCache(bob.version, 'bob name', null, null, 'etag', new Date(0))]);

        await sut.handle(new RefreshProfilesCommand(['bob']));

        expect(dispatch).not.toHaveBeenCalled();
    });

    test('reads a profile once when views ask for it again while it is being read', async () => {
        const bob = person('bob');
        const { sut, profileService } = setup([bob]);

        await Promise.all([
            sut.handle(new RefreshProfilesCommand(['bob', 'bob'])),
            sut.handle(new RefreshProfilesCommand(['bob'])),
        ]);

        expect(profileService.readProfile).toHaveBeenCalledOnce();
    });

    test('reads at most four profiles at a time', async () => {
        const people = ['a', 'b', 'c', 'd', 'e', 'f'].map(person);
        const { sut, profileService } = setup(people);
        let running = 0;
        let most = 0;
        const read = profileService.readProfile.getMockImplementation()!;
        profileService.readProfile.mockImplementation(async (profileKey: string) => {
            running++;
            most = Math.max(most, running);
            await new Promise((resolve) => setTimeout(resolve, 5));
            running--;
            return read(profileKey);
        });

        await sut.handle(new RefreshProfilesCommand(people.map((p) => p.tag)));

        expect(profileService.readProfile).toHaveBeenCalledTimes(6);
        expect(most).toBe(4);
    });

    test('finds requesters in the account store and skips tags that no longer request', async () => {
        const carol = person('carol');
        const { sut, accountStoreService, profileService } = setup([], [], [carol]);

        await sut.handle(new RefreshProfilesCommand(['carol', 'gone']));

        expect(accountStoreService.syncStore).toHaveBeenCalledOnce();
        expect(profileService.readProfile).toHaveBeenCalledExactlyOnceWith(carol.profileKey);
    });

    test('reads friends from the friend table and only the other tags from the account store', async () => {
        const bob = person('bob');
        const carol = person('carol');
        const { sut, accountStoreService, profileService } = setup([bob], [], [carol]);

        await sut.handle(new RefreshProfilesCommand(['bob', 'carol']));

        expect(accountStoreService.syncStore).toHaveBeenCalledOnce();
        expect(profileService.readProfile).toHaveBeenCalledTimes(2);
        expect(profileService.readProfile).toHaveBeenCalledWith(bob.profileKey);
        expect(profileService.readProfile).toHaveBeenCalledWith(carol.profileKey);
    });

    test('does not read the account store when no requester is shown', async () => {
        const bob = person('bob');
        const { sut, accountStoreService } = setup([bob]);

        await sut.handle(new RefreshProfilesCommand(['bob']));

        expect(accountStoreService.syncStore).not.toHaveBeenCalled();
    });
});
