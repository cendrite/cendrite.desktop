import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IFriendRepository } from '#electron/Application/Contracts/Repositories/IFriendRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendService } from '#electron/Application/Services/Friend/FriendService';
import { StoreChangedPayload } from '#electron/Domain/Protocol/Payload';
import { mutedChats } from '#electron/Domain/AccountStore/AccountStoreDocument';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';
import { IRendererEventDispatcher } from '#electron/Application/Contracts/Services/IRendererEventDispatcher';

export class StoreChangedHandler implements IPayloadHandler<StoreChangedPayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly deviceProvider: IDeviceProvider,
        private readonly userRepository: IUserRepository,
        private readonly friendRepository: IFriendRepository,
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendService: IFriendService,
        private readonly rendererEventDispatcher: IRendererEventDispatcher,
    ) { }

    public async handlePayload(senderId: string, _payload: StoreChangedPayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        const { userTag } = await this.userRepository.get(true);
        if (!sender || sender.removed || sender.userTag !== userTag) {
            console.warn(`StoreChangedHandler: ${senderId} is not one of this account's devices, ignored`);
            return PayloadOutcome.Handled;
        }

        const before = (await this.friendRepository.getAll()).map((friend) => friend.id);

        const store = await this.accountStoreService.syncStore();
        if (!store.success) throw new Error(`Could not read the account store: ${store.errorMessage.message}`);

        for (const [tag, entry] of Object.entries(store.data.friends)) {
            if (before.includes(tag)) continue;

            const chain = await this.deviceProvider.lookupUser(tag);
            if (!chain.success) throw new Error(`Could not look up ${tag}: ${chain.errorMessage.message}`);

            const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);
            const shown = await this.friendService.syncFriend(tag, entry.profileKey, connectionIds);
            if (!shown.success) throw new Error(`Could not show ${tag} as a friend: ${shown.errorMessage.message}`);
        }

        for (const tag of before) {
            if (!store.data.friends[tag]) this.friendService.announceRemoved(tag);
        }

        this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'friendRequestsChanged' });
        this.rendererEventDispatcher.dispatch('eventMessage', { kind: 'mutesChanged', chatIds: mutedChats(store.data) });

        return PayloadOutcome.Handled;
    }
}
