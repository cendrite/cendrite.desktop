import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { ProfileContract } from '#shared/Models/ProfileContract';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { ProfileChangedPayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class ProfileChangedHandler implements IPayloadHandler<ProfileChangedPayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly userRepository: IUserRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly friendService: IFriendService,
        private readonly profileService: IProfileService,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
        private readonly chatStore: IChatStore,
    ) { }

    public async handlePayload(senderId: string, _payload: ProfileChangedPayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`ProfileChangedHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const { userTag } = await this.userRepository.get(true);
        if (sender.userTag === userTag) {
            const user = await this.profileService.refreshProfile();
            if (!user.success) throw new Error(`Could not refresh the profile: ${user.errorMessage.message}`);

            this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'ownAvatarChanged', avatarKey: user.data.avatarKey });
            return PayloadOutcome.Handled;
        }

        const friend = await this.friendRepository.getById(sender.userTag);
        if (!friend) {
            const [member] = await this.chatStore.getMembers([sender.userTag]);
            if (!member) return PayloadOutcome.Handled;

            const profile = await this.profileService.readProfile(member.profileKey!);
            if (!profile.success) throw new Error(`Could not read the profile of ${sender.userTag}: ${profile.errorMessage.message}`);

            this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'profilesChanged', profiles: [new ProfileContract(sender.userTag, profile.data.name, profile.data.avatarKey)] });
            return PayloadOutcome.Handled;
        }

        const synced = await this.friendService.syncFriend(friend.id, friend.profileKey, friend.connectionIds.map((connection) => connection.connectionId));
        if (!synced.success) throw new Error(`Could not sync ${friend.id}: ${synced.errorMessage.message}`);

        return PayloadOutcome.Handled;
    }
}
