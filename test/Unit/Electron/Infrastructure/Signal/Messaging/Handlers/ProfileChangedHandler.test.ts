import { describe, expect, test, vi } from 'vitest';
import { ProfileChangedHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/ProfileChangedHandler';
import { PayloadOutcome } from '#electron/Infrastructure/Signal/Messaging/Handlers/IPayloadHandler';
import { ProfileChangedPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

function setup(sender: { userTag: string; removed: boolean } | null) {
    const sessionManager = { getIdentityKey: vi.fn(async () => 'identity') };
    const deviceVerifier = { verify: vi.fn(async () => sender) };
    const userRepository = { get: vi.fn(async () => ({ userTag: 'alice' })) };
    const friend = { id: 'bob', profileKey: 'bob-key', connectionIds: [{ connectionId: 'bob-laptop' }] };
    const friendRepository = { getById: vi.fn(async (tag: string) => (tag === 'bob' ? friend : null)) };
    const friendService = { syncFriend: vi.fn(async () => Result.success()) };
    const profileService = { refreshProfile: vi.fn(async () => Result.success({ avatarKey: 'alice-avatar-key' })) };
    const dispatch = vi.fn();

    const sut = new ProfileChangedHandler(
        sessionManager as never,
        deviceVerifier as never,
        userRepository as never,
        friendRepository as never,
        friendService as never,
        profileService as never,
        { dispatch } as never,
    );

    return { sut, friendService, profileService, dispatch };
}

describe('receiving a profile change', () => {
    test('from a friend, reads their profile again', async () => {
        const { sut, friendService, profileService } = setup({ userTag: 'bob', removed: false });

        const outcome = await sut.handlePayload('bob-laptop', new ProfileChangedPayload());

        expect(outcome).toBe(PayloadOutcome.Handled);
        expect(friendService.syncFriend).toHaveBeenCalledWith('bob', 'bob-key', ['bob-laptop']);
        expect(profileService.refreshProfile).not.toHaveBeenCalled();
    });

    test('from the account\'s other device, refreshes the own profile and shows the new avatar', async () => {
        const { sut, friendService, profileService, dispatch } = setup({ userTag: 'alice', removed: false });

        await sut.handlePayload('alice-phone', new ProfileChangedPayload());

        expect(profileService.refreshProfile).toHaveBeenCalledOnce();
        expect(dispatch).toHaveBeenCalledWith('eventMessage', { kind: 'ownAvatarChanged', avatarKey: 'alice-avatar-key' });
        expect(friendService.syncFriend).not.toHaveBeenCalled();
    });

    test('from someone who is not a friend, does nothing', async () => {
        const { sut, friendService, profileService } = setup({ userTag: 'mallory', removed: false });

        await sut.handlePayload('mallory-laptop', new ProfileChangedPayload());

        expect(friendService.syncFriend).not.toHaveBeenCalled();
        expect(profileService.refreshProfile).not.toHaveBeenCalled();
    });

    test('from a device that does not verify, does nothing', async () => {
        const { sut, friendService, profileService } = setup(null);

        await sut.handlePayload('unknown', new ProfileChangedPayload());

        expect(friendService.syncFriend).not.toHaveBeenCalled();
        expect(profileService.refreshProfile).not.toHaveBeenCalled();
    });
});
