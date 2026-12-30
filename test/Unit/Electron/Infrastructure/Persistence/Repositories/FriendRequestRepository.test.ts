import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { initializeDatabase } from '../../../../../../src/Electron/Infrastructure/Persistence/Context/DatabaseContext.js';
import { FriendRequestRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/FriendRequestRepository.js';
import { FriendRequest } from '../../../../../../src/Electron/Domain/Entities/FriendRequest.js';

let sut: FriendRequestRepository;

beforeAll(async () => {
    await initializeDatabase(':memory:');
    sut = new FriendRequestRepository();
});

beforeEach(async () => {
    await sut.deleteAll();
});

const plain = (requests: FriendRequest[]) => requests.map(({ tag, profileKey, receivedAt }) => ({ tag, profileKey, receivedAt }));

describe('save', () => {
    test('stores the request under its tag', async () => {
        await sut.save(new FriendRequest('bob', 'bob-key', 1));

        expect(plain(await sut.getAll())).toEqual([{ tag: 'bob', profileKey: 'bob-key', receivedAt: 1 }]);
    });

    test('a new profile key replaces the stored one', async () => {
        await sut.save(new FriendRequest('bob', 'bob-key', 1));
        await sut.save(new FriendRequest('bob', 'new-key', 1));

        expect(plain(await sut.getAll())).toEqual([{ tag: 'bob', profileKey: 'new-key', receivedAt: 1 }]);
    });
});
