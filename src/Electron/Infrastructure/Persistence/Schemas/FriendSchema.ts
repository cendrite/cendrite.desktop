import {EntitySchema} from "typeorm";
import {Friend} from "#electron/Domain/Aggregates/Friend";
import { BaseSchema } from "./BaseSchema.js";
import {FriendConnectionId} from "#electron/Domain/Entities/FriendConnectionId";
import { ProfileCache } from "#electron/Domain/Entities/ProfileCache";

export const FriendSchema =new EntitySchema<Friend>({
    name: "Friend",
    target: Friend,
    columns: {
        ...BaseSchema.columns,
        id: {
            type: "text",
            primary: true,
        },
        profileKey: {
            type: "text"
        },
        profileVersion: {
            type: "text",
            default: ""
        }
    },
    relations: {
        profile: {
            target: () => ProfileCache,
            type: "many-to-one",
            joinColumn: { name: "profileVersion", referencedColumnName: "version" },
            createForeignKeyConstraints: false,
            persistence: false,
            nullable: true,
            eager: true,
        },
        connectionIds: {
            target: () => FriendConnectionId,
            type: "one-to-many",
            inverseSide: "friend",
            cascade: true,
            eager: true
        },
    }
});
