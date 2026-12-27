import { User } from "@/React/Models/User";
import { unknownAction } from "../unknownAction.ts";

export enum UserActionType {
    Initialize = -1,
    UpdateUsername = 0,
    UpdateAvatar = 2,
    SetConnectionIds = 3,
    Clear = 5,
}

export type UserAction =
    | { type: UserActionType.Initialize; payload: User  }
    | { type: UserActionType.UpdateUsername; payload: { username: string } }
    | { type: UserActionType.UpdateAvatar; payload: { AvatarKey: string | null } }
    | { type: UserActionType.SetConnectionIds; payload: { connectionIds: string[] } }
    | { type: UserActionType.Clear };

export const userReducer = (state: User | null, action: UserAction): User | null => {
    switch (action.type) {
        case UserActionType.Initialize:
            return action.payload;

        case UserActionType.UpdateUsername:
            if (state) {
                return new User(
                    state.id,
                    action.payload.username,
                    state.userTag,
                    state.deviceId,
                    state.connectionId,
                    state.externalConnectionIds,
                    state.avatarKey
                );
            }
            return state;


        case UserActionType.UpdateAvatar:
            if (state) {
                return new User(
                    state.id,
                    state.username,
                    state.userTag,
                    state.deviceId,
                    state.connectionId,
                    state.externalConnectionIds,
                    action.payload.AvatarKey
                );
            }
            return state;

        case UserActionType.SetConnectionIds:
            if (state) {
                return new User(
                    state.id,
                    state.username,
                    state.userTag,
                    state.deviceId,
                    state.connectionId,
                    action.payload.connectionIds,
                    state.avatarKey
                );
            }
            return state;

        case UserActionType.Clear:
            return null;


        default:
            return unknownAction('UserReducer', action);
    }
};
