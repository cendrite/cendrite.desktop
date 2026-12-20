import React, { useState } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useNavigate } from 'react-router-dom';
import Button from '@/React/Common/Components/Button/Button.tsx';
import { DeleteAccountCommand } from '@/Shared/Authentication/DeleteAccount.ts';

interface DeleteAccountModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const DeleteAccountModal: React.FC<DeleteAccountModalProps> = ({ isOpen, onClose }) => {
    const navigate = useNavigate();
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);

    const close = () => {
        if (pending) return;
        setFailed(false);
        onClose();
    };

    const handleDelete = async () => {
        setPending(true);
        setFailed(false);

        const result = await window.electron.sendRequestAsync(new DeleteAccountCommand());

        setPending(false);

        if (!result.success) {
            setFailed(true);
            return;
        }

        navigate('/logout', { replace: true, state: { deleted: true } });
    };

    return (
        <Dialog open={isOpen} onClose={close} className="relative z-[1010]">
            <DialogBackdrop className="fixed inset-0 bg-scrim/80" />

            <div className="fixed inset-0 flex items-center justify-center p-4">
                <DialogPanel className="w-[380px] rounded-xl bg-surface px-6 py-8 text-fg shadow-lg">
                    <div className="text-center">
                        <DialogTitle className="text-lg font-semibold">Delete account</DialogTitle>
                        <p className="mt-2 text-sm text-fg-subtle">
                            You will leave every group, and your account, devices, profile and messages will be deleted
                            everywhere. Every device will be signed out. This cannot be undone.
                        </p>

                        {failed && <p className="mt-3 text-sm text-danger-fg">Could not delete the account. Check your connection and try again.</p>}
                    </div>

                    <div className="mt-8 flex justify-center space-x-4">
                        <Button onClick={close} disabled={pending}>
                            Cancel
                        </Button>
                        <Button variant="danger" onClick={handleDelete} disabled={pending}>
                            {pending ? 'Deleting…' : 'Delete'}
                        </Button>
                    </div>
                </DialogPanel>
            </div>
        </Dialog>
    );
};

export default DeleteAccountModal;
