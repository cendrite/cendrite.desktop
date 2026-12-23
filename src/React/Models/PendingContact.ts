export class PendingContact {
    id: string;
    username: string;
    avatarKey: string | null;
    IsSeen: boolean = false;

    constructor(
        id: string,
        username: string,
        isSeen: boolean,
        avatarKey: string | null,
    ) {
        this.id = id;
        this.username = username;
        this.avatarKey = avatarKey;
        this.IsSeen = isSeen;
    }
}
