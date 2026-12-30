export class RefreshProfilesCommand implements MediatorRequest<void> {
    declare readonly _response?: void;
    public readonly type = 'RefreshProfilesCommand';
    friendIds: string[];
    requesterTags: string[];

    constructor(friendIds: string[], requesterTags: string[]) {
        this.friendIds = friendIds;
        this.requesterTags = requesterTags;
    }
}
