import { describe, expect, test, vi } from 'vitest';
import { FriendService } from '#electron/Application/Services/Friend/FriendService';
import { AddFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { FriendRequestPayload, StoreChangedPayload } from '#electron/Domain/Protocol/Payload';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

function setup() {
    const eventRepository = { appendEvent: vi.fn(async () => undefined) };
    const friend = { id: TAG, username: TAG, profileKey: 'bob-key', avatarKey: null, connectionIds: [] };
    const friendRepository = { getById: vi.fn(async () => friend), update: vi.fn(async () => undefined) };
    const userRepository = { get: async () => ({ userTag: 'alice' }) };
    const accountStoreService = { applyOperations: vi.fn(async () => Result.success({})) };
    const profileService = { readProfile: vi.fn(async () => Result.success({ name: 'Bob' })) };
    const send = vi.fn();

    const sut = new FriendService(
        eventRepository as never,
        friendRepository as never,
        userRepository as never,
        accountStoreService as never,
        profileService as never,
        { isDestroyed: () => false, webContents: { send } } as never,
    );

    return { sut, eventRepository, friendRepository, accountStoreService, send };
}

describe('queueing friend payloads', () => {
    test('puts the payload for the tag in the outbox', async () => {
        const { sut, eventRepository } = setup();

        await sut.queuePayload(TAG, new FriendRequestPayload('alice-key'));

        expect(eventRepository.appendEvent).toHaveBeenCalledWith(
            expect.objectContaining({ recipientTag: TAG, payload: new FriendRequestPayload('alice-key') }),
        );
        expect(eventRepository.appendEvent.mock.calls[0][0]).toBeInstanceOf(FriendPayloadEvent);
    });

    test('addresses the store changed payload to the account itself', async () => {
        const { sut, eventRepository } = setup();

        await sut.queueStoreChanged();

        expect(eventRepository.appendEvent).toHaveBeenCalledWith(expect.objectContaining({ recipientTag: 'alice', payload: new StoreChangedPayload() }));
    });
});

describe('adding a friend', () => {
    test('stores the friend with their profile key, name and devices, and shows them', async () => {
        const { sut, accountStoreService, friendRepository, send } = setup();

        const result = await sut.addFriend(TAG, 'bob-key', ['bob-laptop']);

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddFriendOperation)]);
        expect(friendRepository.update).toHaveBeenCalledWith(
            expect.objectContaining({ username: 'Bob', connectionIds: [expect.objectContaining({ connectionId: 'bob-laptop' })] }),
        );
        expect(send).toHaveBeenCalledWith('changeEvent', expect.objectContaining({ data: expect.objectContaining({ tag: TAG, username: 'Bob' }) }));
    });
});
