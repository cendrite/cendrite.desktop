import { useCallback } from 'react';
import { ChatViewModel } from '@/React/Models/ChatViewModel';
import { ChatAction, ChatActionType } from './ChatReducer';
import { NotificationActionType } from '../Notification/NotificationReducer';
import { useContacts } from '../Contacts/ContactContext';
import { useNotifications } from '../Notification/NotificationContext';
import { getChat, getChatByMemberId } from './ChatSelectors';
import { useUser } from '../User/UserContext';
import { ChatService } from '@/React/Common/Services/ChatService';
import React from 'react';
import { HomePageAction, HomePageActionType } from '../HomePage/HomePageReducer';
import { MessageViewModel } from '@/React/Models/MessageViewModel';
import { ChangeEvent } from '@/Shared/Events/ChangeEvent';
import { FriendDeletedEvent } from '@/Shared/Events/EventData';
import { ChangeEventType } from '@/Shared/Events/ChangeEventType';
import { useMessageEdit, useSignalEvent } from '@/React/Common/Utilities';

export function useChatEvents(
    chats: ChatViewModel[],
    activeChatId: string | null,
    chatDispatch: React.Dispatch<ChatAction>,
    homeDispatch: React.Dispatch<HomePageAction>,
) {
    const { contacts } = useContacts();
    const { notificationDispatch } = useNotifications();
    const { user } = useUser();
    const chatService = React.useMemo(() => new ChatService(), []);

    const handleFriendDeleted = useCallback(
        (evt: ChangeEvent<FriendDeletedEvent>) => {
            const chat = getChatByMemberId(chats, evt.data.tag);
            if (!chat) return;
            chatDispatch({ type: ChatActionType.RemoveChat, payload: chat });
            homeDispatch({ type: HomePageActionType.Clear });
        },
        [chats, chatDispatch, homeDispatch],
    );

    const receiveMessage = useCallback(
        async (evt: Extract<EventMessage, { kind: 'message' }>) => {
            let chat = getChat(chats, evt.message.chatId);
            if (!chat) {
                const loaded = await chatService.getChats(contacts);
                chat = loaded.find((c) => c.id === evt.message.chatId) ?? null;
                if (!chat) return;
                chatDispatch({ type: ChatActionType.AddChat, payload: chat });
            } else {
                chatDispatch({
                    type: ChatActionType.AddMessage,
                    payload: MessageViewModel.mapFromContract(evt.message),
                });
            }

            if (activeChatId !== chat.id && !user?.IsUserConnectionId(evt.message.senderId)) {
                notificationDispatch({ type: NotificationActionType.AddChat, payload: { chatId: chat.id } });
            }
        },
        [activeChatId, chats, chatDispatch, contacts, notificationDispatch, user, chatService],
    );

    const handleDeliveryStatusUpdate = useCallback(
        (evt: Extract<EventMessage, { kind: 'deliveryStatus' }>) => {
            chatDispatch({
                type: ChatActionType.UpdateMessageDeliveryStatus,
                payload: { chatId: evt.chatId, messageIds: evt.messageIds, status: evt.status },
            });
        },
        [chatDispatch],
    );

    const handleGroupChanged = useCallback(
        async (evt: Extract<EventMessage, { kind: 'groupChanged' }>) => {
            const loaded = await chatService.getChats(contacts);
            const chat = loaded.find((c) => c.id === evt.groupId);
            if (!chat) return;

            chatDispatch({ type: ChatActionType.AddChat, payload: chat });
            chatDispatch({ type: ChatActionType.SyncGroup, payload: chat });
        },
        [chatDispatch, chatService, contacts],
    );

    const handleGroupRemoved = useCallback(
        (evt: Extract<EventMessage, { kind: 'groupRemoved' }>) => {
            const chat = getChat(chats, evt.groupId);
            if (!chat) return;

            if (activeChatId === chat.id) homeDispatch({ type: HomePageActionType.Clear });
            notificationDispatch({ type: NotificationActionType.RemoveChat, payload: { chatId: chat.id } });
            chatDispatch({ type: ChatActionType.RemoveChat, payload: chat });
        },
        [activeChatId, chats, chatDispatch, homeDispatch, notificationDispatch],
    );

    const handleMutesChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'mutesChanged' }>) => {
            chatDispatch({ type: ChatActionType.SetMuted, payload: { chatIds: evt.chatIds } });
        },
        [chatDispatch],
    );

    const handleProfilesChanged = useCallback(
        (evt: Extract<EventMessage, { kind: 'profilesChanged' }>) => {
            chatDispatch({ type: ChatActionType.SetProfiles, payload: evt.profiles });
        },
        [chatDispatch],
    );

    useMessageEdit('profilesChanged', handleProfilesChanged);
    useMessageEdit('mutesChanged', handleMutesChanged);
    useMessageEdit('groupRemoved', handleGroupRemoved);
    useMessageEdit('groupChanged', handleGroupChanged);
    useMessageEdit('deliveryStatus', handleDeliveryStatusUpdate);
    useMessageEdit('message', receiveMessage);
    useSignalEvent<FriendDeletedEvent>(ChangeEventType.FriendRemoved, handleFriendDeleted);
}
