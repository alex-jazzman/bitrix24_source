type AttachmentId = number | string;

export type AllowEditOptions = { [attachmentId: string]: '0' | '1' };

// the disk widget keeps the flags in hidden inputs `<field>[<id>]`, the server reads the same name
export const ALLOW_EDIT_FIELD = 'CRM_TIMELINE_DISK_ATTACHED_OBJECT_ALLOW_EDIT';

export function readAllowEditOptions(container: HTMLElement, attachmentIds: AttachmentId[]): AllowEditOptions
{
	const values: Map<string, string> = new Map();
	container.querySelectorAll('input').forEach((input: HTMLInputElement) => {
		values.set(input.name, input.value);
	});

	const options: AllowEditOptions = {};
	attachmentIds.forEach((id: AttachmentId) => {
		const value: string | undefined = values.get(`${ALLOW_EDIT_FIELD}[${id}]`);
		if (value !== undefined)
		{
			options[String(id)] = value === '1' ? '1' : '0';
		}
	});

	return options;
}
