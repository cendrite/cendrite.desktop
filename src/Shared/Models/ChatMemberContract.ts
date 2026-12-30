import { ChatPrivileges } from "../Enums/ChatPrivileges.js";

export class ChatMemberContract {
    id: string;
    friendId: string | null;
    userTag: string;
    privelege: ChatPrivileges;
    username: string;
    connectionsIds: string[] | null;
    avatarKey: string | null;

    constructor(
        id: string,
        friendId: string | null,
        userTag: string,
        privelege: number,
        username: string,
        connectionsIds: string[] | null = null,
        avatarKey: string | null = null,
    ) {
        this.id = id;
        this.friendId = friendId;
        this.userTag = userTag;
        this.privelege = privelege;
        this.username = username;
        this.connectionsIds = connectionsIds;
        this.avatarKey = avatarKey;
    }
}
