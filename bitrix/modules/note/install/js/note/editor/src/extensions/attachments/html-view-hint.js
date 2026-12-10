import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ajax, Dom, Event, Loc, Runtime } from 'main.core';
import { FocusMonitor } from 'ui.a11y';

import { isMobileLayout } from '../../utils/open-link';
import { FILE_VIEW_SWITCH_META, getHtmlViewerMaxSize } from './file-view-commands';
import { fileViewMenuTarget } from '../block-handle/block-handle-commands';

export const htmlViewHintKey = new PluginKey('note-html-view-hint');

// The answer of the server comes with the page once, while the editors of a single page app come and go:
// a hint closed in one of them is not shown by the next.
let seenInPage = false;

export function resetHtmlViewHintSeenInPage(): void
{
	seenInPage = false;
}

// The card can tell whether a node is in it: Esc is its answer only from there.
export type HtmlViewHintHandle = { hide: () => void, contains?: (node: ?Node) => boolean };

export type HtmlViewHintPresenter = (options: {
	target: HTMLElement,
	title: string,
	text: string,
	buttonText: string,
	onDismiss: () => void,
	// The card has gone by itself - its anchor out of sight: no answer, the hint may come again.
	onHidden?: () => void,
}) => Promise<HtmlViewHintHandle>;

const HINT_WIDTH = 280;

// The callout comes with the first hint only: most pages never show one.
function loadCallout(): Promise<Function>
{
	return Runtime.loadExtension('ui.system.callout').then(({ Callout }) => Callout);
}

// The callout of the portal: a card of its own design in either theme, below its anchor with the arrow at the
// middle of it, above where the page ends; it takes no focus and stays until it is answered.
export const showCalloutHint: HtmlViewHintPresenter = ({ target, title, text, buttonText, onDismiss, onHidden }) => {
	const options = { target, title, text, buttonText, onDismiss, onHidden };

	return loadCallout().then((Callout) => presentCallout(Callout, options));
};

function presentCallout(Callout: Function, { target, title, text, buttonText, onDismiss, onHidden }): HtmlViewHintHandle
{
	let callout = null;
	callout = new Callout({
		target,
		width: HINT_WIDTH,
		positioning: {
			position: 'bottom',
			alignment: 'end',
			// The rounded corner keeps the arrow off the edge of the card: the card steps past the button so the
			// arrow meets the middle of it.
			offset: { cross: 20 },
			pointer: { pointsTo: 'center' },
			flip: { fallbacks: ['flip-axis'] },
		},
		title,
		description: text,
		showClose: true,
		autoFocus: false,
		closeByClickOutside: false,
		// Esc anywhere in the page belongs to what has the focus: the view answers by it only from the card.
		closeByEsc: false,
		buttons: [{
			text: buttonText,
			design: 'design-filled',
			events: {
				click: () => {
					onDismiss();
					callout?.destroy();
				},
			},
		}],
		events: {
			// A close by the person - the cross - is an answer; a hide by the code is not.
			onClose: () => onDismiss(),
			// Every hiding, the answer and the anchor scrolled away included: the view tells them apart.
			onHide: () => onHidden?.(),
		},
	});
	callout.show();

	return {
		hide: () => callout?.destroy(),
		contains: (node) => Boolean(node && callout?.getCard()?.contains(node)),
	};
}

export function saveHtmlViewHintSeen(): Promise<void>
{
	return ajax.runAction('main.userOption.saveOptions', {
		json: { newValues: [{ c: 'note', n: 'html_view_hint', v: 'Y' }] },
	}).then(() => {}, () => {});
}

// The first plaque of a page the article can show as a window: the place where the switch pays off.
export function findHintTarget(doc: Object, limit: number): ?number
{
	let found = null;
	doc.descendants((node, pos) => {
		if (found !== null)
		{
			return false;
		}

		if (fileViewMenuTarget(node, { limit })?.view === 'full')
		{
			found = pos;
		}

		return true;
	});

	return found;
}

class HtmlViewHintView
{
	#extension: Object;
	#done: boolean;
	#target: ?HTMLElement = null;
	#pos: ?number = null;
	#observer: ?IntersectionObserver = null;
	#handle: ?HtmlViewHintHandle = null;
	#pending: boolean = false;
	#lit: ?Object = null;
	#litElement: ?HTMLElement = null;
	#doc: ?Object = null;
	#editable: ?boolean = null;

	constructor(view: Object, extension: Object)
	{
		this.#extension = extension;
		this.#done = extension.options.seen !== false || seenInPage;
		this.update(view);
	}

	update(view: Object): void
	{
		if (this.#done)
		{
			return;
		}

		// The search walks the document: it runs again only when the document or the right to edit it changes.
		if (view.state.doc === this.#doc && view.editable === this.#editable)
		{
			return;
		}

		this.#doc = view.state.doc;
		this.#editable = view.editable;
		const limit = getHtmlViewerMaxSize(this.#extension.editor);
		const pos = view.editable && !isMobileLayout() && limit > 0 ? findHintTarget(view.state.doc, limit) : null;
		const target = pos === null ? null : view.nodeDOM(pos);
		this.#pos = pos;
		this.#watch(target instanceof HTMLElement ? target : null);
	}

	// The author switched a view himself: he has found the switch, the hint has nothing more to say.
	onTransaction(transaction: Object): void
	{
		if (!this.#done && transaction.getMeta(FILE_VIEW_SWITCH_META))
		{
			this.#dismiss();
		}
	}

	destroy(): void
	{
		this.#watch(null);
		this.#unbind();
	}

	#watch(target: ?HTMLElement): void
	{
		if (target === this.#target)
		{
			return;
		}

		this.#hide();
		this.#observer?.disconnect();
		this.#observer = null;
		this.#target = target;
		if (!target || typeof IntersectionObserver === 'undefined')
		{
			return;
		}

		this.#observer = new IntersectionObserver((entries) => {
			if (entries[entries.length - 1].isIntersecting)
			{
				this.#show();
			}
		});
		this.#observer.observe(target);
	}

	// The button "more" of the plaque stands lit while the hint is up, and the hint points at it: its menu is
	// where the view is chosen.
	#show(): void
	{
		if (!this.#wanted(this.#target) || this.#handle || this.#pending)
		{
			return;
		}

		// The card comes first (the callout is loaded with the first hint), the button is lit only then: nothing
		// is held while it loads, and what has changed meanwhile - the author on the keyboard now, the plaque
		// gone, an answer - is seen before anything is shown.
		const target = this.#target;
		this.#pending = true;
		const ready = this.#extension.options.present ? Promise.resolve() : loadCallout();
		ready.then(() => {
			this.#pending = false;
			if (this.#wanted(target) && !this.#handle)
			{
				this.#present(target);
			}
		}).catch(() => {
			this.#pending = false;
		});
	}

	// The card takes no focus and is not read: an author on the keyboard would never reach it, the switch is
	// in the menu "more" for him. It waits for the pointer.
	#wanted(target: ?HTMLElement): boolean
	{
		return !this.#done
			&& Boolean(target)
			&& this.#target === target
			&& FocusMonitor.Instance.getLastInputModality() !== 'keyboard'
		;
	}

	#present(target: HTMLElement): void
	{
		// The hint points at the button "more" of the plaque: its menu holds the switch, and a press on it is
		// the answer. A plaque without the button (no right to switch) is pointed at as a whole.
		const more = target.querySelector('.note-editor-file-attachment-more');
		const anchor = more instanceof HTMLElement ? more : null;
		if (anchor)
		{
			const onPress = () => this.#dismiss();
			Event.bind(anchor, 'click', onPress);
			Dom.addClass(anchor, '--spotlight');
			this.#lit = {
				releaseSpotlight: () => {
					Event.unbind(anchor, 'click', onPress);
					Dom.removeClass(anchor, '--spotlight');
				},
			};
			this.#litElement = anchor;
		}
		this.#pending = true;
		let shown = null;
		const present = this.#extension.options.present ?? showCalloutHint;
		present({
			target: anchor ?? target,
			title: Loc.getMessage('NOTE_EDITOR_HTML_VIEW_HINT_TITLE'),
			text: Loc.getMessage('NOTE_EDITOR_HTML_VIEW_HINT_FULL_VIEW'),
			buttonText: Loc.getMessage('NOTE_EDITOR_HTML_VIEW_HINT_OK'),
			onDismiss: () => this.#dismiss(),
			onHidden: () => {
				if (shown !== null && this.#handle === shown)
				{
					this.#lose();
				}
			},
		}).then((presented) => {
			this.#pending = false;
			if (!this.#wanted(target))
			{
				presented.hide();
				this.#unlight();

				return;
			}

			shown = presented;
			this.#handle = presented;
			this.#bind();
		}).catch(() => {
			this.#pending = false;
			this.#unlight();
		});
	}

	#hide(): void
	{
		const handle = this.#handle;
		this.#handle = null;
		this.#unbind();
		this.#unlight();
		handle?.hide();
	}

	// The card went by itself (its anchor scrolled away): the button is let go and the hint waits for the plaque
	// to come into sight again, unanswered.
	#lose(): void
	{
		this.#hide();
	}

	#unlight(): void
	{
		const lit = this.#lit;
		this.#lit = null;
		this.#litElement = null;
		lit?.releaseSpotlight();
	}

	#dismiss(): void
	{
		if (this.#done)
		{
			return;
		}

		this.#done = true;
		seenInPage = true;
		this.#watch(null);
		this.#unlight();
		(this.#extension.options.save ?? saveHtmlViewHintSeen)();
	}

	// Esc answers the hint only from the card or from the lit button it points at: elsewhere it closes what it
	// belongs to - a menu, a dialog, the page shown on the whole screen.
	#onKeydown = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape')
		{
			return;
		}

		const target = event.target instanceof Node ? event.target : null;
		if (this.#handle?.contains?.(target) || (target && this.#litElement?.contains(target)))
		{
			this.#dismiss();
		}
	};

	#bind(): void
	{
		Event.bind(document, 'keydown', this.#onKeydown, { capture: true });
	}

	#unbind(): void
	{
		Event.unbind(document, 'keydown', this.#onKeydown, { capture: true });
	}
}

/**
 * The one-time hint for the author: an HTML page in the article can be a window, and the button "more" of the
 * plaque opens the menu where the view is chosen. It waits for the first such plaque to come into sight, lights
 * its button and points at it; it never shows on a phone, to a reader or without the viewer, and once closed - by
 * its button, by Esc, by its cross, by a press on the lit button or by a switch of a view - it is never shown
 * to this user again.
 */
export const HtmlViewHint = Extension.create({
	name: 'noteHtmlViewHint',

	addOptions(): Object
	{
		return {
			// Without the answer of the server the hint keeps silent: it could not be told apart from "seen".
			seen: true,
			present: null,
			save: null,
		};
	},

	addProseMirrorPlugins(): Array<Plugin>
	{
		let hintView = null;

		return [
			new Plugin({
				key: htmlViewHintKey,
				view: (view) => {
					hintView = new HtmlViewHintView(view, this);

					return hintView;
				},
				appendTransaction: (transactions) => {
					transactions.forEach((transaction) => hintView?.onTransaction(transaction));

					return null;
				},
			}),
		];
	},
});
