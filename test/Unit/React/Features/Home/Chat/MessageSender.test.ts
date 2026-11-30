import { describe, expect, test } from 'vitest';
import { senderNameFor } from '../../../../../../src/React/Features/Home/Chat/MessageSender.ts';
import { ChatMemberViewModel } from '../../../../../../src/React/Models/ChatMemberViewModel.ts';
import { ChatViewModel } from '../../../../../../src/React/Models/ChatViewModel.ts';
import { MessageViewModel } from '../../../../../../src/React/Models/MessageViewModel.ts';
import { ChatPrivileges } from '../../../../../../src/Shared/Enums/ChatPrivileges.ts';
import { DeliveryStatus } from '../../../../../../src/Shared/Enums/DeliveryStatus.ts';

const isMine = (senderId: string) => senderId === 'me';
const bob = () => new ChatMemberViewModel('m1', ChatPrivileges.Member, 'Bob', 'bob', ['bob-laptop', 'bob-phone'], null);

function message(senderId: string, senderName: string | null = null) {
    return new MessageViewModel(crypto.randomUUID(), 'c1', senderId, 'hi', new Date(0), [], DeliveryStatus.Received, null, senderName);
}

function names(members: ChatMemberViewModel[], messages: MessageViewModel[], isGroup = true) {
    const chat = new ChatViewModel('c1', members, messages, isGroup);
    return messages.map((_, index) => senderNameFor(chat, index, isMine));
}

describe('the sender name of a message', () => {
    test('uses the current name of a member over the saved one', () => {
        expect(names([bob()], [message('bob-laptop', 'Old Bob')])).toEqual(['Bob']);
    });

    test('uses the saved name of someone who left', () => {
        expect(names([], [message('bob-laptop', 'Bob')])).toEqual(['Bob']);
    });

    test('uses the saved name when a member no longer has that device', () => {
        const member = new ChatMemberViewModel('m1', ChatPrivileges.Member, 'Bob', 'bob', ['bob-phone'], null);

        expect(names([member], [message('bob-laptop', 'Bob')])).toEqual(['Bob']);
    });

    test('shows the name once for messages in a row, also after they left', () => {
        expect(names([bob()], [message('bob-laptop'), message('bob-phone')])).toEqual(['Bob', undefined]);
        expect(names([], [message('bob-laptop', 'Bob'), message('bob-laptop', 'Bob')])).toEqual(['Bob', undefined]);
    });

    test('keeps two people who left apart, also with the same name', () => {
        expect(names([], [message('bob-laptop', 'Bob'), message('carol-laptop', 'Carol')])).toEqual(['Bob', 'Carol']);
        expect(names([], [message('bob-laptop', 'Sam'), message('carol-laptop', 'Sam')])).toEqual(['Sam', 'Sam']);
    });

    test('shows a saved name after a message that has none', () => {
        expect(names([], [message('bob-laptop'), message('bob-laptop', 'Bob')])).toEqual([undefined, 'Bob']);
    });

    test('shows the name again after my own message, which has none', () => {
        expect(names([], [message('bob-laptop', 'Bob'), message('me'), message('bob-laptop', 'Bob')])).toEqual(['Bob', undefined, 'Bob']);
    });

    test('shows no names in a direct chat', () => {
        expect(names([bob()], [message('bob-laptop', 'Bob')], false)).toEqual([undefined]);
    });
});
