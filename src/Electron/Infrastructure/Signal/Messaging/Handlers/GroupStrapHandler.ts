import { IChatStore } from '#electron/Application/Contracts/Repositories/IChatStore';
import { IGroupKeyRepository } from '#electron/Application/Contracts/Repositories/IGroupKeyRepository';
import { IGroupRepository } from '#electron/Application/Contracts/Repositories/IGroupRepository';
import { IUserRepository } from '#electron/Application/Contracts/Repositories/IUserRepository';
import { IPump } from '#electron/Application/Contracts/Services/IPump';
import { Chat } from '#electron/Domain/Aggregates/Chat';
import { GroupEpochKey } from '#electron/Domain/Encryption/GroupEpochKey';
import { GroupWriteKey } from '#electron/Domain/Encryption/GroupWriteKey';
import { ChatMember } from '#electron/Domain/Entities/ChatMember';
import { Group } from '#electron/Domain/Entities/Group';
import { GroupLifecycle } from '#electron/Domain/Enums/GroupLifecycle';
import { GroupStrapPayload } from '#electron/Domain/Protocol/Payload';
import { publicKeyFromPrivate } from '#electron/Infrastructure/Crypto/LedgerCodec';
import { deriveProfileVersion } from '#electron/Infrastructure/Crypto/ProfileCodec';
import { v4 as uuid } from 'uuid';
import { IPayloadHandler, PayloadOutcome } from './IPayloadHandler.js';

export class GroupStrapHandler implements IPayloadHandler<GroupStrapPayload> {
    constructor(
        private readonly chatStore: IChatStore,
        private readonly userRepository: IUserRepository,
        private readonly groupRepository: IGroupRepository,
        private readonly groupKeyRepository: IGroupKeyRepository,
        private readonly writeKeySwapPump: IPump,
    ) { }

    public async handlePayload(senderId: string, payload: GroupStrapPayload): Promise<PayloadOutcome> {
        const existing = await this.chatStore.getChat(payload.groupId);
        if (existing) return PayloadOutcome.Handled;

        const user = await this.userRepository.get(true);

        if (!payload.members.some((member) => member.userTag === user.userTag)) {
            console.warn(`GroupStrapHandler: ${senderId} sent a group that does not list us, ignored`);
            return PayloadOutcome.Handled;
        }

        if (!payload.members.some((member) => member.connectionIds.includes(senderId))) {
            console.warn(`GroupStrapHandler: ${senderId} is not a member of ${payload.groupId}, ignored`);
            return PayloadOutcome.Handled;
        }

        const inviteKeyPrivate = Buffer.from(payload.inviteKeyPrivate, 'base64');

        await this.groupKeyRepository.saveWriteKey(
            new GroupWriteKey(payload.groupId, publicKeyFromPrivate(inviteKeyPrivate), inviteKeyPrivate, true),
        );

        for (const [index, epochKey] of payload.epochKeys.entries()) {
            await this.groupKeyRepository.saveEpochKey(
                new GroupEpochKey(payload.groupId, index + 1, Buffer.from(epochKey, 'base64')),
            );
        }

        const members = payload.members
            .filter((member) => member.userTag !== user.userTag)
            .map((member) =>
                ChatMember.createExternal(
                    uuid().toString(),
                    member.privilege,
                    member.userTag,
                    member.displayName,
                    member.connectionIds,
                    member.profileKey ?? null,
                    member.profileKey ? deriveProfileVersion(Buffer.from(member.profileKey, 'base64')) : null,
                ),
            );

        await this.chatStore.create(new Chat(payload.groupId, members, [], payload.groupName, 0, false, false));

        await this.groupRepository.create(
            new Group(
                payload.groupId,
                GroupLifecycle.Active,
                payload.version,
                Buffer.from(payload.headHash, 'base64'),
                payload.epochKeys.length,
                false,
                null,
                null,
                null,
                payload.members.find((member) => member.userTag === user.userTag)!.privilege,
            ),
        );

        this.writeKeySwapPump.notify();

        return PayloadOutcome.Handled;
    }
}
