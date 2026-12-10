import 'clipboard';

async function writeText(text: string): Promise<boolean>
{
	if (navigator.clipboard && window.isSecureContext)
	{
		try
		{
			await navigator.clipboard.writeText(text);

			return true;
		}
		catch
		{
			// The API refuses without a permission or the focus of the document: BX.clipboard copies instead.
		}
	}

	return Boolean(BX.clipboard?.copy(text));
}

// Copies the text with the async clipboard API, or with BX.clipboard where the API is absent or refuses.
// An error of onCopied stays its own: the text is not copied a second time.
export async function copyText(text: string, onCopied: () => void): Promise<void>
{
	if (await writeText(text))
	{
		onCopied();
	}
}
