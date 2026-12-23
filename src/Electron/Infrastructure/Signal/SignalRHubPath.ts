
export type HubKey = keyof typeof HubPaths;

export const HubPaths = {
    ChangeEvents: "https://relay.c1.cendrite.com/change-eventhub",
    Messaging: "https://relay.c1.cendrite.com/message-hub",
} as const;

