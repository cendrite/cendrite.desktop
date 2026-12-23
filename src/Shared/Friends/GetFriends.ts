import { FriendContract } from '../Models/FriendContract.js';

export class GetFriendsQuery implements MediatorRequest<FriendContract[]> {
    declare readonly _response?: FriendContract[];
    public readonly type = 'GetFriendsQuery';
}
