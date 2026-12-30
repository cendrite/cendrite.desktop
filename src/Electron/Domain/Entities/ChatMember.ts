import {Friend} from "../Aggregates/Friend.js";
import { ChatPrivileges } from "#shared/Enums/ChatPrivileges";
import {Chat} from "../Aggregates/Chat.js";

export class ChatMember {
    id!: string;
    privilege!: ChatPrivileges;
    displayName!: string;
    userTag!: string;
    connectionIds!: string[] | null;
    profileKey!: string | null;
    profileVersion!: string | null;
    friend!: Friend | null;
    chat!: Chat;

    static create(id: string, privilege: ChatPrivileges, friend: Friend, displayName: string): ChatMember {
        const cm = new ChatMember();
        cm.id = id;
        cm.privilege = privilege;
        cm.friend = friend;
        cm.userTag = friend.id;
        cm.connectionIds = null;
        cm.profileKey = null;
        cm.profileVersion = null;
        cm.displayName = displayName;
        return cm;
    }

    //TODO: Consolidate into constructor and do not enforce passing in a friend object. A group member need not be a friend, so their name and devices come from the ledger instead.
    static createExternal(
        id: string,
        privilege: ChatPrivileges,
        userTag: string,
        displayName: string,
        connectionIds: string[] = [],
        profileKey: string | null = null,
        profileVersion: string | null = null,
    ): ChatMember {
        const cm = new ChatMember();
        cm.id = id;
        cm.privilege = privilege;
        cm.friend = null;
        cm.userTag = userTag;
        cm.connectionIds = connectionIds;
        cm.profileKey = profileKey;
        cm.profileVersion = profileVersion;
        cm.displayName = displayName;
        return cm;
    }

    public get devices(): string[] {
        return this.connectionIds ?? this.friend?.connectionIds.map((c) => c.connectionId) ?? [];
    }
}
