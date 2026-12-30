import { Result } from '#shared/Result/Result';
import { Handler } from '#electron/Application/Mediator/Handler';
import { RefreshProfilesCommand } from '#shared/Friends/RefreshProfiles';
import { ProfileContract } from '#shared/Models/ProfileContract';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IProfileCacheRepository } from '#electron/Application/Contracts/Repositories/IProfileCacheRepository';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';
import { IFriendRequestRepository } from '#electron/Application/Contracts/Repositories/IFriendRequestRepository';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_FETCHES = 4;

interface ProfileTarget {
    tag: string;
    profileKey: string;
    version: string;
}

export class RefreshProfilesCommandHandler implements Handler<RefreshProfilesCommand> {
    private readonly fetching = new Set<string>();
    private readonly waiting: (() => void)[] = [];
    private running = 0;

    constructor(
        private readonly friendRepository: IFriendRepository,
        private readonly friendRequestRepository: IFriendRequestRepository,
        private readonly profileCacheRepository: IProfileCacheRepository,
        private readonly profileService: IProfileService,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
        private readonly chatStore: IChatStore,
    ) { }

    public async handle(cmd: RefreshProfilesCommand): Promise<Result> {
        const people = (await this.friendRepository.getByIds(cmd.tags)).map((friend) => ({ tag: friend.id, profileKey: friend.profileKey }));
        const others = () => cmd.tags.filter((tag) => !people.some((person) => person.tag === tag));

        if (others().length > 0) {
            const requests = await this.friendRequestRepository.getAll();
            for (const request of requests) {
                if (others().includes(request.tag)) people.push({ tag: request.tag, profileKey: request.profileKey });
            }
        }

        if (others().length > 0) {
            for (const member of await this.chatStore.getMembers(others())) {
                if (!people.some((person) => person.tag === member.userTag)) people.push({ tag: member.userTag, profileKey: member.profileKey! });
            }
        }

        const targets = people.map((person): ProfileTarget => ({ ...person, version: deriveProfileVersion(Buffer.from(person.profileKey, 'base64')) }));
        const cached = await this.profileCacheRepository.getMany(targets.map((target) => target.version));
        const now = Date.now();

        const stale: ProfileTarget[] = [];
        for (const target of targets) {
            const profile = cached.find((p) => p.version === target.version);
            if (this.fetching.has(target.version) || (profile && now - profile.fetchedAt.getTime() < STALE_AFTER_MS)) continue;

            this.fetching.add(target.version);
            stale.push(target);
        }

        const changes: ProfileContract[] = [];
        await Promise.all(stale.map((target) => this.fetch(target, cached.find((p) => p.version === target.version), changes)));

        if (changes.length > 0) this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'profilesChanged', profiles: changes });

        return Result.success();
    }

    private async fetch(target: ProfileTarget, cached: ProfileCache | undefined, changes: ProfileContract[]): Promise<void> {
        if (this.running < MAX_FETCHES) this.running++;
        else await new Promise<void>((resolve) => this.waiting.push(resolve));

        try {
            const profile = await this.profileService.readProfile(target.profileKey);
            if (!profile.success) return;

            if (profile.data.name !== (cached?.name ?? target.tag) || profile.data.avatarKey !== (cached?.avatarKey ?? null)) {
                changes.push(new ProfileContract(target.tag, profile.data.name, profile.data.avatarKey));
            }
        } finally {
            this.fetching.delete(target.version);
            const next = this.waiting.shift();
            if (next) next();
            else this.running--;
        }
    }
}
