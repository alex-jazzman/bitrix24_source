import { Dom, Event, Text, UI } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Popup, PopupManager } from 'main.popup';
import { FocusNavigator } from 'ui.a11y';
import { Dialog, Item } from 'ui.entity-selector';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { BIcon, Outline as IconSet } from 'ui.icon-set.api.vue';
import type { Scope } from '../type';
import { Store } from '../store';
import { fitDialogHeight, keepFocusOffClosingSelector } from './dashboard-selector';

const DIALOG_HEIGHT = 370;
const TITLE_ID = 'biconnector-dashboard-group-scope-title';
const QUESTION_HINT_ID = 'biconnector-dashboard-group-scope-question-hint';
const QUESTION_HINT_TEXT_ID = 'biconnector-dashboard-group-scope-question-hint-text';
const SCOPE_NAMES_ID = 'biconnector-dashboard-group-scope-names';
const SYSTEM_SCOPE_REASON_ID = 'biconnector-dashboard-group-system-scope-reason';
const POPUP_ANGLE_HALF_WIDTH = 17;
// The pointer may cross the gap between "?" and its hint without hiding it.
const QUESTION_HINT_HIDE_DELAY = 100;

const MORE_SCOPES_HINT = {
	id: 'group-scope-hint',
	popupParameters: {
		bindOptions: {
			position: 'bottom',
		},
		width: 190,
		offsetLeft: -80,
		angle: {
			position: 'top',
			offset: 130,
		},
		cacheable: false,
	},
};
const SYSTEM_SCOPE_HINT = {
	id: 'system-scope-hint',
	popupParameters: {
		bindOptions: {
			position: 'bottom',
		},
		width: 244,
		offsetLeft: -140,
		angle: {
			position: 'top',
			offset: 180,
		},
		cacheable: false,
	},
};

/**
 * A hint closed once is destroyed, and its manager keeps showing the dead popup, so every showing gets
 * a manager of its own; a hint of the same id still fading out goes at once.
 */
export function createScopesHint({ id, popupParameters }: { id: string, popupParameters: Object }): Object
{
	PopupManager.getPopupById(id)?.destroy();

	return UI.Hint.createInstance({ id, popupParameters });
}

/** The phrases of the scopes carry their title in `[title]...[/title]`; the scopes themselves follow it. */
function splitTitle(message: string): { title: string, rest: string }
{
	const match = message.match(/\[title](.*?)\[\/title]/);

	return {
		title: match ? match[1].trim() : '',
		rest: (match ? message.replace(match[0], '') : message).trim(),
	};
}

function isKeyboardFocus(element: HTMLElement): boolean
{
	return element.matches(':focus-visible');
}

/**
 * A hint shown inside a scrolled window stays in it, the way the hints of ui.vue3 place themselves;
 * otherwise it goes into the window around it, so the focus put into the hint stays in the modal window.
 */
function getHintTargetContainer(element: HTMLElement): HTMLElement
{
	let parent = element.parentElement;
	while (parent && parent !== element.ownerDocument.body)
	{
		if (Dom.hasClass(parent, 'popup-window'))
		{
			return parent;
		}

		const { overflowY, position } = getComputedStyle(parent);
		if (['auto', 'scroll', 'overlay'].includes(overflowY) && parent.scrollHeight > parent.clientHeight)
		{
			if (position === 'static')
			{
				Dom.style(parent, 'position', 'relative');
			}

			return parent;
		}

		parent = parent.parentElement;
	}

	return element.ownerDocument.body;
}

export const GroupScopeSelector: BitrixVueComponentProps = {
	props: {
		canEdit: {
			type: Boolean,
			required: true,
		},
	},
	inject: ['escapeLock'],
	compilerOptions: {
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	data(): Object {
		return {
			initialScopedIds: [],
			isDialogOpen: false,
			isQuestionHintShown: false,
			titleId: TITLE_ID,
			questionHintTextId: QUESTION_HINT_TEXT_ID,
			scopeNamesId: SCOPE_NAMES_ID,
			systemScopeReasonId: SYSTEM_SCOPE_REASON_ID,
		};
	},
	computed: {
		scopes(): Scope[]
		{
			return this.$store.getters.groupScopes;
		},
		scopeMessage(): string
		{
			if (this.scopes.length === 0)
			{
				return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_GROUP_EMPTY_MSGVER_1');
			}

			if (this.scopes.length === 1)
			{
				return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_GROUP_MSGVER_1');
			}

			return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_GROUP_MANY_MSGVER_1');
		},
		scopeTitle(): string
		{
			return splitTitle(this.scopeMessage).title;
		},
		hasMoreScopes(): boolean
		{
			return this.scopes.length > 1;
		},
		scopeNames(): string
		{
			return this.scopes.map((scope: Scope) => scope.name).join(', ');
		},
		scopeButtonDescribedBy(): string
		{
			return this.hasMoreScopes ? `${this.titleId} ${this.scopeNamesId}` : this.titleId;
		},
		systemScopeReason(): string
		{
			return this.$Bitrix.Loc.getMessage('BI_GROUP_SYSTEM_SCOPES_HINT');
		},
		scopeElement(): string
		{
			if (this.scopes.length === 0)
			{
				return '';
			}

			const name = Text.encode(this.scopes[0].name);
			if (this.canEdit)
			{
				return `<span class="scope-name" title="${name}">${name}</span>`;
			}

			// The scope of a system group cannot be changed: it is no button, but its hint is reached by Tab.
			// Its name carries every scope, the ones behind "+N" too.
			const label = Text.encode(`${this.scopeTitle} ${this.scopeNames}`);

			return `
				<span
					class="scope-name scope-list-system"
					title="${name}"
					tabindex="0"
					role="group"
					aria-label="${label}"
					aria-describedby="${SYSTEM_SCOPE_REASON_ID}"
				>${name}</span>
			`;
		},
		scopeButtonHtml(): string
		{
			return this.formatScopes(splitTitle(this.scopeMessage).rest);
		},
		scopeText(): string
		{
			return this.formatScopes(
				this.scopeMessage
					.replace('[title]', '<span class="group-scope-title">')
					.replace('[/title]', '</span>'),
			);
		},
		set(): IconSet
		{
			return IconSet;
		},
	},
	methods: {
		formatScopes(message: string): string
		{
			return message
				.replace('#SCOPE#', this.scopeElement)
				.replace('#FIRST_SCOPES#', this.scopeElement)
				.replace('[hint]', '<span class="scope-list scope-list-more group-scope-hint">')
				.replace('[/hint]', '</span>')
				.replace('#NUMBER#', this.scopes.length - 1)
			;
		},
		openScopeSelector(): void
		{
			if (!this.canEdit)
			{
				return;
			}

			if (!this.dialog)
			{
				this.initDialog();
			}

			this.hideMoreScopesHint();
			this.initialScopedIds = this.scopes.map((scope: Scope) => scope.code);

			void this.dialog.setHeight(fitDialogHeight(this.$refs.groupScopes, DIALOG_HEIGHT));
			this.dialog.show();
		},
		initDialog(): void
		{
			const preselectedItems = [];
			for (const scope: Scope of this.scopes)
			{
				preselectedItems.push(['biconnector-superset-scope', scope.code]);
			}
			const focusGuard = keepFocusOffClosingSelector(() => this.dialog, () => this.$refs.scopeButton);
			this.dialog = new Dialog({
				id: 'group-scope-selector',
				targetNode: this.$refs.groupScopes,
				width: 350,
				height: DIALOG_HEIGHT,
				dropdownMode: true,
				compactView: true,
				showAvatars: false,
				enableSearch: true,
				preload: true,
				preselectedItems,
				popupOptions: {
					ariaLabel: this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_DIALOG_ARIA'),
					className: 'biconnector-dashboard-group-scope-dialog',
					events: {
						onShow: () => {
							focusGuard.onShow();
							this.isDialogOpen = true;
						},
						onClose: () => {
							focusGuard.onClose();
							this.isDialogOpen = false;
						},
					},
				},
				entities: [
					{
						id: 'biconnector-superset-scope',
						dynamicLoad: true,
						dynamicSearch: true,
					},
				],
				events: {
					'Item:onSelect': this.onGroupScopeAdd,
					'Item:onDeselect': this.onGroupScopeRemove,
					onHide: this.onDialogHide,
				},
			});
			this.dialog.getPopup().setOffset({ offsetLeft: -320 });
			this.dialog.adjustPosition();
			Dom.addClass(this.dialog.getContainer(), 'biconnector-scope-selector');
		},
		onGroupScopeAdd(event: BaseEvent): void
		{
			const item: Item = event.getData().item;
			const scope: Scope = { code: item.getId(), name: item.getTitle() };
			this.$emit('onGroupScopeAdd', scope);
		},
		onGroupScopeRemove(event: BaseEvent): void
		{
			const item: Item = event.getData().item;
			const scope: Scope = { code: item.getId(), name: item.getTitle() };
			this.$emit('onGroupScopeRemove', scope);
		},
		onDialogHide(event: BaseEvent): void
		{
			const wasChanged: boolean = !Store.areSetsEqual(
				new Set(this.initialScopedIds),
				new Set(this.scopes.map((scope: Scope) => scope.code)),
			);

			EventEmitter.emit(
				'BIConnector.GroupPopup.ScopeSelector:onDialogHide',
				{
					isScopeListEdited: wasChanged,
				},
			);
		},
		onScopeButtonFocus(event: FocusEvent): void
		{
			if (isKeyboardFocus(event.currentTarget) && !this.isDialogOpen)
			{
				this.showMoreScopesHint({ byKeyboard: true });
			}
		},
		onScopeButtonKeyDown(event: KeyboardEvent): void
		{
			if (event.key === 'Escape' && this.isScopesHintHoldingEscape)
			{
				this.hideMoreScopesHint({ byEscape: true });
			}
		},
		showMoreScopesHint({ byKeyboard = false }: { byKeyboard?: boolean } = {}): void
		{
			const hintNode: ?HTMLElement = this.$el.querySelector('.group-scope-hint');
			if (hintNode)
			{
				if (byKeyboard)
				{
					this.holdScopesHintEscape();
				}

				const names: string = this.scopes.slice(1).map((scope: Scope) => Text.encode(scope.name)).join(', ');
				this.hintManager = createScopesHint(MORE_SCOPES_HINT);
				this.hintManager.show(hintNode, names, false);
			}
		},
		hideMoreScopesHint({ byEscape = false }: { byEscape?: boolean } = {}): void
		{
			this.hintManager?.hide();
			this.releaseScopesHintEscape({ byEscape });
		},
		onSystemScopeFocus(event: FocusEvent): void
		{
			if (isKeyboardFocus(event.currentTarget))
			{
				this.showSystemScopesHint({ byKeyboard: true });
			}
		},
		onSystemScopeKeyDown(event: KeyboardEvent): void
		{
			if (event.key === 'Escape' && this.isScopesHintHoldingEscape)
			{
				this.hideSystemScopesHint({ byEscape: true });
			}
		},
		showSystemScopesHint({ byKeyboard = false }: { byKeyboard?: boolean } = {}): void
		{
			const hintNode: HTMLElement = this.$el.querySelector('.scope-list-system');
			let text: string = Text.encode(this.systemScopeReason);
			if (byKeyboard)
			{
				this.holdScopesHintEscape();
				// "+N" cannot be focused in a system group, so the keyboard gets its scopes in this hint.
				if (this.hasMoreScopes)
				{
					const names: string = this.scopes.slice(1).map((scope: Scope) => scope.name).join(', ');
					text += `<br>${Text.encode(
						this.$Bitrix.Loc.getMessage('BI_GROUP_SYSTEM_SCOPES_MORE_HINT', { '#SCOPES#': names }),
					)}`;
				}
			}

			this.systemScopeHintManager = createScopesHint(SYSTEM_SCOPE_HINT);
			this.systemScopeHintManager.show(hintNode, text, false);
		},
		hideSystemScopesHint({ byEscape = false }: { byEscape?: boolean } = {}): void
		{
			this.systemScopeHintManager?.hide();
			this.releaseScopesHintEscape({ byEscape });
		},
		/** A hint of the scopes shown by the keyboard is hidden by Esc, which must not close the window then. */
		holdScopesHintEscape(): void
		{
			if (!this.isScopesHintHoldingEscape)
			{
				this.isScopesHintHoldingEscape = true;
				this.escapeLock.lock();
			}
		},
		releaseScopesHintEscape({ byEscape = false }: { byEscape?: boolean } = {}): void
		{
			if (this.isScopesHintHoldingEscape)
			{
				this.isScopesHintHoldingEscape = false;
				this.escapeLock.unlock({ byEscape });
			}
		},
		attachHintHandlers(): void
		{
			const node: ?HTMLElement = this.$el.querySelector('.group-scope-hint');
			if (node)
			{
				Event.unbindAll(node);
				Event.bind(node, 'mouseenter', () => this.showMoreScopesHint());
				Event.bind(node, 'mouseleave', () => this.hideMoreScopesHint());
			}

			if (!this.canEdit)
			{
				const scopeName: ?HTMLElement = this.$el.querySelector('.scope-list-system');
				if (scopeName)
				{
					Event.unbindAll(scopeName);
					Event.bind(scopeName, 'mouseenter', () => this.showSystemScopesHint());
					Event.bind(scopeName, 'mouseleave', () => this.hideSystemScopesHint());
					Event.bind(scopeName, 'focus', this.onSystemScopeFocus);
					Event.bind(scopeName, 'blur', () => this.hideSystemScopesHint());
					Event.bind(scopeName, 'keydown', this.onSystemScopeKeyDown);
				}
			}
		},
		renderQuestionHintContent(): HTMLElement
		{
			const content: HTMLElement = Dom.create('span', {
				props: { className: 'ui-hint-content', id: QUESTION_HINT_TEXT_ID },
			});
			content.innerHTML = this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_HINT_MSGVER_1')
				.replace('[link]', '<button type="button" class="scope-hint-link">')
				.replace('[/link]', '</button>')
			;

			const link: ?HTMLElement = content.querySelector('.scope-hint-link');
			if (link)
			{
				Event.bind(link, 'click', () => top.BX.Helper.show('redirect=detail&code=25556500'));
				Event.bind(link, 'keydown', this.onQuestionHintLinkKeyDown);
				Event.bind(link, 'blur', this.onQuestionHintBlur);
			}

			return content;
		},
		showQuestionHint({ byKeyboard = false }: { byKeyboard?: boolean } = {}): void
		{
			clearTimeout(this.questionHintHideTimeout);
			if (byKeyboard)
			{
				this.holdEscape();
			}

			if (this.questionHint)
			{
				return;
			}

			const anchor: HTMLElement = this.$refs.groupScopes;
			this.questionHint = new Popup({
				id: QUESTION_HINT_ID,
				className: 'ui-hint-popup ui-hint-popup-interactivity',
				ariaLabel: this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_HINT_BUTTON_ARIA'),
				bindElement: anchor,
				bindOptions: { position: 'bottom' },
				targetContainer: getHintTargetContainer(anchor),
				content: this.renderQuestionHintContent(),
				darkMode: true,
				autoHide: false,
				closeByEsc: false,
				cacheable: false,
				focusTrap: false,
				animation: 'fading',
				angle: true,
				width: 244,
				offsetTop: -4,
				events: {
					onDestroy: () => {
						this.questionHint = null;
						this.isQuestionHintShown = false;
					},
				},
			});
			this.questionHint.show();
			this.isQuestionHintShown = true;
			this.alignQuestionHintAngle(anchor);

			const container: HTMLElement = this.questionHint.getPopupContainer();
			Event.bind(container, 'mouseenter', () => {
				this.isCursorOnQuestionHint = true;
			});
			Event.bind(container, 'mouseleave', () => {
				this.isCursorOnQuestionHint = false;
				this.hideQuestionHintLater();
			});
		},
		alignQuestionHintAngle(anchor: HTMLElement): void
		{
			const anchorRect = anchor.getBoundingClientRect();
			const popupRect = this.questionHint.getPopupContainer().getBoundingClientRect();
			this.questionHint.setAngle({
				offset: anchorRect.left + anchorRect.width / 2 - popupRect.left - POPUP_ANGLE_HALF_WIDTH,
			});
		},
		hideQuestionHint({ byEscape = false }: { byEscape?: boolean } = {}): void
		{
			clearTimeout(this.questionHintHideTimeout);
			this.isCursorOnQuestionHint = false;
			// The state is reset first: removing the focused link blurs it, and the blur comes back here.
			const questionHint: ?Popup = this.questionHint;
			this.questionHint = null;
			this.isQuestionHintShown = false;
			if (this.isQuestionHintHoldingEscape)
			{
				this.isQuestionHintHoldingEscape = false;
				this.escapeLock.unlock({ byEscape });
			}

			questionHint?.destroy();
		},
		hideQuestionHintLater(): void
		{
			clearTimeout(this.questionHintHideTimeout);
			this.questionHintHideTimeout = setTimeout(() => {
				if (!this.isCursorOnQuestionHint && !this.isQuestionHintFocused())
				{
					this.hideQuestionHint();
				}
			}, QUESTION_HINT_HIDE_DELAY);
		},
		isQuestionHintFocused(): boolean
		{
			const active = document.activeElement;

			return (
				active === this.$refs.groupScopes
				|| Boolean(this.questionHint?.getPopupContainer().contains(active))
			);
		},
		focusQuestionQuietly(): void
		{
			this.isQuestionFocusQuiet = true;
			this.$refs.groupScopes.focus();
			this.isQuestionFocusQuiet = false;
		},
		onQuestionFocus(event: FocusEvent): void
		{
			if (!this.isQuestionFocusQuiet && isKeyboardFocus(event.currentTarget))
			{
				this.showQuestionHint({ byKeyboard: true });
			}
		},
		onQuestionHintBlur(event: FocusEvent): void
		{
			const next: ?HTMLElement = event.relatedTarget;
			const isInside = next === this.$refs.groupScopes || this.questionHint?.getPopupContainer().contains(next);
			if (!isInside && !this.isCursorOnQuestionHint)
			{
				this.hideQuestionHint();
			}
		},
		onQuestionKeyDown(event: KeyboardEvent): void
		{
			if (event.key === 'Enter')
			{
				// Enter takes the focus to the link of the hint instead of the click that hides it.
				event.preventDefault();
				this.showQuestionHint({ byKeyboard: true });
				this.questionHint?.getPopupContainer().querySelector('.scope-hint-link')?.focus();

				return;
			}

			if (event.key === 'Escape' && this.questionHint)
			{
				this.holdEscape();
				this.hideQuestionHint({ byEscape: true });
			}
		},
		/** The Esc that hides the hint is released later; the window must not close on it. */
		holdEscape(): void
		{
			if (!this.isQuestionHintHoldingEscape)
			{
				this.isQuestionHintHoldingEscape = true;
				this.escapeLock.lock();
			}
		},
		onQuestionHintLinkKeyDown(event: KeyboardEvent): void
		{
			if (event.key === 'Escape')
			{
				this.holdEscape();
				this.hideQuestionHint({ byEscape: true });
				this.focusQuestionQuietly();

				return;
			}

			if (event.key !== 'Tab')
			{
				return;
			}

			// The hint lies outside the order of the window: Tab leaves it for the controls around "?".
			event.preventDefault();
			this.hideQuestionHint();
			if (event.shiftKey)
			{
				this.focusQuestionQuietly();

				return;
			}

			FocusNavigator.focusNext(this.$el.closest('.popup-window') ?? document.body, {
				from: this.$refs.groupScopes,
				wrap: true,
			});
		},
	},
	mounted(): void
	{
		this.attachHintHandlers();
	},
	updated(): void
	{
		this.attachHintHandlers();
	},
	beforeUnmount(): void
	{
		if (this.dialog)
		{
			this.dialog.destroy();
		}
		this.dialog = null;
		this.hideQuestionHint();
		this.hideMoreScopesHint();
		this.hideSystemScopesHint();

		const node: ?HTMLElement = this.$el.querySelector('.group-scope-hint');
		if (node)
		{
			Event.unbindAll(node);
		}

		const scopeName: ?HTMLElement = this.$el.querySelector('.scope-list-system');
		if (scopeName)
		{
			Event.unbindAll(scopeName);
		}
	},
	emits: [
		'onGroupScopeAdd',
		'onGroupScopeRemove',
	],
	components: {
		BIcon,
	},
	template: `
		<div class="group-scope-selector">
			<template v-if="canEdit">
				<span class="group-scope-title" :id="titleId">{{ scopeTitle }}</span>
				<button
					type="button"
					class="scope-list scope-list-group"
					:aria-expanded="isDialogOpen ? 'true' : 'false'"
					:aria-describedby="scopeButtonDescribedBy"
					ref="scopeButton"
					@click="openScopeSelector"
					@focus="onScopeButtonFocus"
					@blur="hideMoreScopesHint()"
					@keydown="onScopeButtonKeyDown"
					v-html="scopeButtonHtml"
				></button>
				<visually-hidden v-if="hasMoreScopes" :id="scopeNamesId">{{ scopeNames }}</visually-hidden>
			</template>
			<template v-else>
				<span
					class="scope-list scope-list-group"
					v-html="scopeText"
				></span>
				<visually-hidden :id="systemScopeReasonId">{{ systemScopeReason }}</visually-hidden>
			</template>
			<button
				type="button"
				class="group-scope-list-hint"
				ref="groupScopes"
				:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_HINT_BUTTON_ARIA')"
				:aria-describedby="isQuestionHintShown ? questionHintTextId : null"
				@mouseenter="showQuestionHint()"
				@mouseleave="hideQuestionHintLater"
				@click="hideQuestionHint()"
				@focus="onQuestionFocus"
				@blur="onQuestionHintBlur"
				@keydown="onQuestionKeyDown"
			>
				<BIcon
					:name="set.QUESTION"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				></BIcon>
			</button>
		</div>
	`,
};
