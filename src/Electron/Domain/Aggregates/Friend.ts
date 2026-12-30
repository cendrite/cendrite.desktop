import {FriendConnectionId} from "../Entities/FriendConnectionId.js";

export class Friend {
    id!: string;
    profileKey!: string;
    profileVersion!: string;
    connectionIds!: FriendConnectionId[];
}
