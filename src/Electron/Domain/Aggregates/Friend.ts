import {FriendConnectionId} from "../Entities/FriendConnectionId.js";

export class Friend {
    id!: string;
    username!: string;
    profileKey: string | null = null;
    avatarKey!: string | null;
    connectionIds!: FriendConnectionId[];
}
