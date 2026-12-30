import {FriendConnectionId} from "../Entities/FriendConnectionId.js";
import { ProfileCache } from "../Entities/ProfileCache.js";

export class Friend {
    id!: string;
    profileKey!: string;
    profileVersion!: string;
    connectionIds!: FriendConnectionId[];
    profile!: ProfileCache | null;
}
