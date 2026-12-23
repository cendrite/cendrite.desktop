export class CreateFriendCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    type = 'CreateFriendCommand';
    avatarKey: string | null;
    connectionIds!: string[];
    tag!: string;

    constructor(connectionId: string[], tag: string, avatarKey: string | null) {
        this.tag = tag;
        this.avatarKey = avatarKey;
        this.connectionIds = connectionId;
    }
}
