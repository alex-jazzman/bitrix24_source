import {
	MARKDOWN_FILE_EXTENSION,
	MARKDOWN_FILE_LIMIT,
	MARKDOWN_FILE_MAX_BYTES,
	type MarkdownFileEntry,
} from '../../const/markdown-file';

export type MarkdownFileSelection = {
	valid: MarkdownFileEntry[],
	skipped: number,
	overflow: number,
};

export type SelectMarkdownFilesOptions = {
	limit?: number,
};

// The order is the one the picker or the drop gave: no sorting. A single-file limit treats the extra
// suitable files as unsuitable (the same notice), the bulk limit counts them as overflow.
export function selectMarkdownFiles(
	files: FileList | File[] | null,
	{ limit = MARKDOWN_FILE_LIMIT }: SelectMarkdownFilesOptions = {},
): MarkdownFileSelection
{
	const valid: MarkdownFileEntry[] = [];
	let skipped = 0;
	let overflow = 0;

	for (const file of files ?? [])
	{
		const title = extractMarkdownTitle(file.name);
		if (title === null || file.size > MARKDOWN_FILE_MAX_BYTES)
		{
			skipped += 1;
			continue;
		}

		if (valid.length >= limit)
		{
			if (limit === 1)
			{
				skipped += 1;
			}
			else
			{
				overflow += 1;
			}
			continue;
		}

		valid.push({ file, title });
	}

	return { valid, skipped, overflow };
}

function extractMarkdownTitle(fileName: string): string | null
{
	const name = String(fileName || '');
	if (name.length <= MARKDOWN_FILE_EXTENSION.length || !name.toLowerCase().endsWith(MARKDOWN_FILE_EXTENSION))
	{
		return null;
	}

	return name.slice(0, -MARKDOWN_FILE_EXTENSION.length);
}
