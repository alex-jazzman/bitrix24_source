import { Dom, Loc, Type } from 'main.core';
import { ActionMenuService } from 'note.ui.action-menu';
import { App as PermissionsApp } from 'note.permissions';

const POPUP_CLASS = 'note-action-menu';

export class DocumentActionMenuService
{
	#service: ActionMenuService;
	#messages: Object;

	constructor(messages: Object)
	{
		this.#messages = messages || {};
		this.#service = new ActionMenuService({ popupClass: POPUP_CLASS });
	}

	destroy(): void
	{
		this.#service?.destroy?.();
	}

	isOpen(): boolean
	{
		return this.#service.isOpen();
	}

	open(documentId: number, bindElement: HTMLElement, context: Object = {}): void
	{
		const docId = Number(documentId);
		if (!Number.isInteger(docId) || docId <= 0 || !bindElement)
		{
			return;
		}

		const items = this.#joinGroups(buildDocumentMenuGroups(docId, context, this.#messages));
		if (items.length === 0)
		{
			return;
		}

		this.#service.open(items, bindElement, {
			key: `document-${docId}`,
			popupClass: POPUP_CLASS,
			onClose: Type.isFunction(context?.onClose) ? context.onClose : null,
		});
		this.#markDisabled(items);
	}

	// The shared menu takes no flag of an unavailable item, so it is marked on the open popup the way
	// main.popup marks its own: the item stays in its place and in the order of the keys.
	#markDisabled(items: Array<Object>): void
	{
		items
			.filter((item) => item.disabled === true && Type.isStringFilled(item.testId))
			.forEach((item) => {
				const row = document
					.querySelector(`.popup-window.${POPUP_CLASS} [data-testid="${item.testId}"]`)
					?.closest('.menu-popup-item')
				;
				if (row)
				{
					Dom.addClass(row, 'menu-popup-item-disabled');
					Dom.attr(row, 'aria-disabled', 'true');
				}
			})
		;
	}

	// Empty groups drop out, so a break never doubles and never stands at either end of the menu.
	#joinGroups(groups: Array<Array<Object>>): Array<Object>
	{
		return groups
			.filter((group) => group.length > 0)
			.flatMap((group, index) => (index === 0 ? group : [{ separator: true }, ...group]))
		;
	}
}

// The menu of a document as groups of items in the web order: the text, the article, the lifecycle and
// the personal settings. The web joins them into one popup, the phone turns them into the sections of a sheet.
export function buildDocumentMenuGroups(docId: number, context: Object, messages: Object): Array<Array<Object>>
{
	const texts = messages || {};
	if (context?.isTemplate)
	{
		return buildTemplateGroups(texts, context);
	}

	return [
		buildTextItems(texts, context),
		buildDocumentItems(texts, docId, context),
		buildLifecycleItems(texts, context),
		buildSettingsItems(texts, context),
	];
}

// A template keeps its link, its text, who sees it and its deletion, and the personal settings (AC-034,
// AC-035): it has no place in the tree and nothing of an article to manage. What changes it is its
// owner's and the administrator's - the right to edit it, not the base, which is a system one.
const TEMPLATE_TEXT_ITEMS = new Set(['copy-link', 'copy-markdown', 'download', 'import-markdown']);

function buildTemplateGroups(messages: Object, context: Object): Array<Array<Object>>
{
	return [
		buildTextItems(messages, context).filter((item) => TEMPLATE_TEXT_ITEMS.has(item.id)),
		buildTemplateItems(messages, context),
		buildTemplateLifecycleItems(messages, context),
		buildSettingsItems(messages, context),
	];
}

function buildTemplateItems(messages: Object, context: Object): Array<Object>
{
	const onToggle = handler(context?.onToggleTemplateVisibility);
	if (!onToggle || !context?.canEdit || context?.isTrashed)
	{
		return [];
	}

	const isPublic = Boolean(context?.templateIsPublic);

	return [
		{
			id: isPublic ? 'template-make-private' : 'template-make-public',
			text: (isPublic ? messages.templateMakePrivate : messages.templateMakePublic) ?? '',
			iconModifier: isPublic ? 'o-crossed-eye' : 'o-earth',
			testId: isPublic ? 'note-doc-menu-template-make-private' : 'note-doc-menu-template-make-public',
			onClick: onToggle,
		},
	];
}

function buildTemplateLifecycleItems(messages: Object, context: Object): Array<Object>
{
	if (context?.isTrashed)
	{
		return buildLifecycleItems(messages, context).filter((item) => item.id === 'hard-delete');
	}

	const onDelete = handler(context?.onDelete);
	if (!context?.canEdit || !onDelete)
	{
		return [];
	}

	return [
		{
			id: 'delete',
			text: messages.delete ?? '',
			iconModifier: 'o-trashcan',
			danger: true,
			testId: 'note-doc-menu-delete',
			onClick: onDelete,
		},
	];
}

function buildSettingsItems(messages: Object, context: Object): Array<Object>
{
	const onToggleFullWidth = handler(context?.onToggleFullWidth);
	if (!onToggleFullWidth)
	{
		return [];
	}

	// A personal, portal-wide preference rather than a property of this document, so it stays
	// available for the main document and in the trash/archive branches as well.
	return [
		{
			id: 'full-width',
			text: messages.fullWidth ?? '',
			title: messages.fullWidthHint ?? '',
			isSelected: Boolean(context?.isFullWidth),
			testId: 'note-doc-menu-full-width',
			onClick: onToggleFullWidth,
		},
	];
}

function buildTextItems(messages: Object, context: Object): Array<Object>
{
	const onCopyLink = handler(context?.onCopyLink);
	const onCopyMarkdown = handler(context?.onCopyMarkdown);
	const onDownload = handler(context?.onDownload);
	const onImportMarkdown = handler(context?.onImportMarkdown);
	const onPrint = handler(context?.onPrint);
	const items = [];

	if (onCopyLink)
	{
		items.push({
			id: 'copy-link',
			text: messages.copyLink ?? '',
			iconModifier: 'o-link',
			testId: 'note-doc-menu-copy-link',
			onClick: onCopyLink,
		});
	}

	if (onCopyMarkdown)
	{
		items.push({
			id: 'copy-markdown',
			text: messages.copyMarkdown ?? '',
			iconModifier: 'o-copy',
			testId: 'note-doc-menu-copy-markdown',
			onClick: onCopyMarkdown,
		});
	}

	// Not gated by isTrashed/isArchived/canEditCollection: viewing the document page
	// already implies view access, and downloading is allowed for trashed/archived docs too.
	if (onDownload)
	{
		items.push({
			id: 'download',
			text: messages.download ?? '',
			iconModifier: 'o-download',
			testId: 'note-doc-menu-download',
			onClick: onDownload,
		});
	}

	if (isActive(context) && Boolean(context?.canEdit) && onImportMarkdown)
	{
		items.push(buildImportItem(context, onImportMarkdown));
	}

	if (onPrint)
	{
		items.push({
			id: 'print',
			text: messages.print ?? '',
			iconModifier: 'o-printer',
			testId: 'note-doc-menu-print',
			onClick: onPrint,
		});
	}

	return items;
}

// "Import" everywhere: inside the native shell it opens the picker of the app, a browser of any width opens the
// window. While an import is under way the item stays in its place and starts nothing.
function buildImportItem(context: Object, onImport: Function): Object
{
	const isBusy = Boolean(context?.importBusy);

	return {
		id: 'import-markdown',
		text: Loc.getMessage('NOTE_EDITOR_ACTION_IMPORT') ?? '',
		iconModifier: 'o-share',
		testId: 'note-doc-menu-import-markdown',
		disabled: isBusy,
		onClick: isBusy ? () => {} : onImport,
	};
}

// The collection's main document (the "About" description) cannot be archived, deleted, moved,
// or have its permissions managed - it lives and dies with the collection.
function buildDocumentItems(messages: Object, docId: number, context: Object): Array<Object>
{
	if (!isActive(context))
	{
		return [];
	}

	const onDuplicate = handler(context?.onDuplicate);
	const onMove = handler(context?.onMove);
	const onSaveTemplate = handler(context?.onSaveTemplate);
	const items = [];

	// The copy lands in the same base, next to the original: making it is a change to the base, so
	// it takes the right to edit the base, not only the article.
	if (context?.canEditCollection && onDuplicate)
	{
		items.push({
			id: 'duplicate',
			text: messages.duplicate ?? '',
			iconModifier: 'o-duplicate',
			testId: 'note-doc-menu-duplicate',
			onClick: onDuplicate,
		});
	}

	// Moving is managing the base, and only a live base takes articles in or lets them out.
	if (onMove && context?.canEditCollection && context?.collectionState === 'live')
	{
		items.push({
			id: 'move',
			text: messages.move ?? '',
			iconModifier: 'o-move-to',
			testId: 'note-doc-menu-move',
			onClick: onMove,
		});
	}

	// A template is a new document of the base, so it takes the right to edit the base (AC-001); a
	// template is not saved from a template.
	if (onSaveTemplate && context?.templatesEnabled && context?.canEditCollection && !context?.isTemplate)
	{
		items.push({
			id: 'save-template',
			text: messages.saveTemplate ?? '',
			iconModifier: 'o-save-template',
			testId: 'note-doc-menu-save-template',
			onClick: onSaveTemplate,
		});
	}

	if (context?.canManagePermissions)
	{
		items.push({
			id: 'permissions',
			text: messages.permissions ?? '',
			iconModifier: 'o-settings',
			testId: 'note-doc-menu-permissions',
			onClick: () => {
				void PermissionsApp.openDocumentPopup(docId);
			},
		});
	}

	return items;
}

// The return is not in this menu: inside a deleted or archived document it stands in the
// header, where the edit button is on an ordinary one - under the same conditions, so nothing
// is lost by leaving it out here. Only what destroys the document stays behind the dots.
function buildLifecycleItems(messages: Object, context: Object): Array<Object>
{
	const canEditCollection = Boolean(context?.canEditCollection);
	const onArchive = handler(context?.onArchive);
	const onDelete = handler(context?.onDelete);
	const onHardDelete = handler(context?.onHardDelete);
	const items = [];

	if (context?.isMain)
	{
		return items;
	}

	if (context?.isTrashed)
	{
		if (context?.canHardDelete && onHardDelete)
		{
			items.push({
				id: 'hard-delete',
				text: messages.hardDelete ?? '',
				iconModifier: 'o-trashcan',
				danger: true,
				testId: 'note-doc-menu-hard-delete',
				onClick: onHardDelete,
			});
		}

		return items;
	}

	if (!context?.isArchived && canEditCollection && onArchive)
	{
		items.push({
			id: 'archive',
			text: messages.archive ?? '',
			iconModifier: 'o-box-with-lid',
			testId: 'note-doc-menu-archive',
			onClick: onArchive,
		});
	}

	if (canEditCollection && onDelete)
	{
		items.push({
			id: 'delete',
			text: messages.delete ?? '',
			iconModifier: 'o-trashcan',
			danger: true,
			testId: 'note-doc-menu-delete',
			onClick: onDelete,
		});
	}

	return items;
}

function isActive(context: Object): boolean
{
	return !context?.isMain && !context?.isTrashed && !context?.isArchived;
}

function handler(value: any): ?Function
{
	return Type.isFunction(value) ? value : null;
}
