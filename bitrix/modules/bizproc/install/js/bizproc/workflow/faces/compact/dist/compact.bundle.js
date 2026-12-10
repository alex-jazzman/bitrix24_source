/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
this.BX.Bizproc.Workflow = this.BX.Bizproc.Workflow || {};
(function (exports, ui_designTokens, main_core, ui_avatar, ui_iconSet_api_core, ui_system_typography) {
	'use strict';

	const AVATAR_SIZE = 24;
	const STATUS_ICON_SIZE = 12;
	const DOCUMENT_ICON_SIZE = 20;
	const ARROW_ICON_SIZE = 16;
	const USER_STATUS_YES = 1;
	const USER_STATUS_NO = 2;
	const USER_STATUS_OK = 3;
	const USER_STATUS_CANCEL = 4;
	const DOCUMENT_TYPE_ICONS = Object.freeze({
		crm: ui_iconSet_api_core.Outline.CRM,
		disk: ui_iconSet_api_core.Outline.STORAGE,
		lists: ui_iconSet_api_core.Outline.BULLETED_LIST,
		tasks: ui_iconSet_api_core.Outline.TASK,
		other: ui_iconSet_api_core.Outline.BUSINESS_PROCESS
	});
	const SUCCESS_ICON = {
		icon: ui_iconSet_api_core.Solid.CIRCLE_CHECK,
		tone: 'success'
	};
	const CANCEL_ICON = {
		icon: ui_iconSet_api_core.Solid.CIRCLE_CROSS,
		tone: 'cancel'
	};
	const WAIT_ICON = {
		icon: ui_iconSet_api_core.Solid.CLOCK,
		tone: 'wait'
	};

	/**
	 * The queue of the participants of a process in a row of «Задания бизнес-процессов» and «Мои процессы»:
	 * the author, the last completed task and the running one, as the legacy server queue showed them.
	 */
	class CompactFacesView {
		#data;
		#root = null;
		constructor(data) {
			this.#data = data;
		}
		render() {
			if (!this.#root) {
				this.#root = main_core.Tag.render`<div class="bp-air-faces__queue"></div>`;
				this.#fill();
			}
			return this.#root;
		}
		destroy() {
			main_core.Dom.remove(this.#root);
			this.#root = null;
			this.#data = null;
		}
		#fill() {
			const {
				completed,
				running,
				stateTitle,
				finishedReady
			} = this.#data;
			main_core.Dom.append(this.#renderAuthorStep(), this.#root);
			if (main_core.Type.isPlainObject(completed)) {
				main_core.Dom.append(this.#renderArrow(), this.#root);
				this.#appendPopupLink(completed.moreText, completed.morePopup, (popup, node) => {
					BX.Bizproc.WorkflowFaces.showFaces(popup, node, null, true);
				});
				const status = this.#getStatusIcon(completed.user?.status);
				const step = this.#renderStep(this.#renderAvatar(completed.user, status), 'completed');
				if (main_core.Type.isStringFilled(completed.name)) {
					main_core.Dom.attr(step, 'title', completed.name);
				}
				main_core.Dom.append(step, this.#root);
				this.#appendPopupLink(completed.totalText, completed.totalPopup, (popup, node) => {
					BX.Bizproc.WorkflowFaces.showFaces(popup, node);
				});
			}
			if (main_core.Type.isPlainObject(running)) {
				main_core.Dom.append(this.#renderArrow(), this.#root);
				const status = this.#getStatusIcon(running.user?.status) ?? WAIT_ICON;
				main_core.Dom.append(this.#renderStep(this.#renderAvatar(running.user, status), 'running'), this.#root);
				this.#appendPopupLink(running.totalText, running.totalPopup, (popup, node) => {
					BX.Bizproc.WorkflowFaces.showFaces(popup, node, true);
				});
			}
			if (main_core.Type.isStringFilled(stateTitle)) {
				const state = ui_system_typography.Text.render(stateTitle, {
					size: 'xs',
					wrap: 'truncate',
					className: finishedReady === true ? 'bp-air-faces__state --success' : 'bp-air-faces__state'
				});
				main_core.Dom.attr(state, 'title', stateTitle);
				main_core.Dom.append(state, this.#root);
			}
		}
		#renderAuthorStep() {
			const author = this.#data.author;
			if (main_core.Type.isPlainObject(author)) {
				return this.#renderStep(this.#renderAvatar(author, null), 'author');
			}
			const icon = DOCUMENT_TYPE_ICONS[this.#data.documentType] ?? DOCUMENT_TYPE_ICONS.other;
			const documentIcon = main_core.Tag.render`<span class="bp-air-faces__document"></span>`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon,
				size: DOCUMENT_ICON_SIZE
			}).render(), documentIcon);
			return this.#renderStep(documentIcon, 'author');
		}
		#renderStep(content, kind) {
			const step = main_core.Tag.render`<span class="bp-air-faces__step --${kind}" role="link" tabindex="0"></span>`;
			main_core.Dom.attr(step, 'aria-label', main_core.Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_COMPACT_STEP_ARIA'));
			main_core.Dom.append(content, step);
			return step;
		}
		#renderAvatar(user, status) {
			const userId = main_core.Text.toInteger(user?.id);
			const photo = main_core.Type.isStringFilled(user?.photo) ? user.photo : '';
			const avatar = new ui_avatar.AvatarRound({
				size: AVATAR_SIZE,
				userpicPath: photo
			}).getContainer();
			main_core.Dom.addClass(avatar, 'bp-air-faces__avatar');
			if (userId > 0) {
				main_core.Dom.attr(avatar, 'bx-tooltip-user-id', userId);
			}
			const node = main_core.Tag.render`<span class="bp-air-faces__user"></span>`;
			main_core.Dom.append(avatar, node);
			if (status) {
				const badge = main_core.Tag.render`<span class="bp-air-faces__status --${status.tone}"></span>`;
				main_core.Dom.append(new ui_iconSet_api_core.Icon({
					icon: status.icon,
					size: STATUS_ICON_SIZE
				}).render(), badge);
				main_core.Dom.append(badge, node);
			}
			return node;
		}
		#getStatusIcon(status) {
			switch (main_core.Text.toInteger(status)) {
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
		#renderArrow() {
			const arrow = main_core.Tag.render`<span class="bp-air-faces__arrow" aria-hidden="true"></span>`;
			main_core.Dom.append(new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CHEVRON_RIGHT_S,
				size: ARROW_ICON_SIZE
			}).render(), arrow);
			return arrow;
		}

		// the popup data comes from the server already HTML-encoded for the legacy showFaces
		#appendPopupLink(text, popup, show) {
			if (!main_core.Type.isStringFilled(text) || !main_core.Type.isArrayFilled(popup)) {
				return;
			}
			const link = ui_system_typography.Text.render(text, {
				tag: 'a',
				size: 'xs',
				className: 'bp-air-faces__more'
			});
			main_core.Dom.attr(link, {
				href: '#',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false'
			});
			main_core.Event.bind(link, 'click', event => {
				event.preventDefault();
				if (main_core.Type.isFunction(BX.Bizproc?.WorkflowFaces?.showFaces)) {
					show(popup, link);
				}
			});
			main_core.Dom.append(link, this.#root);
		}
	}

	const CONTAINER_SELECTOR = '[data-role="bp-air-faces"]';
	const MOUNTED_ATTRIBUTE = 'data-bp-air-mounted';

	// the mark is kept on the page, not in the module: a second copy of the extension on the page (a script the page
	// runs once more, or the installed bundle beside its sources) must not subscribe once again
	const SUBSCRIBED = Symbol.for('bizproc.workflow.faces.compact-mount');

	/**
	 * Draws the compact queue in every container the server left for it on «Задания бизнес-процессов» and
	 * «Мои процессы». A container is drawn once, so the queue mounts again at every update of a grid.
	 */
	function mountCompactFaces(root = document) {
		const containers = root.querySelectorAll(`${CONTAINER_SELECTOR}:not([${MOUNTED_ATTRIBUTE}])`);
		for (const container of containers) {
			main_core.Dom.attr(container, MOUNTED_ATTRIBUTE, 'Y');
			const data = readData(container);
			if (data) {
				main_core.Dom.append(new CompactFacesView(data).render(), container);
			}
		}
	}
	function subscribeCompactFacesMount() {
		if (globalThis[SUBSCRIBED] === true) {
			return false;
		}
		globalThis[SUBSCRIBED] = true;
		main_core.Event.ready(() => mountCompactFaces());
		// both screens draw their rows anew on an update of the grid, and the module lists does not mount them itself
		main_core.Event.EventEmitter.subscribe('Grid::updated', () => mountCompactFaces());
		return true;
	}
	function readData(container) {
		try {
			const data = JSON.parse(container.dataset.faces ?? '');
			return main_core.Type.isPlainObject(data) ? data : null;
		} catch {
			return null;
		}
	}

	subscribeCompactFacesMount();

	exports.CompactFacesView = CompactFacesView;
	exports.mountCompactFaces = mountCompactFaces;

})(this.BX.Bizproc.Workflow.Faces = this.BX.Bizproc.Workflow.Faces || {}, window, BX, BX.UI, BX.UI.IconSet, BX.UI.System.Typography);
//# sourceMappingURL=compact.bundle.js.map
