export class Profile {
    name: string;
    avatar: Buffer | null;

    constructor(name: string, avatar: Buffer | null) {
        this.name = name;
        this.avatar = avatar;
    }
}
