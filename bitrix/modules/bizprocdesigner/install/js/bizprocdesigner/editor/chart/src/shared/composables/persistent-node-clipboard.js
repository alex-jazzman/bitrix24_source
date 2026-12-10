import { Event, Type } from 'main.core';
import { watch } from 'ui.vue3';

const STORAGE_VERSION = 1;

function readContent(value)
{
	const saved = JSON.parse(value);
	const content = saved?.content;
	if (
		saved?.version !== STORAGE_VERSION
		|| !Array.isArray(content?.blocks)
		|| !Array.isArray(content?.connections)
		|| !content.blocks.every((block) => (
			Type.isString(block?.id)
			&& Type.isString(block?.type)
			&& Number.isFinite(block?.position?.x)
			&& Number.isFinite(block?.position?.y)
		))
		|| !content.connections.every((connection) => (
			Type.isString(connection?.id)
			&& Type.isString(connection?.sourceBlockId)
			&& Type.isString(connection?.targetBlockId)
		))
	)
	{
		return null;
	}

	return content;
}

function restoreContent(buffer, value)
{
	try
	{
		const content = readContent(value);
		if (content !== null)
		{
			buffer.setContent(content);
		}
	}
	catch
	{
		// Storage is optional: malformed data must not interrupt ordinary copy/paste.
	}
}

// Keep the editor's existing copy/paste pipeline, including its deep clones and new IDs.
// Only this consumer persists its buffer; unrelated diagram applications remain independent.
export function persistNodeClipboard(buffer, userId, browser = window, prepareContent = (content) => content)
{
	if (!userId || !/^[1-9]\d*$/.test(String(userId)))
	{
		return () => {};
	}

	const key = `bizprocdesigner.node-clipboard.v${STORAGE_VERSION}.${userId}`;
	let storage = null;
	try
	{
		storage = browser.localStorage;
	}
	catch
	{
		// Local copying still needs its editor-specific snapshot when storage is unavailable.
	}

	try
	{
		restoreContent(buffer, storage?.getItem(key));
	}
	catch
	{
		// Access may be denied even when the storage object itself is available.
	}

	let restoring = false;
	const stop = watch(() => buffer.getContent(), (content) => {
		if (restoring)
		{
			return;
		}

		let savedContent = content;
		if (content !== null)
		{
			restoring = true;
			try
			{
				const prepared = prepareContent(content);
				if (prepared !== content)
				{
					buffer.setContent(prepared);
				}
				savedContent = prepared;
			}
			finally
			{
				restoring = false;
			}
		}

		try
		{
			if (savedContent === null)
			{
				storage?.removeItem(key);
			}
			else
			{
				storage?.setItem(key, JSON.stringify({ version: STORAGE_VERSION, content: savedContent }));
			}
		}
		catch
		{
			// A full or restricted storage still leaves the current in-memory buffer usable.
		}
	}, { flush: 'sync' });

	function onStorage(event)
	{
		if (event.storageArea !== storage || (event.key !== key && event.key !== null))
		{
			return;
		}

		restoring = true;
		try
		{
			if (event.newValue === null)
			{
				buffer.clear();
			}
			else
			{
				restoreContent(buffer, event.newValue);
			}
		}
		finally
		{
			restoring = false;
		}
	}

	if (storage)
	{
		Event.bind(browser, 'storage', onStorage);
	}

	return () => {
		stop();
		if (storage)
		{
			Event.unbind(browser, 'storage', onStorage);
		}
	};
}
