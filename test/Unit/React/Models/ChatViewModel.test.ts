import { describe, expect, test } from 'vitest';
import { ChatViewModel } from '@/React/Models/ChatViewModel.ts';
import { MessageViewModel } from '@/React/Models/MessageViewModel.ts';
import { User } from '@/React/Models/User.ts';
import { ChatMemberViewModel } from '@/React/Models/ChatMemberViewModel.ts';
import { Contact } from '@/React/Models/Contact.ts';
import { ChatPrivileges } from '@/Shared/Enums/ChatPrivileges.ts';
import { DeliveryStatus } from '@/Shared/Enums/DeliveryStatus.ts';

const user = new User('u1', 'me', 'tag', 'd1', 'laptop', ['phone'], null);

function message(id: string, senderId: string, status = DeliveryStatus.Received): MessageViewModel {
    return new MessageViewModel(id, 'c1', senderId, 'hi', new Date(0), [], status);
}

function unread(messages: MessageViewModel[]): string[] {
    return new ChatViewModel('c1', [], messages).getUnreadMessages(user).map((m) => m.id);
}

describe('unread messages', () => {
    test('ignore a message sent from another own device', () => {
        expect(unread([message('m1', 'phone')])).toEqual([]);
    });

    test('ignore a message sent from this device', () => {
        expect(unread([message('m1', 'laptop')])).toEqual([]);
    });

    test('count received messages from a friend but not read ones', () => {
        expect(unread([message('m1', 'friend'), message('m2', 'friend', DeliveryStatus.Read)])).toEqual(['m1']);
    });
});

describe('the name of a group without one', () => {
    test('lists the contact names before the names the group gave', () => {
        const members = [
            new ChatMemberViewModel('m1', ChatPrivileges.Member, 'Bobby in the group', 'bob', [], new Contact('bob', 'Bob', null, [])),
            new ChatMemberViewModel('m2', ChatPrivileges.Member, 'Erin', 'erin', [], null),
        ];

        expect(new ChatViewModel('c1', members, [], true).displayName).toBe('Bob, Erin');
    });
});
