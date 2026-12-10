import { Event, Loc } from 'main.core';

import { type PopupOptions } from 'main.popup';
import { FocusNavigator } from 'ui.a11y';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Popup } from 'ui.vue3.components.popup';

import { Model } from 'tasks.v2.const';
import { type GroupModel } from 'tasks.v2.model.groups';
import { type TaskModel } from 'tasks.v2.model.tasks';
import { groupService } from 'tasks.v2.provider.service.group-service';
import { userService } from 'tasks.v2.provider.service.user-service';

import { groupMeta } from '../group-meta';
import './group-popup.css';

export const GroupPopup = {
	components: {
		Popup,
		UiButton,
	},
	inject: {
		task: {},
	},
	props: {
		getBindElement: {
			type: Function,
			required: true,
		},
	},
	emits: ['openGroup', 'close'],
	setup(): { task: TaskModel }
	{
		return {
			AirButtonStyle,
			ButtonSize,
		};
	},
	data(): Object
	{
		return {
			isPopupShown: false,
			/** @type GroupInfo */
			groupInfo: {},
		};
	},
	computed: {
		group(): ?GroupModel
		{
			return this.$store.getters[`${Model.Groups}/getById`](this.task.groupId);
		},
		bindElement(): HTMLElement
		{
			return this.getBindElement();
		},
		options(): PopupOptions
		{
			return {
				id: 'tasks-field-group-popup',
				bindElement: this.bindElement,
				padding: 24,
				minWidth: 260,
				maxWidth: 400,
				offsetTop: 8,
				closeByEsc: true,
				targetContainer: document.body,
				ariaLabel: this.group?.name || this.loc('TASKS_V2_GROUP_HIDDEN'),
				focusTrap: {
					initialFocus: false,
					restoreFocus: false,
					startBoundary: () => this.keyboardTrigger,
				},
			};
		},
		groupOwnerUrl(): string
		{
			return userService.getUrl(this.groupInfo.ownerId);
		},
		groupMembersCountFormatted(): string
		{
			return Loc.getMessagePlural('TASKS_V2_GROUP_COUNT_MEMBERS', this.groupInfo.numberOfMembers, {
				'#COUNT#': this.groupInfo.numberOfMembers,
			});
		},
		groupAboutFormatted(): string
		{
			return groupMeta.getAbout(this.task.groupId);
		},
		groupRestricted(): boolean
		{
			return !this.group || Boolean(this.group.isRestrictedView);
		},
	},
	created(): void
	{
		this.isUnmounted = false;
		this.reopenGuard = false;
		this.isOpeningByKeyboard = false;
	},
	mounted(): void
	{
		Event.bind(this.bindElement, 'click', this.handleClick);
		Event.bind(this.bindElement, 'mouseenter', this.handleMouseEnter);
		Event.bind(this.bindElement, 'mouseleave', this.handleMouseLeave);
		Event.bind(this.bindElement, 'focusin', this.handleFocusIn);
		Event.bind(this.bindElement, 'focusout', this.handleFocusOut);
		Event.bind(this.bindElement, 'keydown', this.handleTriggerKeyDown);
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
		this.clearTimeouts();

		Event.unbind(this.bindElement, 'click', this.handleClick);
		Event.unbind(this.bindElement, 'mouseenter', this.handleMouseEnter);
		Event.unbind(this.bindElement, 'mouseleave', this.handleMouseLeave);
		Event.unbind(this.bindElement, 'focusin', this.handleFocusIn);
		Event.unbind(this.bindElement, 'focusout', this.handleFocusOut);
		Event.unbind(this.bindElement, 'keydown', this.handleTriggerKeyDown);
		Event.unbind(document, 'mouseover', this.updateHoverElement);
	},
	methods: {
		openGroup(): void
		{
			if (this.groupRestricted)
			{
				return;
			}

			this.closePopup();

			this.$emit('openGroup');
		},
		handleClick(): void
		{
			this.clearTimeouts();
		},
		handleMouseEnter(): void
		{
			if (this.groupRestricted)
			{
				return;
			}

			this.groupInfoPromise = groupService.getGroupInfo(this.group.id);

			this.clearTimeouts();
			this.showTimeout = setTimeout(() => this.showPopup(), 400);
		},
		handleFocusIn(): void
		{
			if (this.groupRestricted)
			{
				return;
			}

			this.groupInfoPromise = groupService.getGroupInfo(this.group.id);
		},
		handleMouseLeave(): void
		{
			Event.unbind(document, 'mouseover', this.updateHoverElement);
			Event.bind(document, 'mouseover', this.updateHoverElement);

			this.clearTimeouts();
			this.closeTimeout = setTimeout(() => {
				if (this.containsFocus())
				{
					return;
				}

				if (!this.$refs.container?.contains(this.hoverElement) && !this.bindElement?.contains(this.hoverElement))
				{
					this.reopenGuard = false;
					this.closePopup();
				}
			}, 100);
		},
		handleFocusOut(): void
		{
			this.clearTimeouts();
			this.closeTimeout = setTimeout(() => {
				if (!this.containsFocus())
				{
					this.reopenGuard = false;
					this.closePopup();
				}
			}, 100);
		},
		handleTriggerKeyDown(event: KeyboardEvent): void
		{
			if (event.key !== 'Tab' || event.shiftKey)
			{
				return;
			}

			if (this.groupRestricted)
			{
				return;
			}

			if (this.reopenGuard || this.isOpeningByKeyboard)
			{
				return;
			}

			if (FocusNavigator.getNext(this.bindElement))
			{
				return;
			}

			const trigger = FocusNavigator.getActiveElement();

			if (this.isPopupShown)
			{
				if (!this.focusPopupContent())
				{
					return;
				}

				this.keyboardTrigger = trigger;
				this.reopenGuard = true;
				event.preventDefault();

				return;
			}

			event.preventDefault();
			this.isOpeningByKeyboard = true;
			void this.openByKeyboard(trigger);
		},
		async openByKeyboard(trigger: ?HTMLElement): Promise<void>
		{
			try
			{
				this.groupInfoPromise ??= groupService.getGroupInfo(this.group.id);
				await this.groupInfoPromise;

				if (this.isUnmounted || !this.containsFocus())
				{
					return;
				}

				const isShown = await this.showPopup();
				if (this.isUnmounted)
				{
					return;
				}

				if (!isShown)
				{
					FocusNavigator.focusNext(document.body, { from: trigger });

					return;
				}

				await this.waitForShowAnimation();

				if (this.isUnmounted || !this.containsFocus())
				{
					return;
				}

				if (!this.focusPopupContent())
				{
					FocusNavigator.focusNext(document.body, { from: trigger });

					return;
				}

				this.keyboardTrigger = trigger;
				this.reopenGuard = true;
			}
			finally
			{
				this.isOpeningByKeyboard = false;
			}
		},
		// until the opening frame is played out, the popup content is fully transparent and cannot be focused
		async waitForShowAnimation(): Promise<void>
		{
			const container = this.$refs.popup?.getPopupInstance?.()?.getPopupContainer?.();
			const animations = container?.getAnimations?.() ?? [];

			await Promise.allSettled(animations.map((animation) => animation.finished));
		},
		focusPopupContent(): boolean
		{
			const focusTrap = this.$refs.popup?.getPopupInstance?.()?.getFocusTrap?.();

			return Boolean(focusTrap?.focusFirst());
		},
		containsFocus(): boolean
		{
			if (this.isUnmounted)
			{
				return false;
			}

			const activeElement = FocusNavigator.getActiveElement();
			if (activeElement === null)
			{
				return false;
			}

			return this.bindElement?.contains(activeElement) || Boolean(this.$refs.popup?.contains(activeElement));
		},
		popupContainsFocus(): boolean
		{
			const activeElement = FocusNavigator.getActiveElement();

			return activeElement !== null && Boolean(this.$refs.popup?.contains(activeElement));
		},
		updateHoverElement(event: MouseEvent): void
		{
			this.hoverElement = event.target;
		},
		async showPopup(): Promise<boolean>
		{
			if (this.isUnmounted)
			{
				return false;
			}

			if (this.groupInfoPromise)
			{
				this.groupInfo = await this.groupInfoPromise;
				if (this.isUnmounted)
				{
					return false;
				}
			}

			if (!this.group || Object.keys(this.groupInfo).length === 0)
			{
				return false;
			}

			this.clearTimeouts();
			this.isPopupShown = true;
			await this.$nextTick();
			if (this.isUnmounted || !this.$refs.popup)
			{
				return false;
			}

			this.$refs.popup.adjustPosition();

			return true;
		},
		closePopup(): void
		{
			this.clearTimeouts();
			Event.unbind(document, 'mouseover', this.updateHoverElement);

			// main.popup reports the closing twice: onClose and onDestroy both arrive as @close;
			// by the second one focus is already back on the trigger, which would drop the reopen guard
			if (!this.isPopupShown)
			{
				return;
			}

			const closedWithFocusInside = this.popupContainsFocus();
			if (!closedWithFocusInside)
			{
				this.reopenGuard = false;
			}

			const trigger = closedWithFocusInside ? this.keyboardTrigger : null;
			this.keyboardTrigger = null;

			this.isPopupShown = false;
			Event.unbind(this.$refs.container, 'mouseleave', this.handleMouseLeave);

			void this.restoreTriggerFocus(trigger);
		},
		async restoreTriggerFocus(trigger: ?HTMLElement): Promise<void>
		{
			if (!trigger)
			{
				return;
			}

			await this.$nextTick();

			if (!document.body.contains(trigger))
			{
				return;
			}

			FocusNavigator.restoreFocus(trigger);
		},
		clearTimeouts(): void
		{
			clearTimeout(this.closeTimeout);
			clearTimeout(this.showTimeout);
		},
	},
	template: `
		<Popup v-if="isPopupShown" :options ref="popup" @close="closePopup">
			<div
				class="tasks-field-group-popup"
				:data-testid="'tasks-group-popup-content-' + task.groupId"
				ref="container"
			>
				<div class="tasks-field-group-popup-header">
					<img class="tasks-field-group-popup-image" :src="encodeURI(group?.image)" :alt="group?.name">
					<div class="tasks-field-group-popup-title-container">
						<div class="tasks-field-group-popup-title" :title="group?.name">{{ group?.name }}</div>
						<div class="tasks-field-group-popup-subtitle">{{ groupMembersCountFormatted }}</div>
					</div>
				</div>
				<div class="tasks-field-group-popup-button">
					<UiButton
						:text="groupAboutFormatted"
						:style="AirButtonStyle.OUTLINE_ACCENT_2"
						:size="ButtonSize.SMALL"
						wide
						:data-testid="'tasks-group-popup-open-btn-' + task.groupId"
						@click="openGroup"
					/>
				</div>
				<div class="tasks-field-group-popup-info">
					<div class="tasks-field-group-popup-field">
						<div class="tasks-field-group-popup-field-title">{{ loc('TASKS_V2_GROUP_OWNER') }}</div>
						<div class="tasks-field-group-popup-field-value">
							<a
								:href="groupOwnerUrl"
								:data-testid="'tasks-group-popup-owner-link-' + task.groupId"
							>
								{{ groupInfo.ownerName }}
							</a>
						</div>
					</div>
					<div class="tasks-field-group-popup-field">
						<div class="tasks-field-group-popup-field-title">{{ loc('TASKS_V2_GROUP_DATE_CREATE') }}</div>
						<div class="tasks-field-group-popup-field-value">{{ groupInfo.dateCreate }}</div>
					</div>
					<div class="tasks-field-group-popup-field">
						<div class="tasks-field-group-popup-field-title">{{ loc('TASKS_V2_GROUP_SUBJECT') }}</div>
						<div class="tasks-field-group-popup-field-value">{{ groupInfo.subjectTitle }}</div>
					</div>
				</div>
			</div>
		</Popup>
	`,
};
