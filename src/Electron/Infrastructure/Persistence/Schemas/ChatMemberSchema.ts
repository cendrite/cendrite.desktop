import {ChatMember} from "#electron/Domain/Entities/ChatMember";
import {EntitySchema} from "typeorm";
import {BaseSchema} from "./BaseSchema.js";
import {Friend} from "#electron/Domain/Aggregates/Friend";
import { Chat } from "#electron/Domain/Aggregates/Chat";

export const ChatMemberSchema = new EntitySchema<ChatMember>({
    name: "ChatMember",
    target: ChatMember,
    columns: {
        ...BaseSchema.columns,
        id: {
            type: "uuid",
            primary: true,
        },
        privilege: {
            type: "integer",
        },
        displayName: {
            type: "text",
            nullable: true
        },
        // Nullable because synchronize cannot add a non-null column to a populated table; it is backfilled on startup.
        userTag: {
            type: "text",
            nullable: true
        },
        connectionIds: {
            type: "simple-json",
            nullable: true
        },
        profileKey: {
            type: "text",
            nullable: true
        },
        profileVersion: {
            type: "text",
            nullable: true
        }
    },
    relations: {
        friend: {
            target: () => Friend,
            type: "many-to-one",
            joinColumn: true,
            cascade: true,
            nullable: true,
            // Deleting a friend must not delete them from every group chat, so the link is cleared instead.
            onDelete: "SET NULL",
            eager: true,
        },
        chat: {
            target: () => Chat,
            type: "many-to-one",
            inverseSide: "members",
            joinColumn: true,
            onDelete: "CASCADE",
            eager: false,
        }
    }
})
