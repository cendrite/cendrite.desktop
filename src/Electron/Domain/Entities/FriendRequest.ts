export class FriendRequest {
    tag: string;
    profileKey: string;
    receivedAt: number;

    constructor(tag: string, profileKey: string, receivedAt: number) {
        this.tag = tag;
        this.profileKey = profileKey;
        this.receivedAt = receivedAt;
    }
}
