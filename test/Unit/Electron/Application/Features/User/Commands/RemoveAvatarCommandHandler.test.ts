import { describe, expect, test, vi } from 'vitest';
import { RemoveAvatarCommandHandler } from '#electron/Application/Features/User/Commands/RemoveAvatarCommandHandler';
import { RemoveAvatarCommand } from '#shared/User/RemoveAvatar';
import { ProfileChangedPayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

function setup(removeResult: Result = Result.success()) {
    const profileService = { removeAvatar: vi.fn(async () => removeResult) };
    const friendRepository = { getAll: vi.fn(async () => [{ id: 'bob' }, { id: 'carol' }]) };
    const userRepository = { get: vi.fn(async () => ({ userTag: 'alice' })) };
    const eventRepository = { appendEvent: vi.fn(async (_event: { recipientTag: string; payload: unknown }) => undefined) };
    const friendPayloadPump = { notify: vi.fn() };

    const sut = new RemoveAvatarCommandHandler(
        profileService as never,
        friendRepository as never,
        userRepository as never,
        eventRepository as never,
        friendPayloadPump as never,
        { getMembers: vi.fn(async () => [{ userTag: 'carol' }, { userTag: 'dave' }]) } as never,
    );

    return { sut, eventRepository, friendPayloadPump };
}

describe('removing the avatar', () => {
    test('tells every friend, every group member and the account\'s other devices once each', async () => {
        const { sut, eventRepository, friendPayloadPump } = setup();

        const result = await sut.handle(new RemoveAvatarCommand());

        expect(result.success).toBe(true);
        expect(eventRepository.appendEvent.mock.calls.map(([event]) => event.recipientTag)).toEqual(['bob', 'carol', 'dave', 'alice']);
        expect(eventRepository.appendEvent.mock.calls[0][0].payload).toBeInstanceOf(ProfileChangedPayload);
        expect(friendPayloadPump.notify).toHaveBeenCalledOnce();
    });

    test('tells nobody when the profile could not be saved', async () => {
        const { sut, eventRepository } = setup(Result.fail(new ErrorMessage(null, 'nope')));

        const result = await sut.handle(new RemoveAvatarCommand());

        expect(result.success).toBe(false);
        expect(eventRepository.appendEvent).not.toHaveBeenCalled();
    });
});
