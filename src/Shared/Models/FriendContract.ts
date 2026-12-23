export class FriendContract {
    public readonly id: string;
    public readonly username: string;
    public readonly avatarKey: string | null;
    public readonly connectionIds: string[];

    constructor(
        id: string,
        username: string,
        avatarKey: string | null,
        connectionIds: string[],
    ) {
        this.id = id;
        this.username = username;
        this.avatarKey = avatarKey;
        this.connectionIds = connectionIds;
    }
}
