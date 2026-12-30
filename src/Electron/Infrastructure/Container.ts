import { asClass, asFunction, Lifetime } from 'awilix';
import { app } from 'electron';
import { DeviceRepository } from './Persistence/Repositories/DeviceRepository.js';
import { AccountStoreStateRepository } from './Persistence/Repositories/AccountStoreStateRepository.js';
import { ProtocolStore } from './Persistence/Repositories/ProtocolStore.js';
import { ChatStore } from './Persistence/Repositories/ChatStore.js';
import { UserRepository } from './Persistence/Repositories/UserRepository.js';
import { MediaStore } from './Persistence/Store/MediaStore.js';
import { FriendRepository } from './Persistence/Repositories/FriendRepository.js';
import { FriendRequestRepository } from './Persistence/Repositories/FriendRequestRepository.js';
import { ChatSettingRepository } from './Persistence/Repositories/ChatSettingRepository.js';
import { SignalManager } from './Signal/SignalManager.js';
import { MessageHubHandler } from './Signal/Messaging/MessageHubHandler.js';
import { ChangeEventHubHandler } from './Signal/ChangeEvent/ChangeEventHubHandler.js';
import { MessageReceiver } from './Signal/Messaging/MessageReceiver.js';
import { GroupStrapHandler } from './Signal/Messaging/Handlers/GroupStrapHandler.js';
import { ChatMessageHandler } from './Signal/Messaging/Handlers/ChatMessageHandler.js';
import { DeliveryStatusHandler } from './Signal/Messaging/Handlers/DeliveryStatusHandler.js';
import { FriendRequestHandler } from './Signal/Messaging/Handlers/FriendRequestHandler.js';
import { FriendAcceptHandler } from './Signal/Messaging/Handlers/FriendAcceptHandler.js';
import { FriendCancelHandler } from './Signal/Messaging/Handlers/FriendCancelHandler.js';
import { FriendDeclineHandler } from './Signal/Messaging/Handlers/FriendDeclineHandler.js';
import { FriendRemoveHandler } from './Signal/Messaging/Handlers/FriendRemoveHandler.js';
import { StoreChangedHandler } from './Signal/Messaging/Handlers/StoreChangedHandler.js';
import { DevicesChangedHandler } from './Signal/Messaging/Handlers/DevicesChangedHandler.js';
import { ProfileChangedHandler } from './Signal/Messaging/Handlers/ProfileChangedHandler.js';
import { ApiClient } from './Clients/Base/ApiClient.js';
import { Agent } from 'node:https';
import { API_URLS } from './Clients/Base/Urls.js';
import { TokenManager } from './Services/TokenManager.js';
import { NonceSigner } from './Services/NonceSigner.js';
import { SignalProtocolStore } from './Services/SignalProtocolStore.js';
import { DeviceVerifier } from './Services/DeviceVerifier.js';
import { KeyGenerator } from './Services/KeyGenerator.js';
import { PurgeLocalDataService } from './Services/PurgeLocalDataService.js';
import { SessionManager } from './Services/SessionManager.js';
import { LedgerClient } from './Clients/LedgerClient.js';
import { LedgerIdentity } from './Services/LedgerIdentity.js';
import { LedgerSyncService } from './Services/LedgerSyncService.js';
import { LedgerWriter } from './Services/LedgerWriter.js';
import { LedgerReplayService } from './Services/LedgerReplayService.js';
import { GroupKeyRepository } from './Persistence/Repositories/GroupKeyRepository.js';
import { PrivateTokenRepository } from './Persistence/Repositories/PrivateTokenRepository.js';
import { ProfileCacheRepository } from './Persistence/Repositories/ProfileCacheRepository.js';
import { GroupRepository } from './Persistence/Repositories/GroupRepository.js';
import { LedgerLogRepository } from './Persistence/Repositories/LedgerLogRepository.js';
import { KeyStoreClient } from './Clients/KeyStoreClient.js';
import { AccountStoreClient } from './Clients/AccountStoreClient.js';
import { ProfileClient } from './Clients/ProfileClient.js';
import { DeviceClient } from './Clients/DeviceClient.js';
import { TokenClient } from './Clients/TokenClient.js';
import { AuthenticationClient } from './Clients/AuthenticationClient.js';
import { MediaProvider } from './Clients/MediaProvider.js';
import { EventRepository } from './Persistence/Repositories/EventRepository.js';
import { InboxRepository } from './Persistence/Repositories/InboxRepository.js';
import { AppearanceSettingsRepository } from './Persistence/Repositories/AppearanceSettingsRepository.js';
import { EmojiSettingsRepository } from './Persistence/Repositories/EmojiSettingsRepository.js';
import { NotificationSettingsRepository } from './Persistence/Repositories/NotificationSettingsRepository.js';
import { SettingsRegistry } from './Services/SettingsRegistry.js';
import { PendingFlowStore } from './Services/PendingFlowStore.js';
import { MessagePump } from './Pumps/MessagePump.js';
import { DeliveryStatusUpdatePump } from './Pumps/DeliveryUpdatePump.js';
import { FriendPayloadPump } from './Pumps/FriendPayloadPump.js';
import { PreKeyPump } from './Pumps/PreKeyPump.js';
import { WriteKeySwapPump } from './Pumps/WriteKeySwapPump.js';
import { InboxPump } from './Pumps/InboxPump.js';
import { MetaDataStripper } from './Services/MediaMetadataStripper.js';
import { BlindTokenService } from './Services/BlindTokenService.js';
import { PinnedTokenIssuerKey } from './Services/PinnedTokenIssuerKey.js';
import { FetchedTokenIssuerKey } from './Services/FetchedTokenIssuerKey.js';
import { TOKEN_ISSUER_PUBLIC_KEY } from './Clients/Base/TokenIssuer.js';
import { KLIPY_API_KEY } from './Clients/Base/KlipyKey.js';
import { KlipyClient } from './Clients/KlipyClient.js';
import { NotificationService } from './Services/NotificationService.js';
import { RendererEventDispatcher } from './Services/RendererEventDispatcher.js';

const services = {
    tokenManager: asClass(TokenManager, { lifetime: Lifetime.SINGLETON }),
    nonceSigner: asClass(NonceSigner, { lifetime: Lifetime.SINGLETON }),
    mediaMetadataStripper: asClass(MetaDataStripper, { lifetime: Lifetime.SINGLETON }),
    signalProtocolStore: asClass(SignalProtocolStore, { lifetime: Lifetime.SINGLETON }),
    deviceVerifier: asClass(DeviceVerifier, { lifetime: Lifetime.SINGLETON }),
    keyGenerator: asClass(KeyGenerator, { lifetime: Lifetime.SINGLETON }),
    purgeLocalDataService: asClass(PurgeLocalDataService, { lifetime: Lifetime.SINGLETON }),
    sessionManager: asClass(SessionManager, { lifetime: Lifetime.SINGLETON }),
    settingsRegistry: asClass(SettingsRegistry, { lifetime: Lifetime.SINGLETON }),
    pendingFlowStore: asClass(PendingFlowStore, { lifetime: Lifetime.SINGLETON }),
    blindTokenService: asClass(BlindTokenService, { lifetime: Lifetime.SINGLETON }),
    notificationService: asClass(NotificationService, { lifetime: Lifetime.SINGLETON }),
    rendererEventDispatcher: asClass(RendererEventDispatcher, { lifetime: Lifetime.SINGLETON }),
    tokenIssuerKeyProvider: asFunction((tokenIssuerApiClient: ApiClient) =>
        app.isPackaged ? new PinnedTokenIssuerKey(TOKEN_ISSUER_PUBLIC_KEY) : new FetchedTokenIssuerKey(tokenIssuerApiClient),
    ).singleton(),
};

const persistence = {
    deviceRepository: asClass(DeviceRepository, { lifetime: Lifetime.SINGLETON }),
    accountStoreStateRepository: asClass(AccountStoreStateRepository, { lifetime: Lifetime.SINGLETON }),
    protocolStore: asClass(ProtocolStore, { lifetime: Lifetime.SINGLETON }),
    chatStore: asClass(ChatStore, { lifetime: Lifetime.SINGLETON }),
    userRepository: asClass(UserRepository, { lifetime: Lifetime.SINGLETON }),
    mediaStore: asClass(MediaStore, { lifetime: Lifetime.SINGLETON }),
    friendRepository: asClass(FriendRepository, { lifetime: Lifetime.SINGLETON }),
    friendRequestRepository: asClass(FriendRequestRepository, { lifetime: Lifetime.SINGLETON }),
    chatSettingRepository: asClass(ChatSettingRepository, { lifetime: Lifetime.SINGLETON }),
    eventRepository: asClass(EventRepository, { lifetime: Lifetime.SINGLETON }),
    inboxRepository: asClass(InboxRepository, { lifetime: Lifetime.SINGLETON }),
    appearanceSettingsRepository: asClass(AppearanceSettingsRepository, { lifetime: Lifetime.SINGLETON }),
    emojiSettingsRepository: asClass(EmojiSettingsRepository, { lifetime: Lifetime.SINGLETON }),
    notificationSettingsRepository: asClass(NotificationSettingsRepository, { lifetime: Lifetime.SINGLETON }),
};

const signalR = {
    signalManager: asClass(SignalManager, { lifetime: Lifetime.SINGLETON }),
    messageHubHandler: asClass(MessageHubHandler, { lifetime: Lifetime.SINGLETON }),
    changeEventHubHandler: asClass(ChangeEventHubHandler, { lifetime: Lifetime.SINGLETON }),
    messageReceiver: asClass(MessageReceiver, { lifetime: Lifetime.SINGLETON }),
    groupStrapHandler: asClass(GroupStrapHandler, { lifetime: Lifetime.SINGLETON }),
    chatMessageHandler: asClass(ChatMessageHandler, { lifetime: Lifetime.SINGLETON }),
    deliveryStatusHandler: asClass(DeliveryStatusHandler, { lifetime: Lifetime.SINGLETON }),
    friendRequestHandler: asClass(FriendRequestHandler, { lifetime: Lifetime.SINGLETON }),
    friendAcceptHandler: asClass(FriendAcceptHandler, { lifetime: Lifetime.SINGLETON }),
    friendCancelHandler: asClass(FriendCancelHandler, { lifetime: Lifetime.SINGLETON }),
    friendDeclineHandler: asClass(FriendDeclineHandler, { lifetime: Lifetime.SINGLETON }),
    friendRemoveHandler: asClass(FriendRemoveHandler, { lifetime: Lifetime.SINGLETON }),
    storeChangedHandler: asClass(StoreChangedHandler, { lifetime: Lifetime.SINGLETON }),
    devicesChangedHandler: asClass(DevicesChangedHandler, { lifetime: Lifetime.SINGLETON }),
    profileChangedHandler: asClass(ProfileChangedHandler, { lifetime: Lifetime.SINGLETON }),
};

const ledgerServices = {
    ledgerIdentity: asClass(LedgerIdentity, { lifetime: Lifetime.SINGLETON }),
    ledgerReplayService: asClass(LedgerReplayService, { lifetime: Lifetime.SINGLETON }),
    ledgerSyncService: asClass(LedgerSyncService, { lifetime: Lifetime.SINGLETON }),
    ledgerWriter: asClass(LedgerWriter, { lifetime: Lifetime.SINGLETON }),
};

const ledgerPersistence = {
    groupKeyRepository: asClass(GroupKeyRepository, { lifetime: Lifetime.SINGLETON }),
    privateTokenRepository: asClass(PrivateTokenRepository, { lifetime: Lifetime.SINGLETON }),
    profileCacheRepository: asClass(ProfileCacheRepository, { lifetime: Lifetime.SINGLETON }),
    groupRepository: asClass(GroupRepository, { lifetime: Lifetime.SINGLETON }),
    ledgerLogRepository: asClass(LedgerLogRepository, { lifetime: Lifetime.SINGLETON }),
};

const providers = {
    authenticationProvider: asClass(AuthenticationClient, { lifetime: Lifetime.SINGLETON }),
    tokenProvider: asClass(TokenClient, { lifetime: Lifetime.SINGLETON }),
    deviceProvider: asClass(DeviceClient, { lifetime: Lifetime.SINGLETON }),
    keyStoreProvider: asClass(KeyStoreClient, { lifetime: Lifetime.SINGLETON }),
    accountStoreProvider: asClass(AccountStoreClient, { lifetime: Lifetime.SINGLETON }),
    profileProvider: asClass(ProfileClient, { lifetime: Lifetime.SINGLETON }),
    ledgerProvider: asClass(LedgerClient, { lifetime: Lifetime.SINGLETON }),
    mediaProvider: asClass(MediaProvider, { lifetime: Lifetime.SINGLETON }),
    gifProvider: asFunction(
        () => new KlipyClient(app.isPackaged ? KLIPY_API_KEY : (process.env.KLIPY_API_KEY ?? '')),
    ).singleton(),
};

const jobs = {
    messagePump: asClass(MessagePump, { lifetime: Lifetime.SINGLETON }),
    deliveryStatusUpdatePump: asClass(DeliveryStatusUpdatePump, { lifetime: Lifetime.SINGLETON }),
    friendPayloadPump: asClass(FriendPayloadPump, { lifetime: Lifetime.SINGLETON }),
    preKeyPump: asClass(PreKeyPump, { lifetime: Lifetime.SINGLETON }),
    writeKeySwapPump: asClass(WriteKeySwapPump, { lifetime: Lifetime.SINGLETON }),
    inboxPump: asClass(InboxPump, { lifetime: Lifetime.SINGLETON }),
}

const httpClients = {
    tokenApiClient: asFunction(() => new ApiClient(API_URLS.IDENTITY.AUTH, null)).singleton(),
    authApiClient: asFunction(() => new ApiClient(API_URLS.IDENTITY.AUTH, null)).singleton(),
    identityUserApiClient: asFunction(() => new ApiClient(API_URLS.IDENTITY.USER.BASE, null)).singleton(),

    deviceManagementApiClient: asFunction(
        (tokenManager: TokenManager) => new ApiClient(API_URLS.IDENTITY.USER.BASE, tokenManager),
    ).singleton(),

    logoutApiClient: asFunction(
        (tokenManager: TokenManager) => new ApiClient(API_URLS.IDENTITY.AUTH, tokenManager),
    ).singleton(),

    keyStoreApiClient: asFunction(
        (tokenManager: TokenManager) => new ApiClient(API_URLS.KEYSTORE.BASE, tokenManager),
    ).singleton(),

    profileApiClient: asFunction(() => new ApiClient(API_URLS.PROFILE.BASE, null)).singleton(),

    profileSaveApiClient: asFunction(
        (tokenManager: TokenManager) => new ApiClient(API_URLS.PROFILE.BASE, tokenManager),
    ).singleton(),

    accountStoreApiClient: asFunction(
        (tokenManager: TokenManager) => new ApiClient(API_URLS.ACCOUNT_STORE.BASE, tokenManager),
    ).singleton(),

    ledgerApiClient: asFunction(
        () => new ApiClient(API_URLS.LEDGER.BASE, null, new Agent({ keepAlive: true })),
    ).singleton(),

    tokenIssuerApiClient: asFunction(() => new ApiClient(API_URLS.PRIVACY_PASS.ISSUER_DIRECTORY, null)).singleton(),

    mediaApiClient: asFunction(
        (tokenManager: TokenManager) => new ApiClient(API_URLS.MEDIA.BASE, tokenManager),
    ).singleton(),
};

export const infrastructureResolvers = {
    ...services,
    ...persistence,
    ...signalR,
    ...ledgerPersistence,
    ...ledgerServices,
    ...providers,
    ...jobs,
    ...httpClients,
};
