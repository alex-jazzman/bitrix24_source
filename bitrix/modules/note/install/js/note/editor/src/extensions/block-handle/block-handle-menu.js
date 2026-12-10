import { Loc } from 'main.core';
import { FocusMonitor } from 'ui.a11y';
import { ActionMenuService } from 'note.ui.action-menu';

const MENU_KEY = 'note-block-handle';

// A heading with an anchor gets "copy link" too: the menu of its handle stands in for its link button.
export function buildBlockHandleMenuItems(
	{ canDuplicate, onDuplicate, onCopyLink = null, fileView = null, onDelete }: {
		canDuplicate: boolean,
		onDuplicate: Function,
		onCopyLink?: ?Function,
		// An HTML file offers the other view, the item named by where it leads: { view: 'full' | null, onClick }.
		fileView?: ?{ view: 'full' | null, onClick: Function },
		onDelete: Function,
	},
): Array<Object>
{
	const items = [];
	if (fileView)
	{
		const full = fileView.view === 'full';
		items.push({
			text: Loc.getMessage(full ? 'NOTE_EDITOR_FILE_VIEW_FULL' : 'NOTE_EDITOR_FILE_VIEW_COMPACT'),
			iconModifier: full ? 'o-top-bottom-expand-l' : 'o-bottom-top-collapse-l',
			testId: 'note-block-handle-file-view',
			onClick: fileView.onClick,
		});
	}

	if (canDuplicate)
	{
		items.push({
			text: Loc.getMessage('NOTE_EDITOR_BLOCK_HANDLE_DUPLICATE'),
			iconModifier: 'o-copy',
			testId: 'note-block-handle-duplicate',
			onClick: onDuplicate,
		});
	}

	if (onCopyLink)
	{
		items.push({
			text: Loc.getMessage('NOTE_EDITOR_BLOCK_HANDLE_COPY_LINK'),
			iconModifier: 'link-3',
			testId: 'note-block-handle-copy-link',
			onClick: onCopyLink,
		});
	}

	items.push({
		text: Loc.getMessage('NOTE_EDITOR_BLOCK_HANDLE_DELETE'),
		iconModifier: 'o-trashcan',
		danger: true,
		testId: 'note-block-handle-delete',
		onClick: onDelete,
	});

	return items;
}

export class BlockHandleMenu
{
	// One service for the lifetime of the handle: a second press on the handle closes its menu by the key.
	#service: ActionMenuService = new ActionMenuService();

	open(
		bindElement: HTMLElement,
		{
			onDuplicate,
			onCopyLink = null,
			fileView = null,
			onDelete,
			canDuplicate,
			onClose,
			label = 'NOTE_EDITOR_BLOCK_HANDLE_MENU',
		}: {
			onDuplicate: Function,
			onCopyLink?: ?Function,
			fileView?: ?{ view: 'full' | null, onClick: Function },
			onDelete: Function,
			canDuplicate: boolean,
			onClose?: Function,
			label?: string,
		},
	): void
	{
		const options = {
			key: MENU_KEY,
			ariaLabel: Loc.getMessage(label),
			onClose,
		};

		// From the keyboard the focus goes to the first item and Esc brings it back to the handle;
		// a mouse opens the menu as any other one.
		if (FocusMonitor.Instance.getLastInputModality() === 'keyboard')
		{
			options.focusTrap = { initialFocus: 'container' };
		}

		this.#service.open(
			buildBlockHandleMenuItems({ canDuplicate, onDuplicate, onCopyLink, fileView, onDelete }),
			bindElement,
			options,
		);
	}

	close(): void
	{
		if (this.#service.isOpen())
		{
			this.#service.destroy();
		}
	}

	isOpen(): boolean
	{
		return this.#service.isOpen();
	}

	destroy(): void
	{
		this.#service.destroy();
	}
}
