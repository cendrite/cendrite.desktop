export class Profile {
    version: string;
    name: string;
    avatar: Buffer | null;

    constructor(version: string, name: string, avatar: Buffer | null) {
        this.version = version;
        this.name = name;
        this.avatar = avatar;
    }
}
