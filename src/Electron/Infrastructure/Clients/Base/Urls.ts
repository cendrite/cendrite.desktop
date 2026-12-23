export const API_URLS = {
    USER: 'https://api.c1.cendrite.com/api/profile',
    USER_MANAGEMENT: {
        GET_PROFILE: 'https://api.c1.cendrite.com/api/profile',
        GET_BY_TAG: 'https://api.c1.cendrite.com/api/profile/tag',
        UPDATE_AVATAR: 'https://api.c1.cendrite.com/api/profile/avatar',
        GET_AVATAR: 'https://api.c1.cendrite.com/api/profile/avatar',
        GET_FRIENDS: 'https://api.c1.cendrite.com/api/friend/list',
    },
    IDENTITY: {
        AUTH: 'https://api.c1.cendrite.com/api/identity',
        USER: {
            BASE: 'https://api.c1.cendrite.com/api/identity/user',
        },
    },
    FRIEND: {
        BASE: 'https://api.c1.cendrite.com/api/friend',
    },
    LEDGER: {
        BASE: 'https://api.c1.cendrite.com/api/ledger/streams',
    },
    PROFILE: {
        BASE: 'https://api.c1.cendrite.com/api/profile',
    },
    ACCOUNT_STORE: {
        BASE: 'https://api.c1.cendrite.com/api/store',
    },
    KEYSTORE: {
        BASE: 'https://api.c1.cendrite.com/api/keys',
        UPLOAD_OTPS: 'https://api.c1.cendrite.com/api/keys/otps',
    },
    MEDIA: {
        BASE: 'https://relay.c1.cendrite.com/api/media',
    },
    KLIPY: {
        BASE: 'https://api.klipy.com/api/v1',
        MEDIA_HOST_SUFFIXES: ['.klipy.com', '.klipy.co'],
    },
    PRIVACY_PASS: {
        ISSUER_DIRECTORY: 'https://api.c1.cendrite.com/.well-known/private-token-issuer-directory',
    },
};
