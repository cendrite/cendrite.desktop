import { describe, expect, test, vi } from 'vitest';
import { UpdateAvatarCommandHandler } from '#electron/Application/Features/User/Commands/UpdateAvatarCommandHandler';
import { UpdateAvatarCommand } from '#shared/User/UpdateAvatar';
import { ProfileChangedPayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

function setup(saveResult: Result<string> = Result.success('avatar-key')) {
    const profileService = { saveAvatar: vi.fn(async (_avatar: Buffer) => saveResult) };
    const friendRepository = { getAll: vi.fn(async () => [{ id: 'bob' }, { id: 'carol' }]) };
    const userRepository = { get: vi.fn(async () => ({ userTag: 'alice' })) };
    const eventRepository = { appendEvent: vi.fn(async (_event: { recipientTag: string; payload: unknown }) => undefined) };
    const friendPayloadPump = { notify: vi.fn() };

    const sut = new UpdateAvatarCommandHandler(
        profileService as never,
        friendRepository as never,
        userRepository as never,
        eventRepository as never,
        friendPayloadPump as never,
        { getMembers: vi.fn(async () => [{ userTag: 'carol' }, { userTag: 'dave' }]) } as never,
    );

    return { sut, profileService, eventRepository, friendPayloadPump };
}

const picture = () => new UpdateAvatarCommand(new Uint8Array([1, 2, 3]), 'image/webp', 'profilePicture.png');

describe('updating the avatar', () => {
    test('tells every friend, every group member and the account\'s other devices once each', async () => {
        const { sut, profileService, eventRepository, friendPayloadPump } = setup();

        const result = await sut.handle(picture());

        expect(result.success && result.data).toBe('avatar-key');
        expect(profileService.saveAvatar).toHaveBeenCalledWith(Buffer.from([1, 2, 3]));
        expect(eventRepository.appendEvent.mock.calls.map(([event]) => event.recipientTag)).toEqual(['bob', 'carol', 'dave', 'alice']);
        expect(eventRepository.appendEvent.mock.calls[0][0].payload).toBeInstanceOf(ProfileChangedPayload);
        expect(friendPayloadPump.notify).toHaveBeenCalledOnce();
    });

    test('tells nobody when the profile could not be saved', async () => {
        const { sut, eventRepository } = setup(Result.fail(new ErrorMessage(null, 'nope')));

        const result = await sut.handle(picture());

        expect(result.success).toBe(false);
        expect(eventRepository.appendEvent).not.toHaveBeenCalled();
    });
});
