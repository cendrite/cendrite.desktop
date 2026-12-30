import { describe, expect, test, vi } from 'vitest';
import { AxiosRequestConfig } from 'axios';
import { ProfileClient } from '../../../../../src/Electron/Infrastructure/Clients/ProfileClient.js';
import { ApiClient } from '../../../../../src/Electron/Infrastructure/Clients/Base/ApiClient.js';
import { ProfileResponse } from '../../../../../src/Electron/Application/Contracts/Providers/IProfileProvider.js';
import { Result } from '../../../../../src/Shared/Result/Result.js';

const VERSION = 'a'.repeat(64);

function fakeClient(status: number, headers: Record<string, string> = {}, data: unknown = { ciphertext: 'cipher', avatar: 'picture' }) {
    const calls: AxiosRequestConfig[] = [];

    const client = {
        requestConduit: vi.fn((config: AxiosRequestConfig) => {
            calls.push(config);
            return Promise.resolve(Result.success({ status, headers, data }));
        }),
    } as unknown as ApiClient;

    return { calls, sut: new ProfileClient(client, {} as ApiClient) };
}

describe('getProfile', () => {
    test('asks without a condition when nothing is cached and stores the etag the server sends', async () => {
        const { calls, sut } = fakeClient(200, { etag: '"server-etag"' });

        const result = await sut.getProfile(VERSION, null);

        expect(calls[0]).toMatchObject({ method: 'GET', url: VERSION, headers: {} });
        expect(result.success && result.data).toEqual(new ProfileResponse('cipher', 'picture', 'server-etag', false));
    });

    test('sends the cached etag quoted and accepts not modified', async () => {
        const { calls, sut } = fakeClient(304, {}, '');

        const result = await sut.getProfile(VERSION, 'cached-etag');

        expect(calls[0].headers).toEqual({ 'If-None-Match': '"cached-etag"' });
        expect(calls[0].validateStatus!(304)).toBe(true);
        expect(result.success && result.data).toEqual(new ProfileResponse('', null, 'cached-etag', true));
    });

    test('reads the full profile from a server that ignores the condition', async () => {
        const { sut } = fakeClient(200);

        const result = await sut.getProfile(VERSION, 'cached-etag');

        expect(result.success && result.data).toEqual(new ProfileResponse('cipher', 'picture', null, false));
    });
});
