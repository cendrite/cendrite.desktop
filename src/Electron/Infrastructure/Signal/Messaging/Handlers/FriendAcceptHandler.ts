import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IDeviceProvider } from '#electron/Application/Contracts/Providers/IDeviceProvider';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendListService } from '#electron/Application/Services/Friend/FriendListService';
import { FriendAcceptPayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class FriendAcceptHandler implements IPayloadHandler<FriendAcceptPayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly deviceProvider: IDeviceProvider,
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendListService: IFriendListService,
    ) { }

    public async handlePayload(senderId: string, payload: FriendAcceptPayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`FriendAcceptHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.syncStore();
        if (!store.success) throw new Error(`Could not read the account store: ${store.errorMessage.message}`);

        if (!store.data.outgoingRequests[sender.userTag] && !store.data.friends[sender.userTag]) {
            console.warn(`FriendAcceptHandler: ${sender.userTag} accepted a request that was never sent, ignored`);
            return PayloadOutcome.Handled;
        }

        const chain = await this.deviceProvider.lookupUser(sender.userTag);
        if (!chain.success) throw new Error(`Could not look up ${sender.userTag}: ${chain.errorMessage.message}`);

        const connectionIds = chain.data.devices.filter((d) => !d.removed).map((d) => d.connectionId);
        const added = await this.friendListService.addFriend(sender.userTag, payload.profileKey, connectionIds);
        if (!added.success) throw new Error(`Could not add ${sender.userTag} as a friend: ${added.errorMessage.message}`);

        return PayloadOutcome.Handled;
    }
}
