import { BrowserWindow } from 'electron';
import { v4 as uuid } from 'uuid';
import { IDeviceVerifier } from '#electron/Application/Contracts/Services/IDeviceVerifier';
import { IAccountStoreService } from '#electron/Application/Services/AccountStore/AccountStoreService';
import { IProfileService } from '#electron/Application/Services/Profile/ProfileService';
import { AddIncomingRequestOperation } from '#electron/Domain/AccountStore/AccountStoreOperation';
import { FriendRequestPayload } from '#electron/Domain/Protocol/Payload';
import { ChangeEvent } from '#shared/Events/ChangeEvent';
import { ChangeEventType } from '#shared/Events/ChangeEventType';
import { FriendRequestEvent } from '#shared/Events/EventData';
import { IProtocolStore } from '../../../Interfaces/IProtocolStore.js';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

const DEVICE_ID = 1;

export class FriendRequestHandler implements IPayloadHandler<FriendRequestPayload> {
    constructor(
        private readonly protocolStore: IProtocolStore,
        private readonly deviceVerifier: IDeviceVerifier,
        private readonly accountStoreService: IAccountStoreService,
        private readonly profileService: IProfileService,
        private readonly mainWindow: BrowserWindow,
    ) { }

    public async handlePayload(senderId: string, payload: FriendRequestPayload): Promise<PayloadOutcome> {
        const identity = await this.protocolStore.getIdentityCache(`${senderId}.${DEVICE_ID}`);
        if (!identity?.trusted) {
            console.warn(`FriendRequestHandler: no trusted identity for ${senderId}, ignored`);
            return PayloadOutcome.Handled;
        }

        const sender = await this.deviceVerifier.verify(senderId, identity.identityKeyPublic.toString('base64'));
        if (!sender || sender.removed) {
            console.warn(`FriendRequestHandler: ${senderId} does not verify, ignored`);
            return PayloadOutcome.Handled;
        }

        const store = await this.accountStoreService.applyOperations([new AddIncomingRequestOperation(sender.userTag, payload.profileKey)]);
        if (!store.success) throw new Error(`Could not record the friend request from ${sender.userTag}: ${store.errorMessage.message}`);

        if (store.data.incomingRequests[sender.userTag]?.profileKey !== payload.profileKey) return PayloadOutcome.Handled;

        const profile = await this.profileService.readProfile(payload.profileKey);
        this.announceRequest(sender.userTag, profile.success ? profile.data.name : sender.userTag);

        return PayloadOutcome.Handled;
    }

    private announceRequest(tag: string, name: string): void {
        if (this.mainWindow.isDestroyed()) return;

        const event: ChangeEvent<FriendRequestEvent> = {
            id: uuid(),
            type: ChangeEventType.FriendRequest,
            title: 'Friend request',
            description: `${name} sent you a friend request`,
            occurredOn: new Date().toISOString(),
            data: { tag, username: name, displayName: null, avatarKey: null },
        };
        this.mainWindow.webContents.send('changeEvent', event);
    }
}
