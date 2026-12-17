import { Event, Type } from 'main.core';
import { markRaw, type ComponentOptions, type PropType } from 'ui.vue3';
import { Button as UiButton, ButtonSize, AirButtonStyle } from 'ui.vue3.components.button';
import { Menu, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import {
	type ActionInvokeIntent,
	type ActionMenuCloseReason,
	type ActionMenuIntent,
	type ActionName,
	type ActionsState,
	type CitationMetadata,
	type RetryableActionName,
} from '../../feature/actions/actions';
import { type MailAddressViewModel } from '../../model/types';

type MenuActionName = Exclude<ActionName, 'more' | 'recipient' | 'citation'>;

export type ActionBarLabels = {
	readonly actions: Readonly<Record<ActionName, string>>,
	readonly pending: Readonly<Record<RetryableActionName, string>>,
	readonly retry: Readonly<Record<RetryableActionName, string>>,
	readonly error: Readonly<Record<RetryableActionName, string>>,
};

export type ActionBarLegacyAttributes = Readonly<Partial<Record<
	ActionName,
	Readonly<Record<string, string>>
>>>;

export type ActionBarActionIntent = ActionInvokeIntent | {
	readonly type: 'retry',
	readonly action: RetryableActionName,
};

export type ActionBarOutsideIntent = {
	readonly reason: 'outside',
	readonly returnFocus: boolean,
};

export type ActionBarEscapeIntent = {
	readonly reason: 'escape',
	readonly returnFocus: boolean,
};

export type ActionBarReturnFocusIntent = {
	readonly token: number,
	readonly target: 'more',
};

// Every action of a letter stands in the row on its own: the menu keeps only the integrations
// that show up in a few contexts.
const PrimaryActionNames: readonly MenuActionName[] = [
	'reply',
	'replyAll',
	'forward',
	'discussInChat',
	'assignLabels',
	'unbind',
	'markSpam',
	'delete',
];

const MoreActionNames: readonly MenuActionName[] = [
	'crm',
	'task',
	'chat',
	'calendar',
	'feed',
	'pull',
	'iCal',
];

const RetryableActionNames = new Set<RetryableActionName>([
	'markSpam',
	'delete',
]);

const LegacyHostAttribute = 'data-mail-message-view-host';
const ActionTestIds: Partial<Record<ActionName, string>> = {
	reply: 'mail-message-view-reply',
	replyAll: 'mail-message-view-reply-all',
	forward: 'mail-message-view-forward',
	more: 'mail-message-view-more',
	assignLabels: 'mail-message-view-labels',
	discussInChat: 'mail-message-view-discuss',
	unbind: 'mail-message-view-unbind',
	markSpam: 'mail-message-view-spam',
	delete: 'mail-message-view-delete',
};
const LegacyPrimaryActionClasses: Readonly<Partial<Record<MenuActionName, string>>> = {
	reply: 'mail-msg-view-control-reply',
	replyAll: 'mail-msg-view-control-replyall',
	forward: 'mail-msg-view-control-forward',
};
const ActionIcons: Readonly<Partial<Record<MenuActionName, string>>> = {
	// the set has no mirrored arrow of its own: the reply turns the forward one around
	reply: Outline.FORWARD,
	replyAll: Outline.REPLY_ALL,
	forward: Outline.FORWARD,
	discussInChat: Outline.CHATS,
	assignLabels: Outline.SALE_TAG,
	unbind: Outline.UNLINK,
	markSpam: Outline.BAN_M,
	delete: Outline.TRASHCAN,
};
const MirroredIconClass = 'mail-msg-view-mirrored-icon';
// The compact bar of a letter header: the reply and the chat stand as icons, everything else is in the menu
const CompactIconActionNames: readonly MenuActionName[] = [
	'reply',
	'discussInChat',
];
const CompactMenuActionNames: readonly MenuActionName[] = [
	'reply',
	'replyAll',
	'forward',
	'assignLabels',
	'unbind',
	'markSpam',
	'delete',
	'crm',
	'task',
	'chat',
	'calendar',
	'feed',
	'pull',
	'iCal',
];
const CompactIcons: Readonly<Partial<Record<MenuActionName, string>>> = {
	reply: Outline.REPLY,
	replyAll: Outline.REPLY_ALL,
	forward: Outline.FORWARD,
	discussInChat: Outline.CHATS,
	assignLabels: Outline.SALE_TAG,
	unbind: Outline.UNLINK,
	markSpam: Outline.BAN_M,
	delete: Outline.TRASHCAN,
};
// Opening the compose slider for a forward takes a while, and the button shows it is busy meanwhile.
const ForwardWaitingTimeout = 10000;
const TestId = {
	root: 'mail-message-view-action-bar',
	menu: 'mail-message-view-action-menu',
};

export function removeActionTestIds(root: HTMLElement): void
{
	root.removeAttribute('data-testid');
	root.querySelectorAll('[data-testid]').forEach((element) => element.removeAttribute('data-testid'));
}

type ActionBarData = {
	outsideCloseRequested: boolean,
	forwardWaiting: boolean,
	forwardWaitingTimer: ReturnType<typeof setTimeout> | null,
	compactMenu: Menu | null,
};

function isRetryableActionName(action: ActionName): action is RetryableActionName
{
	return RetryableActionNames.has(action as RetryableActionName);
}

function isActionBarActionIntent(payload?: ActionBarActionIntent): boolean
{
	if (!payload || payload.type !== 'invoke')
	{
		return Boolean(
			payload
			&& payload.type === 'retry'
			&& isRetryableActionName(payload.action),
		);
	}

	if (payload.action === 'recipient')
	{
		return Boolean(payload.recipient);
	}

	if (payload.action === 'citation')
	{
		return Boolean(payload.citation);
	}

	return true;
}

function isMenuCloseReason(reason?: ActionMenuCloseReason): boolean
{
	return reason === 'toggle' || reason === 'escape' || reason === 'outside' || reason === 'action';
}

function isActionMenuIntent(payload?: ActionMenuIntent): boolean
{
	if (!payload)
	{
		return false;
	}

	if (payload.type === 'menu-open' || payload.type === 'menu-toggle')
	{
		return true;
	}

	return payload.type === 'menu-close'
		&& isMenuCloseReason(payload.reason)
		&& Type.isBoolean(payload.returnFocus)
	;
}

// @vue/component
export const ActionBarComponent = {
	name: 'MailMessageViewActionBar',
	components: {
		UiButton,
	},
	props: {
		state: {
			type: Object as PropType<ActionsState>,
			required: true,
		},
		labels: {
			type: Object as PropType<ActionBarLabels | null>,
			default: null,
		},
		legacyActionAttributes: {
			type: Object as PropType<ActionBarLegacyAttributes>,
			default: () => ({}),
		},
		compact: {
			type: Boolean,
			default: false,
		},
		moreLabel: {
			type: String,
			default: '',
		},
	},
	emits: {
		action: (payload?: ActionBarActionIntent): boolean => {
			return isActionBarActionIntent(payload);
		},
		menu: (payload?: ActionMenuIntent): boolean => {
			return isActionMenuIntent(payload);
		},
		outside: (payload?: ActionBarOutsideIntent): boolean => {
			return Boolean(payload && payload.reason === 'outside' && Type.isBoolean(payload.returnFocus));
		},
		escape: (payload?: ActionBarEscapeIntent): boolean => {
			return Boolean(payload && payload.reason === 'escape' && Type.isBoolean(payload.returnFocus));
		},
		'return-focus': (payload?: ActionBarReturnFocusIntent): boolean => {
			return Boolean(payload && Number.isInteger(payload.token) && payload.target === 'more');
		},
	},
	setup(): Object
	{
		return {
			TestId,
			ButtonSize,
			AirButtonStyle,
			Outline,
			CompactIcons,
		};
	},
	data(): ActionBarData
	{
		return {
			outsideCloseRequested: false,
			forwardWaiting: false,
			forwardWaitingTimer: null,
			compactMenu: null,
		};
	},
	computed: {
		primaryActions(): MenuActionName[]
		{
			return PrimaryActionNames.filter((action) => this.state.visibility[action]);
		},
		compactIconActions(): MenuActionName[]
		{
			return CompactIconActionNames.filter((action) => this.state.visibility[action]);
		},
		compactMenuActions(): MenuActionName[]
		{
			return CompactMenuActionNames.filter((action) => this.state.visibility[action]);
		},
		moreActions(): MenuActionName[]
		{
			return MoreActionNames.filter((action) => this.state.visibility[action]);
		},
		recipients(): MailAddressViewModel[]
		{
			return [
				...this.state.context.recipients.to,
				...this.state.context.recipients.cc,
				...this.state.context.recipients.bcc,
				...this.state.context.recipients.replyTo,
			];
		},
		recipientActions(): MailAddressViewModel[]
		{
			return this.canShowRecipientActions ? this.recipients : [];
		},
		canShowRecipientActions(): boolean
		{
			return this.state.visibility.recipient && this.recipients.length > 0;
		},
		canShowCitationAction(): boolean
		{
			return this.state.visibility.citation && this.state.context.citation.available;
		},
		canShowMenu(): boolean
		{
			return this.labels !== null
				&& this.state.visibility.more
				&& (
					this.moreActions.length > 0
					|| this.canShowRecipientActions
					|| this.canShowCitationAction
				)
			;
		},
		menuId(): string
		{
			return `mail-message-view-action-menu-${this.state.context.messageId}`;
		},
	},
	watch: {
		'state.menu.focusReturnToken': function(token: number, previousToken: number): void {
			if (token === previousToken || token <= 0)
			{
				return;
			}

			this.handleReturnFocus(token);
		},
		'state.menu.open': function(open: boolean, wasOpen: boolean): void {
			if (open && !wasOpen)
			{
				this.outsideCloseRequested = false;
				void this.handleFocusFirstMenuItem();
			}
		},
	},
	mounted(): void
	{
		Event.bind(document, 'pointerdown', this.handleDocumentPointerDown);
		this.syncButtonAttributes();
	},
	updated(): void
	{
		this.syncButtonAttributes();
	},
	beforeUnmount(): void
	{
		Event.unbind(document, 'pointerdown', this.handleDocumentPointerDown);
		if (this.forwardWaitingTimer)
		{
			clearTimeout(this.forwardWaitingTimer);
		}
		this.compactMenu?.destroy();
	},
	methods: {
		getHostAttribute(hostId: string): Record<string, string>
		{
			return {
				[LegacyHostAttribute]: hostId,
			};
		},
		getRecipientLabel(recipient: MailAddressViewModel): string
		{
			return recipient.name || recipient.email;
		},
		getRequestStatus(action: ActionName): string
		{
			return isRetryableActionName(action) ? this.state.requests[action].status : 'idle';
		},
		getActionLabel(action: ActionName): string
		{
			if (!this.labels)
			{
				return '';
			}

			if (!isRetryableActionName(action))
			{
				return this.labels.actions[action];
			}

			const request = this.state.requests[action];
			if (request.status === 'pending')
			{
				return this.labels.pending[action];
			}

			if (request.status === 'error' && request.canRetry)
			{
				return this.labels.retry[action];
			}

			if (request.status === 'error')
			{
				return this.labels.error[action];
			}

			return this.labels.actions[action];
		},
		getActionTestId(action: ActionName): string | null
		{
			return ActionTestIds[action] ?? null;
		},
		getLegacyPrimaryActionClass(action: MenuActionName): string
		{
			return LegacyPrimaryActionClasses[action] ?? '';
		},
		getLegacyActionAttributes(action: ActionName): Readonly<Record<string, string>>
		{
			return this.legacyActionAttributes[action] ?? {};
		},
		isActionDisabled(action: ActionName): boolean
		{
			return isRetryableActionName(action) && this.state.requests[action].status === 'pending';
		},
		isActionWaiting(action: MenuActionName): boolean
		{
			return this.isActionDisabled(action) || (action === 'forward' && this.forwardWaiting);
		},
		getActionStyle(action: MenuActionName): string
		{
			return action === 'reply' ? AirButtonStyle.FILLED : AirButtonStyle.PLAIN;
		},
		getActionIcon(action: MenuActionName): string | null
		{
			return ActionIcons[action] ?? null;
		},
		getActionClass(action: MenuActionName): string
		{
			return [
				'mail-message-view-action-bar-button',
				this.getLegacyPrimaryActionClass(action),
				action === 'reply' ? MirroredIconClass : '',
			].filter(Boolean).join(' ');
		},
		getActionDataset(action: MenuActionName): Record<string, string>
		{
			const dataset: Record<string, string> = {
				action,
			};
			const testId = this.getActionTestId(action);
			if (testId)
			{
				dataset.testid = testId;
			}

			// the label picker finds its button and the letter by these attributes
			for (const [name, value] of Object.entries(this.getLegacyActionAttributes(action) as Record<string, string>))
			{
				if (name.startsWith('data-'))
				{
					dataset[name.slice(5).replaceAll(/-([a-z])/g, (match, letter) => letter.toUpperCase())] = value;
				}
			}

			return dataset;
		},
		// The design system button keeps its markup outside the virtual DOM, so the attributes it has no
		// props for are put on the rendered element.
		syncButtonAttributes(): void
		{
			const root = this.$refs.root as HTMLElement | undefined;
			if (!root)
			{
				return;
			}

			if (this.compact)
			{
				this.syncCompactButtonAttributes(root);

				return;
			}

			for (const action of this.primaryActions)
			{
				const button = root.querySelector(`.ui-btn[data-action="${action}"]`);
				if (!(button instanceof HTMLElement))
				{
					continue;
				}

				button.setAttribute('aria-busy', this.isActionWaiting(action) ? 'true' : 'false');
				for (const [name, value] of Object.entries(this.getLegacyActionAttributes(action) as Record<string, string>))
				{
					if (name.startsWith('aria-') && !button.hasAttribute(name))
					{
						button.setAttribute(name, value);
					}
				}
			}
		},
		// an icon-only button speaks through its title and its accessible name
		syncCompactButtonAttributes(root: HTMLElement): void
		{
			for (const button of root.querySelectorAll('.ui-btn[data-action]'))
			{
				const action = (button as HTMLElement).dataset.action as ActionName;
				const label = action === 'more' ? (this.getActionLabel('more') || this.moreLabel) : this.getActionLabel(action);
				button.setAttribute('title', label);
				button.setAttribute('aria-label', label);
			}
		},
		openCompactMenu(): void
		{
			const root = this.$refs.root as HTMLElement | undefined;
			const moreButton = root?.querySelector('.ui-btn[data-action="more"]');
			if (!(moreButton instanceof HTMLElement))
			{
				return;
			}

			// the options of the menu are typed in full, while an item and the menu need only a part of them
			const items = (this.compactMenuActions as MenuActionName[]).map((action: MenuActionName) => ({
				id: `mail-message-view-header-action-${action}`,
				title: this.getActionLabel(action),
				icon: CompactIcons[action],
				onClick: () => {
					this.compactMenu?.close();
					if (action === 'assignLabels')
					{
						// the label picker opens at the element clicked: the anchor stands at the menu button
						(this.$refs.labelsAnchor as HTMLElement | undefined)?.click();

						return;
					}

					this.handleAction(action);
				},
			}));
			if (this.compactMenu)
			{
				this.compactMenu.updateItems(items as unknown as MenuItemOptions[]);
			}
			else
			{
				// the menu keeps private fields, which a reactive proxy cannot reach
				this.compactMenu = markRaw(new Menu({ bindElement: moreButton, items } as unknown as MenuOptions));
			}
			this.compactMenu.show(moreButton);
		},
		handleAction(action: MenuActionName): void
		{
			if (action === 'forward' && !this.forwardWaiting)
			{
				this.forwardWaiting = true;
				this.forwardWaitingTimer = setTimeout(() => {
					this.forwardWaiting = false;
				}, ForwardWaitingTimeout);
			}

			if (isRetryableActionName(action) && this.state.requests[action].status === 'error')
			{
				this.$emit('action', {
					type: 'retry',
					action,
				});

				return;
			}

			this.$emit('action', {
				type: 'invoke',
				action,
			});
		},
		handleRecipient(recipient: MailAddressViewModel): void
		{
			this.$emit('action', {
				type: 'invoke',
				action: 'recipient',
				recipient,
			});
		},
		handleCitation(citation: CitationMetadata): void
		{
			this.$emit('action', {
				type: 'invoke',
				action: 'citation',
				citation,
			});
		},
		handleMenuToggle(): void
		{
			this.$emit('menu', { type: 'menu-toggle' });
		},
		handleOutside(event: FocusEvent): void
		{
			const root = this.$refs.root as HTMLElement | undefined;
			const nextTarget = event.relatedTarget;
			if (
				!this.state.menu.open
				|| (
					nextTarget instanceof Node
					&& root?.contains(nextTarget)
				)
			)
			{
				return;
			}

			this.requestOutsideClose();
		},
		handleDocumentPointerDown(event: PointerEvent): void
		{
			const root = this.$refs.root as HTMLElement | undefined;
			if (
				!this.state.menu.open
				|| !(event.target instanceof Node)
				|| root?.contains(event.target)
			)
			{
				return;
			}

			this.requestOutsideClose();
		},
		requestOutsideClose(): void
		{
			if (this.outsideCloseRequested)
			{
				return;
			}

			this.outsideCloseRequested = true;
			const intent = {
				reason: 'outside',
				returnFocus: false,
			} as const;
			this.$emit('outside', intent);
			this.$emit('menu', {
				type: 'menu-close',
				reason: intent.reason,
				returnFocus: intent.returnFocus,
			});
		},
		handleEscape(event: KeyboardEvent): void
		{
			if (!this.state.menu.open)
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			const intent = {
				reason: 'escape',
				returnFocus: true,
			} as const;
			this.$emit('escape', intent);
			this.$emit('menu', {
				type: 'menu-close',
				reason: intent.reason,
				returnFocus: intent.returnFocus,
			});
		},
		async handleFocusFirstMenuItem(): Promise<void>
		{
			await this.$nextTick();
			const menu = this.$refs.menu as HTMLElement | undefined;
			const firstItem = menu?.querySelector('.mail-message-view-action-bar-menu-item:not(:disabled)');
			if (firstItem instanceof HTMLElement)
			{
				firstItem.focus();
			}
		},
		handleReturnFocus(token: number): void
		{
			const moreButton = this.$refs.moreButton as HTMLElement | undefined;
			moreButton?.focus();
			this.$emit('return-focus', {
				token,
				target: 'more',
			});
		},
	},
	template: `
		<div
			v-if="compact && labels"
			ref="root"
			class="mail-message-view-header-actions"
			:data-testid="TestId.root"
		>
			<UiButton
				v-for="action in compactIconActions"
				:key="action"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:left-icon="CompactIcons[action]"
				:dataset="getActionDataset(action)"
				:loading="isActionWaiting(action)"
				@click="handleAction(action)"
			/>
			<UiButton
				v-if="compactMenuActions.length > 0"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:left-icon="Outline.MORE_VERTICAL_M"
				:dataset="{ action: 'more', testid: 'mail-message-view-more' }"
				@click="openCompactMenu"
			/>
			<span
				v-if="state.visibility.assignLabels"
				ref="labelsAnchor"
				class="mail-message-view-header-labels-anchor"
				aria-hidden="true"
				v-bind="getLegacyActionAttributes('assignLabels')"
			></span>
		</div>
		<div v-else-if="!compact" class="mail-message-view-action-bar-wrapper mail-msg-view-control-wrapper">
			<nav
				v-if="labels"
				ref="root"
				class="mail-message-view-action-bar mail-msg-view-control-block"
				:data-testid="TestId.root"
				@keydown.esc="handleEscape"
				@focusout="handleOutside"
			>
				<UiButton
					v-for="action in primaryActions"
					:key="action"
					:text="getActionLabel(action)"
					:size="ButtonSize.MEDIUM"
					:style="getActionStyle(action)"
					:left-icon="getActionIcon(action)"
					:class="getActionClass(action)"
					:dataset="getActionDataset(action)"
					:loading="isActionWaiting(action)"
					@click="handleAction(action)"
				/>
				<div
					v-if="canShowMenu"
					class="mail-msg-view-control-more-wrapper"
				>
					<button
						ref="moreButton"
						type="button"
						class="mail-message-view-action-bar-button mail-message-view-action-bar-more mail-msg-view-control mail-msg-view-control-more"
						:aria-label="getActionLabel('more')"
						:aria-expanded="state.menu.open ? 'true' : 'false'"
						:aria-controls="menuId"
						data-action="more"
						:data-testid="getActionTestId('more')"
						@click="handleMenuToggle"
					>{{ getActionLabel('more') }}</button>
					<div
						v-if="state.menu.open"
						ref="menu"
						:id="menuId"
						class="mail-message-view-action-bar-menu mail-msg-view-control-more-menu"
						:data-testid="TestId.menu"
					>
						<button
							v-for="action in moreActions"
							:key="action"
							type="button"
							class="mail-message-view-action-bar-menu-item mail-msg-view-control"
							:data-action="action"
							:data-testid="getActionTestId(action)"
							v-bind="getLegacyActionAttributes(action)"
							:disabled="isActionDisabled(action)"
							:aria-busy="getRequestStatus(action) === 'pending' ? 'true' : 'false'"
							@click="handleAction(action)"
						>{{ getActionLabel(action) }}</button>
						<button
							v-if="canShowCitationAction"
							type="button"
							class="mail-message-view-action-bar-menu-item mail-msg-view-control"
							data-action="citation"
							@click="handleCitation(state.context.citation)"
						>{{ getActionLabel('citation') }}</button>
						<button
							v-for="recipient in recipientActions"
							:key="recipient.email"
							type="button"
							class="mail-message-view-action-bar-menu-item mail-msg-view-control"
							data-action="recipient"
							@click="handleRecipient(recipient)"
						>{{ getRecipientLabel(recipient) }}</button>
						<div
							v-for="binding in state.context.bindings"
							:key="binding.id"
							class="mail-message-view-host mail-message-view-action-bar-binding-host"
							v-bind="getHostAttribute(binding.id)"
						></div>
					</div>
				</div>
			</nav>
		</div>
	`,
} satisfies ComponentOptions;
