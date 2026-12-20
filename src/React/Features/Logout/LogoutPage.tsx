import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import LoadingScreen from '@/React/Common/Components/Loading/LoadingScreen.tsx';
import { useUser } from '@/React/Context/User/UserContext.tsx';
import { useDeviceAlert } from '@/React/Context/DeviceAlert/DeviceAlertContext.tsx';
import { useDeviceLinkRequest } from '@/React/Context/DeviceLink/DeviceLinkRequestContext.tsx';
import { useAuthSession } from '@/React/Context/AuthSession/AuthSessionContext.tsx';
import { useContacts } from '@/React/Context/Contacts/ContactContext.tsx';
import { useChatContext } from '@/React/Context/Chat/ChatContext.tsx';
import { usePendingContacts } from '@/React/Context/PendingContact/PendingContactContext.tsx';
import { useNotifications } from '@/React/Context/Notification/NotificationContext.tsx';
import { AuthSessionActionType } from '@/React/Context/AuthSession/AuthSessionReducer.ts';
import { ContactActionType } from '@/React/Context/Contacts/ContactReducer.ts';
import { PendingContactActionType } from '@/React/Context/PendingContact/PendingContactReducer.ts';
import { ChatActionType } from '@/React/Context/Chat/ChatReducer.ts';
import { NotificationActionType } from '@/React/Context/Notification/NotificationReducer.ts';
import { UserActionType } from '@/React/Context/User/UserReducer.ts';
import { useHomePage } from '@/React/Context/HomePage/HomePageContext.tsx';
import { HomePageActionType } from '@/React/Context/HomePage/HomePageReducer.ts';
import { LogoutCommand } from '@/Shared/Authentication/Logout.ts';

const LogoutPage: React.FC = () => {
    const navigate = useNavigate();
    const state = useLocation().state as { revoked?: boolean; deleted?: boolean } | null;
    const revoked = state?.revoked === true;
    const deleted = state?.deleted === true;
    const { authSessionDispatch } = useAuthSession();
    const { contactDispatch } = useContacts();
    const { pendingContactDispatch } = usePendingContacts();
    const { chatDispatch } = useChatContext();
    const { notificationDispatch } = useNotifications();
    const { userDispatch, user } = useUser();
    const { homeDispatch } = useHomePage();
    const { dismiss: dismissDeviceAlert } = useDeviceAlert();
    const { clear: clearLinkRequest } = useDeviceLinkRequest();
    const timerRef = useRef<number | null>(null);

    useEffect(() => {
        if (!user) {
            navigate('/signup', { replace: true });
            return;
        }

        window.electron.sendRequestAsync(new LogoutCommand())
            .catch((err) => {
                console.error('Logout error:', err);
            })
            .finally(() => {
                const id = window.setTimeout(() => {
                    authSessionDispatch({ type: AuthSessionActionType.Clear });
                    contactDispatch({ type: ContactActionType.Clear });
                    pendingContactDispatch({ type: PendingContactActionType.Clear });
                    chatDispatch({ type: ChatActionType.Clear });
                    notificationDispatch({ type: NotificationActionType.Clear });
                    userDispatch({ type: UserActionType.Clear });
                    homeDispatch({ type: HomePageActionType.Clear });
                    dismissDeviceAlert();
                    clearLinkRequest();

                    navigate('/signup', { replace: true });
                }, 3000);

                timerRef.current = id;
            });

        return () => {
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
                timerRef.current = null;
            }
        };
    }, [
        user,
        navigate,
        homeDispatch,
        authSessionDispatch,
        contactDispatch,
        pendingContactDispatch,
        chatDispatch,
        notificationDispatch,
        userDispatch,
        dismissDeviceAlert,
        clearLinkRequest,
    ]);

    return (
        <LoadingScreen label="Signing out">
            {revoked && 'This device was removed from your account.'}
            {deleted && 'Your account was deleted.'}
        </LoadingScreen>
    );
};

export default LogoutPage;
