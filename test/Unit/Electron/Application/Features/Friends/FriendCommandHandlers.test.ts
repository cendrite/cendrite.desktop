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
    IgnoreRequestOperation,
    RemoveFriendOperation,
    UnblockOperation,
} from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendAcceptPayload, FriendCancelPayload, FriendRemovePayload, FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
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
    const friendService = {
        queuePayload: vi.fn(async () => {
            order.push('queue');
        }),
        queueStoreChanged: vi.fn(async () => {
            order.push('own');
        }),
        addFriend: vi.fn(async () => {
            order.push('store');
            return Result.success({ id: TAG });
        }),
        announceRemoved: vi.fn(),
    };
    const friendPayloadPump = { notify: vi.fn() };

    return { accountStoreService, friendService, friendPayloadPump, order };
}

describe('friend commands write the store, then queue their payloads', () => {
    test('sending a request records it, then queues the profile key and tells the other devices', async () => {
        const { accountStoreService, friendService, friendPayloadPump, order } = setup();
        const sut = new SendFriendRequestCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([expect.any(AddOutgoingRequestOperation)]);
        expect(friendService.queuePayload).toHaveBeenCalledWith(TAG, new FriendRequestPayload('alice-key'));
        expect(order).toEqual(['store', 'queue', 'own']);
        expect(friendPayloadPump.notify).toHaveBeenCalledOnce();
    });

    test('sending a request twice queues nothing', async () => {
        const { accountStoreService, friendService, friendPayloadPump } = setup({ outgoingRequests: { [TAG]: { sentAt: 1 } } });
        const sut = new SendFriendRequestCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new SendFriendRequestCommand(TAG));

        expect(friendService.queuePayload).not.toHaveBeenCalled();
    });

    test('nothing is queued when the store write fails', async () => {
        const { accountStoreService, friendService, friendPayloadPump } = setup({}, false);
        const sut = new SendFriendRequestCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        const result = await sut.handle(new SendFriendRequestCommand(TAG));

        expect(result.success).toBe(false);
        expect(friendService.queuePayload).not.toHaveBeenCalled();
        expect(friendService.queueStoreChanged).not.toHaveBeenCalled();
    });

    test('accepting adds the friend with their devices, then queues the accept', async () => {
        const { accountStoreService, friendService, friendPayloadPump, order } = setup({
            incomingRequests: { [TAG]: { receivedAt: 1, profileKey: 'bob-key' } },
        });
        const chain = { devices: [{ connectionId: 'bob-laptop', removed: false }, { connectionId: 'bob-old', removed: true }] };
        const deviceProvider = { lookupUser: vi.fn(async () => Result.success(chain)) };
        const sut = new AcceptFriendRequestCommandHandler(
            accountStoreService as never,
            deviceProvider as never,
            friendService as never,
            friendPayloadPump as never,
        );

        const result = await sut.handle(new AcceptFriendRequestCommand(TAG));

        expect(result.success).toBe(true);
        expect(friendService.addFriend).toHaveBeenCalledWith(TAG, 'bob-key', ['bob-laptop']);
        expect(friendService.queuePayload).toHaveBeenCalledWith(TAG, new FriendAcceptPayload('alice-key'));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('declining is silent, only the other devices are told', async () => {
        const { accountStoreService, friendService, friendPayloadPump } = setup();
        const sut = new DeclineFriendRequestCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new DeclineFriendRequestCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new IgnoreRequestOperation(TAG, expect.any(Number))]);
        expect(friendService.queuePayload).not.toHaveBeenCalled();
        expect(friendService.queueStoreChanged).toHaveBeenCalledOnce();
    });

    test('cancelling removes the request, then queues the cancel', async () => {
        const { accountStoreService, friendService, friendPayloadPump, order } = setup({ outgoingRequests: { [TAG]: { sentAt: 1 } } });
        const sut = new CancelFriendRequestCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new CancelFriendRequestCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new CancelOutgoingRequestOperation(TAG)]);
        expect(friendService.queuePayload).toHaveBeenCalledWith(TAG, expect.any(FriendCancelPayload));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('removing a friend takes them off this device, then queues the removal', async () => {
        const { accountStoreService, friendService, friendPayloadPump, order } = setup({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } });
        const sut = new DeleteFriendCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new DeleteFriendCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new RemoveFriendOperation(TAG)]);
        expect(friendService.announceRemoved).toHaveBeenCalledWith(TAG);
        expect(friendService.queuePayload).toHaveBeenCalledWith(TAG, expect.any(FriendRemovePayload));
        expect(order).toEqual(['store', 'queue', 'own']);
    });

    test('blocking a friend removes them on both sides', async () => {
        const { accountStoreService, friendService, friendPayloadPump } = setup({ friends: { [TAG]: { addedAt: 1, profileKey: 'bob-key' } } });
        const sut = new BlockUserCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new BlockUserCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new BlockOperation(TAG, expect.any(Number))]);
        expect(friendService.announceRemoved).toHaveBeenCalledWith(TAG);
        expect(friendService.queuePayload).toHaveBeenCalledWith(TAG, expect.any(FriendRemovePayload));
    });

    test('blocking someone who is not a friend tells only the other devices', async () => {
        const { accountStoreService, friendService, friendPayloadPump } = setup({ incomingRequests: { [TAG]: { receivedAt: 1, profileKey: 'bob-key' } } });
        const sut = new BlockUserCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new BlockUserCommand(TAG));

        expect(friendService.queuePayload).not.toHaveBeenCalled();
        expect(friendService.queueStoreChanged).toHaveBeenCalledOnce();
    });

    test('unblocking removes them from the blocked list and tells the other devices', async () => {
        const { accountStoreService, friendService, friendPayloadPump } = setup({ blocked: { [TAG]: { blockedAt: 1 } } });
        const sut = new UnblockUserCommandHandler(accountStoreService as never, friendService as never, friendPayloadPump as never);

        await sut.handle(new UnblockUserCommand(TAG));

        expect(accountStoreService.applyOperations).toHaveBeenCalledWith([new UnblockOperation(TAG)]);
        expect(friendService.queueStoreChanged).toHaveBeenCalledOnce();
    });
});
