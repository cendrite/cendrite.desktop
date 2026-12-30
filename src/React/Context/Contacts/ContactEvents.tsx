import { useCallback } from 'react';
import { Contact } from '@/React/Models/Contact';
import { ContactAction, ContactActionType } from './ContactReducer';
import { ChangeEvent } from '@/Shared/Events/ChangeEvent';
import { FriendDeletedEvent, FriendRequestAcceptedEvent } from '@/Shared/Events/EventData';
import { ChangeEventType } from '@/Shared/Events/ChangeEventType';
import { useMessageEdit, useSignalEvent } from '@/React/Common/Utilities';

export function useContactEvents(dispatch: React.Dispatch<ContactAction>) {
    const handleContactDeletedEvent = useCallback(
        (evt: ChangeEvent<FriendDeletedEvent>) => {
            dispatch({ type: ContactActionType.Remove, payload: { id: evt.data.tag } });
        },
        [dispatch],
    );

    const handleContactAddedEvent = useCallback(
        (evt: ChangeEvent<FriendRequestAcceptedEvent>) => {
            dispatch({
                type: ContactActionType.Add,
                payload: new Contact(evt.data.tag, evt.data.username, evt.data.avatarKey, evt.data.connectionIds),
            });
        },
        [dispatch],
    );

    const handleFriendDevicesChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'friendDevicesChanged' }>) => {
            dispatch({ type: ContactActionType.SetConnectionIds, payload: { id: evt.tag, connectionIds: evt.connectionIds } });
        },
        [dispatch],
    );

    const handleProfilesChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'profilesChanged' }>) => {
            dispatch({ type: ContactActionType.SetProfiles, payload: evt.profiles });
        },
        [dispatch],
    );

    useSignalEvent<FriendRequestAcceptedEvent>(ChangeEventType.FriendRequestAccepted, handleContactAddedEvent);
    useSignalEvent<FriendDeletedEvent>(ChangeEventType.FriendRemoved, handleContactDeletedEvent);
    useMessageEdit('friendDevicesChanged', handleFriendDevicesChanged);
    useMessageEdit('profilesChanged', handleProfilesChanged);
}
