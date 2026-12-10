import { Event } from 'main.core';

/**
 * Opens the file picker of the browser and calls `onFiles` with what was chosen. Must run inside the press:
 * a picker opened out of a user gesture is refused. A cancel calls nothing, so nothing changes.
 */
export function pickDeviceFiles(
	{ accept = '', multiple = true, onFiles }: { accept?: string, multiple?: boolean, onFiles: (files: Array<File>) => void },
): HTMLInputElement
{
	const input = document.createElement('input');
	input.type = 'file';
	input.multiple = multiple;
	if (accept)
	{
		input.accept = accept;
	}
	input.hidden = true;
	document.body.append(input);

	const done = (): void => {
		Event.unbind(input, 'change', handleChange);
		Event.unbind(input, 'cancel', done);
		input.remove();
	};

	const handleChange = (): void => {
		const files = [...(input.files ?? [])];
		done();
		if (files.length > 0)
		{
			onFiles(files);
		}
	};
	Event.bind(input, 'change', handleChange);
	Event.bind(input, 'cancel', done);
	input.click();

	return input;
}
