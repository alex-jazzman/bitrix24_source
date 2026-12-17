import { Dom, Event } from 'main.core';

import { renderDiskControl, type DiskControlField } from './disk-control';

const DISK_TYPE = 'disk';

export class CrmSendEmailActivityRenderer
{
	#unbind: () => void = () => {};

	getControlRenderers(): { crmSendEmailDisk: (field: DiskControlField) => HTMLElement }
	{
		return {
			crmSendEmailDisk: renderDiskControl,
		};
	}

	afterFormRender(form: HTMLFormElement): void
	{
		const fileRow = form.querySelector<HTMLElement>('#row_attachment');
		const diskRow = form.querySelector<HTMLElement>('#row_attachment_disk');
		const diskExpressionRow = form.querySelector<HTMLElement>('#row_attachment_disk_expression');
		if (!fileRow || !diskRow || !form.querySelector('[name="attachment_type"]'))
		{
			return;
		}

		const applyType = (): void => {
			const typeControl = form.querySelector<HTMLSelectElement | HTMLInputElement>(
				'select[name="attachment_type"], input[name="attachment_type"]:checked',
			);
			const isDisk = typeControl?.value === DISK_TYPE;
			toggleRow(diskRow, isDisk);
			if (diskExpressionRow)
			{
				toggleRow(diskExpressionRow, isDisk);
			}
			toggleRow(fileRow, !isDisk);
		};

		Event.bind(form, 'change', applyType);
		Event.bind(form, 'input', applyType);
		this.#unbind = (): void => {
			Event.unbind(form, 'change', applyType);
			Event.unbind(form, 'input', applyType);
		};

		applyType();
	}

	destroy(): void
	{
		this.#unbind();
	}
}

function toggleRow(row: HTMLElement, isActive: boolean): void
{
	Dom.style(row, 'display', isActive ? null : 'none');
	row.querySelectorAll('input, select, textarea, button').forEach((control: Element) => {
		Dom.attr(control as HTMLElement, 'disabled', isActive ? null : true);
	});
}
