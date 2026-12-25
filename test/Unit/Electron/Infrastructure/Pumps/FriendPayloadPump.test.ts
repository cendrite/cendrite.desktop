import { describe, expect, test, vi } from 'vitest';
import { FriendPayloadPump } from '#electron/Infrastructure/Pumps/FriendPayloadPump';
import { UNREACHABLE_CODE } from '#electron/Application/Features/Friends/Commands/SendFriendPayloadCommandHandler';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { FriendCancelPayload, FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { resolveDeserializer } from '#electron/Domain/Events/IDomainEvent';
import { parseEventContent, serializeEvent } from '#electron/Infrastructure/Persistence/Repositories/EventRepository';
import { ErrorMessage } from '#shared/Result/ErrorMessage';
import { Result } from '#shared/Result/Result';

function setup(sent: Result<void>) {
    const eventRepository = { deleteEvent: vi.fn(async () => undefined), markAsFailed: vi.fn(async () => undefined) };
    const mediator = { send: vi.fn(async () => sent) };
    const sut = new FriendPayloadPump(eventRepository as never, mediator as never, {} as never);
    const event = new FriendPayloadEvent('event-1', 'bob', new FriendCancelPayload(), new Date());

    return { sut, eventRepository, event };
}

describe('sending queued friend payloads', () => {
    test('a sent payload leaves the outbox', async () => {
        const { sut, eventRepository, event } = setup(Result.success());

        expect(await sut.processEvent(event)).toBe(true);
        expect(eventRepository.deleteEvent).toHaveBeenCalledWith('event-1');
    });

    test('an unreachable user is marked failed', async () => {
        const { sut, eventRepository, event } = setup(Result.fail(new ErrorMessage(UNREACHABLE_CODE, 'gone')));

        expect(await sut.processEvent(event)).toBe(true);
        expect(eventRepository.markAsFailed).toHaveBeenCalledWith('event-1', 'gone');
    });

    test('any other failure keeps the payload for a retry', async () => {
        const { sut, eventRepository, event } = setup(Result.fail(new ErrorMessage('SendFailed', 'relay down')));

        expect(await sut.processEvent(event)).toBe(false);
        expect(eventRepository.deleteEvent).not.toHaveBeenCalled();
        expect(eventRepository.markAsFailed).not.toHaveBeenCalled();
    });
});

describe('storing a friend payload in the outbox', () => {
    test('comes back with the same recipient and a typed payload', () => {
        const key = Buffer.alloc(32, 3).toString('base64');
        const event = new FriendPayloadEvent('event-2', 'bob', new FriendRequestPayload(key), new Date(5));

        const restored = resolveDeserializer(FriendPayloadEvent.type)!(parseEventContent(serializeEvent(event)), event.occurredOn) as FriendPayloadEvent;

        expect(restored.recipientTag).toBe('bob');
        expect(restored.payload).toBeInstanceOf(FriendRequestPayload);
        expect(restored.payload).toEqual(new FriendRequestPayload(key));
    });
});
