import { asClass, asValue, Lifetime } from 'awilix';
import { LogoutManager } from './Services/LogoutManager/LogoutManager.js';
import { MediaService } from './Services/Media/MediaService.js';
import { LogoutCommandHandler } from './Features/Authentication/Commands/LogoutCommandHandler.js';
import { DeleteAccountCommandHandler } from './Features/Authentication/Commands/DeleteAccountCommandHandler.js';
import { StartupCommandHandler } from './Features/Authentication/Commands/StartupCommandHandler.js';
import { BeginSignupCommandHandler } from './Features/Authentication/Commands/BeginSignupCommandHandler.js';
import { CompleteSignupCommandHandler } from './Features/Authentication/Commands/CompleteSignupCommandHandler.js';
import { CancelSignupCommandHandler } from './Features/Authentication/Commands/CancelSignupCommandHandler.js';
import { BeginRotatePhraseCommandHandler } from './Features/Authentication/Commands/BeginRotatePhraseCommandHandler.js';
import { CompleteRotatePhraseCommandHandler } from './Features/Authentication/Commands/CompleteRotatePhraseCommandHandler.js';
import { CancelRotatePhraseCommandHandler } from './Features/Authentication/Commands/CancelRotatePhraseCommandHandler.js';
import { RecoverAccountCommandHandler } from './Features/Authentication/Commands/RecoverAccountCommandHandler.js';
import { StartDeviceLinkCommandHandler } from './Features/Authentication/Commands/StartDeviceLinkCommandHandler.js';
import { CheckDeviceLinkCommandHandler } from './Features/Authentication/Commands/CheckDeviceLinkCommandHandler.js';
import { CancelDeviceLinkCommandHandler } from './Features/Authentication/Commands/CancelDeviceLinkCommandHandler.js';
import { CreateLinkCodeCommandHandler } from './Features/Devices/Commands/CreateLinkCodeCommandHandler.js';
import { ApproveDeviceLinkCommandHandler } from './Features/Devices/Commands/ApproveDeviceLinkCommandHandler.js';
import { RejectDeviceLinkCommandHandler } from './Features/Devices/Commands/RejectDeviceLinkCommandHandler.js';
import { GetPendingLinkQueryHandler } from './Features/Devices/Queries/GetPendingLinkQueryHandler.js';
import { UpdateAvatarCommandHandler } from './Features/User/Commands/UpdateAvatarCommandHandler.js';
import { RemoveAvatarCommandHandler } from './Features/User/Commands/RemoveAvatarCommandHandler.js';
import { SendFriendRequestCommandHandler } from './Features/Friends/Commands/SendFriendRequestCommandHandler.js';
import { DeclineFriendRequestCommandHandler } from './Features/Friends/Commands/DeclineFriendRequestCommandHandler.js';
import { CancelFriendRequestCommandHandler } from './Features/Friends/Commands/CancelFriendRequestCommandHandler.js';
import { SendFriendPayloadCommandHandler } from './Features/Friends/Commands/SendFriendPayloadCommandHandler.js';
import { BlockUserCommandHandler } from './Features/Friends/Commands/BlockUserCommandHandler.js';
import { UnblockUserCommandHandler } from './Features/Friends/Commands/UnblockUserCommandHandler.js';
import { GetBlockedUsersQueryHandler } from './Features/Friends/Queries/GetBlockedUsersQueryHandler.js';
import { AcceptFriendRequestCommandHandler } from './Features/Friends/Commands/AcceptFriendRequestCommandHandler.js';
import { GetFriendRequestsQueryHandler } from './Features/Friends/Queries/GetFriendRequestsQueryHandler.js';
import { GetFriendsQueryHandler } from './Features/Friends/Queries/GetFriendsQueryHandler.js';
import { LookupUserQueryHandler } from './Features/Friends/Queries/LookupUserQueryHandler.js';
import { GetDevicesQueryHandler } from './Features/Devices/Queries/GetDevicesQueryHandler.js';
import { GetUntrustedDevicesQueryHandler } from './Features/Devices/Queries/GetUntrustedDevicesQueryHandler.js';
import { DeleteDeviceCommandHandler } from './Features/Devices/Commands/DeleteDeviceCommandHandler.js';
import { RenameDeviceCommandHandler } from './Features/Devices/Commands/RenameDeviceCommandHandler.js';
import { GetMediaQueryHandler } from './Features/Files/Queries/GetMediaQueryHandler.js';
import { CreateChatCommandHandler } from './Features/Chat/Commands/CreateChatCommandHandler.js';
import { DeleteChatCommandHandler } from './Features/Chat/Commands/DeleteChatCommandHandler.js';
import { AddGroupMemberCommandHandler } from './Features/Groups/Commands/AddGroupMemberCommandHandler.js';
import { RenameGroupCommandHandler } from './Features/Groups/Commands/RenameGroupCommandHandler.js';
import { ChangeMemberPrivilegeCommandHandler } from './Features/Groups/Commands/ChangeMemberPrivilegeCommandHandler.js';
import { RemoveGroupMemberCommandHandler } from './Features/Groups/Commands/RemoveGroupMemberCommandHandler.js';
import { LeaveGroupCommandHandler } from './Features/Groups/Commands/LeaveGroupCommandHandler.js';
import { DeleteGroupCommandHandler } from './Features/Groups/Commands/DeleteGroupCommandHandler.js';
import { GetChatsQueryHandler } from './Features/Chat/Queries/GetChatsQueryhandler.js';
import { GetMessagesQueryHandler } from './Features/Chat/Queries/GetMessagesQueryHandler.js';
import { GetGroupPrivilegeQueryHandler } from './Features/Groups/Queries/GetGroupPrivilegeQueryHandler.js';
import { GetMembershipWarningQueryHandler } from './Features/Groups/Queries/GetMembershipWarningQueryHandler.js';
import { IsGroupDraftQueryHandler } from './Features/Groups/Queries/IsGroupDraftQueryHandler.js';
import { AddUserConnectionIdCommandHandler } from './Features/User/Commands/AddUserConnectionIdCommandHandler.js';
import { RemoveUserConnectionIdCommandHandler } from './Features/User/Commands/RemoveUserConnectionIdCommandHandler.js';
import { DeleteFriendCommandHandler } from './Features/Friends/Commands/DeleteFriendCommandHandler.js';
import { AddFriendConnectionIdCommandHandler } from './Features/Friends/Commands/AddFriendConnectionIdCommandHandler.js';
import { RemoveFriendConnectionIdCommandHandler } from './Features/Friends/Commands/RemoveFriendConnectionIdCommandHandler.js';
import { UpdateFriendCommandHandler } from './Features/Friends/Commands/UpdateFriendCommandHandler.js';
import { SendMessageCommandHandler } from './Features/Chat/Commands/SendMessageCommandHandler.js';
import { DeliveryStatusUpdatedCommandHandler } from './Features/Chat/Commands/DeliveryStatusUpdatedCommandHandler.js';
import { UpdateDeliveryStatusCommandHandler } from './Features/Chat/Events/UpdateDeliveryStatusEventHandler.js';
import { MessageSentCommandHandler } from './Features/Chat/Events/MessageSentEventHandler.js';
import { ResendMessageCommandHandler } from './Features/Chat/Commands/ResendMessageCommandHandler.js';
import { SearchGifsQueryHandler } from './Features/Gifs/Queries/SearchGifsQueryHandler.js';
import { GetGifQueryHandler } from './Features/Gifs/Queries/GetGifQueryHandler.js';
import { GetGifPreviewQueryHandler } from './Features/Gifs/Queries/GetGifPreviewQueryHandler.js';
import { GetSettingsQueryHandler } from './Features/Settings/Queries/GetSettingsQueryHandler.js';
import { UpdateSettingsCommandHandler } from './Features/Settings/Commands/UpdateSettingsCommandHandler.js';
import { SetMenuBarVisibleCommandHandler } from './Features/Settings/Commands/SetMenuBarVisibleCommandHandler.js';
import { GroupService } from './Services/Group/GroupService.js';
import { DeviceSessionService } from './Services/Device/DeviceSessionService.js';
import { AccountStoreService } from './Services/AccountStore/AccountStoreService.js';
import { ProfileService } from './Services/Profile/ProfileService.js';
import { FriendService } from './Services/Friend/FriendService.js';

const services = {
    logoutManager: asValue(LogoutManager.getInstance()),
    mediaService: asClass(MediaService, { lifetime: Lifetime.SINGLETON }),
    groupService: asClass(GroupService, { lifetime: Lifetime.SINGLETON }),
    deviceSessionService: asClass(DeviceSessionService, { lifetime: Lifetime.SINGLETON }),
    accountStoreService: asClass(AccountStoreService, { lifetime: Lifetime.SINGLETON }),
    profileService: asClass(ProfileService, { lifetime: Lifetime.SINGLETON }),
    friendService: asClass(FriendService, { lifetime: Lifetime.SINGLETON }),
};

const authenticationHandlers = {
    logoutCommandHandler: asClass(LogoutCommandHandler, { lifetime: Lifetime.SINGLETON }),
    deleteAccountCommandHandler: asClass(DeleteAccountCommandHandler, { lifetime: Lifetime.SINGLETON }),
    startupCommandHandler: asClass(StartupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    beginSignupCommandHandler: asClass(BeginSignupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    completeSignupCommandHandler: asClass(CompleteSignupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    cancelSignupCommandHandler: asClass(CancelSignupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    beginRotatePhraseCommandHandler: asClass(BeginRotatePhraseCommandHandler, { lifetime: Lifetime.SINGLETON }),
    completeRotatePhraseCommandHandler: asClass(CompleteRotatePhraseCommandHandler, { lifetime: Lifetime.SINGLETON }),
    cancelRotatePhraseCommandHandler: asClass(CancelRotatePhraseCommandHandler, { lifetime: Lifetime.SINGLETON }),
    recoverAccountCommandHandler: asClass(RecoverAccountCommandHandler, { lifetime: Lifetime.SINGLETON }),
    startDeviceLinkCommandHandler: asClass(StartDeviceLinkCommandHandler, { lifetime: Lifetime.SINGLETON }),
    checkDeviceLinkCommandHandler: asClass(CheckDeviceLinkCommandHandler, { lifetime: Lifetime.SINGLETON }),
    cancelDeviceLinkCommandHandler: asClass(CancelDeviceLinkCommandHandler, { lifetime: Lifetime.SINGLETON }),
    createLinkCodeCommandHandler: asClass(CreateLinkCodeCommandHandler, { lifetime: Lifetime.SINGLETON }),
    approveDeviceLinkCommandHandler: asClass(ApproveDeviceLinkCommandHandler, { lifetime: Lifetime.SINGLETON }),
    rejectDeviceLinkCommandHandler: asClass(RejectDeviceLinkCommandHandler, { lifetime: Lifetime.SINGLETON }),
    getPendingLinkQueryHandler: asClass(GetPendingLinkQueryHandler, { lifetime: Lifetime.SINGLETON }),
};

const chatHandlers = {
    getChatsQueryHandler: asClass(GetChatsQueryHandler, { lifetime: Lifetime.SINGLETON }),
    getMessagesQueryHandler: asClass(GetMessagesQueryHandler, { lifetime: Lifetime.SINGLETON }),
    getGroupPrivilegeQueryHandler: asClass(GetGroupPrivilegeQueryHandler, { lifetime: Lifetime.SINGLETON }),
    getMembershipWarningQueryHandler: asClass(GetMembershipWarningQueryHandler, { lifetime: Lifetime.SINGLETON }),
    isGroupDraftQueryHandler: asClass(IsGroupDraftQueryHandler, { lifetime: Lifetime.SINGLETON }),
    createChatCommandHandler: asClass(CreateChatCommandHandler, { lifetime: Lifetime.SINGLETON }),
    deleteChatCommandHandler: asClass(DeleteChatCommandHandler, { lifetime: Lifetime.SINGLETON }),
    addGroupMemberCommandHandler: asClass(AddGroupMemberCommandHandler, { lifetime: Lifetime.SINGLETON }),
    renameGroupCommandHandler: asClass(RenameGroupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    changeMemberPrivilegeCommandHandler: asClass(ChangeMemberPrivilegeCommandHandler, { lifetime: Lifetime.SINGLETON }),
    removeGroupMemberCommandHandler: asClass(RemoveGroupMemberCommandHandler, { lifetime: Lifetime.SINGLETON }),
    leaveGroupCommandHandler: asClass(LeaveGroupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    deleteGroupCommandHandler: asClass(DeleteGroupCommandHandler, { lifetime: Lifetime.SINGLETON }),
    updateDeliveryStatusCommandHandler: asClass(UpdateDeliveryStatusCommandHandler, { lifetime: Lifetime.SINGLETON }),
    deliveryStatusUpdatedCommandHandler: asClass(DeliveryStatusUpdatedCommandHandler, { lifetime: Lifetime.SINGLETON }),
    sendMessageCommandHandler: asClass(SendMessageCommandHandler, { lifetime: Lifetime.SINGLETON }),
    messageSentCommandHandler: asClass(MessageSentCommandHandler, { lifetime: Lifetime.SINGLETON }),
    resendMessageCommandHandler: asClass(ResendMessageCommandHandler, { lifetime: Lifetime.SINGLETON }),
};

const userHandlers = {
    updateAvatarCommandHandler: asClass(UpdateAvatarCommandHandler, { lifetime: Lifetime.SINGLETON }),
    removeAvatarCommandHandler: asClass(RemoveAvatarCommandHandler, { lifetime: Lifetime.SINGLETON }),
    addUserConnectionIdCommandHandler: asClass(AddUserConnectionIdCommandHandler, { lifetime: Lifetime.SINGLETON }),
    removeUserConnectionIdCommandHandler: asClass(RemoveUserConnectionIdCommandHandler, { lifetime: Lifetime.SINGLETON }),
};

const mediaHandlers = {
    getMediaQueryHandler: asClass(GetMediaQueryHandler, { lifetime: Lifetime.SINGLETON }),
};

const gifHandlers = {
    searchGifsQueryHandler: asClass(SearchGifsQueryHandler, { lifetime: Lifetime.SINGLETON }),
    getGifQueryHandler: asClass(GetGifQueryHandler, { lifetime: Lifetime.SINGLETON }),
    getGifPreviewQueryHandler: asClass(GetGifPreviewQueryHandler, { lifetime: Lifetime.SINGLETON }),
};

const friendHandlers = {
    sendFriendRequestCommandHandler: asClass(SendFriendRequestCommandHandler, { lifetime: Lifetime.SINGLETON }),
    declineFriendRequestCommandHandler: asClass(DeclineFriendRequestCommandHandler, { lifetime: Lifetime.SINGLETON }),
    cancelFriendRequestCommandHandler: asClass(CancelFriendRequestCommandHandler, { lifetime: Lifetime.SINGLETON }),
    sendFriendPayloadCommandHandler: asClass(SendFriendPayloadCommandHandler, { lifetime: Lifetime.SINGLETON }),
    blockUserCommandHandler: asClass(BlockUserCommandHandler, { lifetime: Lifetime.SINGLETON }),
    unblockUserCommandHandler: asClass(UnblockUserCommandHandler, { lifetime: Lifetime.SINGLETON }),
    getBlockedUsersQueryHandler: asClass(GetBlockedUsersQueryHandler, { lifetime: Lifetime.SINGLETON }),
    acceptFriendRequestCommandHandler: asClass(AcceptFriendRequestCommandHandler, { lifetime: Lifetime.SINGLETON }),
    getFriendRequestsQueryHandler: asClass(GetFriendRequestsQueryHandler, { lifetime: Lifetime.SINGLETON }),
    deleteFriendCommandHandler: asClass(DeleteFriendCommandHandler, { lifetime: Lifetime.SINGLETON }),
    getFriendsQueryHandler: asClass(GetFriendsQueryHandler, { lifetime: Lifetime.SINGLETON }),
    lookupUserQueryHandler: asClass(LookupUserQueryHandler, { lifetime: Lifetime.SINGLETON }),
    addFriendConnectionIdCommandHandler: asClass(AddFriendConnectionIdCommandHandler, { lifetime: Lifetime.SINGLETON }),
    removeFriendConnectionIdCommandHandler: asClass(RemoveFriendConnectionIdCommandHandler, { lifetime: Lifetime.SINGLETON }),
    updateFriendCommandHandler: asClass(UpdateFriendCommandHandler, { lifetime: Lifetime.SINGLETON }),
};

const deviceHandlers = {
    getDevicesQueryHandler: asClass(GetDevicesQueryHandler, { lifetime: Lifetime.SINGLETON }),
    getUntrustedDevicesQueryHandler: asClass(GetUntrustedDevicesQueryHandler, { lifetime: Lifetime.SINGLETON }),
    deleteDeviceCommandHandler: asClass(DeleteDeviceCommandHandler, { lifetime: Lifetime.SINGLETON }),
    renameDeviceCommandHandler: asClass(RenameDeviceCommandHandler, { lifetime: Lifetime.SINGLETON }),
};

const settingsHandlers = {
    getSettingsQueryHandler: asClass(GetSettingsQueryHandler, { lifetime: Lifetime.SINGLETON }),
    updateSettingsCommandHandler: asClass(UpdateSettingsCommandHandler, { lifetime: Lifetime.SINGLETON }),
    setMenuBarVisibleCommandHandler: asClass(SetMenuBarVisibleCommandHandler, { lifetime: Lifetime.SINGLETON }),
};

export const applicationResolvers = {
    ...services,
    ...userHandlers,
    ...friendHandlers,
    ...authenticationHandlers,
    ...chatHandlers,
    ...mediaHandlers,
    ...gifHandlers,
    ...settingsHandlers,
    ...deviceHandlers,
};
