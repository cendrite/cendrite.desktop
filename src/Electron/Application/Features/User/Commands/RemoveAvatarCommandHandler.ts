import { v4 as uuid } from 'uuid';
import { Result } from '#shared/Result/Result';
import { IEventRepository } from '#electron/Application/Contracts/Providers/IEventRepository';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { Handler } from '#electron/Application/Mediator/Handler';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { FriendPayloadEvent } from '#electron/Domain/Events/FriendPayloadEvent';
import { ProfileChangedPayload } from '#electron/Domain/Protocol/Payload';
import { RemoveAvatarCommand } from '#shared/User/RemoveAvatar';

export class RemoveAvatarCommandHandler implements Handler<RemoveAvatarCommand, void> {
    constructor(
        private readonly profileService: IProfileService,
        private readonly friendRepository: IFriendRepository,
        private readonly userRepository: IUserRepository,
        private readonly eventRepository: IEventRepository,
        private readonly friendPayloadPump: IPump,
        private readonly chatStore: IChatStore,
    ) { }

    public async handle(_cmd: RemoveAvatarCommand): Promise<Result<void>> {
        const removed = await this.profileService.removeAvatar();
        if (!removed.success) return removed;

        const friends = await this.friendRepository.getAll();
        const { userTag } = await this.userRepository.get(true);
        const members = await this.chatStore.getMembers();
        for (const tag of new Set([...friends.map((friend) => friend.id), ...members.map((member) => member.userTag), userTag])) {
            await this.eventRepository.appendEvent(new FriendPayloadEvent(uuid().toString(), tag, new ProfileChangedPayload(), new Date()));
        }
        this.friendPayloadPump.notify();

        return Result.success();
    }
}
