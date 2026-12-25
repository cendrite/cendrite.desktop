import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IFriendListService } from '#electron/Application/Services/Friend/FriendListService';
import { RemoveFriendOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRemovePayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class FriendRemoveHandler implements IPayloadHandler<FriendRemovePayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly accountStoreService: IAccountStoreService,
        private readonly friendListService: IFriendListService,
    ) { }

    public async handlePayload(senderId: string, _payload: FriendRemovePayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`FriendRemoveHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.syncStore();
        if (!store.success) throw new Error(`Could not read the account store: ${store.errorMessage.message}`);
        if (!store.data.friends[sender.userTag]) return PayloadOutcome.Handled;

        const removed = await this.accountStoreService.applyOperations([new RemoveFriendOperation(sender.userTag)]);
        if (!removed.success) throw new Error(`Could not remove ${sender.userTag} as a friend: ${removed.errorMessage.message}`);

        this.friendListService.announceRemoved(sender.userTag);

        return PayloadOutcome.Handled;
    }
}
