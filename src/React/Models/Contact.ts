export class Contact {
    id: string;
    username: string;
    avatarKey: string | null;
    connectionIds: string[];

    constructor(
        id: string,
        username: string,
        profilePicture: string | null,
        connectionIds: string[],
    ) {
        this.id = id;
        this.username = username;
        this.avatarKey = profilePicture;
        this.connectionIds = connectionIds;
    }
}
