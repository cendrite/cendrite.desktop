export class CreateFriendCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    type = 'CreateFriendCommand';
    username!: string;
    avatarKey: string | null;
    connectionIds!: string[];
    tag!: string;

    constructor(
        username: string,
        connectionId: string[],
        tag: string,
        avatarKey: string | null,
    ) {
        this.tag = tag;
        this.username = username;
        this.avatarKey = avatarKey;
        this.connectionIds = connectionId;
    }
}
