import { describe, expect, test } from 'vitest';
import { GroupMember } from '#electron/Domain/Projections/GroupMember';
import { GroupState } from '#electron/Domain/Projections/GroupState';
import { successorFor } from '#electron/Domain/Services/GroupSuccession';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';

const KEY = 'alice-key';

function stateWith(...members: GroupMember[]) {
    const state = new GroupState('group');
    for (const member of members) state.members.set(member.userTag, member);
    return state;
}

const alice = (privilege = ChatPrivileges.Owner, writeKeys = [KEY], inviteKeys: string[] = []) =>
    new GroupMember('alice', 'Alice', privilege, 1, writeKeys, inviteKeys);
const other = (userTag: string, privilege: ChatPrivileges, joinedAtVersion: number) =>
    new GroupMember(userTag, userTag, privilege, joinedAtVersion, [`${userTag}-key`]);

describe('choosing a successor', () => {
    test('prefers the highest role over the longest membership', () => {
        const state = stateWith(alice(), other('bob', ChatPrivileges.Member, 2), other('carol', ChatPrivileges.Admin, 5));

        expect(successorFor(state, 'alice', KEY)?.userTag).toBe('carol');
    });

    test('prefers the longest membership within a role', () => {
        const state = stateWith(alice(), other('bob', ChatPrivileges.Admin, 5), other('carol', ChatPrivileges.Admin, 2));

        expect(successorFor(state, 'alice', KEY)?.userTag).toBe('carol');
    });

    test.each([
        ['the member is not an owner', stateWith(alice(ChatPrivileges.Admin), other('bob', ChatPrivileges.Member, 2))],
        ['another owner remains', stateWith(alice(), other('bob', ChatPrivileges.Owner, 2))],
        ['another write key remains', stateWith(alice(ChatPrivileges.Owner, [KEY, 'phone']), other('bob', ChatPrivileges.Member, 2))],
        ['another invite key remains', stateWith(alice(ChatPrivileges.Owner, [KEY], ['phone']), other('bob', ChatPrivileges.Member, 2))],
        ['nobody else is in the group', stateWith(alice())],
        ['the member is not in the group', stateWith(other('bob', ChatPrivileges.Member, 2))],
    ])('needs none when %s', (_, state) => {
        expect(successorFor(state, 'alice', KEY)).toBeNull();
    });
});
