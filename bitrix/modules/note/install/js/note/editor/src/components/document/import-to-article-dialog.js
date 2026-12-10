import { Dom, Event, Loc, Tag, Text as TextUtil, Type } from 'main.core';
import { FocusTrap, InteractivityChecker } from 'ui.a11y';
import 'ui.icon-set.outline';
import { Dialog } from 'ui.system.dialog';
import { Text } from 'ui.system.typography';
import { formatFileSize } from 'ui.uploader.core';

import {
	articleImportAccept,
	articleImportLabel,
	findArticleImportFormat,
	type ArticleImportFormat,
} from 'note.core';
import { NoteThemeContext } from 'note.ui.theme-context';

import { type DiskImportSource, type ImportProgress } from '../../feature/document-io-loader';

import { importRefusalPhrase } from './import-refusal';
import './import-to-article-dialog.css';

const DIALOG_WIDTH = 600;
const REFUSAL_MS = 2500;
const DONE_HOLD_MS = 600;

// The window's end of an import: the row of the picked file shows how the reading goes.
export type ImportSink = {
	progress(step: ImportProgress): void,
	// Resolves once the window has closed after a short hold on "Done".
	done(): Promise<void>,
	// The zone takes a file again.
	fail(message: string): void,
	// The window has closed or taken another file: the calls do nothing, done() resolves at once.
	+detached: boolean,
};

// A file picked on Disk, as the picker tells it.
export type DiskItem = {
	objectId: number,
	name: string,
	size: number,
};

// The source of Disk under the zone. pick() resolves with null when the person cancelled and rejects with an error
// whose message is written for the person.
export type ImportDiskSource = {
	isAvailable(): boolean,
	// The signal is aborted once the window closes: no picker opens after that and its choice is dropped.
	pick(options: { signal: AbortSignal }): Promise<?DiskItem>,
};

// What the window hands over: a file of the computer or one picked on Disk.
export type ImportSource = File | DiskImportSource;

export type ImportToArticleDialogOptions = {
	formats: ReadonlyArray<ArticleImportFormat>,
	onFile: (source: ImportSource, sink?: ImportSink) => void,
	// A phone has nothing to drag from: the zone only picks a file.
	phone?: boolean,
	// The window stays with the row of the file until the reading ends and hands the caller a sink.
	progress?: boolean,
	// The person closed the window while the file was still loading.
	onDetach?: () => void,
	// The link "or pick on Disk" of the wide window.
	disk?: ?ImportDiskSource,
	// Takes the focus on closing when the control that opened the window is gone.
	returnFocus?: () => ?HTMLElement,
};

type RowState = 'loading' | 'done' | 'error';

type FileRow = {
	node: HTMLElement,
	// The percent is the value of the progress bar of a loading row; null when the reading tells none.
	show: (state: RowState, label: string, note?: string, percent?: ?number) => void,
};

type RefusalReason = 'many' | 'format' | 'size' | 'busy' | 'disk';

type Refusal = {
	reason: RefusalReason,
	format: ?ArticleImportFormat,
	// The words of a refusal of Disk, written for the person.
	message?: string,
};

let hintCounter = 0;

function resolveRefusal(files: ImportSource[], formats: ReadonlyArray<ArticleImportFormat>): ?Refusal
{
	if (files.length > 1)
	{
		return { reason: 'many', format: null };
	}

	const format = findArticleImportFormat(files[0].name, formats);
	if (!format)
	{
		return { reason: 'format', format: null };
	}

	return files[0].size > format.maxBytes ? { reason: 'size', format } : null;
}

function phrase(key: string, formats: ReadonlyArray<ArticleImportFormat>): string
{
	return Loc.getMessage(key, { '#FORMAT#': articleImportLabel(formats) }) ?? '';
}

function refusalPhrase({ reason, format, message }: Refusal, formats: ReadonlyArray<ArticleImportFormat>): string
{
	if (reason === 'many')
	{
		return Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_REFUSE_MANY') ?? '';
	}

	if (reason === 'busy')
	{
		return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_BUSY') ?? '';
	}

	if (reason === 'disk')
	{
		return message ?? '';
	}

	return importRefusalPhrase({ reason, format }, formats);
}

// What the zone shows of the drag and of a refusal; the phone and the web variants show it each in its own way.
type ZoneLook = {
	showDrag: (count: number) => void,
	showRefusal: (message: string) => void,
	clearRefusal: () => void,
	// A refusal of the phone leaves on its own after a while; the web one stays until the next action.
	refusalFades: boolean,
};

type View = {
	content: HTMLElement,
	wrap: HTMLElement,
	zone: HTMLElement,
	input: HTMLInputElement,
	status: HTMLElement,
	look: ZoneLook,
};

function renderStatus(): HTMLElement
{
	return Tag.render`
		<span class="note-import-article__status" role="status" data-testid="note-import-article-status"></span>
	`;
}

function renderInput(formats: ReadonlyArray<ArticleImportFormat>): HTMLInputElement
{
	const input = Tag.render`<input type="file" class="note-import-article__input" tabindex="-1" aria-hidden="true">`;
	input.accept = articleImportAccept(formats);

	return input;
}

function renderTile(modifier: string, icon: string): HTMLElement
{
	return Tag.render`
		<span class="note-import-article__tile ${modifier}">
			<span class="ui-icon-set ${icon} note-import-article__tile-icon"></span>
		</span>
	`;
}

// A fan of three formats over the texts and the pill; a file over the zone spreads the fan out.
function renderWebView(formats: ReadonlyArray<ArticleImportFormat>): View
{
	const status = renderStatus();
	const input = renderInput(formats);
	const error = Tag.render`<span class="note-import-article__zone-error" data-testid="note-import-article-error"></span>`;
	error.hidden = true;

	const zone = Tag.render`
		<div
			class="note-import-article__zone"
			role="button"
			tabindex="0"
			data-testid="note-import-article-drop"
		>
			<span class="note-import-article__fan" aria-hidden="true" data-testid="note-import-article-fan">
				${renderTile('--first', '--o-file')}
				${renderTile('--second', '--o-upload-file')}
				${renderTile('--third', '--o-table')}
			</span>
			<span class="note-import-article__zone-texts">
				<span class="note-import-article__zone-title">
					${TextUtil.encode(Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_ZONE_TITLE'))}
				</span>
				<span class="note-import-article__zone-formats">
					${TextUtil.encode(phrase('NOTE_EDITOR_IMPORT_DIALOG_ZONE_FORMATS', formats))}
				</span>
				${error}
			</span>
			<span class="note-import-article__pill" aria-hidden="true">
				<span class="ui-icon-set --o-upload note-import-article__pill-icon"></span>
				<span class="note-import-article__pill-idle">
					${TextUtil.encode(Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_ZONE_PICK'))}
				</span>
				<span class="note-import-article__pill-drop">
					${TextUtil.encode(Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_DRAG_ONE_MSGVER_1'))}
				</span>
			</span>
		</div>
	`;
	zone.setAttribute('aria-label', phrase('NOTE_EDITOR_IMPORT_DIALOG_DROP_ARIA_MSGVER_2', formats));

	const wrap = Tag.render`<div class="note-import-article__drop-wrap">${zone}${status}${input}</div>`;
	const content = Tag.render`<div class="note-import-article --fan" data-testid="note-import-article">${wrap}</div>`;

	const showError = (message: string): void => {
		error.textContent = message;
		error.hidden = message === '';
	};

	const look = {
		showDrag: (count: number): void => {
			Dom[count > 0 ? 'addClass' : 'removeClass'](zone, '--drag-over');
			Dom[count > 1 ? 'addClass' : 'removeClass'](zone, '--drag-many');
			Dom.removeClass(wrap, '--refused');
			const many = count > 1 ? Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_DRAG_MANY') : '';
			showError(many);
			if (count === 0)
			{
				status.textContent = '';

				return;
			}

			status.textContent = many || Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_DRAG_ONE_MSGVER_1');
		},
		showRefusal: (message: string): void => {
			showError(message);
		},
		clearRefusal: (): void => {
			showError('');
		},
		refusalFades: false,
	};

	return { content, wrap, zone, input, status, look };
}

// The phone variant: a badge, a title the refusal takes over for a while and the hint above. A phone has nothing
// to drag from and no computer to speak of, so the zone is named by its title.
function renderPhoneView(formats: ReadonlyArray<ArticleImportFormat>): View
{
	hintCounter += 1;
	const hintId = `note-import-article-hint-${hintCounter}`;
	const dropText = Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_PICK_PHONE');

	const title = Text.render(dropText, { size: 'sm', accent: true, className: 'note-import-article__drop-title' });
	const dragTitle = Text.render('', { size: 'sm', accent: true, className: 'note-import-article__drag-title' });
	const dragSub = Text.render('', { size: 'xs', className: 'note-import-article__drag-sub' });
	const status = renderStatus();
	const input = renderInput(formats);

	const zone = Tag.render`
		<div
			class="note-import-article__drop"
			role="button"
			tabindex="0"
			aria-describedby="${hintId}"
			data-testid="note-import-article-drop"
		>
			<span class="note-import-article__drop-badge" aria-hidden="true">
				<span class="ui-icon-set --o-upload note-import-article__drop-icon"></span>
			</span>
			<span class="note-import-article__drop-texts">
				${title}
				${dragTitle}
				${dragSub}
			</span>
		</div>
	`;
	const wrap = Tag.render`<div class="note-import-article__drop-wrap">${zone}${status}${input}</div>`;

	const content = Tag.render`
		<div class="note-import-article" data-testid="note-import-article">
			<div class="note-import-article__hint" id="${hintId}" data-testid="note-import-article-hint">
				<span class="ui-icon-set --o-info-circle note-import-article__hint-icon" aria-hidden="true"></span>
				${Text.render(phrase('NOTE_EDITOR_IMPORT_DIALOG_HINT_MSGVER_1', formats), {
					size: 'sm',
					className: 'note-import-article__hint-text',
				})}
			</div>
			${wrap}
		</div>
	`;

	const look = {
		showDrag: (count: number): void => {
			Dom[count > 0 ? 'addClass' : 'removeClass'](zone, '--drag-over');
			Dom[count > 1 ? 'addClass' : 'removeClass'](zone, '--drag-many');
			if (count > 0)
			{
				const many = count > 1;
				dragTitle.textContent = Loc.getMessage(
					many ? 'NOTE_EDITOR_IMPORT_DIALOG_DRAG_MANY' : 'NOTE_EDITOR_IMPORT_DIALOG_DRAG_ONE',
				);
				dragSub.textContent = Loc.getMessage(
					many ? 'NOTE_EDITOR_IMPORT_DIALOG_DRAG_MANY_SUB' : 'NOTE_EDITOR_IMPORT_DIALOG_DRAG_ONE_SUB',
				);
			}
		},
		showRefusal: (message: string): void => {
			title.textContent = message;
		},
		clearRefusal: (): void => {
			title.textContent = dropText;
		},
		refusalFades: true,
	};

	return { content, wrap, zone, input, status, look };
}

function kindPhrase(format: ?ArticleImportFormat): string
{
	const key = (format?.label ?? '').replace('.', '').toUpperCase();

	return key ? (Loc.getMessage(`NOTE_EDITOR_IMPORT_DIALOG_KIND_${key}`) ?? '') : '';
}

// A page outline on a grid of 40 with a label of the extension, tinted by the kind of the file.
function renderFileIcon(file: ImportSource, format: ?ArticleImportFormat): SVGElement
{
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('class', 'note-import-article__file-icon');
	svg.setAttribute('width', '36');
	svg.setAttribute('height', '36');
	svg.setAttribute('viewBox', '0 0 40 40');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('aria-hidden', 'true');
	const kind = (format?.label ?? '').replace('.', '');
	svg.dataset.kind = kind;

	const shapes = [
		['path', {
			class: 'note-import-article__file-icon-line',
			d: 'M7.75 4A3.25 3.25 0 0 1 11 .75h16c.121 0 .238.048.323.134l10.793 10.793a.46.46 0 0 1 '
				+ '.134.323v24A3.25 3.25 0 0 1 35 39.25H11A3.25 3.25 0 0 1 7.75 36z',
		}],
		['path', { class: 'note-import-article__file-icon-line', d: 'M27 .5V8a4 4 0 0 0 4 4h7.5' }],
		['rect', { class: 'note-import-article__file-icon-badge', width: 29, height: 16, x: 1, y: 18, rx: 8 }],
		['text', { class: 'note-import-article__file-icon-ext', x: 15.5, y: 29.1, 'text-anchor': 'middle' }],
	];
	shapes.forEach(([tag, attributes]) => {
		const shape = document.createElementNS(ns, tag);
		Object.entries(attributes).forEach(([name, value]) => shape.setAttribute(name, String(value)));
		svg.append(shape);
	});
	svg.lastChild.textContent = (file.name.split('.').pop() ?? '').toUpperCase();

	return svg;
}

function renderFileRow(file: ImportSource, format: ?ArticleImportFormat): FileRow
{
	const meta = Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_FILE_META', {
		'#KIND#': kindPhrase(format),
		'#SIZE#': formatFileSize(file.size),
	}) ?? '';
	const note = Tag.render`<small class="note-import-article__file-note"></small>`;
	const label = Tag.render`<span class="note-import-article__file-label"></span>`;
	const node = Tag.render`
		<div class="note-import-article__file" data-testid="note-import-article-file">
			${renderFileIcon(file, format)}
			<span class="note-import-article__file-texts">
				<b class="note-import-article__file-name">${TextUtil.encode(file.name)}</b>
				${note}
			</span>
			${label}
		</div>
	`;

	return {
		node,
		show: (state: RowState, text: string, error: string = '', percent: ?number = null): void => {
			node.dataset.state = state;
			label.textContent = text;
			showProgress(label, state === 'loading' ? percent : undefined, file.name);
			note.textContent = error || meta;
			Dom[error ? 'addClass' : 'removeClass'](note, '--error');
		},
	};
}

// A loading row is a progress bar named by its file; its value is there while the reading tells a percent.
function showProgress(label: HTMLElement, percent: ?number | void, name: string): void
{
	if (percent === undefined)
	{
		['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']
			.forEach((attribute: string) => label.removeAttribute(attribute));

		return;
	}

	Dom.attr(label, {
		role: 'progressbar',
		'aria-label': name,
		'aria-valuemin': 0,
		'aria-valuemax': 100,
		'aria-valuetext': label.textContent,
	});
	if (Type.isNumber(percent))
	{
		label.setAttribute('aria-valuenow', String(percent));
	}
	else
	{
		label.removeAttribute('aria-valuenow');
	}
}

function percentOf({ stage, percent }: ImportProgress): ?number
{
	return Type.isNumber(percent) && stage !== 'wait' ? percent : null;
}

function progressLabel({ stage, percent }: ImportProgress): string
{
	if (!Type.isNumber(percent) || stage === 'wait')
	{
		return Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_FILE_LOADING_NO_PERCENT') ?? '';
	}

	const key = stage === 'pages' ? 'NOTE_EDITOR_IMPORT_DIALOG_FILE_PAGES' : 'NOTE_EDITOR_IMPORT_DIALOG_FILE_LOADING';

	return Loc.getMessage(key, { '#PERCENT#': String(percent) }) ?? '';
}

// While dragging only the number of items can be read, not their names or sizes. A file dragged from
// some places also carries its link or name as text: only the items of the kind "file" are counted.
function countDraggedFiles(dataTransfer: ?DataTransfer): number
{
	const items = dataTransfer?.items;
	if (!items)
	{
		return 1;
	}

	return [...items].filter((item: DataTransferItem) => item.kind === 'file').length;
}

// dragenter and dragleave fire for every child the pointer crosses: the depth tells a real leave.
function bindDrag(
	zone: HTMLElement,
	onCount: (count: number) => void,
	onDrop: (files: FileList | null) => void,
): void
{
	let dragDepth = 0;
	Event.bind(zone, 'dragenter', (event: DragEvent) => {
		event.preventDefault();
		dragDepth += 1;
		onCount(Math.max(1, countDraggedFiles(event.dataTransfer)));
	});
	Event.bind(zone, 'dragover', (event: DragEvent) => {
		event.preventDefault();
		const { dataTransfer } = event;
		if (dataTransfer)
		{
			dataTransfer.dropEffect = 'copy';
		}
	});
	Event.bind(zone, 'dragleave', () => {
		dragDepth = Math.max(0, dragDepth - 1);
		if (dragDepth === 0)
		{
			onCount(0);
		}
	});
	Event.bind(zone, 'drop', (event: DragEvent) => {
		event.preventDefault();
		dragDepth = 0;
		onCount(0);
		onDrop(event.dataTransfer?.files ?? null);
	});
}

type FileTrack = {
	start: (file: ImportSource) => ImportSink,
	// A file is loading or holds "Done": the zone takes no other.
	isBusy: () => boolean,
	// The window has closed: true when the file was still loading.
	detach: () => boolean,
};

// The row of the picked file under the zone and the sink the caller leads it with. Each file gets its own
// sink: one of a file replaced by the next or of a closed window does nothing.
function createFileTrack(
	content: HTMLElement,
	zone: HTMLElement,
	announce: (text: string) => void,
	formats: ReadonlyArray<ArticleImportFormat>,
	close: () => void,
): FileTrack
{
	let hidden = false;
	let row: ?FileRow = null;
	let rowState: ?RowState = null;
	let serial = 0;
	let finishDone: ?() => void = null;
	let doneTimer = null;

	const showRow = (file: ImportSource): void => {
		const next = renderFileRow(file, findArticleImportFormat(file.name, formats));
		if (row)
		{
			row.node.replaceWith(next.node);
		}
		else
		{
			Dom.append(next.node, content);
		}
		row = next;
	};

	const setRow = (state: RowState, label: string, error: string = '', percent: ?number = null): void => {
		rowState = state;
		row?.show(state, label, error, percent);
		Dom[state === 'loading' ? 'addClass' : 'removeClass'](zone, '--busy');
		zone.setAttribute('aria-disabled', state === 'loading' ? 'true' : 'false');
	};

	const start = (file: ImportSource): ImportSink => {
		serial += 1;
		const own = serial;
		const isOff = (): boolean => hidden || own !== serial;
		const isIdle = (): boolean => isOff() || rowState !== 'loading';
		showRow(file);
		const startLabel = progressLabel({ stage: 'transfer', percent: null });
		setRow('loading', startLabel);
		// The start is said once; the steps after it are the value of the progress bar of the row.
		announce(startLabel);

		return {
			get detached(): boolean
			{
				return isOff();
			},
			progress: (step: ImportProgress): void => {
				if (!isIdle())
				{
					setRow('loading', progressLabel(step), '', percentOf(step));
				}
			},
			done: (): Promise<void> => {
				if (isIdle())
				{
					return Promise.resolve();
				}

				const text = Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_FILE_DONE') ?? '';
				setRow('done', text);
				announce(text);

				return new Promise((resolve) => {
					finishDone = resolve;
					doneTimer = setTimeout(close, DONE_HOLD_MS);
				});
			},
			fail: (message: string): void => {
				if (isIdle())
				{
					return;
				}

				setRow('error', Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_FILE_ERROR') ?? '', message);
				announce(message);
			},
		};
	};

	return {
		start,
		isBusy: (): boolean => rowState === 'loading' || rowState === 'done',
		detach: (): boolean => {
			hidden = true;
			clearTimeout(doneTimer);
			finishDone?.();
			finishDone = null;

			return rowState === 'loading';
		},
	};
}

type Refusals = {
	refuse: (refusal: Refusal) => void,
	clear: () => void,
};

// The zone says why a file does not fit and shakes; a refusal of the phone leaves on its own after a while.
function createRefusals(
	{ wrap, zone, look }: View,
	formats: ReadonlyArray<ArticleImportFormat>,
	announce: (text: string) => void,
): Refusals
{
	let refusalTimer = null;

	const clear = (): void => {
		clearTimeout(refusalTimer);
		refusalTimer = null;
		Dom.removeClass(wrap, '--refused');
		look.clearRefusal();
		announce('');
	};

	const refuse = (refusal: Refusal): void => {
		const message = refusalPhrase(refusal, formats);
		clearTimeout(refusalTimer);
		// The shake replays on every refusal: the class goes and comes back after a forced reflow.
		Dom.removeClass(wrap, '--refused');
		void wrap.offsetWidth;
		Dom.addClass(wrap, '--refused');
		look.showRefusal(message);
		announce(message);
		zone.focus({ preventScroll: true });
		if (look.refusalFades)
		{
			refusalTimer = setTimeout(clear, REFUSAL_MS);
		}
	};

	return { refuse, clear };
}

type DiskLink = {
	// The link follows the size of the browser window while the import window is open.
	bind: () => void,
	unbind: () => void,
};

// "Or pick on Disk" under the zone: shown while the picker of Disk fits; one picker at a time.
function createDiskLink(
	wrap: HTMLElement,
	disk: ImportDiskSource,
	{ zone, canPick, onItem, onRefusal }: {
		// Takes the focus when the link it was on hides.
		zone: HTMLElement,
		// False when the zone takes no file now; it has told the person why.
		canPick: () => boolean,
		onItem: (item: DiskItem) => void,
		onRefusal: (message: string) => void,
	},
): DiskLink
{
	const button = Tag.render`
		<button type="button" class="note-import-article__disk-link" data-testid="note-import-article-disk">
			<span class="ui-icon-set --o-cloud note-import-article__disk-icon" aria-hidden="true"></span>
			${TextUtil.encode(Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_DISK_LINK'))}
		</button>
	`;
	const node = Tag.render`<div class="note-import-article__disk">${button}</div>`;
	const update = (): void => {
		const hidden = !disk.isAvailable();
		if (hidden && node.contains(document.activeElement))
		{
			zone.focus({ preventScroll: true });
		}
		node.hidden = hidden;
	};
	let picking = false;
	// Lives as long as the window: a pick still waiting when it closes hands nothing to the article.
	const life = new AbortController();

	Event.bind(button, 'click', async () => {
		if (picking || !canPick())
		{
			return;
		}

		picking = true;
		try
		{
			const item = await disk.pick({ signal: life.signal });
			if (item && !life.signal.aborted)
			{
				onItem(item);
			}
		}
		catch (error)
		{
			if (!life.signal.aborted)
			{
				onRefusal(Type.isStringFilled(error?.message) ? error.message : '');
			}
		}
		finally
		{
			picking = false;
			// The picker hands the focus back to the link, which a narrowed window has hidden meanwhile.
			const popup = wrap.closest('.popup-window');
			if (!life.signal.aborted && popup && !popup.contains(document.activeElement))
			{
				zone.focus({ preventScroll: true });
			}
		}
	});
	update();
	wrap.after(node);

	return {
		bind: (): void => {
			update();
			Event.bind(window, 'resize', update);
		},
		unbind: (): void => {
			Event.unbind(window, 'resize', update);
			life.abort();
		},
	};
}

// The dialog takes no option of a focus trap, and its popup sets one only by a setting of the portal: the
// trap of the platform is laid over the window here unless the popup already has its own.
function trapFocus(popup: HTMLElement, returnFocus: ?() => ?HTMLElement): ?FocusTrap
{
	// A modal popup with a trap of its own marks its overlay with the id of that trap.
	if (document.getElementById(`popup-window-overlay-${popup.id}`)?.hasAttribute('data-focus-trap'))
	{
		return null;
	}

	const initiator = document.activeElement;
	const trap = new FocusTrap(popup, {
		restoreFocus: (): ?HTMLElement => {
			const active = document.activeElement;
			if (active && active !== document.body && !popup.contains(active))
			{
				return active;
			}

			if (initiator?.isConnected && InteractivityChecker.isFocusable(initiator))
			{
				return initiator;
			}

			return returnFocus?.() ?? null;
		},
	});
	trap.captureActiveElement();

	return trap;
}

function showDialog(
	content: HTMLElement,
	zone: HTMLElement,
	{ phone, returnFocus, onHide }: { phone: boolean, returnFocus: ?() => ?HTMLElement, onHide: () => void },
): Dialog
{
	let trap: ?FocusTrap = null;
	const dialog = new Dialog({
		title: Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_TITLE'),
		content,
		width: DIALOG_WIDTH,
		hasOverlay: true,
		events: {
			onShow: () => {
				const popup = content.closest('.popup-window');
				popup?.setAttribute('aria-label', Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_TITLE'));
				const closeButton = popup?.querySelector('.ui-system-dialog__header-close-btn');
				if (closeButton)
				{
					closeButton.type = 'button';
					closeButton.setAttribute('aria-label', Loc.getMessage('NOTE_EDITOR_IMPORT_MD_CHOICE_CLOSE_ARIA'));
					closeButton.dataset.testid = 'note-import-article-close';
				}
				trap = popup ? trapFocus(popup, returnFocus) : null;
			},
			onAfterShow: () => {
				Dom.addClass(content, '--settled');
				zone.focus();
				trap?.activate({ initialFocus: false });
			},
			onHide: () => {
				trap?.destroy();
				trap = null;
				onHide();
				// A trap of the portal restores the focus by itself and leaves it on the page once its control is gone.
				setTimeout(() => {
					const active = document.activeElement;
					if (!active || active === document.body)
					{
						returnFocus?.()?.focus({ preventScroll: true });
					}
				});
			},
		},
	});

	NoteThemeContext.themeDialog(dialog, content, {
		extraClass: phone ? 'note-import-article-dialog --phone' : 'note-import-article-dialog',
	});
	dialog.show();

	return dialog;
}

/**
 * "Import into the article": one file of any of the given formats, picked by a click on the zone or dropped
 * on it.
 * A file that does not fit is refused in the zone itself and the window stays; a suitable one closes the
 * window and goes to the caller. With the progress option the window stays instead: the file shows as a row
 * the caller leads through a sink up to "Done" or an error.
 */
export function openImportToArticleDialog({
	formats,
	onFile,
	phone = false,
	progress = false,
	onDetach,
	disk = null,
	returnFocus = null,
}: ImportToArticleDialogOptions): { close(): void }
{
	let dialog = null;
	let quietClose = false;

	const view = phone ? renderPhoneView(formats) : renderWebView(formats);
	const { content, zone, input, status, look } = view;
	const announce = (text: string): void => {
		status.textContent = text;
	};
	const refusals = createRefusals(view, formats, announce);
	const refuseBusy = (): void => refusals.refuse({ reason: 'busy', format: null });

	const track = createFileTrack(content, zone, announce, formats, () => {
		quietClose = true;
		dialog.hide();
	});

	const take = (files: FileList | ImportSource[] | null): void => {
		const list = [...(files ?? [])];
		// The same file picked again after a refusal fires no change otherwise.
		input.value = '';
		if (list.length === 0)
		{
			return;
		}

		if (track.isBusy())
		{
			refuseBusy();

			return;
		}

		const refusal = resolveRefusal(list, formats);
		if (refusal)
		{
			refusals.refuse(refusal);

			return;
		}

		refusals.clear();
		if (!progress)
		{
			dialog.hide();
			onFile(list[0]);

			return;
		}

		onFile(list[0], track.start(list[0]));
	};

	const pick = (): void => {
		if (track.isBusy())
		{
			refuseBusy();

			return;
		}

		input.click();
	};

	const diskLink = disk && !phone
		? createDiskLink(view.wrap, disk, {
			zone,
			canPick: (): boolean => {
				if (track.isBusy())
				{
					refuseBusy();

					return false;
				}

				return true;
			},
			// The item goes the way of a file of the computer: the same refusals, the row, the caller at once.
			onItem: (item: DiskItem) => take([{ kind: 'disk', ...item }]),
			onRefusal: (message: string) => refusals.refuse({ reason: 'disk', format: null, message }),
		})
		: null;

	const onHidden = (): void => {
		diskLink?.unbind();
		refusals.clear();
		if (track.detach() && !quietClose)
		{
			onDetach?.();
		}
	};

	Event.bind(input, 'change', () => take(input.files));
	Event.bind(zone, 'click', pick);
	Event.bind(zone, 'keydown', (event: KeyboardEvent) => {
		if (event.key === 'Enter' || event.key === ' ')
		{
			event.preventDefault();
			pick();
		}
	});
	bindDrag(zone, look.showDrag, take);

	dialog = showDialog(content, zone, { phone, returnFocus, onHide: onHidden });
	diskLink?.bind();

	return {
		close: (): void => {
			quietClose = true;
			dialog.hide();
		},
	};
}
