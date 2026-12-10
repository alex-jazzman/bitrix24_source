import { Loc, Type, Text, Event, Dom } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Alert, AlertColor } from 'ui.alerts';
import { Balloon, Center, Position } from 'ui.notification';

export type RecoveryNoticeContext = {
	userId: number,
	objectId: number,
	attachedId: number,
	externalLinkMode: boolean,
	destination: string,
};

type PendingNotice = {
	version: number,
	attemptId: string,
	at: number,
	acceptedAt: ?number,
	destination: string,
	unsavedChanges: boolean,
	source?: 'editor-transport',
};

type NoticeMode = 'loading' | NoticeOutcome;
export type NoticeOutcome = 'error' | 'view' | 'ready' | 'legacy-ready';

const PREFIX = 'disk.vibeoffice.offline-reopen-notice:v1:';
const CURRENT = `${PREFIX}current`;
const SHOWN = `${PREFIX}shown`;
const IDENTITY = /^disk\.vibeoffice\.offline-reopen-notice:v1:[1-9]\d*:[1-9]\d*:(?:0|[1-9]\d*):[01]$/;
const QUERY = 'disk_vo_reopen';
const FRAGMENT = 'disk-vo-reopen';
const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const WINDOW_MS = 120_000;
const RESTORING_MESSAGE = 'DISK_EDITOR_VIBEOFFICE_EVENTS_BUSY_ARIA';
const RESTORED_MESSAGE = 'DISK_EDITOR_VIBEOFFICE_FAILOVER_RECOVERED';
const RECOVERY_NOTICE_TEST_ID = 'disk-vibeoffice-recovery-notice';
const noticeLayouts = new WeakMap();

class RecoveryNotification extends Balloon
{
	render(): HTMLElement
	{
		const content = super.render();
		const margin = this.getStack().getOffsetX();
		Dom.style(content, 'maxWidth', `calc(100vw - ${2 * margin}px)`);

		return content;
	}
}

export class RecoveryNotice
{
	static mount(options: {
		container: HTMLElement,
		context: ?RecoveryNoticeContext,
		mode: NoticeMode,
		allowBootstrap: boolean,
		consumeOnShow?: boolean,
		retryLink?: HTMLAnchorElement,
		deferTransportNotice?: boolean,
		acceptedAttemptId?: string,
		retryForm?: HTMLFormElement,
	})
	{
		let layout = null;
		let completed = null;
		const result = {
			blocked: false,
			shown: false,
			complete: null,
			dispose: () => {
				layout?.release();
				completed?.dispose();
			},
		};
		try
		{
			// Ordinary openings do not depend on storage, including its getter.
			if (readHandoff(window.location.href).status === 'ordinary')
			{
				return result;
			}

			const accepted = this.accept(options.context, options.acceptedAttemptId);
			const pending = accepted.status === 'pending' ? accepted.notice : null;
			const isTransportRecovery = pending?.source === 'editor-transport';
			if (isTransportRecovery && options.deferTransportNotice)
			{
				return result;
			}

			result.blocked = pending === null;
			const waitingForEditor = isTransportRecovery && options.mode === 'loading';
			const interim = waitingForEditor || (isTransportRecovery && options.consumeOnShow === false);
			const key = pending === null ? null : contextKey(options.context);
			const alreadyShown = pending !== null && readShown(key, pending.attemptId);
			const messageId = pending === null
				? 'DISK_EDITOR_VIBEOFFICE_REOPEN_STOPPED_NOTICE_ARIA'
				: noticeMessage(options.mode, pending.unsavedChanges, isTransportRecovery, interim);
			if (messageId !== null)
			{
				const notify = isTransportRecovery && (messageId === RESTORING_MESSAGE || messageId === RESTORED_MESSAGE);
				layout = renderNotice(options.container, messageId, options.mode === 'ready', !alreadyShown, notify);
				result.shown = layout !== null;
				if (!result.shown)
				{
					result.blocked = true;

					return result;
				}
			}

			if (pending !== null)
			{
				if (waitingForEditor)
				{
					result.complete = (mode: NoticeOutcome) => {
						if (completed === null)
						{
							layout?.release();
							layout = null;
							completed = this.mount({ ...options, mode, acceptedAttemptId: pending.attemptId });
						}
					};
				}
				else if (options.consumeOnShow === false)
				{
					if (!isTransportRecovery)
					{
						writeVerified(SHOWN, { key, attemptId: pending.attemptId });
					}
					carryRetryHandoff(options.retryForm ?? options.retryLink, options.context, pending.attemptId);
				}
				else
				{
					writeVerified(SHOWN, { key, attemptId: pending.attemptId });
					clearHandoff(pending.attemptId);
					// Failed removal can leave a harmless pending record, but never hide a warning.
					this.markShown(pending.attemptId, options.acceptedAttemptId);
				}
			}
		}
		catch
		{
			result.blocked = true;
			if (!result.shown)
			{
				layout = renderNotice(options.container, 'DISK_EDITOR_VIBEOFFICE_REOPEN_STOPPED_NOTICE_ARIA');
				result.shown = layout !== null;
			}
		}

		return result;
	}

	static prepare(context: RecoveryNoticeContext, unsavedChanges: boolean, source?: 'editor-transport')
	{
		try
		{
			const key = contextKey(context);
			const at = Date.now();
			if (key === null || !validTime(at) || !Type.isBoolean(unsavedChanges))
			{
				return { status: 'invalid' };
			}

			const attemptId = crypto.randomUUID();
			const notice: PendingNotice = {
				version: 1,
				attemptId,
				at,
				acceptedAt: null,
				destination: context.destination,
				unsavedChanges,
				...(source === undefined ? {} : { source }),
			};
			if (this.navigationTarget(context, attemptId) === null)
			{
				return { status: 'invalid' };
			}

			writeVerified(key, notice);
			writeVerified(CURRENT, { key, attemptId });

			return { status: 'prepared', notice };
		}
		catch
		{
			return { status: 'unavailable' };
		}
	}

	static accept(context: RecoveryNoticeContext, acceptedAttemptId?: string)
	{
		try
		{
			const handoff = readHandoff(window.location.href);
			if (handoff.status === 'ordinary')
			{
				return { status: 'none' };
			}

			if (handoff.status !== 'reopen')
			{
				return { status: 'invalid' };
			}

			const key = contextKey(context);
			if (key === null)
			{
				return { status: 'invalid' };
			}
			const notice = readCurrent(key, handoff.attemptId, acceptedAttemptId);
			if (notice === null || notice.destination !== context.destination)
			{
				return { status: 'invalid' };
			}

			if (notice.acceptedAt === null)
			{
				const accepted = { ...notice, acceptedAt: Date.now() };
				writeVerified(key, accepted);

				return { status: 'pending', notice: accepted };
			}

			return { status: 'pending', notice };
		}
		catch (error)
		{
			return { status: error instanceof SyntaxError ? 'invalid' : 'unavailable' };
		}
	}

	static pending(context: RecoveryNoticeContext): boolean
	{
		return this.accept(context).status === 'pending';
	}

	static markShown(attemptId: string, acceptedAttemptId?: string): boolean
	{
		try
		{
			const index = readIndex();
			if (index === null || index.attemptId !== attemptId || readCurrent(index.key, attemptId, acceptedAttemptId) === null)
			{
				return false;
			}

			sessionStorage.removeItem(index.key);
			if (sessionStorage.getItem(index.key) !== null)
			{
				return false;
			}

			// Do not remove an index replaced by another attempt during cleanup.
			if (sessionStorage.getItem(CURRENT) !== JSON.stringify(index))
			{
				return false;
			}
			sessionStorage.removeItem(CURRENT);

			return sessionStorage.getItem(CURRENT) === null;
		}
		catch
		{
			return false;
		}
	}

	static navigationTarget(context: RecoveryNoticeContext, attemptId: string): ?string
	{
		try
		{
			if (contextKey(context) === null || !UUID.test(attemptId))
			{
				return null;
			}

			const url = new URL(context.destination, window.location.origin);
			if (url.hash !== '' || url.searchParams.has(QUERY))
			{
				return null;
			}
			url.searchParams.set(QUERY, attemptId);
			url.hash = `${FRAGMENT}=${attemptId}`;

			return `${url.pathname}${url.search}${url.hash}`;
		}
		catch
		{
			return null;
		}
	}
}

function carryRetryHandoff(
	retry: ?(HTMLAnchorElement | HTMLFormElement),
	context: RecoveryNoticeContext,
	attemptId: string,
): void
{
	const attribute = retry instanceof HTMLFormElement ? 'action' : 'href';
	if (retry?.getAttribute(attribute) !== context.destination)
	{
		return;
	}
	const target = RecoveryNotice.navigationTarget(context, attemptId);
	if (target !== null)
	{
		retry.setAttribute(attribute, target);
	}
}

function validTime(value: number): boolean
{
	return Number.isSafeInteger(value) && value > 0;
}

function safeDestination(value: string): boolean
{
	if (!Type.isString(value) || !value.startsWith('/') || value.startsWith('//')
		|| [...value].some((character) => character === '\\' || character.codePointAt(0) <= 32
			|| character.codePointAt(0) === 127))
	{
		return false;
	}
	const url = new URL(value, window.location.origin);

	return url.origin === window.location.origin
		&& ![...url.searchParams.keys()].some((name) => /^(vo_sess|sessid|token|documentsessionhash|externallinkcontext)$/i.test(name));
}

function contextKey(context: RecoveryNoticeContext): ?string
{
	if (context === null || !Type.isPlainObject(context)
		|| !Number.isSafeInteger(context.userId) || context.userId <= 0
		|| !Number.isSafeInteger(context.objectId) || context.objectId <= 0
		|| !Number.isSafeInteger(context.attachedId) || context.attachedId < 0
		|| !Type.isBoolean(context.externalLinkMode) || !safeDestination(context.destination))
	{
		return null;
	}

	return `${PREFIX}${context.userId}:${context.objectId}:${context.attachedId}:${context.externalLinkMode ? 1 : 0}`;
}

function writeVerified(key: string, value: Object): void
{
	const serialized = JSON.stringify(value);
	sessionStorage.setItem(key, serialized);
	if (sessionStorage.getItem(key) !== serialized)
	{
		throw new Error('Recovery notice storage verification failed');
	}
}

function readIndex(): { key: string, attemptId: string } | null
{
	const raw = sessionStorage.getItem(CURRENT);
	const index = raw === null ? null : JSON.parse(raw);
	if (index === null || Object.keys(index).length !== 2
		|| !Type.isString(index.key) || !IDENTITY.test(index.key) || !UUID.test(index.attemptId))
	{
		return null;
	}

	return index;
}

function readCurrent(key: string, attemptId: string, acceptedAttemptId?: string): PendingNotice | null
{
	const index = readIndex();
	if (index?.key !== key || index.attemptId !== attemptId)
	{
		return null;
	}
	const raw = sessionStorage.getItem(key);
	const value = raw === null ? null : JSON.parse(raw);
	const now = Date.now();
	const completing = acceptedAttemptId === attemptId && value?.acceptedAt !== null;
	if (value === null || (value.source === undefined
		? Object.keys(value).length !== 6
		: value.source !== 'editor-transport' || Object.keys(value).length !== 7
			|| (!completing && now - value.at > WINDOW_MS))
		|| value.version !== 1
		|| value.attemptId !== attemptId || !UUID.test(value.attemptId)
		|| !validTime(value.at) || !validTime(now) || value.at > now
		|| !Type.isBoolean(value.unsavedChanges) || !safeDestination(value.destination)
		|| (value.acceptedAt === null ? now - value.at > WINDOW_MS
			: !validTime(value.acceptedAt) || value.acceptedAt < value.at || value.acceptedAt > now))
	{
		return null;
	}

	return value;
}

function readHandoff(address: string)
{
	const url = new URL(address);
	const queries = url.searchParams.getAll(QUERY);
	const fragment = url.hash.slice(1);
	const markedFragment = fragment.startsWith(`${FRAGMENT}=`);
	if (queries.length === 0 && !markedFragment)
	{
		return { status: 'ordinary' };
	}
	const query = queries[0];
	const hash = markedFragment ? fragment.slice(FRAGMENT.length + 1) : null;
	if (queries.length > 1 || (query !== undefined && !UUID.test(query))
		|| (hash !== null && !UUID.test(hash)) || (query !== undefined && hash !== null && query !== hash))
	{
		return { status: 'invalid' };
	}

	return { status: 'reopen', attemptId: query ?? hash };
}

function noticeMessage(mode: NoticeMode, unsavedChanges: boolean, isTransportRecovery: boolean, interim: boolean): ?string
{
	if (mode === 'legacy-ready' && !unsavedChanges)
	{
		return null;
	}

	if (mode === 'ready')
	{
		return unsavedChanges
			? 'DISK_EDITOR_VIBEOFFICE_REOPENED_DS_SESSION_LOST'
			: RESTORED_MESSAGE;
	}

	if (isTransportRecovery && !unsavedChanges)
	{
		if (interim)
		{
			return RESTORING_MESSAGE;
		}

		return mode === 'view'
			? 'DISK_EDITOR_VIBEOFFICE_EDIT_TRANSITION_UNAVAILABLE'
			: 'DISK_EDITOR_VIBEOFFICE_ERR_RECOVERY_FAILED';
	}

	return 'DISK_EDITOR_VIBEOFFICE_REOPEN_PENDING_NOTICE_ARIA';
}

function readShown(key: string, attemptId: string): boolean
{
	const raw = sessionStorage.getItem(SHOWN);
	if (raw === null)
	{
		return false;
	}
	const shown = JSON.parse(raw);

	return shown !== null && Object.keys(shown).length === 2
		&& shown.key === key && shown.attemptId === attemptId;
}

function clearHandoff(attemptId: string): void
{
	const handoff = readHandoff(window.location.href);
	if (handoff.status !== 'reopen' || handoff.attemptId !== attemptId)
	{
		throw new Error('Recovery notice address changed');
	}
	const url = new URL(window.location.href);
	url.searchParams.delete(QUERY);
	if (url.hash === `#${FRAGMENT}=${attemptId}`)
	{
		url.hash = '';
	}
	history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
	if (readHandoff(window.location.href).status !== 'ordinary')
	{
		throw new Error('Recovery notice address cleanup failed');
	}
}

function renderNotice(
	container: HTMLElement,
	messageId: string,
	ready: boolean = false,
	announce: boolean = true,
	notify: boolean = false,
)
{
	const message = Loc.getMessage(messageId);
	if (!message || !container?.isConnected)
	{
		return null;
	}

	if (notify)
	{
		const balloon = Center.notify({
			content: Text.encode(message),
			position: Position.TOP_RIGHT,
			type: RecoveryNotification,
			autoHide: ready,
			autoHideDelay: 3000,
			closeButton: ready,
			autofocus: false,
			announce: false,
			testId: RECOVERY_NOTICE_TEST_ID,
		});
		if (balloon && announce)
		{
			LiveAnnouncer.announce(message, ready ? 'polite' : 'assertive');
		}

		return balloon ? { release: () => balloon.close() } : null;
	}

	const node = new Alert({ text: Text.encode(message), color: AlertColor.WARNING, closeBtn: false }).render();
	node.setAttribute('role', 'note');
	node.dataset.testid = RECOVERY_NOTICE_TEST_ID;
	const layout = placeRecoveryNotice(container, node);
	if (!layout.visible())
	{
		layout.release();

		return null;
	}

	if (announce)
	{
		LiveAnnouncer.announce(message, ready ? 'polite' : 'assertive');
	}

	return layout;
}

// Resize only the host-owned outer box; DocsAPI owns the element and iframe inside it.
export function placeRecoveryNotice(container: HTMLElement, node: HTMLElement, editorNode: ?HTMLElement = null)
{
	noticeLayouts.get(container)?.release();
	const editor = editorNode?.parentElement === container
		? editorNode
		: [...container.children].find((child) => Dom.hasClass(child, 'disk-fe-office-editor-box'));
	const previousStyle = editor ? Dom.attr(editor, 'style') : null;
	let disposed = false;
	const update = () => {
		if (!disposed && editor?.isConnected)
		{
			const available = Math.max(0, window.innerHeight - editor.getBoundingClientRect().top);
			Dom.style(editor, 'height', `${available}px`);
		}
	};

	if (editor)
	{
		Dom.insertBefore(node, editor);
	}
	else
	{
		Dom.prepend(node, container);
	}

	update();
	const observer = new ResizeObserver(update);
	observer.observe(node);
	Event.bind(window, 'resize', update);
	const layout = {
		visible: () => noticeIsVisible(node),
		release: () => {
			if (disposed)
			{
				return;
			}

			disposed = true;
			observer.disconnect();
			Event.unbind(window, 'resize', update);
			node.remove();
			Dom.attr(editor, 'style', previousStyle);
			if (noticeLayouts.get(container) === layout)
			{
				noticeLayouts.delete(container);
			}
		},
	};
	noticeLayouts.set(container, layout);

	return layout;
}

function noticeIsVisible(node: HTMLElement): boolean
{
	if (!node.isConnected || node.getClientRects().length === 0
		|| window.getComputedStyle(node).visibility !== 'visible')
	{
		return false;
	}

	const bounds = node.getBoundingClientRect();

	return bounds.width > 0 && bounds.height > 0 && bounds.top >= 0 && bounds.left >= 0
		&& bounds.bottom <= window.innerHeight && bounds.right <= window.innerWidth
		&& !noticeIsClipped(node, bounds);
}

function noticeIsClipped(node: HTMLElement, bounds: DOMRect): boolean
{
	const clips = (overflow) => ['auto', 'scroll', 'hidden', 'clip'].includes(overflow);
	let parent = node.parentElement;
	while (parent && parent !== document.body)
	{
		const style = window.getComputedStyle(parent);
		const area = parent.getBoundingClientRect();
		if ((clips(style.overflowY) && (bounds.top < area.top || bounds.bottom > area.bottom))
			|| (clips(style.overflowX) && (bounds.left < area.left || bounds.right > area.right)))
		{
			return true;
		}

		parent = parent.parentElement;
	}

	return false;
}
