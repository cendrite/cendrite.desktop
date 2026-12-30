import { useCallback } from 'react';
import { UserAction, UserActionType } from './UserReducer';
import { useMessageEdit } from '@/React/Common/Utilities';

export function useUserEvents(dispatch: React.Dispatch<UserAction>) {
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

    useMessageEdit('ownDevicesChanged', handleOwnDevicesChanged);
    useMessageEdit('ownAvatarChanged', handleOwnAvatarChanged);
}
