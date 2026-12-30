import { createHash } from 'node:crypto';
import { In, Not } from 'typeorm';
import { Repository } from 'typeorm/repository/Repository.js';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { getDbContext } from '../Context/DatabaseContext.js';

export class ProfileCacheRepository implements IProfileCacheRepository {
    private readonly profiles: Repository<ProfileCache>;

    public constructor() {
        this.profiles = getDbContext().getRepository(ProfileCache);
    }

    public async save(version: string, name: string, avatar: Buffer | null, etag: string | null): Promise<ProfileCache> {
        const avatarKey = avatar ? createHash('sha256').update(avatar).digest('hex') : null;
        const profile = new ProfileCache(version, name, avatar, avatarKey, etag, new Date());
        await this.profiles.save(profile);

        return profile;
    }

    public async get(version: string): Promise<ProfileCache | null> {
        return this.profiles.findOneBy({ version });
    }

    public async getMany(versions: string[]): Promise<ProfileCache[]> {
        return this.profiles.findBy({ version: In(versions) });
    }

    public async getByKey(avatarKey: string): Promise<Buffer | null> {
        const profile = await this.profiles.findOne({ where: { avatarKey }, select: { version: true, avatar: true } });
        return profile?.avatar ?? null;
    }

    public async touch(version: string): Promise<void> {
        await this.profiles.update({ version }, { fetchedAt: new Date() });
    }

    public async deleteExcept(versions: string[]): Promise<void> {
        const members = this.profiles.manager.getRepository(ChatMember).createQueryBuilder('member').select('member.profileVersion').where('member.profileVersion IS NOT NULL');

        await this.profiles
            .createQueryBuilder()
            .delete()
            .where({ version: Not(In(versions)) })
            .andWhere(`version NOT IN (${members.getQuery()})`)
            .execute();
    }

    public async deleteAll(): Promise<void> {
        await this.profiles.clear();
    }
}
