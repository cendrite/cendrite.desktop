import { createHash } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { initializeDatabase } from '../../../../../../src/Electron/Infrastructure/Persistence/Context/DatabaseContext.js';
import { AvatarRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/AvatarRepository.js';

let sut: AvatarRepository;

beforeAll(async () => {
    await initializeDatabase(':memory:');
    sut = new AvatarRepository();
});

beforeEach(async () => {
    await sut.deleteAll();
});

const picture = (fill: number) => Buffer.alloc(64, fill);
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

describe('save', () => {
    test('stores the bytes under their hash', async () => {
        const key = await sut.save('bob-version', picture(1));

        expect(key).toBe(hash(picture(1)));
        expect(await sut.getByKey(key)).toEqual(picture(1));
    });

    test('a new avatar replaces the old one and gets a new key', async () => {
        const old = await sut.save('bob-version', picture(1));
        const key = await sut.save('bob-version', picture(2));

        expect(key).not.toBe(old);
        expect(await sut.getByKey(old)).toBeNull();
        expect(await sut.getByKey(key)).toEqual(picture(2));
    });

    test('no avatar deletes the stored one', async () => {
        const old = await sut.save('bob-version', picture(1));

        expect(await sut.save('bob-version', null)).toBeNull();
        expect(await sut.getByKey(old)).toBeNull();
    });
});

describe('deleteExcept', () => {
    test('deletes everyone not listed', async () => {
        const bob = await sut.save('bob-version', picture(1));
        const carol = await sut.save('carol-version', picture(2));

        await sut.deleteExcept(['bob-version']);

        expect(await sut.getByKey(bob)).toEqual(picture(1));
        expect(await sut.getByKey(carol)).toBeNull();
    });
});
