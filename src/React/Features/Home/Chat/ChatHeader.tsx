import React from 'react';
import { ChatViewModel } from '@/React/Models/ChatViewModel.ts';
import VoiceCallButton from '@/React/Common/Components/CommunicationButtons/VoiceCallButton.tsx';
import VideoCallButton from '@/React/Common/Components/CommunicationButtons/VideoCallButton.tsx';
import ChatSettingsMenu from './ChatSettingsMenu.tsx';
import Avatar from '@/React/Common/Components/Avatar/Avatar.tsx';
import CreateGroupButton from './CreateGroupButton.tsx';
import AvatarStack from '@/React/Common/Components/Avatar/AvatarStack.tsx';
import { CaretLeftIcon } from '@phosphor-icons/react';
import { useRefreshProfiles } from '@/React/Common/Hooks/ProfileRefresh.ts';

interface ChatHeaderProps {
    chat: ChatViewModel;
    onClose: () => void;
}

const ChatHeader: React.FC<ChatHeaderProps> = ({ chat, onClose }) => {
    const chatMember = chat.chatMembers[0];
    const friendId = chat.isGroup ? null : chatMember?.contact?.id;
    useRefreshProfiles(friendId ? [friendId] : []);

    return (
        <div className="flex items-center justify-between p-3 w-full">
            <div className="flex items-center">
                <button className="text-fg-subtle hover:text-fg-muted" onClick={onClose}>
                    <CaretLeftIcon className="w-6 h-6" />
                </button>

                {chat.isGroup ? (
                    <>
                        <AvatarStack className="w-7 h-7 ml-3" members={chat.chatMembers} />
                        <div className="flex flex-col ml-3">
                            <span className="text-fg text-sm">{chat.displayName}</span>
                            <span className="text-fg-subtle text-xs">{chat.chatMembers.length + 1} members</span>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="w-7 h-7 rounded-full flex items-center justify-center overflow-hidden ml-3">
                            <Avatar
                                className="w-full h-full"
                                AvatarKey={chatMember?.contact?.avatarKey ?? null}
                                Username={chatMember?.name ?? "?"}
                                Seed={chatMember?.userTag ?? "?"}
                            />
                        </div>

                        <span className="text-fg text-sm ml-3">
                            {chatMember.name}
                        </span>
                    </>
                )}
            </div>

            <div className="flex items-center space-x-2">
                {!chat.isGroup && chatMember.contact && (
                    <>
                        <VoiceCallButton contact={chatMember.contact} />
                        <VideoCallButton contact={chatMember.contact} />
                        <CreateGroupButton contact={chatMember.contact} />
                    </>
                )}
                <ChatSettingsMenu chat={chat} />
            </div>
        </div>
    );
};

export default ChatHeader;
