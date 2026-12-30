import { beforeAll, beforeEach, expect, test } from 'vitest';
import { getDbContext, initializeDatabase } from '../../../../../../src/Electron/Infrastructure/Persistence/Context/DatabaseContext.js';
import { ChatStore } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/ChatStore.js';
import { Chat } from '../../../../../../src/Electron/Domain/Aggregates/Chat.js';
import { ChatMember } from '../../../../../../src/Electron/Domain/Entities/ChatMember.js';
import { Friend } from '../../../../../../src/Electron/Domain/Aggregates/Friend.js';
import { ProfileCache } from '../../../../../../src/Electron/Domain/Entities/ProfileCache.js';
import { FriendRequest } from '../../../../../../src/Electron/Domain/Entities/FriendRequest.js';
import { FriendRequestRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/FriendRequestRepository.js';
import { FriendRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/FriendRepository.js';
import { ProfileCacheRepository } from '../../../../../../src/Electron/Infrastructure/Persistence/Repositories/ProfileCacheRepository.js';
import { ChatPrivileges } from '../../../../../../src/Shared/Enums/ChatPrivileges.js';

beforeAll(async () => {
    await initializeDatabase(':memory:');
});

beforeEach(async () => {
    await new ChatStore().clear();
    await getDbContext().getRepository(Friend).clear();
    await getDbContext().getRepository(ProfileCache).clear();
    await new FriendRequestRepository().deleteAll();
});

test('a chat loads the mute saved before it existed and the cached profile of its friend', async () => {
    const sut = new ChatStore();
    await getDbContext().getRepository(ProfileCache).save(new ProfileCache('bob-version', 'Bobby', null, 'bob-avatar', null, new Date()));
    const friend = Object.assign(new Friend(), { id: 'bob', profileKey: 'bob-key', profileVersion: 'bob-version', connectionIds: [] });
    await getDbContext().getRepository(Friend).save(friend);

    await sut.setMuted(['chat-1']);
    await sut.create(new Chat('chat-1', [ChatMember.create('m1', ChatPrivileges.Member, friend, 'Bob')], []));

    const chat = await sut.getChatWithMembers('chat-1');
    const [listed] = await sut.getChats(10);

    expect(chat.setting?.muted).toBe(true);
    expect(chat.members[0].friend?.profile?.name).toBe('Bobby');
    expect(listed.setting?.muted).toBe(true);
    expect(listed.members[0].friend?.profile?.avatarKey).toBe('bob-avatar');
});

test('a friend request and a friend load their cached profile', async () => {
    await getDbContext().getRepository(ProfileCache).save(new ProfileCache('carol-version', 'Carol', null, null, null, new Date()));
    await new FriendRequestRepository().save(new FriendRequest('carol', 'carol-key', 'carol-version', 1));
    await getDbContext().getRepository(Friend).save(Object.assign(new Friend(), { id: 'dave', profileKey: 'k', profileVersion: 'carol-version', connectionIds: [] }));

    const [request] = await new FriendRequestRepository().getAll();
    const [friend] = await new FriendRepository().getAll();

    expect(request.profile?.name).toBe('Carol');
    expect(friend.profile?.name).toBe('Carol');
});

test('a group member loads the profile of the key they published, and the cache cleanup keeps it', async () => {
    const sut = new ChatStore();
    const cache = new ProfileCacheRepository();
    await getDbContext().getRepository(ProfileCache).save(new ProfileCache('erin-version', 'Erin', null, 'erin-avatar', null, new Date()));
    await getDbContext().getRepository(ProfileCache).save(new ProfileCache('gone-version', 'Gone', null, null, null, new Date()));
    await sut.create(new Chat('group-1', [ChatMember.createExternal('m1', ChatPrivileges.Member, 'erin', [], 'erin-key', 'erin-version')], [], 'Trip'));

    await cache.deleteExcept([]);

    const chat = await sut.getChatWithMembers('group-1');
    expect(chat.members[0].profile?.name).toBe('Erin');
    expect(await cache.get('gone-version')).toBeNull();
});
