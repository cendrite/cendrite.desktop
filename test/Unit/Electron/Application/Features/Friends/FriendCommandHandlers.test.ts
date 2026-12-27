import { describe, expect, test, vi } from 'vitest';
import { SendFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/SendFriendRequestCommandHandler';
import { AcceptFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/AcceptFriendRequestCommandHandler';
import { DeclineFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/DeclineFriendRequestCommandHandler';
import { CancelFriendRequestCommandHandler } from '#electron/Application/Features/Friends/Commands/CancelFriendRequestCommandHandler';
import { DeleteFriendCommandHandler } from '#electron/Application/Features/Friends/Commands/DeleteFriendCommandHandler';
import { BlockUserCommandHandler } from '#electron/Application/Features/Friends/Commands/BlockUserCommandHandler';
import { UnblockUserCommandHandler } from '#electron/Application/Features/Friends/Commands/UnblockUserCommandHandler';
import { SendFriendRequestCommand } from '#shared/Friends/SendFriendRequest';
import { AcceptFriendRequestCommand } from '#shared/Friends/AcceptFriendRequest';
import { DeclineFriendRequestCommand } from '#shared/Friends/DeclineFriendRequest';
import { CancelFriendRequestCommand } from '#shared/Friends/CancelFriendRequest';
import { DeleteFriendCommand } from '#shared/Friends/DeleteFriend';
import { BlockUserCommand } from '#shared/Friends/BlockUser';
import { UnblockUserCommand } from '#shared/Friends/UnblockUser';
import {
    AddOutgoingRequestOperation,
    BlockOperation,
    CancelOutgoingRequestOperation,
    RemoveIncomingRequestOperation,
    RemoveFriendOperation,
    UnblockOperation,
} from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendAcceptPayload, FriendCancelPayload, FriendDeclinePayload, FriendRemovePayload, FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

const TAG = '482177301593';

type Document = { friends?: object; blocked?: object; outgoingRequests?: object; incomingRequests?: object };

function setup(document: Document = {}, written = true) {
    const order: string[] = [];
    const accountStoreService = {
        syncStore: vi.fn(async () =>
            Result.success({ profileKey: 'alice-key', friends: {}, blocked: {}, outgoingRequests: {}, incomingRequests: {}, ...document }),
        ),
        applyOperations: vi.fn(async () => {
            order.push('store');
            return written ? Result.success({}) : Result.fail(new ErrorMessage(null, 'store down'));
        }),
    };
    const queued: { recipientTag: string; payload: unknown }[] = [];
    const eventRepository = {
        appendEvent: vi.fn(async (event: { recipientTag: string; payload: unknown }) => {
            order.push(event.recipientTag === 'alice' ? 'own' : 'queue');
            queued.push(event);
        }),
    };
    const userRepository = { get: async () => ({ userTag: 'alice' }) };
    const friendService = {
        addFriend: vi.fn(async () => {
            order.push('store');
            return Result.success({ id: TAG });
        }),
        announceRemoved: vi.fn(),
    };
    const friendPayloadPump = { notify: vi.fn() };

    const deps = [eventRepository, userRepository, friendPayloadPump] as never[];

    return { accountStoreService, friendService, friendPayloadPump, order, queued, deps };
}

describe('friend commands write the store, then queue their payloads', () => {
    test('sending a request records it, then queues the profile key and tells the other devices', async () => {
        const { accountStoreService, friendPayloadPump, order, queued, deps } = setup();
        const sut = new SendFriendRequestCommandHandler(accountStoreService as never, ...deps);

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddOutgoingRequestOperation)]);
        expect(queued).toContainEqual(expect.objectContaining({ recipientTag: TAG, payload: new FriendRequestPayload('alice-key') }));
        expect(order).toEqual(['store', 'queue', 'own']);
        expect(friendPayloadPump.notify).toHaveBeenCalledOnce();
    });

    test('sending a request twice queues nothing', async () => {
        const { accountStoreService, queued, deps } = setup({ outgoingRequests: { [TAG]: { sentAt: 1 } } });
        const sut = new SendFriendRequestCommandHandler(accountStoreService as never, ...deps);

        await sut.handle(new SendFriendRequestCommand(TAG));

        expect(queued.filter((event) => event.recipientTag === TAG)).toEqual([]);
    });

    test('nothing is queued when the store write fails', async () => {
        const { accountStoreService, queued, deps } = setup({}, false);
        const sut = new SendFriendRequestCommandHandler(accountStoreService as never, ...deps);

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(false);
        expect(queued.filter((event) => event.recipientTag === TAG)).toEqual([]);
        expect(queued).toEqual([]);
    });

    test('accepting adds the friend with their devices, then queues the accept', async () => {
        const { accountStoreService, friendService, order, queued, deps } = setup({
            incomingRequests: { [TAG]: { receivedAt: 1, profileKey: 'bob-key' } },
        });
        const chain = { devices: [{ connectionId: 'bob-laptop', removed: false }, { connectionId: 'bob-old', removed: true }] };
        const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
        const sut = new AcceptFriendRequestCommandHandler(
            accountStoreService as never,
            deviceProvider as never,
            friendService as never,
            ...deps,
        );

        const result = await sut.handle(new AcceptFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.addFriend).toHaveBeenCalledWith(TAG, 'bob-key', ['bob-laptop']);
        expect(queued).toContainEqual(expect.objectContaining({ recipientTag: TAG, payload: new FriendAcceptPayload('alice-key') }));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('declining removes the request, then tells the requester and the other devices', async () => {
        const { accountStoreService, order, queued, deps } = setup({ incomingRequests: { [TAG]: { receivedAt: 1, profileKey: 'bob-key' } } });
        const sut = new DeclineFriendRequestCommandHandler(accountStoreService as never, ...deps);

        await sut.handle(new DeclineFriendRequestCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new RemoveIncomingRequestOperation(TAG)]);
        expect(queued).toContainEqual(expect.objectContaining({ recipientTag: TAG, payload: expect.any(FriendDeclinePayload) }));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('declining a request that is gone does nothing', async () => {
        const { accountStoreService, queued, deps } = setup();
        const sut = new DeclineFriendRequestCommandHandler(accountStoreService as never, ...deps);

        await sut.handle(new DeclineFriendRequestCommand(TAG));

        expect(accountStoreService.applyOperations).not.toHaveBeenCalled();
        expect(queued).toEqual([]);
    });

    test('cancelling removes the request, then queues the cancel', async () => {
        const { accountStoreService, order, queued, deps } = setup({ outgoingRequests: { [TAG]: { sentAt: 1 } } });
        const sut = new CancelFriendRequestCommandHandler(accountStoreService as never, ...deps);

        await sut.handle(new CancelFriendRequestCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new CancelOutgoingRequestOperation(TAG)]);
        expect(queued).toContainEqual(expect.objectContaining({ recipientTag: TAG, payload: expect.any(FriendCancelPayload) }));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('removing a friend takes them off this device, then queues the removal', async () => {
        const { accountStoreService, friendService, order, queued, deps } = setup({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } });
        const sut = new DeleteFriendCommandHandler(accountStoreService as never, friendService as never, ...deps);

        await sut.handle(new DeleteFriendCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new RemoveFriendOperation(TAG)]);
        expect(friendService.announceRemoved).toHaveBeenCalledWith(TAG);
        expect(queued).toContainEqual(expect.objectContaining({ recipientTag: TAG, payload: expect.any(FriendRemovePayload) }));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('blocking a friend removes them on both sides', async () => {
        const { accountStoreService, friendService, queued, deps } = setup({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } });
        const sut = new BlockUserCommandHandler(accountStoreService as never, friendService as never, ...deps);

        await sut.handle(new BlockUserCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new BlockOperation(TAG, expect.any(Number))]);
        expect(friendService.announceRemoved).toHaveBeenCalledWith(TAG);
        expect(queued).toContainEqual(expect.objectContaining({ recipientTag: TAG, payload: expect.any(FriendRemovePayload) }));
    });

    test('blocking someone who is not a friend tells only the other devices', async () => {
        const { accountStoreService, friendService, queued, deps } = setup({ incomingRequests: { [TAG]: { receivedAt: 1, profileKey: 'bob-key' } } });
        const sut = new BlockUserCommandHandler(accountStoreService as never, friendService as never, ...deps);

        await sut.handle(new BlockUserCommand(TAG));

        expect(queued.filter((event) => event.recipientTag === TAG)).toEqual([]);
        expect(queued.filter((event) => event.recipientTag === 'alice')).toHaveLength(1);
    });

    test('unblocking removes them from the blocked list and tells the other devices', async () => {
        const { accountStoreService, queued, deps } = setup({ blocked: { [TAG]: { blockedAt: 1 } } });
        const sut = new UnblockUserCommandHandler(accountStoreService as never, ...deps);

        await sut.handle(new UnblockUserCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new UnblockOperation(TAG)]);
        expect(queued.filter((event) => event.recipientTag === 'alice')).toHaveLength(1);
    });
});
