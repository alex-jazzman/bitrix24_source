export async function copyText(value: string): Promise<void>
{
	if (navigator.clipboard?.writeText)
	{
		const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);

		await new Promise<void>((resolve, reject) => {
			setTimeout(() => {
				try
				{
					writeText(value).then(resolve).catch(reject);
				}
				catch (error)
				{
					reject(error);
				}
			}, 0);
		});

		return;
	}

	if (BX?.clipboard?.copy?.(value) !== true)
	{
		throw new Error('Clipboard copy failed.');
	}
}
