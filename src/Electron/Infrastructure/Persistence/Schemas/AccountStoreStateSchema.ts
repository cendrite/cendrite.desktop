import { EntitySchema } from "typeorm";
import { BaseSchema } from "./BaseSchema.js";
import { AccountStoreState } from "#electron/Domain/Entities/AccountStoreState";

export const AccountStoreStateSchema = new EntitySchema<AccountStoreState>({
    name: "AccountStoreState",
    target: AccountStoreState,
    columns: {
        ...BaseSchema.columns,
        id: {
            type: "uuid",
            primary: true,
        },
        dataKey: {
            type: "text",
        },
        recoveryPublicKey: {
            type: "text",
        },
        version: {
            type: "integer",
        },
        documentHash: {
            type: "text",
            nullable: true,
        },
    },
});
