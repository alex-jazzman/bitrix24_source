import { Dom, Event, Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Outline } from 'ui.icon-set.api.core';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip';

const PINNED_ITEMS_COUNT_CHANGE_EVENT = 'BX.Crm.Timeline:onPinnedItemsCountChange';

export class PinChip
{
	#ownerTypeId: number;
	#ownerId: number;
	#limit: ?number;
	#pinnedCount: ?number;
	#isActive: boolean = false;
	#isSending: boolean = false;
	#isUploading: boolean = false;
	#isServerLimitReached: boolean = false;
	#onLimitSwitchOff: ?Function;
	#chip: Chip;
	#node: ?HTMLElement = null;
	#hintInitialized: boolean = false;

	constructor({ ownerTypeId, ownerId, limit, onLimitSwitchOff }: Object)
	{
		this.#ownerTypeId = ownerTypeId;
		this.#ownerId = ownerId;
		this.#limit = Type.isNumber(limit) ? limit : null;
		this.#pinnedCount = this.#getInitialPinnedCount();
		this.#onLimitSwitchOff = onLimitSwitchOff;
		this.#chip = new Chip({
			size: ChipSize.Sm,
			rounded: true,
			icon: Outline.PIN,
			text: Loc.getMessage('CRM_TIMELINE_COMMENT_PIN_CHIP'),
			design: ChipDesign.OutlineNoAccent,
			onClick: () => this.#toggle(),
		});

		EventEmitter.subscribe(PINNED_ITEMS_COUNT_CHANGE_EVENT, this.#handlePinnedItemsCountChange);
	}

	render(): HTMLElement
	{
		if (!this.#node)
		{
			this.#node = this.#chip.render();
			Dom.attr(this.#node, {
				role: 'button',
				tabindex: '0',
				'data-testid': 'crm-timeline-comment-pin-chip',
				'data-hint-no-icon': 'true',
			});
			Event.bind(this.#node, 'keydown', this.#handleSpaceKeydown);
		}

		this.#updateView();

		return this.#node;
	}

	destroy(): void
	{
		EventEmitter.unsubscribe(PINNED_ITEMS_COUNT_CHANGE_EVENT, this.#handlePinnedItemsCountChange);
	}

	isActive(): boolean
	{
		return this.#isActive;
	}

	reset(): void
	{
		this.#isActive = false;
		this.#updateView();
	}

	setSending(sending: boolean): void
	{
		this.#isSending = sending === true;
		this.#evaluateLimit();
		this.#updateView();
	}

	setUploading(uploading: boolean): void
	{
		this.#isUploading = uploading === true;
		this.#evaluateLimit();
		this.#updateView();
	}

	markLimitReached(): void
	{
		this.#isServerLimitReached = true;
		this.#pinnedCount = Math.max(this.#pinnedCount ?? 0, this.#limit ?? 0);
		this.#isActive = false;
		this.#updateView();
	}

	#getInitialPinnedCount(): ?number
	{
		const timelineManager = globalThis.BX?.CrmTimelineManager?.getDefault?.();
		if (
			!timelineManager
			|| !Type.isFunction(timelineManager.getOwnerTypeId)
			|| !Type.isFunction(timelineManager.getOwnerId)
			|| !Type.isFunction(timelineManager.getPinnedItemsCount)
			|| timelineManager.getOwnerTypeId() !== this.#ownerTypeId
			|| timelineManager.getOwnerId() !== this.#ownerId
		)
		{
			return null;
		}

		const count = timelineManager.getPinnedItemsCount();

		return Type.isNumber(count) ? count : null;
	}

	#handlePinnedItemsCountChange = (event): void => {
		const data = event.getData();
		if (
			!Type.isPlainObject(data)
			|| data.ownerTypeId !== this.#ownerTypeId
			|| data.ownerId !== this.#ownerId
			|| !Type.isNumber(data.count)
		)
		{
			return;
		}

		this.#isServerLimitReached = false;
		this.#pinnedCount = data.count;
		this.#evaluateLimit();
		this.#updateView();
	};

	#handleSpaceKeydown = (event: KeyboardEvent): void => {
		if (event.key === ' ' || event.code === 'Space')
		{
			event.preventDefault();
			this.#toggle();
		}
	};

	#toggle(): void
	{
		if (this.#isDisabled())
		{
			return;
		}

		this.#isActive = !this.#isActive;
		this.#updateView();
	}

	#evaluateLimit(): void
	{
		if (this.#isSending || !this.#hasReachedLimit())
		{
			return;
		}

		const wasActive = this.#isActive;
		this.#isActive = false;

		if (wasActive && Type.isFunction(this.#onLimitSwitchOff))
		{
			this.#onLimitSwitchOff();
		}
	}

	#hasReachedLimit(): boolean
	{
		return this.#isServerLimitReached || (
			this.#limit > 0
			&& this.#pinnedCount !== null
			&& this.#pinnedCount >= this.#limit
		);
	}

	#isDisabled(): boolean
	{
		return this.#isSending || this.#isUploading || this.#hasReachedLimit();
	}

	#updateView(): void
	{
		if (!this.#node)
		{
			return;
		}

		const limitReached = this.#hasReachedLimit();
		const disabled = this.#isDisabled();
		const design = disabled
			? ChipDesign.Disabled
			: (this.#isActive ? ChipDesign.ShadowOutlineAccent2 : ChipDesign.OutlineNoAccent);

		this.#chip.setDesign(design);

		Dom.attr(this.#node, {
			'aria-pressed': String(this.#isActive),
			'aria-disabled': String(disabled),
		});

		if (limitReached)
		{
			const hint = Loc.getMessage('CRM_TIMELINE_COMMENT_PIN_LIMIT_HINT', { '#LIMIT#': this.#limit });
			Dom.attr(this.#node, 'data-hint', hint);
			if (!this.#hintInitialized)
			{
				BX.UI.Hint.initNode(this.#node);
				this.#hintInitialized = true;
			}
		}
		else
		{
			this.#node.removeAttribute('data-hint');
		}
	}
}
