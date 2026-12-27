import { Contact } from '@/React/Models/Contact';
import { unknownAction } from '../unknownAction.ts';

export enum ContactActionType {
    Initialize = -1,
    Add = 0,
    Remove = 1,
    SetConnectionIds = 3,
    Clear = 5,
}

export type ContactAction =
    | { type: ContactActionType.Initialize; payload: Contact[] }
    | { type: ContactActionType.Add; payload: Contact }
    | { type: ContactActionType.Remove; payload: { id: string } }
    | { type: ContactActionType.SetConnectionIds; payload: { id: string; connectionIds: string[] } }
    | { type: ContactActionType.Clear };

export const contactReducer = (state: Contact[], action: ContactAction): Contact[] => {
    switch (action.type) {
        case ContactActionType.Initialize:
            return action.payload;

        case ContactActionType.Add:
            if (state.some((contact) => contact.id === action.payload.id))
                return state.map((contact) => (contact.id === action.payload.id ? action.payload : contact));
            return [...state, action.payload];

        case ContactActionType.Remove:
            return state.filter((contact) => contact.id !== action.payload.id);

        case ContactActionType.SetConnectionIds:
            return state.map((contact) =>
                contact.id === action.payload.id
                    ? new Contact(contact.id, contact.username, contact.avatarKey, action.payload.connectionIds)
                    : contact);

        case ContactActionType.Clear:
            return [];

        default:
            return unknownAction('ContactReducer', action);
    }
};
