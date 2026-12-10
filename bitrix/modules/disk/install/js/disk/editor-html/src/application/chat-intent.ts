import { Type } from 'main.core';

const PARAMETER = 'diskHtmlChatIntent';
const STORAGE_PREFIX = 'disk.html-chat-intent.';
const TTL = 60000;

type ChatIntent = { version: number, fileId: number, nonce: string, createdAt: number };

export function createHtmlChatIntent(editUrl: string, fileId: number): { url: string, cancel(): void }
{
	const url = new URL(editUrl, window.location.href);
	if (
		!['http:', 'https:'].includes(url.protocol)
		|| url.origin !== window.location.origin
		|| !Number.isSafeInteger(fileId)
		|| fileId <= 0
	)
	{
		throw new TypeError('Invalid HTML chat transition.');
	}

	const storage = window.sessionStorage;
	removeExpired(storage);
	const nonce = [...window.crypto.getRandomValues(new Uint8Array(16))]
		.map((value: number): string => value.toString(16).padStart(2, '0')).join('')
	;
	const key = STORAGE_PREFIX + nonce;
	const record: ChatIntent = { version: 1, fileId, nonce, createdAt: Date.now() };
	storage.setItem(key, JSON.stringify(record));
	const fragment = withoutMarker(url.hash);
	url.hash = `${fragment}${fragment ? '&' : ''}${PARAMETER}=${nonce}`;

	return {
		url: url.href,
		cancel(): void
		{
			try
			{
				storage.removeItem(key);
			}
			catch
			{
				// An inaccessible record expires without being consumed.
			}
		},
	};
}

export function consumeHtmlChatIntent(fileId: number): boolean
{
	try
	{
		const url = new URL(window.location.href);
		const fragment = new URLSearchParams(url.hash.slice(1));
		const nonce = fragment.get(PARAMETER);
		if (nonce === null)
		{
			removeExpired(window.sessionStorage);

			return false;
		}

		url.hash = withoutMarker(url.hash);
		window.history.replaceState(window.history.state, '', url.href);
		const storage = window.sessionStorage;
		const key = STORAGE_PREFIX + nonce;
		const value = storage.getItem(key);
		storage.removeItem(key);
		removeExpired(storage);
		const record = readRecord(value);

		return record !== null
			&& record.version === 1
			&& record.nonce === nonce
			&& record.fileId === fileId
			&& Number.isSafeInteger(fileId)
			&& fileId > 0
			&& isCurrent(record)
		;
	}
	catch
	{
		return false;
	}
}

function isCurrent(record: ChatIntent): boolean
{
	const age = Date.now() - record.createdAt;

	return Number.isFinite(record.createdAt) && age >= 0 && age < TTL;
}

function readRecord(value: string | null): ChatIntent | null
{
	try
	{
		const record = JSON.parse(value ?? 'null');

		return Type.isPlainObject(record) ? record as ChatIntent : null;
	}
	catch
	{
		return null;
	}
}

function removeExpired(storage: Storage): void
{
	for (let index = storage.length - 1; index >= 0; index--)
	{
		const key = storage.key(index);
		if (key?.startsWith(STORAGE_PREFIX))
		{
			const record = readRecord(storage.getItem(key));
			if (record === null || !isCurrent(record))
			{
				storage.removeItem(key);
			}
		}
	}
}

function withoutMarker(hash: string): string
{
	return hash.slice(1).split('&').filter((part: string): boolean => {
		return !new URLSearchParams(part).has(PARAMETER);
	}).join('&');
}
