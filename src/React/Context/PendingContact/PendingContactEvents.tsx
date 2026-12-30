import { useCallback } from 'react';
import { PendingContact } from '@/React/Models/PendingContact';
import { NotificationAction, NotificationActionType } from '../Notification/NotificationReducer';
import { PendingContactAction, PendingContactActionType } from './PendingContactReducer';
import { ChangeEvent } from '@/Shared/Events/ChangeEvent';
import { FriendRequestAcceptedEvent, FriendRequestEvent } from '@/Shared/Events/EventData';
import { ChangeEventType } from '@/Shared/Events/ChangeEventType';
import { useMessageEdit, useSignalEvent } from '@/React/Common/Utilities';

export function usePendingContactEvents(
    pendingContactDispatch: React.Dispatch<PendingContactAction>,
    notificationDispatch: React.Dispatch<NotificationAction>,
) {
    const handleFriendRequestReceived = useCallback(
        async (evt: ChangeEvent<FriendRequestEvent>) => {
            pendingContactDispatch({
                type: PendingContactActionType.Add,
                payload: new PendingContact(
                    evt.data.tag,
                    evt.data.username,
                    false,
                    evt.data.avatarKey,
                ),
            });
            notificationDispatch({ type: NotificationActionType.AddFriendRequest, payload: { userTag: evt.data.tag } });
        },
        [pendingContactDispatch, notificationDispatch],
    );

    const handleFriendRequestRejected = useCallback(
        async (evt: ChangeEvent<FriendRequestEvent>) => {
            pendingContactDispatch({ type: PendingContactActionType.Remove, payload: { id: evt.data.tag } });
            notificationDispatch({
                type: NotificationActionType.RemoveFriendRequest,
                payload: { userTag: evt.data.tag },
            });
        },
        [pendingContactDispatch, notificationDispatch],
    );

    const handleFriendRequestAcceptedEvent = useCallback(
        async (evt: ChangeEvent<FriendRequestAcceptedEvent>) => {
            pendingContactDispatch({ type: PendingContactActionType.Remove, payload: { id: evt.data.tag } });
            notificationDispatch({
                type: NotificationActionType.RemoveFriendRequest,
                payload: { userTag: evt.data.tag },
            });
        },
        [pendingContactDispatch, notificationDispatch],
    );

    const handleProfilesChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'profilesChanged' }>) => {
            pendingContactDispatch({ type: PendingContactActionType.SetProfiles, payload: evt.profiles });
        },
        [pendingContactDispatch],
    );

    useSignalEvent<FriendRequestEvent>(ChangeEventType.FriendRequest, handleFriendRequestReceived);
    useSignalEvent<FriendRequestEvent>(ChangeEventType.FriendRequestRejected, handleFriendRequestRejected);
    useSignalEvent<FriendRequestAcceptedEvent>(ChangeEventType.FriendRequestAccepted, handleFriendRequestAcceptedEvent);
    useMessageEdit('profilesChanged', handleProfilesChanged);
}
