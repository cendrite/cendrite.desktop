import { useCallback } from 'react';
import { User } from '@/React/Models/User';
import { UserAction, UserActionType } from './UserReducer';
import { AvatarUpdatedEvent } from '@/Shared/Events/EventData';
import { ChangeEvent } from '@/Shared/Events/ChangeEvent';
import { ChangeEventType } from '@/Shared/Events/ChangeEventType';
import { useMessageEdit, useSignalEvent } from '@/React/Common/Utilities';

export function useUserEvents(user: User | null, dispatch: React.Dispatch<UserAction>) {
    const handleAvatarUpdate = useCallback(
        async (evt: ChangeEvent<AvatarUpdatedEvent>) => {
            if (user?.userTag !== evt.data.userTag) return;
            dispatch({
                type: UserActionType.UpdateAvatar,
                payload: { AvatarKey: evt.data.avatarKey },
            });
        },
        [dispatch, user],
    );

    const handleOwnDevicesChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'ownDevicesChanged' }>) => {
            dispatch({ type: UserActionType.SetConnectionIds, payload: { connectionIds: evt.connectionIds } });
        },
        [dispatch],
    );

    const handleOwnAvatarChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'ownAvatarChanged' }>) => {
            dispatch({ type: UserActionType.UpdateAvatar, payload: { AvatarKey: evt.avatarKey } });
        },
        [dispatch],
    );

    useSignalEvent(ChangeEventType.AvatarChanged, handleAvatarUpdate);
    useMessageEdit('ownDevicesChanged', handleOwnDevicesChanged);
    useMessageEdit('ownAvatarChanged', handleOwnAvatarChanged);
}
