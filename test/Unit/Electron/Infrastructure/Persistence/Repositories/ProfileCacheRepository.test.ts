import { createHash } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { initializeDatabase } from '../../../../../../src/Electron/Infrastructure/Persistence/Context/DatabaseContext.js';
import { ProfileCacheRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/ProfileCacheRepository.js';

let sut: ProfileCacheRepository;

beforeAll(async () => {
    await initializeDatabase(':memory:');
    sut = new ProfileCacheRepository();
});

beforeEach(async () => {
    await sut.deleteAll();
});

const picture = (fill: number) => Buffer.alloc(64, fill);
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

describe('save', () => {
    test('stores the name, etag and avatar under the hash of its bytes', async () => {
        const saved = await sut.save('bob-version', 'Bob', picture(1), 'bob-etag');

        expect(saved.avatarKey).toBe(hash(picture(1)));
        expect(await sut.getByKey(saved.avatarKey!)).toEqual(picture(1));
        expect(await sut.get('bob-version')).toMatchObject({ name: 'Bob', avatarKey: hash(picture(1)), etag: 'bob-etag' });
    });

    test('a new avatar replaces the old one and gets a new key', async () => {
        const old = await sut.save('bob-version', 'Bob', picture(1), null);
        const saved = await sut.save('bob-version', 'Bob', picture(2), null);

        expect(saved.avatarKey).not.toBe(old.avatarKey);
        expect(await sut.getByKey(old.avatarKey!)).toBeNull();
        expect(await sut.getByKey(saved.avatarKey!)).toEqual(picture(2));
    });

    test('no avatar keeps the name and drops the stored avatar', async () => {
        const old = await sut.save('bob-version', 'Bob', picture(1), null);

        const saved = await sut.save('bob-version', 'Bobby', null, null);

        expect(saved.avatarKey).toBeNull();
        expect(await sut.getByKey(old.avatarKey!)).toBeNull();
        expect(await sut.get('bob-version')).toMatchObject({ name: 'Bobby', avatarKey: null });
    });
});

describe('getMany', () => {
    test('returns only the listed profiles', async () => {
        await sut.save('bob-version', 'Bob', picture(1), null);
        await sut.save('carol-version', 'Carol', null, null);
        await sut.save('dave-version', 'Dave', null, null);

        const profiles = await sut.getMany(['bob-version', 'carol-version']);

        expect(profiles.map((profile) => profile.name).sort()).toEqual(['Bob', 'Carol']);
    });
});

describe('touch', () => {
    test('moves the fetch time forward and keeps the rest', async () => {
        const saved = await sut.save('bob-version', 'Bob', picture(1), 'bob-etag');
        await new Promise((resolve) => setTimeout(resolve, 5));

        await sut.touch('bob-version');

        const touched = await sut.get('bob-version');
        expect(touched!.fetchedAt.getTime()).toBeGreaterThan(saved.fetchedAt.getTime());
        expect(touched).toMatchObject({ name: 'Bob', avatarKey: saved.avatarKey, etag: 'bob-etag' });
        expect(await sut.getByKey(saved.avatarKey!)).toEqual(picture(1));
    });
});

describe('deleteExcept', () => {
    test('deletes everyone not listed', async () => {
        const bob = await sut.save('bob-version', 'Bob', picture(1), null);
        const carol = await sut.save('carol-version', 'Carol', picture(2), null);

        await sut.deleteExcept(['bob-version']);

        expect(await sut.getByKey(bob.avatarKey!)).toEqual(picture(1));
        expect(await sut.getByKey(carol.avatarKey!)).toBeNull();
        expect(await sut.get('carol-version')).toBeNull();
    });
});
