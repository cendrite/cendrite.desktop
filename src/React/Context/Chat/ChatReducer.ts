import { ChatViewModel } from '@/React/Models/ChatViewModel.ts';
import { MessageViewModel } from '@/React/Models/MessageViewModel.ts';
import { DeliveryStatus } from '@/Shared/Enums/DeliveryStatus.ts';
import { ChatState } from './ChatContext.tsx';
import { unknownAction } from '../unknownAction.ts';
import { ChatMemberViewModel } from '@/React/Models/ChatMemberViewModel.ts';
import { ProfileContract } from '@/Shared/Models/ProfileContract.ts';

export enum ChatActionType {
    Init = -1,
    AddChat = 0,
    RemoveChat = 1,
    AddMessage = 2,
    RemoveMessage = 3,
    UpdateMessage = 4,
    UpdateChat = 5,
    SetMuted = 6,
    MarkAsRead = 8,
    Clear = 9,
    SetActiveChat = 10,
    ClearActiveChat = 11,
    PrependMessages = 12,
    UpdateMessageDeliveryStatus = 13,
    SyncGroup = 14,
    SetProfiles = 15,
}

export type ChatAction =
    | { type: ChatActionType.Init; payload: ChatViewModel[] }
    | { type: ChatActionType.AddChat; payload: ChatViewModel }
    | { type: ChatActionType.RemoveChat; payload: ChatViewModel }
    | { type: ChatActionType.AddMessage; payload: MessageViewModel }
    | { type: ChatActionType.RemoveMessage; payload: MessageViewModel }
    | { type: ChatActionType.UpdateMessage; payload: MessageViewModel }
    | { type: ChatActionType.PrependMessages; payload: { chatId: string; messages: MessageViewModel[] } }
    | { type: ChatActionType.UpdateChat; payload: ChatViewModel }
    | { type: ChatActionType.SetMuted; payload: { chatIds: string[] } }
    | { type: ChatActionType.MarkAsRead; payload: { chatId: string; messagesIds: string[] } }
    | { type: ChatActionType.SetActiveChat; payload: { chatId: string } }
    | { type: ChatActionType.ClearActiveChat }
    | { type: ChatActionType.Clear }
    | {
        type: ChatActionType.UpdateMessageDeliveryStatus;
        payload: { chatId: string; messageIds: string[]; status: DeliveryStatus };
    }
    | { type: ChatActionType.SyncGroup; payload: ChatViewModel }
    | { type: ChatActionType.SetProfiles; payload: ProfileContract[] };

export const chatReducer = (state: ChatState, action: ChatAction): ChatState => {
    switch (action.type) {
        case ChatActionType.Init:
            return { ...state, chats: action.payload };

        case ChatActionType.SetActiveChat:
            return { ...state, activeChatId: action.payload.chatId };

        case ChatActionType.ClearActiveChat:
            return { ...state, activeChatId: null };

        case ChatActionType.AddChat:
            if (state.chats.some((c) => c.id === action.payload.id)) return state;
            return { ...state, chats: [...state.chats, action.payload] };

        case ChatActionType.SetMuted:
            return {
                ...state,
                chats: state.chats.map((chat) => {
                    const muted = action.payload.chatIds.includes(chat.id);
                    if (chat.muted === muted) return chat;

                    return new ChatViewModel(chat.id, chat.chatMembers, chat.messages, chat.isGroup, chat.groupName, muted, chat.mutedTimer);
                }),
            };

        case ChatActionType.SetProfiles:
            return {
                ...state,
                chats: state.chats.map((chat) => {
                    const changed = chat.chatMembers.some((member) => !member.contact && action.payload.some((profile) => profile.tag === member.userTag));
                    if (!changed) return chat;

                    const members = chat.chatMembers.map((member) => {
                        const profile = member.contact ? undefined : action.payload.find((candidate) => candidate.tag === member.userTag);
                        return profile
                            ? new ChatMemberViewModel(member.id, member.privilege, profile.username, member.userTag, member.connectionIds, null, profile.avatarKey)
                            : member;
                    });

                    return new ChatViewModel(chat.id, members, chat.messages, chat.isGroup, chat.groupName, chat.muted, chat.mutedTimer);
                }),
            };

        case ChatActionType.SyncGroup:
            return {
                ...state,
                chats: state.chats.map((chat) =>
                    chat.id === action.payload.id
                        ? new ChatViewModel(chat.id, action.payload.chatMembers, chat.messages, chat.isGroup, action.payload.groupName, chat.muted, chat.mutedTimer)
                        : chat,
                ),
            };

        case ChatActionType.RemoveChat: {
            const chats = state.chats.filter((c) => c.id !== action.payload.id);
            const activeChatId = state.activeChatId === action.payload.id ? null : state.activeChatId;
            return { ...state, chats, activeChatId };
        }

        case ChatActionType.AddMessage: {
            const m = action.payload;
            const chats = state.chats.map((chat) => {
                if (chat.id !== m.chatId) return chat;
                if (chat.messages.some((x) => x.id === m.id)) return chat;
                const later = chat.messages.findIndex((x) => x.date.getTime() > m.date.getTime());
                const index = later === -1 ? chat.messages.length : later;
                return new ChatViewModel(
                    chat.id,
                    chat.chatMembers,
                    [...chat.messages.slice(0, index), m, ...chat.messages.slice(index)],
                    chat.isGroup,
                    chat.groupName,
                    chat.muted,
                    chat.mutedTimer,
                );
            });
            return { ...state, chats };
        }

        case ChatActionType.PrependMessages: {
            const { chatId, messages } = action.payload;
            const chats = state.chats.map((chat) => {
                if (chat.id !== chatId) return chat;
                const existingIds = new Set(chat.messages.map((m) => m.id));
                const newMessages = messages.filter((m) => !existingIds.has(m.id));
                if (newMessages.length === 0) return chat;
                return new ChatViewModel(
                    chat.id,
                    chat.chatMembers,
                    [...newMessages, ...chat.messages],
                    chat.isGroup,
                    chat.groupName,
                    chat.muted,
                    chat.mutedTimer,
                );
            });
            return { ...state, chats };
        }

        case ChatActionType.MarkAsRead: {
            const chatId = action.payload.chatId;
            const chats = state.chats.map((chat) => {
                if (chat.id !== chatId) return chat;

                const updatedMessages = chat.messages.map((msg) => {
                    const shouldMark = action.payload.messagesIds.includes(msg.id);

                    return shouldMark
                        ? new MessageViewModel(
                            msg.id,
                            msg.chatId,
                            msg.senderId,
                            msg.text,
                            msg.date,
                            msg.media,
                            DeliveryStatus.Read,
                            msg.messageToken,
                            msg.senderName,
                        )
                        : msg;
                });

                return new ChatViewModel(
                    chat.id,
                    chat.chatMembers,
                    updatedMessages,
                    chat.isGroup,
                    chat.groupName,
                    chat.muted,
                    chat.mutedTimer,
                );
            });

            return { ...state, chats };
        }

        case ChatActionType.UpdateMessageDeliveryStatus: {
            const { chatId, messageIds, status } = action.payload;
            const chats = state.chats.map((chat) => {
                if (chat.id !== chatId) return chat;

                const updatedMessages = chat.messages.map((msg) => {
                    if (!messageIds.includes(msg.id)) return msg;

                    return new MessageViewModel(
                        msg.id,
                        msg.chatId,
                        msg.senderId,
                        msg.text,
                        msg.date,
                        msg.media,
                        status,
                        msg.messageToken,
                        msg.senderName,
                    );
                });

                return new ChatViewModel(
                    chat.id,
                    chat.chatMembers,
                    updatedMessages,
                    chat.isGroup,
                    chat.groupName,
                    chat.muted,
                    chat.mutedTimer,
                );
            });

            return { ...state, chats };
        }

        case ChatActionType.Clear:
            return { chats: [], activeChatId: null };

        default:
            return unknownAction('ChatReducer', action);
    }
};
