import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';

export interface IFriendRequestRepository {
    getAll(): Promise<FriendRequest[]>;
    save(request: FriendRequest): Promise<void>;
    delete(tag: string): Promise<void>;
    deleteAll(): Promise<void>;
}
