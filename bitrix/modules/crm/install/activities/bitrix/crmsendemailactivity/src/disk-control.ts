import { Dom, Event, Loc, Reflection, Runtime, Tag, Text, Type, ajax } from 'main.core';

export type DiskFile = {
	id: number | string,
	name: string,
};

type DialogFile = {
	id: number | string,
	name: string,
	type: string,
};

type SaveButtonCallback = (tab: unknown, path: unknown, selected: Record<string, DialogFile>) => void;

type DiskFileDialog = {
	obCallback: Record<string, { saveButton: SaveButtonCallback }>,
	openDialog: (name: string) => void,
};

export type DiskControlField = {
	value?: Array<DiskFile> | null,
	property: {
		Settings?: {
			chooseLabel?: string,
			removeLabel?: string,
		},
	},
};

const INPUT_NAME = 'attachment[]';
const DIALOG_NAME = 'CrmSendEmailActivityDisk';
const DIALOG_EXTENSION = 'file_dialog';
const CHOOSE_BUTTON_CLASS = 'ui-btn --air ui-btn-xs ui-btn-no-caps --style-plain-accent';

export function renderDiskControl(field: DiskControlField): HTMLElement
{
	const settings = field.property.Settings ?? {};
	const removeLabel = settings.removeLabel ?? '';
	const list: HTMLElement = Tag.render`<div></div>`;
	const chooseButton: HTMLElement = Tag.render`
		<button type="button" class="${CHOOSE_BUTTON_CLASS}">${Text.encode(settings.chooseLabel ?? '')}</button>
	`;
	const control: HTMLElement = Tag.render`<div>${list}${chooseButton}</div>`;

	const addFiles = (files: Array<DiskFile>): void => {
		const savedIds = new Set(
			[...list.querySelectorAll<HTMLInputElement>('input')].map((input: HTMLInputElement) => input.value),
		);
		files.forEach((file: DiskFile) => {
			const id = String(file.id);
			if (!savedIds.has(id))
			{
				savedIds.add(id);
				Dom.append(renderFile({ id, name: file.name }, removeLabel), list);
			}
		});
	};

	addFiles(Type.isArray(field.value) ? field.value : []);
	Event.bind(chooseButton, 'click', () => {
		void openDiskFileDialog((files: Array<DiskFile>) => {
			addFiles(files);
			notifyChange(list);
		});
	});

	return control;
}

function renderFile(file: DiskFile, removeLabel: string): HTMLElement
{
	const removeButton: HTMLElement = Tag.render`
		<button type="button" class="ui-link" aria-label="${removeLabel}">&times;</button>
	`;
	const item: HTMLElement = Tag.render`
		<div>
			<input type="hidden" name="${INPUT_NAME}" value="${file.id}">
			<span>${Text.encode(file.name)}</span>
			${removeButton}
		</div>
	`;
	Event.bind(removeButton, 'click', () => {
		const list = item.parentElement;
		Dom.remove(item);
		notifyChange(list);
	});

	return item;
}

function notifyChange(node: HTMLElement | null): void
{
	node?.dispatchEvent(new window.Event('change', { bubbles: true }));
}

async function openDiskFileDialog(onSelect: (files: Array<DiskFile>) => void): Promise<void>
{
	await Runtime.loadExtension(DIALOG_EXTENSION);
	const url = `/bitrix/tools/disk/uf.php?action=selectFile&dialog2=Y&SITE_ID=${Loc.getMessage('SITE_ID')}`;
	ajax.get(url, `multiselect=Y&dialogName=${DIALOG_NAME}`, () => {
		setTimeout(() => {
			const dialog = Reflection.getClass('BX.DiskFileDialog') as DiskFileDialog | null;
			if (!dialog)
			{
				return;
			}

			dialog.obCallback[DIALOG_NAME] = {
				saveButton: (tab, path, selected) => {
					onSelect(
						Object.values(selected)
							.filter((file: DialogFile) => file.type === 'file')
							.map((file: DialogFile) => ({ id: String(file.id).slice(1), name: file.name })),
					);
				},
			};
			dialog.openDialog(DIALOG_NAME);
		}, 10);
	});
}
