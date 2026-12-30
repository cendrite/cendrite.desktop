import { Message } from '../Entities/Message.js';
import { ChatMember } from '../Entities/ChatMember.js';
import { ChatSetting } from '../Entities/ChatSetting.js';

export class Chat {
    id: string;
    groupName: string | null;
    members: ChatMember[];
    messages: Message[];
    messageTtl: number | null;
    setting!: ChatSetting | null;
    listed: boolean;

    constructor(
        id: string,
        members: ChatMember[],
        messages: Message[],
        groupName: string | null = null,
        messageTtl: number = 0,
        listed: boolean = true,
    ) {
        this.id = id;
        this.members = members;
        this.groupName = groupName;
        this.messageTtl = messageTtl;
        this.listed = listed;
        this.messages = messages;
    }
}
