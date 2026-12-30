import { UserConnectionId } from '../Entities/UserConnectionId.js';

export class User {
    id: string;
    username: string;
    userTag: string;
    avatarKey: string | null;
    profileKey: string | null;
    connectionIds!: UserConnectionId[];

    constructor(
        id: string,
        username: string,
        userTag: string,
        avatarKey: string | null,
        profileKey: string | null,
    ) {
        this.id = id;
        this.username = username;
        this.userTag = userTag;
        this.avatarKey = avatarKey;
        this.profileKey = profileKey;
    }

    public setAvatar(avatarKey: string) {
        this.avatarKey = avatarKey;
    }

    public removeAvatar() {
        this.avatarKey = null;
    }

    public addConnectionId(connectionId: string) {
        if (this.connectionIds.find((ucid) => ucid.connectionId === connectionId)) return;

        const userConnectionId = new UserConnectionId(connectionId, this);
        this.connectionIds.push(userConnectionId);
    }

    public removeConnectionId(connectionId: string) {
        this.connectionIds = this.connectionIds.filter((ucid) => ucid.connectionId !== connectionId);
    }
}
