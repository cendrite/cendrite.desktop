import { v4 as uuid } from 'uuid';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { IAvatarRepository } from '#electron/Application/Contracts/Repositories/IAvatarRepository';
import { AddIncomingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendRequestEvent } from '#shared/Events/EventData';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export class FriendRequestHandler implements IPayloadHandler<FriendRequestPayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
        private readonly avatarRepository: IAvatarRepository,
    ) { }

    public async handlePayload(senderId: string, payload: FriendRequestPayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`FriendRequestHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.applyOperations([new AddIncomingRequestOperation(sender.userTag, payload.profileKey)]);
        if (!store.success) throw new Error(`Could not record the friend request from ${sender.userTag}: ${store.errorMessage.message}`);

        if (store.data.incomingRequests[sender.userTag]?.profileKey !== payload.profileKey) return PayloadOutcome.Handled;

        const profile = await this.profileService.readProfile(payload.profileKey);
        if (!profile.success) {
            this.announceRequest(sender.userTag, sender.userTag, null);
            return PayloadOutcome.Handled;
        }

        const avatarKey = await this.avatarRepository.save(profile.data.version, profile.data.avatar);
        this.announceRequest(sender.userTag, profile.data.name, avatarKey);

        return PayloadOutcome.Handled;
    }

    private announceRequest(tag: string, name: string, avatarKey: string | null): void {
        const event: ChangeEvent<FriendRequestEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRequest,
            title: 'Friend request',
            description: `${name} sent you a friend request`,
            occurredOn: new Date().toISOString(),
            data: { tag, username: name, displayName: null, avatarKey },
        };
        this.rendererEventDispatcher.dispatch('changeEvent', event);
    }
}
