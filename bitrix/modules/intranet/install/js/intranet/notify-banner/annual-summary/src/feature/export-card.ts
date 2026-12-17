import { Browser } from 'main.core';
import { PageObject } from 'landing.pageobject';
import { Screenshoter } from 'landing.screenshoter';

import { createExportCard } from '../component/export-card';
import { type ShareSnapshot } from '../model/share-snapshot';

async function waitForImages(root: HTMLElement): Promise<void>
{
	await Promise.all([...root.querySelectorAll('img')].map(async (image) => {
		try
		{
			await image.decode();
		}
		catch
		{
			if (image.isConnected && !image.complete)
			{
				await image.decode();
			}
		}
	}));
}

async function normalizePng(source: File, fileName: string): Promise<File>
{
	const bitmap = await createImageBitmap(source);
	try
	{
		const canvas = document.createElement('canvas');
		canvas.width = 1080;
		canvas.height = 1920;
		const context = canvas.getContext('2d');
		if (!context)
		{
			throw new Error('Annual summary canvas is unavailable');
		}
		context.drawImage(bitmap, 0, 0, 1080, 1920);
		const blob = await new Promise<Blob>((resolve, reject) => {
			canvas.toBlob((result) => {
				if (result?.type === 'image/png')
				{
					resolve(result);
				}
				else
				{
					reject(new Error('Annual summary PNG encoding failed'));
				}
			}, 'image/png');
		});

		return new File([blob], fileName, { type: 'image/png' });
	}
	finally
	{
		bitmap.close();
	}
}

function captureRoot(root: HTMLElement): Promise<File>
{
	const originalEditorWindow = PageObject.getEditorWindow;
	try
	{
		PageObject.getEditorWindow = () => window;

		return Screenshoter.makeElementScreenshot(root);
	}
	finally
	{
		PageObject.getEditorWindow = originalEditorWindow;
	}
}

let pending: Promise<unknown> = Promise.resolve();

export function exportCard(snapshot: ShareSnapshot): Promise<File>
{
	const cardType = snapshot.card.kind === 'metric' ? snapshot.card.data.typeId : snapshot.card.kind;
	const root = createExportCard(snapshot);
	const operation = pending.catch(() => {}).then(async () => {
		const host = document.createElement('div');
		Object.assign(host.style, {
			position: 'fixed',
			left: '-1080px',
			top: '0',
			width: '1080px',
			height: '1920px',
			transform: 'translateZ(0)',
		});
		host.append(root);
		document.body.append(host);
		try
		{
			await document.fonts.ready;
			await waitForImages(root);
			if (Browser.isSafari())
			{
				await captureRoot(root);
			}

			return await normalizePng(await captureRoot(root), `bitrix24-${cardType}.png`);
		}
		finally
		{
			host.remove();
		}
	});
	pending = operation;

	return operation;
}
