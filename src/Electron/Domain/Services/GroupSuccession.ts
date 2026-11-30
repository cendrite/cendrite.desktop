import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { GroupMember } from '../Projections/GroupMember.js';
import { GroupState } from '../Projections/GroupState.js';

export function successorFor(state: GroupState, userTag: string, writeKeyPublic: string): GroupMember | null {
    const member = state.members.get(userTag);
    if (member?.privilege !== ChatPrivileges.Owner) return null;
    if ([...member.writeKeys, ...member.inviteKeys].some((key) => key !== writeKeyPublic)) return null;

    const others = [...state.members.values()].filter((other) => other.userTag !== userTag);
    if (others.some((other) => other.privilege === ChatPrivileges.Owner)) return null;

    return others.sort((a, b) => b.privilege - a.privilege || a.joinedAtVersion - b.joinedAtVersion)[0] ?? null;
}
