import { Loc, Type } from 'main.core';
import { readShortLinkEditForm } from './short-link-edit-form';
import { submitShortLinkContinuation } from './short-link-continuation';
import type { ShortLink } from './short-link-edit-form';
import type { ShortLinkContinuation } from './short-link-continuation';

const State = Object.freeze({
	LIVE: 'live',
	LOCKED: 'locked',
	REPLACED: 'replaced',
});

const REOPEN_FAILED_NOTIFICATION_ID = 'disk-file-editor-onlyoffice-reopen-failed';

export type SessionEndLockOptions = {
	getEditor: () => any,
	notify: (options: Object) => ?{ close: () => void },
	// draws the panel in place of the editor and gives its button the way out
	showPanel: (onReopen: () => void) => void,
	shortLink: ?ShortLink,
	// empty when the visitor has nowhere to edit the document: an external link without the right to edit
	linkToReopen: string,
	beforeLeave: () => void,
	navigate: ?(url: string) => void,
	submitForm: ?(continuation: ShortLinkContinuation) => boolean,
};

/**
 * What the page does when its session of the editor is over: a live editor stops taking input and a hung one gives
 * way to a panel, and both offer to open the document anew. The new opening goes through the usual entry, where the
 * portal finds the session for everyone, so nothing here talks to the network.
 */
export default class SessionEndLock
{
	#getEditor: () => any;
	#notify: (options: Object) => ?{ close: () => void };
	#showPanel: (onReopen: () => void) => void;
	#shortLink: ?ShortLink;
	#linkToReopen: string;
	#beforeLeave: () => void;
	#navigate: (url: string) => void;
	#submitForm: (continuation: ShortLinkContinuation) => boolean;

	#state: string = State.LIVE;
	#notification: ?{ close: () => void } = null;
	#hasLeft: boolean = false;

	constructor(options: SessionEndLockOptions)
	{
		this.#getEditor = options.getEditor;
		this.#notify = options.notify;
		this.#showPanel = options.showPanel;
		this.#shortLink = options.shortLink;
		this.#linkToReopen = options.linkToReopen;
		this.#beforeLeave = options.beforeLeave;
		this.#navigate = options.navigate ?? ((url: string) => {
			document.location.href = url;
		});
		this.#submitForm = options.submitForm ?? submitShortLinkContinuation;
	}

	isActive(): boolean
	{
		return this.#state !== State.LIVE;
	}

	lockLiveEditor(): void
	{
		if (this.isActive())
		{
			return;
		}

		this.#state = State.LOCKED;

		const editor = this.#getEditor();
		if (Type.isFunction(editor?.denyEditingRights))
		{
			editor.denyEditingRights(Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED_EDITOR'));
		}
		else
		{
			console.warn('disk.file.editor-onlyoffice: the editor cannot deny the editing rights');
		}

		this.#showNotification();
	}

	replaceHungEditor(): void
	{
		if (this.#state === State.REPLACED)
		{
			return;
		}

		this.#state = State.REPLACED;

		const editor = this.#getEditor();
		if (Type.isFunction(editor?.destroyEditor))
		{
			editor.destroyEditor();
		}

		this.#notification?.close();
		this.#notification = null;

		this.#showPanel(() => this.reopen());
	}

	reopen(): void
	{
		if (this.#hasLeft)
		{
			return;
		}

		const form = this.#readForm();
		if (!form && !Type.isStringFilled(this.#linkToReopen))
		{
			this.#notify({
				id: REOPEN_FAILED_NOTIFICATION_ID,
				content: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED_REOPEN_FAILED'),
			});

			return;
		}

		this.#hasLeft = true;
		this.#beforeLeave();

		if (form)
		{
			this.#submitForm({ url: this.#shortLink.url, fields: form });

			return;
		}

		this.#navigate(this.#linkToReopen);
	}

	#readForm(): ?{ [string]: string }
	{
		// the transition, not `shortLinkContinuationOf`: a continuation returns an employee to the mode of the source
		const form = readShortLinkEditForm(this.#shortLink);

		return form && Type.isStringFilled(this.#shortLink.url) ? form : null;
	}

	#showNotification(): void
	{
		this.#notification = this.#notify({
			content: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED'),
			autoHide: false,
			closeButton: false,
			actions: [
				{
					title: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED_REOPEN'),
					events: {
						click: () => this.reopen(),
					},
				},
			],
			events: {
				onClose: () => {
					// a balloon closes on Escape whatever its options, and the locked page must keep its way out
					if (this.#state === State.LOCKED)
					{
						this.#showNotification();
					}
				},
			},
		});
	}
}
