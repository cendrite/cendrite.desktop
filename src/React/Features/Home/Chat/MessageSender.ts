import { ChatMemberViewModel } from '@/React/Models/ChatMemberViewModel.ts';
import { ChatViewModel } from '@/React/Models/ChatViewModel.ts';
import { MessageViewModel } from '@/React/Models/MessageViewModel.ts';

interface Sender {
    key: string;
    name: string | undefined;
}

function findMember(chat: ChatViewModel, senderId: string): ChatMemberViewModel | undefined {
    return chat.chatMembers.find((member) => member.devices.includes(senderId));
}

function senderOf(chat: ChatViewModel, message: MessageViewModel): Sender {
    const member = findMember(chat, message.senderId);

    return { key: member?.userTag ?? message.senderId, name: member?.name ?? message.senderName ?? undefined };
}

export function senderNameFor(chat: ChatViewModel, index: number, isMine: (senderId: string) => boolean): string | undefined {
    const message = chat.messages[index];
    if (!chat.isGroup || isMine(message.senderId)) return undefined;

    const sender = senderOf(chat, message);
    const previous = chat.messages[index - 1];
    if (!previous || isMine(previous.senderId)) return sender.name;

    const previousSender = senderOf(chat, previous);
    const sameSender = previousSender.key === sender.key && previousSender.name === sender.name;

    return sameSender ? undefined : sender.name;
}
