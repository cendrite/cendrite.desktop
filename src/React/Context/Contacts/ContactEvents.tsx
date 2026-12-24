import { useCallback } from 'react';
import { Contact } from '@/React/Models/Contact';
import { User } from '@/React/Models/User';
import { ContactAction, ContactActionType } from './ContactReducer';
import { getById } from './ContactSelectors';
import { DeleteFriendCommand } from '@/Shared/Friends/DeleteFriend.js';
import { RemoveFriendConnectionIdCommand } from '@/Shared/Friends/RemoveFriendConnectionId.js';
import { AddFriendConnectionIdCommand } from '@/Shared/Friends/AddFriendConnectionId.js';
import { ChangeEvent } from '@/Shared/Events/ChangeEvent';
import { FriendDeletedEvent, FriendRequestAcceptedEvent, UserLoggedInEvent, UserLoggedOutEvent } from '@/Shared/Events/EventData';
import { ChangeEventType } from '@/Shared/Events/ChangeEventType';
import { useSignalEvent } from '@/React/Common/Utilities';

export function useContactEvents(
    user: User | null,
    contacts: Contact[],
    dispatch: React.Dispatch<ContactAction>,
) {
    const handleContactDeletedEvent = useCallback(
        async (evt: ChangeEvent<FriendDeletedEvent>) => {
            if (user?.userTag === evt.data.tag) {
                await window.electron.sendRequestAsync(new DeleteFriendCommand(evt.data.deletedBy, true));
                dispatch({ type: ContactActionType.Remove, payload: { id: evt.data.deletedBy } });
                return;
            }

            await window.electron.sendRequestAsync(new DeleteFriendCommand(evt.data.tag, true));
            dispatch({ type: ContactActionType.Remove, payload: { id: evt.data.tag } });
        },
        [user, dispatch],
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

    const handleContactLoginEvent = useCallback(
        async (evt: ChangeEvent<UserLoggedInEvent>) => {
            try {
                if (!getById(contacts, evt.data.userTag)) return;
                dispatch({
                    type: ContactActionType.AddConnectionId,
                    payload: { id: evt.data.userTag, connectionId: evt.data.connectionId },
                });
                await window.electron.sendRequestAsync(new AddFriendConnectionIdCommand(evt.data.userTag, evt.data.connectionId));
            } catch (err) {
                console.error('Error handling contact login event', err);
            }
        },
        [dispatch, contacts],
    );

    const handleContactLogoutEvent = useCallback(
        async (evt: ChangeEvent<UserLoggedOutEvent>) => {
            try {
                if (!getById(contacts, evt.data.userTag)) return;
                dispatch({
                    type: ContactActionType.RemoveConnectionId,
                    payload: { id: evt.data.userTag, connectionId: evt.data.connectionId },
                });
                await window.electron.sendRequestAsync(new RemoveFriendConnectionIdCommand(evt.data.userTag, evt.data.connectionId));
            } catch (err) {
                console.error('Error handling contact login event', err);
            }
        },
        [dispatch, contacts],
    );

    useSignalEvent<FriendRequestAcceptedEvent>(ChangeEventType.FriendRequestAccepted, handleContactAddedEvent);
    useSignalEvent<FriendDeletedEvent>(ChangeEventType.FriendRemoved, handleContactDeletedEvent);
    useSignalEvent<UserLoggedInEvent>(ChangeEventType.UserLoggedIn, handleContactLoginEvent);
    useSignalEvent<UserLoggedOutEvent>(ChangeEventType.UserLoggedOut, handleContactLogoutEvent);
}
