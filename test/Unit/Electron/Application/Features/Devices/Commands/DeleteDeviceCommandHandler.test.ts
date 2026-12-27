import { describe, expect, test, vi } from 'vitest';
import { DeleteDeviceCommandHandler } from '#electron/Application/Features/Devices/Commands/DeleteDeviceCommandHandler';
import { DeleteDeviceCommand } from '#shared/Devices/DeleteDevice';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

function setup(deleted: boolean) {
    const deviceProvider = { deleteDevice: vi.fn(async () => (deleted ? Result.success() : Result.fail(new ErrorMessage(null, 'no')))) };
    const accountStoreService = { syncStore: vi.fn(async () => Result.success({ friends: { bob: { addedAt: 1, profileKey: 'bob-key' } } })) };
    const eventRepository = { appendEvent: vi.fn(async (_event: { recipientTag: string; payload: unknown }) => undefined) };
    const userRepository = { get: async () => ({ userTag: 'alice' }) };
    const friendPayloadPump = { notify: vi.fn() };

    const sut = new DeleteDeviceCommandHandler(
        deviceProvider as never,
        accountStoreService as never,
        eventRepository as never,
        userRepository as never,
        friendPayloadPump as never,
    );

    return { sut, eventRepository, friendPayloadPump };
}

describe('removing a device', () => {
    test('tells every friend and the other devices of the account', async () => {
        const { sut, eventRepository, friendPayloadPump } = setup(true);

        const result = await sut.handle(new DeleteDeviceCommand('device-2'));

        expect(result.success).toBe(true);
        expect(eventRepository.appendEvent.mock.calls.map(([event]) => event.recipientTag)).toEqual(['bob', 'alice']);
        expect(eventRepository.appendEvent.mock.calls[0][0].payload).toBeInstanceOf(DevicesChangedPayload);
        expect(friendPayloadPump.notify).toHaveBeenCalledOnce();
    });

    test('tells nobody when the removal fails', async () => {
        const { sut, eventRepository } = setup(false);

        const result = await sut.handle(new DeleteDeviceCommand('device-2'));

        expect(result.success).toBe(false);
        expect(eventRepository.appendEvent).not.toHaveBeenCalled();
    });
});
