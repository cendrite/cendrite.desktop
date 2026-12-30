import { describe, expect, test } from 'vitest';
import { AccountStoreDocument } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { MuteChatOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';

describe('muting a chat in the store', () => {
    test('adds the chat when muted and removes it when unmuted', () => {
        const store = new AccountStoreDocument('own-key');

        new MuteChatOperation('chat-1', true).apply(store);
        new MuteChatOperation('chat-2', true).apply(store);
        new MuteChatOperation('chat-1', false).apply(store);

        expect(store.chats).toEqual({ 'chat-2': { muted: true, archived: false } });
    });
});
