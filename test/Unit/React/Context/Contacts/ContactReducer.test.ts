import { describe, expect, test } from 'vitest';
import { ContactAction, ContactActionType, contactReducer } from '../../../../../src/React/Context/Contacts/ContactReducer.ts';
import { Contact } from '../../../../../src/React/Models/Contact.ts';
import { ProfileContract } from '../../../../../src/Shared/Models/ProfileContract.ts';

const alice = new Contact('a', 'alice', 'alice-key', ['d1']);
const bob = new Contact('b', 'bob', null, []);

describe('contactReducer', () => {
    test('initialize replaces the list', () => {
        expect(contactReducer([alice], { type: ContactActionType.Initialize, payload: [bob] })).toEqual([bob]);
    });

    test('add appends to the end', () => {
        expect(contactReducer([alice], { type: ContactActionType.Add, payload: bob })).toEqual([alice, bob]);
    });

    test('adding a contact that is already there replaces it', () => {
        const renamed = new Contact(alice.id, 'Alice B', 'new-avatar', alice.connectionIds);

        expect(contactReducer([alice, bob], { type: ContactActionType.Add, payload: renamed })).toEqual([renamed, bob]);
    });

    test('remove drops only the matching id', () => {
        const state = contactReducer([alice, bob], { type: ContactActionType.Remove, payload: { id: 'a' } });

        expect(state).toEqual([bob]);
    });

    test('setting connection ids replaces that contact\'s devices only and keeps the rest of the contact', () => {
        const state = contactReducer([alice, bob], {
            type: ContactActionType.SetConnectionIds,
            payload: { id: 'a', connectionIds: ['d2', 'd3'] },
        });

        expect(state[0]).toEqual({ ...alice, connectionIds: ['d2', 'd3'] });
        expect(state[1]).toBe(bob);
    });

    test('setting connection ids does not mutate the previous contact', () => {
        contactReducer([alice], {
            type: ContactActionType.SetConnectionIds,
            payload: { id: 'a', connectionIds: ['d2'] },
        });

        expect(alice.connectionIds).toEqual(['d1']);
    });

    test('setting connection ids for an unknown contact changes nothing', () => {
        const state = contactReducer([alice], {
            type: ContactActionType.SetConnectionIds,
            payload: { id: 'zzz', connectionIds: ['d2'] },
        });

        expect(state).toEqual([alice]);
    });

    test('setting profiles renames and repaints the matching contacts and keeps their devices', () => {
        const state = contactReducer([alice, bob], {
            type: ContactActionType.SetProfiles,
            payload: [new ProfileContract('a', 'Alice B', null), new ProfileContract('zzz', 'Nobody', null)],
        });

        expect(state[0]).toEqual(new Contact('a', 'Alice B', null, ['d1']));
        expect(state[1]).toBe(bob);
    });

    test('setting profiles of people who are not contacts keeps the same list', () => {
        const state = [alice, bob];

        expect(contactReducer(state, { type: ContactActionType.SetProfiles, payload: [new ProfileContract('zzz', 'Nobody', null)] })).toBe(state);
    });

    test('clear empties the list', () => {
        expect(contactReducer([alice, bob], { type: ContactActionType.Clear })).toEqual([]);
    });

    test('an unknown action throws', () => {
        const unknown = { type: 99 } as unknown as ContactAction;

        expect(() => contactReducer([], unknown)).toThrow('Unknown action type in ContactReducer');
    });
});
