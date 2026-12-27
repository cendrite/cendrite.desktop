import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { ISessionManager } from '#electron/Application/Contracts/Services/ISessionManager';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { CancelOutgoingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendDeclinePayload } from '#electron/Domain/Protocol/Payload';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class FriendDeclineHandler implements IPayloadHandler<FriendDeclinePayload> {
    constructor(
        private readonly sessionManager: ISessionManager,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly accountStoreService: IAccountStoreService,
    ) { }

    public async handlePayload(senderId: string, _payload: FriendDeclinePayload): Promise<PayloadOutcome> {
        const identityKey = await this.sessionManager.getIdentityKey(senderId);
        const sender = await this.deviceVerifier.verify(senderId, identityKey);
        if (!sender || sender.removed) {
            console.warn(`FriendDeclineHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.syncStore();
        if (!store.success) throw new Error(`Could not read the account store: ${store.errorMessage.message}`);
        if (!store.data.outgoingRequests[sender.userTag]) return PayloadOutcome.Handled;

        const cancelled = await this.accountStoreService.applyOperations([new CancelOutgoingRequestOperation(sender.userTag)]);
        if (!cancelled.success) throw new Error(`Could not remove the friend request to ${sender.userTag}: ${cancelled.errorMessage.message}`);

        return PayloadOutcome.Handled;
    }
}
