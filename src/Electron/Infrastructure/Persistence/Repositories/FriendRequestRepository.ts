import { Repository } from 'typeorm/repository/Repository.js';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';
import { FriendRequest } from '#electron/Domain/Entities/FriendRequest';
import { getDbContext } from '../Context/DatabaseContext.js';

export class FriendRequestRepository implements IFriendRequestRepository {
    private readonly requests: Repository<FriendRequest>;

    public constructor() {
        this.requests = getDbContext().getRepository(FriendRequest);
    }

    public async getAll(): Promise<FriendRequest[]> {
        return await this.requests.find();
    }

    public async save(request: FriendRequest): Promise<void> {
        await this.requests.save(request);
    }

    public async delete(tag: string): Promise<void> {
        await this.requests.delete({ tag });
    }

    public async deleteAll(): Promise<void> {
        await this.requests.clear();
    }
}
