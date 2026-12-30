import React from 'react';
import { useCallback } from 'react';
import { ChatService } from '../Services/ChatService';
import { useChatContext } from '@/React/Context/Chat/ChatContext';
import { ChatViewModel } from '@/React/Models/ChatViewModel';
import { ChatActionType } from '@/React/Context/Chat/ChatReducer';
import { useHomePage } from '@/React/Context/HomePage/HomePageContext';
import { HomePageActionType } from '@/React/Context/HomePage/HomePageReducer';
import { useNotifications } from '@/React/Context/Notification/NotificationContext';
import { NotificationActionType } from '@/React/Context/Notification/NotificationReducer';
import { MuteChatCommand } from '@/Shared/Chat/MuteChat';

export function useChatSettings() {
    const chatService = React.useMemo(() => new ChatService(), []);
    const { chatDispatch } = useChatContext();
    const { homeDispatch } = useHomePage();
    const { notificationDispatch } = useNotifications();

    const removeChat = useCallback(
        (chat: ChatViewModel) => {
            chatDispatch({ type: ChatActionType.RemoveChat, payload: chat });
            chatDispatch({ type: ChatActionType.ClearActiveChat });
            homeDispatch({ type: HomePageActionType.Clear });
            notificationDispatch({ type: NotificationActionType.RemoveChat, payload: { chatId: chat.id } });
        },
        [chatDispatch, homeDispatch, notificationDispatch],
    );

    const deleteChat = useCallback(
        async (chat: ChatViewModel) => {
            await chatService.deleteChat(chat.id);
            removeChat(chat);
        },
        [chatService, removeChat],
    );

    const leaveGroup = useCallback(
        async (chat: ChatViewModel, successorTag: string | null): Promise<string | null> => {
            const leaveError = await chatService.leaveGroup(chat.id, successorTag);
            if (!leaveError) removeChat(chat);

            return leaveError;
        },
        [chatService, removeChat],
    );

    const deleteGroup = useCallback(
        async (chat: ChatViewModel): Promise<string | null> => {
            const deleteError = await chatService.deleteGroup(chat.id);
            if (!deleteError) removeChat(chat);

            return deleteError;
        },
        [chatService, removeChat],
    );

    const muteChat = useCallback(
        async (chatId: string, muted: boolean) => {
            const result = await window.electron.sendRequestAsync(new MuteChatCommand(chatId, muted));
            if (!result.success) {
                console.error('Failed to change mute', result.errorMessage);
                return;
            }

            chatDispatch({ type: ChatActionType.SetMuted, payload: { chatIds: result.data } });
        },
        [chatDispatch],
    );

    const archiveChat = useCallback((_chatId: string) => {
        // Implementation for archiving a chat
    }, []);

    const setMessageTtl = useCallback((_chatId: string, _ttl: number) => {
        // Implementation for setting message TTL
    }, []);

    return { deleteChat, leaveGroup, deleteGroup, muteChat, archiveChat, setMessageTtl };
}
