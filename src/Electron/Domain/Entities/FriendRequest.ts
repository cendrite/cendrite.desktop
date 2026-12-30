import { ProfileCache } from './ProfileCache.js';

export class FriendRequest {
    tag: string;
    profileKey: string;
    profileVersion: string;
    receivedAt: number;
    profile!: ProfileCache | null;

    constructor(tag: string, profileKey: string, profileVersion: string, receivedAt: number) {
        this.tag = tag;
        this.profileKey = profileKey;
        this.profileVersion = profileVersion;
        this.receivedAt = receivedAt;
    }
}
