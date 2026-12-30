export class ProfileContract {
    public readonly tag: string;
    public readonly username: string;
    public readonly avatarKey: string | null;

    constructor(tag: string, username: string, avatarKey: string | null) {
        this.tag = tag;
        this.username = username;
        this.avatarKey = avatarKey;
    }
}
