import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { AvatarRound } from 'ui.avatar';
import { Icon, Outline, Solid } from 'ui.icon-set.api.core';
import { Text as TypographyText } from 'ui.system.typography';

import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import 'ui.tooltip';

import './css/compact.css';

export type CompactFacesUser = {
	id: number,
	name: string,
	photo: string,
	status: number,
};

export type CompactFacesData = {
	workflowId: string,
	stateTitle: string,
	finishedReady: boolean,
	author: ?CompactFacesUser,
	documentType: ?('crm' | 'disk' | 'lists' | 'tasks' | 'other'),
	completed: ?{
		name: string,
		user: CompactFacesUser,
		moreText: string,
		morePopup: ?Array<Object>,
		totalText: string,
		totalPopup: ?Array<Object>,
	},
	running: ?{
		user: CompactFacesUser,
		totalText: string,
		totalPopup: ?Array<Object>,
	},
};

type StatusIcon = {
	icon: string,
	tone: 'success' | 'cancel' | 'wait',
};

const AVATAR_SIZE = 24;
const STATUS_ICON_SIZE = 12;
const DOCUMENT_ICON_SIZE = 20;
const ARROW_ICON_SIZE = 16;

const USER_STATUS_YES = 1;
const USER_STATUS_NO = 2;
const USER_STATUS_OK = 3;
const USER_STATUS_CANCEL = 4;

export const DOCUMENT_TYPE_ICONS: { [documentType: string]: string } = Object.freeze({
	crm: Outline.CRM,
	disk: Outline.STORAGE,
	lists: Outline.BULLETED_LIST,
	tasks: Outline.TASK,
	other: Outline.BUSINESS_PROCESS,
});

const SUCCESS_ICON: StatusIcon = { icon: Solid.CIRCLE_CHECK, tone: 'success' };
const CANCEL_ICON: StatusIcon = { icon: Solid.CIRCLE_CROSS, tone: 'cancel' };
const WAIT_ICON: StatusIcon = { icon: Solid.CLOCK, tone: 'wait' };

/**
 * The queue of the participants of a process in a row of «Задания бизнес-процессов» and «Мои процессы»:
 * the author, the last completed task and the running one, as the legacy server queue showed them.
 */
export class CompactFacesView
{
	#data: CompactFacesData;
	#root: ?HTMLElement = null;

	constructor(data: CompactFacesData)
	{
		this.#data = data;
	}

	render(): HTMLElement
	{
		if (!this.#root)
		{
			this.#root = Tag.render`<div class="bp-air-faces__queue"></div>`;
			this.#fill();
		}

		return this.#root;
	}

	destroy(): void
	{
		Dom.remove(this.#root);
		this.#root = null;
		this.#data = null;
	}

	#fill(): void
	{
		const { completed, running, stateTitle, finishedReady } = this.#data;

		Dom.append(this.#renderAuthorStep(), this.#root);

		if (Type.isPlainObject(completed))
		{
			Dom.append(this.#renderArrow(), this.#root);
			this.#appendPopupLink(completed.moreText, completed.morePopup, (popup, node) => {
				BX.Bizproc.WorkflowFaces.showFaces(popup, node, null, true);
			});

			const status = this.#getStatusIcon(completed.user?.status);
			const step = this.#renderStep(this.#renderAvatar(completed.user, status), 'completed');
			if (Type.isStringFilled(completed.name))
			{
				Dom.attr(step, 'title', completed.name);
			}
			Dom.append(step, this.#root);

			this.#appendPopupLink(completed.totalText, completed.totalPopup, (popup, node) => {
				BX.Bizproc.WorkflowFaces.showFaces(popup, node);
			});
		}

		if (Type.isPlainObject(running))
		{
			Dom.append(this.#renderArrow(), this.#root);

			const status = this.#getStatusIcon(running.user?.status) ?? WAIT_ICON;
			Dom.append(this.#renderStep(this.#renderAvatar(running.user, status), 'running'), this.#root);

			this.#appendPopupLink(running.totalText, running.totalPopup, (popup, node) => {
				BX.Bizproc.WorkflowFaces.showFaces(popup, node, true);
			});
		}

		if (Type.isStringFilled(stateTitle))
		{
			const state = TypographyText.render(stateTitle, {
				size: 'xs',
				wrap: 'truncate',
				className: finishedReady === true ? 'bp-air-faces__state --success' : 'bp-air-faces__state',
			});
			Dom.attr(state, 'title', stateTitle);
			Dom.append(state, this.#root);
		}
	}

	#renderAuthorStep(): HTMLElement
	{
		const author = this.#data.author;
		if (Type.isPlainObject(author))
		{
			return this.#renderStep(this.#renderAvatar(author, null), 'author');
		}

		const icon = DOCUMENT_TYPE_ICONS[this.#data.documentType] ?? DOCUMENT_TYPE_ICONS.other;
		const documentIcon = Tag.render`<span class="bp-air-faces__document"></span>`;
		Dom.append(new Icon({ icon, size: DOCUMENT_ICON_SIZE }).render(), documentIcon);

		return this.#renderStep(documentIcon, 'author');
	}

	#renderStep(content: HTMLElement, kind: string): HTMLElement
	{
		const step = Tag.render`<span class="bp-air-faces__step --${kind}" role="link" tabindex="0"></span>`;
		Dom.attr(step, 'aria-label', Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_COMPACT_STEP_ARIA'));
		Dom.append(content, step);

		return step;
	}

	#renderAvatar(user: ?CompactFacesUser, status: ?StatusIcon): HTMLElement
	{
		const userId = Text.toInteger(user?.id);
		const photo = Type.isStringFilled(user?.photo) ? user.photo : '';

		const avatar = new AvatarRound({ size: AVATAR_SIZE, userpicPath: photo }).getContainer();
		Dom.addClass(avatar, 'bp-air-faces__avatar');
		if (userId > 0)
		{
			Dom.attr(avatar, 'bx-tooltip-user-id', userId);
		}

		const node = Tag.render`<span class="bp-air-faces__user"></span>`;
		Dom.append(avatar, node);

		if (status)
		{
			const badge = Tag.render`<span class="bp-air-faces__status --${status.tone}"></span>`;
			Dom.append(new Icon({ icon: status.icon, size: STATUS_ICON_SIZE }).render(), badge);
			Dom.append(badge, node);
		}

		return node;
	}

	#getStatusIcon(status: ?number): ?StatusIcon
	{
		switch (Text.toInteger(status))
		{
			case USER_STATUS_YES:
			case USER_STATUS_OK:
				return SUCCESS_ICON;
			case USER_STATUS_NO:
			case USER_STATUS_CANCEL:
				return CANCEL_ICON;
			default:
				return null;
		}
	}

	#renderArrow(): HTMLElement
	{
		const arrow = Tag.render`<span class="bp-air-faces__arrow" aria-hidden="true"></span>`;
		Dom.append(new Icon({ icon: Outline.CHEVRON_RIGHT_S, size: ARROW_ICON_SIZE }).render(), arrow);

		return arrow;
	}

	// the popup data comes from the server already HTML-encoded for the legacy showFaces
	#appendPopupLink(
		text: string,
		popup: ?Array<Object>,
		show: (popup: Array<Object>, node: HTMLElement) => void,
	): void
	{
		if (!Type.isStringFilled(text) || !Type.isArrayFilled(popup))
		{
			return;
		}

		const link = TypographyText.render(text, { tag: 'a', size: 'xs', className: 'bp-air-faces__more' });
		Dom.attr(link, { href: '#', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
		Event.bind(link, 'click', (event: MouseEvent) => {
			event.preventDefault();
			if (Type.isFunction(BX.Bizproc?.WorkflowFaces?.showFaces))
			{
				show(popup, link);
			}
		});

		Dom.append(link, this.#root);
	}
}
