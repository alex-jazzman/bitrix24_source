import { Dom, Event, Loc, Type } from 'main.core';
import { type ObserverItem } from './observers-api';
import { type ObserversState } from './observers-scenario';

export type ObserversViewHandlers = {
	onAdd: (target: HTMLElement) => void,
	onRemove: (userId: number) => void,
};

const BLOCK_CLASS = 'bp-workflow-info__observers';
const CONTROL_ATTRIBUTE = 'data-observers-control';
const ADD_CONTROL = 'add';
const TITLE_CONTROL = 'title';
const BUSY_CLASS_OF_ADD = 'ui-btn-disabled';

type ControlKey = { kind: 'add' | 'title' | 'remove' | 'link', id: number };

/**
 * The parts of the block that live as long as the container: the live regions are never replaced, or a screen
 * reader may miss a text put into a node it has not seen yet. Kept per container with the last drawn rows and the
 * handlers of the last call, since a redraw that keeps the rows only patches the busy sign of the buttons.
 */
type BlockParts = {
	content: HTMLElement,
	alert: HTMLElement,
	status: HTMLElement,
	titleId: string,
	handlers: ObserversViewHandlers,
	signature: ?string,
	order: Array<number>,
};

const parts: WeakMap<HTMLElement, BlockParts> = new WeakMap();
let titleCounter = 0;

function getParts(container: HTMLElement, handlers: ObserversViewHandlers): BlockParts
{
	const known = parts.get(container);
	if (known)
	{
		known.handlers = handlers;

		return known;
	}

	Dom.clean(container);
	Dom.addClass(container, BLOCK_CLASS);

	const content = Dom.create('div', { props: { className: `${BLOCK_CLASS}-content` } });

	const alert = Dom.create('div', { props: { className: `${BLOCK_CLASS}-error` } });
	alert.setAttribute('role', 'alert');

	const status = Dom.create('div', { props: { className: `${BLOCK_CLASS}-status` } });
	status.setAttribute('role', 'status');
	status.setAttribute('aria-live', 'polite');

	Dom.append(content, container);
	Dom.append(alert, container);
	Dom.append(status, container);

	titleCounter += 1;
	const created = {
		content,
		alert,
		status,
		titleId: `bp-workflow-info-observers-title-${titleCounter}`,
		handlers,
		signature: null,
		order: [],
	};
	parts.set(container, created);

	return created;
}

function textOf(text: ?string): string
{
	return Type.isStringFilled(text) ? text : '';
}

function isBusyControl(control: HTMLElement): boolean
{
	return control.getAttribute('aria-disabled') === 'true';
}

function renderAvatar(item: ObserverItem): HTMLElement
{
	if (Type.isStringFilled(item.avatar))
	{
		const image = Dom.create('img', { props: { className: `${BLOCK_CLASS}-avatar`, alt: '' } });
		image.src = item.avatar;

		return image;
	}

	const placeholder = Dom.create('span', { props: { className: `${BLOCK_CLASS}-avatar --empty` } });
	placeholder.setAttribute('aria-hidden', 'true');

	return placeholder;
}

function renderRow(item: ObserverItem, state: ObserversState, block: BlockParts): HTMLElement
{
	const link = Dom.create('a', { props: { className: `${BLOCK_CLASS}-name` } });
	link.href = item.profileUrl;
	link.textContent = item.name;
	link.setAttribute(CONTROL_ATTRIBUTE, `link:${item.id}`);

	const row = Dom.create('li', { props: { className: `${BLOCK_CLASS}-item` } });
	Dom.append(renderAvatar(item), row);
	Dom.append(link, row);

	if (state.canEdit)
	{
		const remove = Dom.create('button', { props: { className: `${BLOCK_CLASS}-remove` } });
		remove.type = 'button';
		remove.setAttribute(CONTROL_ATTRIBUTE, `remove:${item.id}`);
		remove.setAttribute(
			'aria-label',
			Loc.getMessage('BPWFI_SLIDER_OBSERVERS_REMOVE_ARIA', { '#NAME#': item.name }),
		);
		Event.bind(remove, 'click', () => {
			if (!isBusyControl(remove))
			{
				block.handlers.onRemove(item.id);
			}
		});
		Dom.append(remove, row);
	}

	return row;
}

function renderContent(state: ObserversState, block: BlockParts): void
{
	const content = block.content;
	Dom.clean(content);

	const title = Dom.create('div', { props: { className: `bp-workflow-info__label ${BLOCK_CLASS}-title` } });
	title.id = block.titleId;
	// a last resort of the focus when the control in it is gone and the block has no other
	title.tabIndex = -1;
	title.setAttribute(CONTROL_ATTRIBUTE, TITLE_CONTROL);
	title.textContent = Loc.getMessage('BPWFI_SLIDER_OBSERVERS_TITLE');
	Dom.append(title, content);

	if (Type.isArrayFilled(state.items))
	{
		const list = Dom.create('ul', { props: { className: `${BLOCK_CLASS}-list` } });
		list.setAttribute('aria-labelledby', block.titleId);
		state.items.forEach((item) => Dom.append(renderRow(item, state, block), list));
		Dom.append(list, content);
	}
	else
	{
		const empty = Dom.create('div', { props: { className: `${BLOCK_CLASS}-empty` } });
		empty.textContent = Loc.getMessage('BPWFI_SLIDER_OBSERVERS_EMPTY');
		Dom.append(empty, content);
	}

	if (state.canEdit)
	{
		const add = Dom.create('button', {
			props: { className: `ui-btn ui-btn-xs ui-btn-light-border ${BLOCK_CLASS}-add` },
		});
		add.type = 'button';
		add.setAttribute(CONTROL_ATTRIBUTE, ADD_CONTROL);
		add.setAttribute('aria-haspopup', 'dialog');
		// the name «Add» alone says not what is added: the title of the block describes it
		add.setAttribute('aria-describedby', block.titleId);
		add.textContent = Loc.getMessage('BPWFI_SLIDER_OBSERVERS_ADD');
		Event.bind(add, 'click', () => {
			if (!isBusyControl(add))
			{
				block.handlers.onAdd(add);
			}
		});
		Dom.append(add, content);
	}
}

/**
 * The busy sign keeps the buttons in the tab order: a disabled button would drop the focus the person holds. A
 * click on a busy button is ignored here, and the scenario ignores a second request anyway.
 */
function applyBusy(content: HTMLElement, busy: boolean): void
{
	if (busy)
	{
		content.setAttribute('aria-busy', 'true');
	}
	else
	{
		content.removeAttribute('aria-busy');
	}

	content.querySelectorAll('button').forEach((button) => {
		if (busy)
		{
			button.setAttribute('aria-disabled', 'true');
		}
		else
		{
			button.removeAttribute('aria-disabled');
		}

		if (button.getAttribute(CONTROL_ATTRIBUTE) === ADD_CONTROL)
		{
			if (busy)
			{
				Dom.addClass(button, BUSY_CLASS_OF_ADD);
			}
			else
			{
				Dom.removeClass(button, BUSY_CLASS_OF_ADD);
			}
		}
	});
}

function signatureOf(state: ObserversState): string
{
	return JSON.stringify([
		state.canEdit === true,
		state.items.map((item) => [item.id, item.name, item.avatar, item.profileUrl]),
	]);
}

function parseKey(value: ?string): ?ControlKey
{
	if (value === ADD_CONTROL || value === TITLE_CONTROL)
	{
		return { kind: value, id: 0 };
	}

	const [kind, id] = String(value ?? '').split(':');
	if ((kind === 'remove' || kind === 'link') && Number(id) > 0)
	{
		return { kind, id: Number(id) };
	}

	return null;
}

function findControl(content: HTMLElement, value: string): ?HTMLElement
{
	return content.querySelector(`[${CONTROL_ATTRIBUTE}="${value}"]`);
}

function focusedKey(content: HTMLElement): ?ControlKey
{
	const active = document.activeElement;
	if (!active || !content.contains(active))
	{
		return null;
	}

	return parseKey(active.closest(`[${CONTROL_ATTRIBUTE}]`)?.getAttribute(CONTROL_ATTRIBUTE));
}

/**
 * The control that takes the focus after a redraw: the same one if it is still there; for a removal that is gone
 * from a row still there, the link of the row; for a row that is gone, the same control of the next row, else of the
 * previous one, else «Add», else the title.
 */
function focusTarget(content: HTMLElement, key: ControlKey, order: Array<number>): ?HTMLElement
{
	if (key.kind === ADD_CONTROL || key.kind === TITLE_CONTROL)
	{
		return findControl(content, key.kind) ?? findControl(content, ADD_CONTROL) ?? findControl(content, TITLE_CONTROL);
	}

	const same = findControl(content, `${key.kind}:${key.id}`);
	if (same)
	{
		return same;
	}

	// the row is still there but its removal is gone (the right is lost): its link keeps the place
	const ownLink = key.kind === 'remove' ? findControl(content, `link:${key.id}`) : null;
	if (ownLink)
	{
		return ownLink;
	}

	const index = order.indexOf(key.id);
	const neighbours = index < 0 ? [] : [...order.slice(index + 1), ...order.slice(0, index).reverse()];
	const kinds = key.kind === 'remove' ? ['remove', 'link'] : ['link'];
	for (const kind of kinds)
	{
		for (const id of neighbours)
		{
			const control = findControl(content, `${kind}:${id}`);
			if (control)
			{
				return control;
			}
		}
	}

	return findControl(content, ADD_CONTROL) ?? findControl(content, TITLE_CONTROL);
}

/**
 * Draws the block from the state; it knows nothing of the network, the handlers do. The rows are drawn anew only
 * when they change, and the focus held inside the block is put back after that.
 */
export function renderObservers(
	container: HTMLElement,
	state: ObserversState,
	handlers: ObserversViewHandlers,
): void
{
	const block = getParts(container, handlers);
	const signature = signatureOf(state);

	if (signature !== block.signature)
	{
		const key = focusedKey(block.content);
		renderContent(state, block);

		const target = key ? focusTarget(block.content, key, block.order) : null;
		target?.focus();

		block.signature = signature;
		block.order = state.items.map((item) => item.id);
	}

	applyBusy(block.content, state.busy === true);

	// only a changed text goes into a live region, so the same text is not read out again on a redraw
	const error = textOf(state.error);
	if (block.alert.textContent !== error)
	{
		block.alert.textContent = error;
	}

	const notice = textOf(state.notice);
	if (block.status.textContent !== notice)
	{
		block.status.textContent = notice;
	}
}
