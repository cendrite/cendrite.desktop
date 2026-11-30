import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { ChatViewModel } from '@/React/Models/ChatViewModel.ts';
import { ChatService } from '@/React/Common/Services/ChatService.ts';
import { MediaService } from '@/React/Common/Services/MediaService.ts';
import { MediaType } from '@/Shared/Files/GetMedia.ts';
import GroupAvatar from '@/React/Common/Components/Avatar/GroupAvatar.tsx';
import { renderGroupPicture } from '@/React/Common/Components/Avatar/GroupPicture.ts';
import Button from '@/React/Common/Components/Button/Button.tsx';

interface GroupPictureModalProps {
    chat: ChatViewModel;
    isOpen: boolean;
    onClose: () => void;
}

const GroupPictureModal: React.FC<GroupPictureModalProps> = ({ chat, isOpen, onClose }) => {
    const chatService = useMemo(() => new ChatService(), []);
    const mediaService = useMemo(() => new MediaService(), []);
    const [selected, setSelected] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setSelected(null);
        setError(null);
    }, [isOpen, chat.id]);

    const close = () => {
        if (!pending) onClose();
    };

    const choose = async () => {
        setError(null);

        const [media] = await mediaService.getLocalMedia(MediaType.Image);
        if (!media) return;

        try {
            setSelected(await renderGroupPicture(media.getBlob()));
        } catch (e) {
            console.error(e);
            setError('This picture cannot be used');
        }
    };

    const save = async (picture: string | null) => {
        setPending(true);
        setError(null);

        const saveError = await chatService.setGroupPicture(chat.id, picture);

        setPending(false);

        if (saveError) {
            setError(saveError);
            return;
        }

        onClose();
    };

    return (
        <Dialog open={isOpen} onClose={close} className="relative z-[1200]">
            <DialogBackdrop className="fixed inset-0 bg-scrim/80" />

            <div className="fixed inset-0 flex items-center justify-center p-4">
                <DialogPanel className="w-[380px] rounded-xl bg-surface p-6 text-fg shadow-lg">
                    <DialogTitle className="mb-5 text-sm font-medium text-fg-muted">Group picture</DialogTitle>

                    <div className="flex flex-col items-center gap-4">
                        <GroupAvatar
                            className="h-24 w-24"
                            picture={selected ?? chat.groupPicture}
                            members={chat.chatMembers}
                            name={chat.displayName}
                        />
                        <div className="flex space-x-3">
                            <Button onClick={choose} disabled={pending}>
                                Upload a photo
                            </Button>
                            {chat.groupPicture && !selected && (
                                <Button variant="danger" onClick={() => save(null)} disabled={pending}>
                                    Remove
                                </Button>
                            )}
                        </div>
                    </div>

                    {error && <p className="mt-3 text-center text-sm text-danger-fg">{error}</p>}

                    <div className="mt-6 flex justify-end space-x-3">
                        <Button onClick={close} disabled={pending}>
                            Cancel
                        </Button>
                        <Button variant="primary" onClick={() => save(selected)} disabled={!selected || pending}>
                            {pending ? 'Saving…' : 'Save'}
                        </Button>
                    </div>
                </DialogPanel>
            </div>
        </Dialog>
    );
};

export default GroupPictureModal;
