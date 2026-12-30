import { describe, expect, test, vi } from 'vitest';
import { DevicesChangedHandler } from '#electron/Infrastructure/Signal/Messaging/Handlers/DevicesChangedHandler';
import { DevicesChangedPayload } from '#electron/Domain/Protocol/Payload';
import { User } from '#electron/Domain/Aggregates/User';
import { Result } from '#shared/Result/Result';

function setup(senderTag: string, friend: boolean = true) {
    const sessionManager = { getIdentityKey: vi.fn(async () => 'identity') };
    const deviceVerifier = { verify: vi.fn(async () => ({ userTag: senderTag, removed: false })) };
    const chains: Record<string, { connectionId: string; removed: boolean }[]> = {
        bob: [{ connectionId: 'bob-laptop', removed: false }, { connectionId: 'bob-phone', removed: false }, { connectionId: 'bob-old', removed: true }],
        alice: [{ connectionId: 'alice-laptop', removed: false }, { connectionId: 'alice-phone', removed: false }, { connectionId: 'alice-old', removed: true }],
    };
    const deviceProvider = { lookupUser: vi.fn(async (tag: string) => Result.success({ devices: chains[tag] ?? [] })) };
    const deviceRepository = { get: async () => ({ connectionId: 'alice-laptop' }) };
    const user = new User('alice-id', 'Alice', 'alice', null, null);
    user.connectionIds = [];
    user.addConnectionId('alice-old');
    const userRepository = { get: vi.fn(async () => user), update: vi.fn(async () => undefined) };
    const bob = { id: 'bob', connectionIds: [{ connectionId: 'bob-laptop' }] };
    const friendRepository = { getById: vi.fn(async () => (friend ? bob : null)), update: vi.fn(async () => undefined) };
    const send = vi.fn();

    const sut = new DevicesChangedHandler(
        sessionManager as never,
        deviceVerifier as never,
        deviceProvider as never,
        deviceRepository as never,
        userRepository as never,
        friendRepository as never,
        { dispatch: send } as never,
    );

    return { sut, user, userRepository, friendRepository, send };
}

describe('a friend or the account changed its devices', () => {
    test('replaces a friend\'s devices with the ones in their chain', async () => {
        const { sut, friendRepository, send } = setup('bob');

        await sut.handlePayload('bob-phone', new DevicesChangedPayload());

        expect(friendRepository.update).toHaveBeenCalledWith(
            expect.objectContaining({ connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' }), expect.objectContaining({ connectionId: 'bob-phone' })] }),
        );
        expect(send).toHaveBeenCalledWith('eventMessage', { kind: 'friendDevicesChanged', tag: 'bob', connectionIds: ['bob-laptop', 'bob-phone'] });
    });

    test('replaces the account\'s other devices, leaving out this device and removed ones', async () => {
        const { sut, user, userRepository, send } = setup('alice');

        await sut.handlePayload('alice-phone', new DevicesChangedPayload());

        expect(user.connectionIds.map((c) => c.connectionId)).toEqual(['alice-phone']);
        expect(userRepository.update).toHaveBeenCalledWith(user);
        expect(send).toHaveBeenCalledWith('eventMessage', { kind: 'ownDevicesChanged', connectionIds: ['alice-phone'] });
    });

    test('ignores someone who is neither a friend nor the account', async () => {
        const { sut, friendRepository, userRepository, send } = setup('mallory', false);

        await sut.handlePayload('mallory-laptop', new DevicesChangedPayload());

        expect(friendRepository.update).not.toHaveBeenCalled();
        expect(userRepository.update).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });
});
