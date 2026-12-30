import { expect, test } from 'vitest';
import { GetChatsQueryHandler } from '#electron/Application/Features/Chat/Queries/GetChatsQueryhandler';
import { GetMessagesQueryHandler } from '#electron/Application/Features/Chat/Queries/GetMessagesQueryHandler';
import { Chat } from '#electron/Domain/Aggregates/Chat';
import { Message } from '#electron/Domain/Entities/Message';
import { GetChatsQuery } from '#shared/Chat/GetChats';
import { GetMessagesQuery } from '#shared/Chat/GetMessages';
import { DeliveryStatus } from '#shared/Enums/DeliveryStatus';

const chatStore = {
    getChats: async () => [new Chat('chat-1', [], [])],
    getMessages: async () => [new Message('msg-1', 'chat-1', 'bob-laptop', new Date(1), 'hi', [], DeliveryStatus.Received, 'token', 'Bob')],
};

test('loading chats returns the saved sender name and message token', async () => {
    const sut = new GetChatsQueryHandler(chatStore as never, {} as never, { getIds: async () => ['chat-1'] } as never, { getMany: async () => [] } as never, { getAll: async () => [] } as never);

    const result = await sut.handle(new GetChatsQuery(30, 20));

    expect(result.data![0].messages[0]).toMatchObject({ senderName: 'Bob', messageToken: 'token' });
});

test('loading older messages returns the saved sender name and message token', async () => {
    const sut = new GetMessagesQueryHandler(chatStore as never, {} as never);

    const result = await sut.handle(new GetMessagesQuery('chat-1', 0, 10));

    expect(result.data![0]).toMatchObject({ senderName: 'Bob', messageToken: 'token' });
});
