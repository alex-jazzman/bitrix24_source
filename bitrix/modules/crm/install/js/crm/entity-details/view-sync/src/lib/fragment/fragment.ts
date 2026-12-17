import { Dom, load, Runtime, Tag, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

export const FRAGMENT_READY_EVENT = 'BX.Crm.EntityDetails.ViewSync:onFragmentReady';
export const FRAGMENT_READY_TIMEOUT = 5000;

export type FragmentAssets = {
	js?: string[],
	css?: string[],
	string?: string[],
};

export type Fragment = {
	id: string,
	html: string,
	assets?: FragmentAssets,
};

export class FragmentError extends Error
{
	constructor(message: string)
	{
		super(message);
		this.name = 'FragmentError';
	}
}

export async function loadFragmentAssets(fragments: Fragment[]): Promise<void>
{
	const urls: Array<string | { url: string, ext: string }> = [];
	const strings: string[] = [];
	fragments.forEach((fragment: Fragment) => {
		const assets = fragment.assets ?? {};
		(assets.css ?? []).forEach((url: string) => urls.push({ url, ext: 'css' }));
		(assets.js ?? []).forEach((url: string) => urls.push(url));
		strings.push(...(assets.string ?? []));
	});

	if (urls.length > 0)
	{
		await new Promise((resolve: (value?: unknown) => void, reject: (reason: Error) => void) => {
			load(urls, resolve, document, () => reject(new FragmentError('Fragment assets are not loaded')));
		});
	}

	// without a node Runtime.html only runs the assets of the string
	const runAssets = Runtime.html as (node: HTMLElement | null, html: string) => Promise<void>;
	await Promise.all(strings.map((value: string) => runAssets(null, value)));
}

function getReadyId(event: BaseEvent): string | null
{
	// the event may be sent by EventEmitter.emit with {id} or by BX.onCustomEvent with [{id}]
	const data = event.getData();
	const payload = Type.isArray(data) ? data[0] : data;

	return Type.isStringFilled(payload?.id) ? payload.id : null;
}

// Runtime.html swallows errors of inline scripts: a fragment that hasn't reported its BX.ready in time fails
export async function mountFragment(
	fragment: Fragment,
	target: HTMLElement,
	timeout: number = FRAGMENT_READY_TIMEOUT,
): Promise<void>
{
	let resolveReady: () => void = () => {};

	let rejectReady: (reason: Error) => void = () => {};

	const ready = new Promise<void>((resolve: () => void, reject: (reason: Error) => void) => {
		resolveReady = resolve;
		rejectReady = reject;
	});
	// the timeout may come while the markup is still being inserted, it is awaited below
	ready.catch(() => {});

	// registered before the markup: on a ready page BX.ready runs at once, the event can come right away
	const onReady = (event: BaseEvent): void => {
		if (getReadyId(event) === fragment.id)
		{
			resolveReady();
		}
	};
	EventEmitter.subscribe(FRAGMENT_READY_EVENT, onReady);
	const timer = setTimeout(() => rejectReady(new FragmentError(`Fragment ${fragment.id} is not ready`)), timeout);

	try
	{
		// the old node goes before the scripts of the new one run: they look their nodes up by id
		const container = Tag.render`<div></div>`;
		Dom.replace(target, container);
		await Runtime.html(container, fragment.html);
		await ready;
		const range = document.createRange();
		range.selectNodeContents(container);
		container.replaceWith(range.extractContents());
	}
	finally
	{
		EventEmitter.unsubscribe(FRAGMENT_READY_EVENT, onReady);
		clearTimeout(timer);
	}
}
