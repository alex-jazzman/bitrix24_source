import { Dom, Tag, Text, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import type { Popup } from 'main.popup';

import { BitrixVue, type VueCreateAppResult } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';

import { settings } from 'tasks.v2.lib.analytics';
import { TaskCard, type Params } from 'tasks.v2.application.task-card';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { TaskMappers } from 'tasks.v2.provider.service.task-service';
import { Core } from 'tasks.v2.core';
import { EventName, GroupType, Model, Analytics } from 'tasks.v2.const';
import { UserTypes } from 'tasks.v2.model.users';

import { App } from './component/app';

type HintRegistration = {
	identity: Popup,
	getContainer: () => ?HTMLElement,
	close: () => void,
};

export class TaskCompactCard
{
	#params: Params;
	#popup: Popup;
	#application: ?VueCreateAppResult;
	#handlers: { [eventName: string]: Function };
	#openingFullCard: boolean;
	#closing: boolean = false;
	#unmounted: boolean = false;
	#participantsHint: ?HintRegistration = null;
	#releaseParticipantsHint: ?Function = null;

	constructor(params: Params = {})
	{
		this.#params = params;

		this.#params.taskId ||= Text.getRandom();
		if (this.#params.taskId === 'template0')
		{
			this.#params.taskId = idUtils.boxTemplate(Text.getRandom());
		}
		this.#params.groupId = this.#getInitialGroupId();
	}

	async mount(popup: Popup): Promise<void>
	{
		// Esc or the overlay can close the popup before this extension loads: onAfterClose had no card to
		// unmount, so the lifecycle is finished here; consumers still wait for CardClosed.
		if (this.#closing || this.#unmounted || popup.isDestroyed() || !popup.isShown())
		{
			this.unmount();

			return;
		}

		this.#popup = popup;

		await this.#mountApplication(popup.getContentContainer());

		// Esc or the overlay on the skeleton closes and destroys the popup while the application is still loading:
		// focus has already been restored to the trigger, so nothing below may touch it. onAfterClose ran before
		// the application existed and already sent CardClosed, so only unmounting it is left over.
		if (!this.#isShellActive())
		{
			this.#application?.unmount();
			this.#application = null;
			this.unmount();

			return;
		}

		// The trap activates on the skeleton before Vue mounts, so the default initialFocus
		// cannot find the title yet; move focus to the first field (title) once mounted.
		const focusOptions = this.#params.focusVisible === false ? { focusVisible: false } : undefined;
		popup.getFocusTrap()?.focusFirst(focusOptions);

		this.#adjustPosition();
		this.#subscribe();

		const dragHandle = Tag.render`<div class="tasks-compact-card-popup-drag-handle" aria-hidden="true"/>`;
		Dom.append(dragHandle, popup.getContentContainer());
		this.#popup.setDraggable({
			element: dragHandle,
			restrict: true,
		});
	}

	unmount(): void
	{
		if (this.#unmounted)
		{
			return;
		}

		this.onClose();
		this.#unmounted = true;

		this.#unmountApplication();

		this.#unsubscribe();
	}

	onClose(): void
	{
		if (this.#closing)
		{
			return;
		}

		this.#closing = true;
		this.#closeParticipantsHint();
	}

	getParticipantsHintBoundary(edge: 'first' | 'last'): ?HTMLElement
	{
		const hint = this.#participantsHint;
		const container = hint?.getContainer();
		if (
			!this.#isShellActive()
			|| hint !== this.#participantsHint
			|| !container?.isConnected
			|| hint.identity.isDestroyed()
			|| !hint.identity.isShown()
			|| !hint.identity.getFocusTrap()?.isActive()
		)
		{
			return null;
		}

		return this.#getBoundary(container, edge);
	}

	#isShellActive(): boolean
	{
		return Boolean(
			!this.#closing
			&& !this.#unmounted
			&& this.#popup
			&& !this.#popup.isDestroyed()
			&& this.#popup.isShown()
			&& this.#popup.getPopupContainer().isConnected
			&& this.#popup.getFocusTrap()?.isActive(),
		);
	}

	#getBoundary(container: HTMLElement, edge: 'first' | 'last'): ?HTMLElement
	{
		return edge === 'first'
			? FocusNavigator.getFirst(container, { tabbableOnly: true })
			: FocusNavigator.getLast(container, { tabbableOnly: true })
		;
	}

	#getShellBoundary(edge: 'first' | 'last'): ?HTMLElement
	{
		return this.#isShellActive() ? this.#getBoundary(this.#popup.getPopupContainer(), edge) : null;
	}

	#registerParticipantsHint(hint: HintRegistration): () => void
	{
		if (hint.identity === this.#participantsHint?.identity)
		{
			return this.#releaseParticipantsHint;
		}

		this.#closeParticipantsHint();
		if (!this.#isShellActive())
		{
			hint.identity.getFocusTrap()?.setRestoreFocus(false);
			hint.close();

			return () => {};
		}

		const release = (): void => {
			hint.identity.unsubscribe('onClose', onClose);
			hint.identity.unsubscribe('onDestroy', release);
			if (this.#participantsHint?.identity === hint.identity)
			{
				this.#participantsHint = null;
				this.#releaseParticipantsHint = null;
			}
		};

		const onClose = (): void => {
			const trap = hint.identity.getFocusTrap();
			if (this.#isShellActive() && this.#participantsHint?.identity === hint.identity && !trap?.isActive())
			{
				// A pointer can dismiss the hint before its opening animation activates the trap.
				trap?.activate({ initialFocus: false });
			}

			release();
		};

		this.#participantsHint = hint;
		this.#releaseParticipantsHint = release;
		hint.identity.subscribe('onClose', onClose);
		hint.identity.subscribe('onDestroy', release);

		return release;
	}

	#closeParticipantsHint(): void
	{
		const hint = this.#participantsHint;
		const release = this.#releaseParticipantsHint;
		if (hint)
		{
			hint.identity.getFocusTrap()?.setRestoreFocus(false);
			hint.close();
			release?.();
		}
	}

	#getHintRestoreTarget(fullButton: ?HTMLElement): ?HTMLElement
	{
		if (!this.#isShellActive())
		{
			return null;
		}

		const container = this.#popup.getPopupContainer();
		const activeElement = FocusNavigator.getActiveElement(container);
		if (activeElement?.isConnected && container.contains(activeElement)
			&& InteractivityChecker.isFocusable(activeElement))
		{
			return activeElement;
		}

		if (fullButton?.isConnected && container.contains(fullButton)
			&& fullButton.getAttribute('aria-disabled') !== 'true' && InteractivityChecker.isFocusable(fullButton))
		{
			return fullButton;
		}

		return this.#getShellBoundary('first');
	}

	async #mountApplication(container: HTMLElement): Promise<void>
	{
		await Core.init();

		if (!this.#isShellActive())
		{
			return;
		}

		const {
			taskId,
			analytics,
			url,
			closeCompleteUrl,
			focusVisible,
			...initialTask
		} = this.#params;

		const application = BitrixVue.createApp(App, {
			id: taskId,
			initialTask: Object.fromEntries(Object.entries(initialTask).filter(([, value]) => !Type.isNil(value))),
			analytics,
			focusVisible,
		});

		application.mixin(locMixin);
		application.use(Core.getStore());
		application.provide('compactCardFocus', {
			isShellActive: () => this.#isShellActive(),
			getShellBoundary: (edge) => this.#getShellBoundary(edge),
			registerParticipantsHint: (hint) => this.#registerParticipantsHint(hint),
			getHintRestoreTarget: (fullButton) => this.#getHintRestoreTarget(fullButton),
		});

		this.#application = application;
		application.mount(container);
	}

	#unmountApplication(): void
	{
		this.#application?.unmount();
		this.#application = null;

		if (!this.#openingFullCard)
		{
			EventEmitter.emit(EventName.CardClosed, this.#params);
		}
	}

	#subscribe(): void
	{
		this.#handlers = {
			[`${EventName.CloseCard}:${this.#params.taskId}`]: this.#closeCard,
			[`${EventName.OpenFullCard}:${this.#params.taskId}`]: this.#openFullCard,
			[`${EventName.OpenSliderCard}:${this.#params.taskId}`]: this.#openSliderCard,
			[`${EventName.ShowOverlay}:${this.#params.taskId}`]: this.#showOverlay,
			[`${EventName.HideOverlay}:${this.#params.taskId}`]: this.#hideOverlay,
			[`${EventName.AdjustPosition}:${this.#params.taskId}`]: this.#handleAdjustPosition,
			'BX.Main.Popup:onShow': this.#handlePopupShow,
		};

		Object.entries(this.#handlers).forEach(([event, handler]) => EventEmitter.subscribe(event, handler));
	}

	#unsubscribe(): void
	{
		Object.entries(this.#handlers ?? {}).forEach(([event, handler]) => EventEmitter.unsubscribe(event, handler));
	}

	#openFullCard = (): void => {
		this.#openingFullCard = true;

		this.#closeCard();

		// The flag belongs to the gesture that opened this card: the full card must read the current modality.
		delete this.#params.focusVisible;

		TaskCard.showFullCard(this.#params);
	};

	#openSliderCard = (baseEvent: BaseEvent): void => {
		const task = baseEvent.getData().task;
		const checkLists = baseEvent.getData().checkLists;

		const data = TaskMappers.mapModelToSliderData(task, checkLists);
		// Analytic data
		// ta_sec=tasks&ta_sub=list&ta_el=create_button&p1=isDemo_N&p2=user_intranet
		const path = BX.Uri.addParam(Core.getParams().paths.editPath, {
			SCOPE: 'tasks_grid',
			ta_sec: this.#params.analytics?.context,
			ta_sub: this.#params.analytics?.additionalContext,
			ta_el: this.#params.analytics?.element,
			p1: Analytics.Params.IsDemo(settings.isDemo),
			p2: settings.userType,
		});

		BX.SidePanel.Instance.open(path, {
			requestMethod: 'post',
			requestParams: data,
			cacheable: false,
		});

		this.#closeCard();
	};

	#closeCard = (): void => {
		this.#popup.close();
	};

	#showOverlay = (): void => {
		Dom.addClass(this.#popup.getPopupContainer(), '--overlay');
	};

	#hideOverlay = (): void => {
		Dom.removeClass(this.#popup.getPopupContainer(), '--overlay');
	};

	#handleAdjustPosition = (baseEvent?: BaseEvent): void => {
		const { innerPopup, titleFieldHeight, animate } = baseEvent?.getData() ?? {};
		if (!innerPopup)
		{
			this.#popup.setOffset({
				offsetTop: 0,
			});
			this.#adjustPosition();

			return;
		}

		const innerPopupContainer = innerPopup.getPopupContainer();
		const popupContainer = this.#popup.getPopupContainer();

		const heightDifference = innerPopupContainer.offsetHeight - popupContainer.offsetHeight;
		const popupPaddingTop = 20;
		const offset = titleFieldHeight + heightDifference / 2 + popupPaddingTop * 2;

		Dom.style(popupContainer, '--overlay-offset-top', `-${offset}px`);
		if (!animate)
		{
			this.#adjustPosition();
			Dom.style(popupContainer, 'transition', 'none');
			setTimeout(() => Dom.style(popupContainer, 'transition', null));
		}
	};

	#adjustPosition(): void
	{
		this.#popup.adjustPosition({
			forceBindPosition: true,
		});
	}

	#handlePopupShow = (event): void => {
		const popup: Popup = event.getCompatData()[0];
		if (!this.#ownsPopup(popup))
		{
			return;
		}

		this.#handlePopupShow.openedPopupsCount ??= 0;

		const popupContainer = this.#popup.getPopupContainer();

		const onClose = (): void => {
			popup.unsubscribe('onClose', onClose);
			popup.unsubscribe('onDestroy', onClose);

			this.#handlePopupShow.openedPopupsCount--;
			if (this.#handlePopupShow.openedPopupsCount === 0)
			{
				Dom.removeClass(popupContainer, '--disable-drag');
				this.#popup.setAutoHide(true);
			}
		};

		popup.subscribe('onClose', onClose);
		popup.subscribe('onDestroy', onClose);

		this.#handlePopupShow.openedPopupsCount++;
		Dom.addClass(popupContainer, '--disable-drag');
		this.#popup.setAutoHide(false);
	};

	#ownsPopup(popup: Popup): boolean
	{
		if (!popup || popup === this.#popup)
		{
			return false;
		}

		const cardContainer = this.#popup.getPopupContainer();

		const childContainer = popup.getPopupContainer?.();
		if (childContainer && cardContainer.contains(childContainer))
		{
			return true;
		}

		// Nested field popups can render into document.body, so DOM ancestry misses them;
		// identify card-owned popups by their bind element living inside the card.
		return Type.isElementNode(popup.bindElement) && cardContainer.contains(popup.bindElement);
	}

	#getInitialGroupId(): number | null
	{
		if (this.#params.groupId && Core.getParams().currentUser?.type === UserTypes.Collaber)
		{
			const group = Core.getStore()?.getters[`${Model.Groups}/getById`](this.#params.groupId);
			if (group && group.type !== GroupType.Collab)
			{
				return Core.getParams().defaultCollab?.id;
			}
		}

		return this.#params.groupId || Core.getParams().defaultCollab?.id || undefined;
	}
}
