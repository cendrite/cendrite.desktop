import { createHash } from 'node:crypto';
import { In, Not } from 'typeorm';
import { Repository } from 'typeorm/repository/Repository.js';
import { IAvatarRepository } from '#electron/Application/Contracts/Repositories/IAvatarRepository';
import { Avatar } from '#electron/Domain/Entities/Avatar';
import { getDbContext } from '../Context/DatabaseContext.js';

export class AvatarRepository implements IAvatarRepository {
    private readonly avatars: Repository<Avatar>;

    public constructor() {
        this.avatars = getDbContext().getRepository(Avatar);
    }

    public async save(tag: string, bytes: Buffer): Promise<string>;
    public async save(tag: string, bytes: Buffer | null): Promise<string | null>;
    public async save(tag: string, bytes: Buffer | null): Promise<string | null> {
        if (!bytes) {
            await this.avatars.delete({ tag });
            return null;
        }

        const key = createHash('sha256').update(bytes).digest('hex');
        const existing = await this.avatars.findOneBy({ tag });
        if (existing?.key !== key) await this.avatars.save(new Avatar(tag, key, bytes));

        return key;
    }

    public async getByKey(key: string): Promise<Buffer | null> {
        const avatar = await this.avatars.findOneBy({ key });
        return avatar?.bytes ?? null;
    }

    public async deleteExcept(tags: string[]): Promise<void> {
        await this.avatars.delete({ tag: Not(In(tags)) });
    }

    public async deleteAll(): Promise<void> {
        await this.avatars.clear();
    }
}
