import { expect, test } from 'vitest';
import { GetChatsQueryHandler } from '#electron/Application/Features/Chat/Queries/GetChatsQueryhandler';
import { Chat } from '#electron/Domain/Aggregates/Chat';
import { Friend } from '#electron/Domain/Aggregates/Friend';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { ProfileCache } from '#electron/Domain/Entities/ProfileCache';
import { ChatPrivileges } from '#shared/Enums/ChatPrivileges';
import { GetChatsQuery } from '#shared/Chat/GetChats';

function friend(id: string, profileVersion: string): Friend {
    const f = new Friend();
    f.id = id;
    f.profileVersion = profileVersion;
    f.connectionIds = [];
    return f;
}

test('names friend members from the profile cache and others from their member name', async () => {
    const members = [
        ChatMember.create('m1', ChatPrivileges.Member, friend('bob', 'bob-version'), 'Bob'),
        ChatMember.create('m2', ChatPrivileges.Member, friend('dave', 'dave-version'), 'Dave'),
        ChatMember.createExternal('m3', ChatPrivileges.Member, 'carol', 'Carol'),
    ];
    const chatStore = { getChats: async () => [new Chat('chat-1', members, [])], getMessages: async () => [] };
    const profileCacheRepository = { getMany: async () => [new ProfileCache('bob-version', 'Bobby', null, 'bob-avatar', null, new Date())] };
    const sut = new GetChatsQueryHandler(chatStore as never, {} as never, { getIds: async () => [] } as never, profileCacheRepository as never, { getAll: async () => [] } as never);

    const result = await sut.handle(new GetChatsQuery(30, 20));

    expect(result.data![0].members.map((member) => [member.displayName, member.avatarKey])).toEqual([
        ['Bobby', 'bob-avatar'],
        ['Dave', null],
        ['Carol', null],
    ]);
});
