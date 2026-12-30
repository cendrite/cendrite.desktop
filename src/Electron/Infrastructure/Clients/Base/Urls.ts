export const API_URLS = {
    IDENTITY: {
        AUTH: 'https://api.c1.cendrite.com/api/identity',
        USER: {
            BASE: 'https://api.c1.cendrite.com/api/identity/user',
        },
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
