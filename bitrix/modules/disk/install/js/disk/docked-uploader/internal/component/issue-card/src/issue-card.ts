import { defineComponent, type PropType } from 'ui.vue3';
import { Dom, Event, Type } from 'main.core';
import { Popup } from 'main.popup';
import { AvatarHexagon, AvatarRound, AvatarSquare } from 'ui.avatar';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { HeadlineXs, TextSm, TextXs } from 'ui.system.typography.vue';
import { Illustration as UiIllustration } from 'ui.system.illustration.vue';

import { raiseAboveWidget } from 'disk.docked-uploader.internal.lib.z-index';

import './issue-card.css';

/**
 * Shell of one attention block: the status strip the stack shows as its active layer
 * (MD-08/MD-09). A 3D illustration of the design system leads it; beside it go the heading,
 * the description, the caption naming the queue and, last, the actions. The two blocks that fill
 * it in (a queue status and the process parameters) share it and cannot drift apart in
 * padding or accent.
 *
 * Test ids come from the caller: the nodes of this card are the nodes those components have
 * always exposed, and the shell must not rename them.
 */
// Side of the illustration box. The pictures of the library keep a transparent margin of about
// an eighth of the box around the tile; the styles take it back, so the tile itself stands at
// the inset of the card on the left and at the top.
const ART_SIZE = 56;

// A queue the block is about, as its chip names it: the caption of its section and the storage
// it uploads into, which the chip pictures by its avatar.
export type IssueCardQueueChip = {
	caption: string;
	// The caption split where the storage meets the folder, with the separator between them;
	// given, the chip draws an arrow there. The parts joined with it are the caption itself.
	storagePart?: string;
	separator?: string;
	folderPart?: string;
	storageName?: string | null;
	storageKind?: string | null;
	storageImageSrc?: string | null;
};

type ChipAvatarClass = new (options: Record<string, string | number>) => { renderTo(node: HTMLElement): unknown };

// The shape tells the kind of storage the way the section header does: a person is round, a
// group is a hexagon, the common storage and anything else a square.
const CHIP_AVATAR_CLASS: Record<string, ChipAvatarClass> = {
	user: AvatarRound,
	group: AvatarHexagon,
};
const CHIP_AVATAR_SIZE = 14;
const CHIP_ARROW_SIZE = 14;

// The card stands in the header of the widget, which does not scroll: past two rows the chips
// give way to a "+N" chip, and the queues behind it show in a popup over that chip.
const MAX_CHIP_ROWS = 2;
// Time the cursor has to cross the gap from the "+N" chip into its popup.
const MORE_POPUP_CLOSE_DELAY = 200;
const CHIP_CLASS = 'disk-docked-uploader-issue-card__chip';
const HIDDEN_CHIP_CLASS = '--hidden';

// What the chips keep outside the reactive state: the observer, the "+N" chip and its popup.
type ChipsOverflow = {
	observer: ResizeObserver | null;
	observedHost: HTMLElement | null;
	width: number;
	visibleCount: number;
	more: Chip | null;
	popup: Popup | null;
	closeTimer: ReturnType<typeof setTimeout> | null;
};

function destroyChipsIn(host: HTMLElement | null | undefined): void
{
	if (!host)
	{
		return;
	}

	[...host.children].forEach((node: Element) => Chip.getByNode(node as HTMLElement)?.destroy());
	Dom.clean(host);
}

export const IssueCard = defineComponent({
	name: 'DiskDockedUploaderIssueCard',
	components: { UiIllustration, HeadlineXs, TextSm, TextXs },
	props: {
		testId: {
			type: String,
			required: true,
		},
		// Prefix of the inner node ids: `<prefix>-icon`, `-title`, `-text`, `-meta`.
		nodePrefix: {
			type: String,
			required: true,
		},
		// A small glyph in the line of the heading: the block is kept compact.
		// Name of the illustration (IllustrationName of ui.system.illustration).
		illustration: {
			type: String,
			required: true,
		},
		title: {
			type: String,
			required: true,
		},
		text: {
			type: String,
			default: '',
		},
		// "Storage · Folder" of the queue this block belongs to. The stack shows one block at
		// a time, so without the caption the user cannot tell which queue it is about.
		meta: {
			type: String,
			default: '',
		},
		// With a single queue on screen the caption tells nothing apart, so it is kept for a
		// screen reader only - the block still says whose it is when read out.
		// The queues the block is about, drawn as chips under the description. Given, they stand
		// in for the plain caption line.
		queueChips: {
			type: Array as PropType<IssueCardQueueChip[]>,
			default: () => [],
		},
		metaForReader: {
			type: Boolean,
			default: false,
		},
		// `alert` is the card of a problem (UX: soft red outline); `neutral` is the one block
		// that reports no trouble - the parameters already in force, which the layout does not
		// draw and which must not borrow the alert accent.
		tone: {
			type: String as PropType<'alert' | 'neutral'>,
			default: 'alert',
		},
	},
	setup(): { ART_SIZE: number; overflow: ChipsOverflow }
	{
		return {
			ART_SIZE,
			overflow: {
				observer: null,
				observedHost: null,
				width: 0,
				visibleCount: 0,
				more: null,
				popup: null,
				closeTimer: null,
			},
		};
	},
	computed: {
		rootClass(): string
		{
			return `disk-docked-uploader-issue-card --${this.tone}`;
		},
	},
	watch: {
		queueChips: {
			// The caller derives a fresh list on every change of the queues; the same chips
			// again are not redrawn, so an open popup is not torn from under the cursor.
			handler(next: IssueCardQueueChip[], previous: IssueCardQueueChip[]): void
			{
				if (next !== previous && JSON.stringify(next) === JSON.stringify(previous))
				{
					return;
				}

				this.renderQueueChips();
			},
			deep: true,
			flush: 'post',
		},
	},
	mounted(): void
	{
		this.renderQueueChips();
	},
	beforeUnmount(): void
	{
		this.overflow.observer?.disconnect();
		this.overflow.observer = null;
		this.overflow.observedHost = null;
		this.destroyQueueChips();
	},
	methods: {
		destroyQueueChips(): void
		{
			this.destroyMorePopup();
			this.removeMoreChip();
			destroyChipsIn(this.$refs.chips as HTMLElement | undefined);
		},
		renderQueueChips(): void
		{
			this.destroyQueueChips();
			const host = this.$refs.chips as HTMLElement | undefined;
			this.observeChips(host ?? null);
			if (!host)
			{
				return;
			}

			this.queueChips.forEach((item: IssueCardQueueChip) => {
				const node = this.renderChip(item);
				Dom.addClass(node, CHIP_CLASS);
				this.markChipCaption(node, true);
				Dom.append(node, host);
			});

			this.layoutQueueChips();
		},
		// Vanilla chip of the design system for one queue. A chip here names, it does not act:
		// it is taken out of the tab order. The text goes in through setText - the constructor
		// would put it into the markup as HTML, and a caption carries a folder name a user typed.
		renderChip(item: IssueCardQueueChip): HTMLElement
		{
			const chip = new Chip({ design: ChipDesign.ShadowNoAccent, size: ChipSize.Xs, rounded: true });
			const node = chip.render();
			chip.setText(item.caption);
			Dom.attr(node, 'tabindex', null);
			Dom.style(node, 'cursor', 'default');
			if (item.storageName)
			{
				Dom.prepend(this.renderChipAvatar(item), node);
			}

			const text = node.querySelector<HTMLElement>('.ui-chip-text');
			if (text !== null)
			{
				this.drawCaptionArrow(text, item);
			}

			return node;
		},
		// The caption mark sits on the text alone: the initials of an avatar are text too, and the
		// caption is matched letter for letter against the section it names. The chip offers no
		// hook of its own for its text. Only a chip on screen carries it.
		markChipCaption(node: HTMLElement, marked: boolean): void
		{
			const text = node.querySelector<HTMLElement>('.ui-chip-text');
			if (text !== null)
			{
				Dom.attr(text, 'data-testid', marked ? this.nodeId('meta') : null);
			}
		},
		// A chip behind "+N" leaves the flow but not the card: it is hidden the way the caption for
		// a reader is, so a screen reader still reads every queue the block is about.
		setChipHidden(node: HTMLElement, hidden: boolean): void
		{
			if (hidden)
			{
				Dom.addClass(node, HIDDEN_CHIP_CLASS);
			}
			else
			{
				Dom.removeClass(node, HIDDEN_CHIP_CLASS);
			}
			this.markChipCaption(node, !hidden);
		},
		// The rows are read off the layout: the chips are laid out in full first, and the first
		// chip of the third row is where "+N" starts. "+N" itself must stay in the second row,
		// so the chips before it give way one by one until it does.
		layoutQueueChips(): void
		{
			const host = this.$refs.chips as HTMLElement | undefined;
			this.destroyMorePopup();
			this.removeMoreChip();
			if (!host)
			{
				return;
			}

			this.overflow.width = host.clientWidth;
			const chips = [...host.children] as HTMLElement[];
			chips.forEach((node: HTMLElement) => this.setChipHidden(node, false));
			this.overflow.visibleCount = chips.length;

			const rowTops: number[] = [];
			const overflowAt = chips.findIndex((node: HTMLElement) => {
				const top = node.offsetTop;
				if (!rowTops.includes(top))
				{
					rowTops.push(top);
				}

				return rowTops.length > MAX_CHIP_ROWS;
			});
			if (overflowAt === -1)
			{
				return;
			}

			const lastRowTop = rowTops[MAX_CHIP_ROWS - 1];
			let visibleCount = overflowAt;
			chips.slice(visibleCount).forEach((node: HTMLElement) => this.setChipHidden(node, true));
			const more = this.renderMoreChip(chips.length - visibleCount);
			Dom.append(more, host);
			while (visibleCount > 0 && more.offsetTop > lastRowTop)
			{
				visibleCount--;
				this.setChipHidden(chips[visibleCount], true);
				this.overflow.more?.setText(`+${chips.length - visibleCount}`);
			}

			this.overflow.visibleCount = visibleCount;
		},
		// The count is a number, not a phrase. The chip is reachable from the keyboard: focus
		// opens the popup as the pointer does, Esc closes it.
		renderMoreChip(count: number): HTMLElement
		{
			const chip = new Chip({ design: ChipDesign.ShadowNoAccent, size: ChipSize.Xs, rounded: true });
			const node = chip.render();
			chip.setText(`+${count}`);
			Dom.attr(node, {
				'data-testid': this.nodeId('chips-more'),
				role: 'button',
				'aria-haspopup': 'true',
				'aria-expanded': 'false',
			});
			Dom.style(node, 'cursor', 'default');
			Event.bind(node, 'mouseenter', this.openMorePopup);
			Event.bind(node, 'focus', this.openMorePopup);
			Event.bind(node, 'mouseleave', this.scheduleMorePopupClose);
			Event.bind(node, 'blur', this.handleMoreBlur);
			Event.bind(node, 'keydown', this.handleMoreKeydown);
			this.overflow.more = chip;

			return node;
		},
		removeMoreChip(): void
		{
			const node = this.overflow.more?.getWrapper();
			if (node)
			{
				Event.unbindAll(node);
				Dom.remove(node);
			}

			this.overflow.more?.destroy();
			this.overflow.more = null;
		},
		// A click inside the popup takes the focus off "+N": the popup stays while the cursor is
		// over it.
		handleMoreBlur(): void
		{
			if (!this.overflow.popup?.getPopupContainer().matches(':hover'))
			{
				this.closeMorePopup();
			}
		},
		handleMoreKeydown(event: KeyboardEvent): void
		{
			if (event.key === 'Escape' && this.overflow.popup?.isShown())
			{
				event.stopPropagation();
				this.closeMorePopup();
			}
		},
		// The popup draws the chips behind "+N" the way the card does. Their captions are already
		// read out from the card, so the popup is not read a second time; it keeps the focus where
		// it is, on "+N", and closes once neither "+N" nor the popup is under the cursor.
		openMorePopup(): void
		{
			this.cancelMorePopupClose();
			const bindElement = this.overflow.more?.getWrapper();
			if (!bindElement)
			{
				return;
			}

			if (!this.overflow.popup)
			{
				const content = Dom.create('div', { attrs: { class: 'disk-docked-uploader-issue-card__popup-chips' } });
				this.queueChips.slice(this.overflow.visibleCount).forEach((item: IssueCardQueueChip) => {
					Dom.append(this.renderChip(item), content);
				});

				this.overflow.popup = new Popup({
					bindElement,
					content,
					autoHide: false,
					closeByEsc: true,
					focusTrap: false,
					angle: true,
					maxWidth: 320,
					cacheable: true,
					events: {
						onPopupClose: (): void => {
							const more = this.overflow.more?.getWrapper();
							if (more)
							{
								Dom.attr(more, 'aria-expanded', 'false');
							}
						},
					},
				});

				const container = this.overflow.popup.getPopupContainer();
				Dom.attr(container, { 'data-testid': this.nodeId('chips-popup'), 'aria-hidden': 'true' });
				Event.bind(container, 'mouseenter', this.cancelMorePopupClose);
				Event.bind(container, 'mouseleave', this.scheduleMorePopupClose);
			}

			if (!this.overflow.popup.isShown())
			{
				this.overflow.popup.show();
				raiseAboveWidget(this.overflow.popup.getPopupContainer());
			}

			Dom.attr(bindElement, 'aria-expanded', 'true');
		},
		scheduleMorePopupClose(): void
		{
			this.cancelMorePopupClose();
			this.overflow.closeTimer = setTimeout(this.closeMorePopup, MORE_POPUP_CLOSE_DELAY);
		},
		cancelMorePopupClose(): void
		{
			if (this.overflow.closeTimer !== null)
			{
				clearTimeout(this.overflow.closeTimer);
				this.overflow.closeTimer = null;
			}
		},
		closeMorePopup(): void
		{
			this.cancelMorePopupClose();
			this.overflow.popup?.close();
		},
		destroyMorePopup(): void
		{
			this.cancelMorePopupClose();
			const popup = this.overflow.popup;
			if (!popup)
			{
				return;
			}

			this.overflow.popup = null;
			const container = popup.getPopupContainer();
			Event.unbindAll(container);
			destroyChipsIn(popup.getContentContainer()?.firstElementChild as HTMLElement | null);
			popup.destroy();
		},
		// The rows depend on the width of the card: a change of it lays the chips out again. The
		// height is not watched - the layout itself changes it.
		observeChips(host: HTMLElement | null): void
		{
			if (this.overflow.observedHost === host)
			{
				return;
			}

			this.overflow.observer?.disconnect();
			this.overflow.observer = null;
			this.overflow.observedHost = host;
			if (!host || !Type.isFunction(globalThis.ResizeObserver))
			{
				return;
			}

			this.overflow.observer = new ResizeObserver((): void => {
				if (host.clientWidth !== this.overflow.width)
				{
					this.layoutQueueChips();
				}
			});
			this.overflow.observer.observe(host);
		},
		// The storage leads to the folder: an arrow stands between them. The separator of the
		// caption stays in the text at no size - the caption still reads, and is matched, the way
		// the section header writes it - and the arrow itself is not read.
		drawCaptionArrow(text: HTMLElement, item: IssueCardQueueChip): void
		{
			if (!item.storagePart || !item.folderPart || !item.separator)
			{
				return;
			}

			const arrow = Dom.create('span', {
				attrs: { class: 'disk-docked-uploader-issue-card__chip-arrow', 'aria-hidden': 'true' },
			});
			new Icon({ icon: Outline.ARROW_RIGHT_S, size: CHIP_ARROW_SIZE, color: 'var(--ui-color-base-4)' })
				.renderTo(arrow);
			const separator = Dom.create('span', {
				attrs: { class: 'disk-docked-uploader-issue-card__chip-separator' },
				text: item.separator,
			});

			Dom.clean(text);
			text.append(item.storagePart, arrow, separator, item.folderPart);
		},
		// Without a picture a personal storage shows the silhouette; a group or the common
		// storage show the initials of their title, as a silhouette would picture a person.
		renderChipAvatar(item: IssueCardQueueChip): HTMLElement
		{
			const AvatarClass = CHIP_AVATAR_CLASS[item.storageKind ?? ''] ?? AvatarSquare;
			const options: Record<string, string | number> = { size: CHIP_AVATAR_SIZE };
			if (item.storageImageSrc)
			{
				options.picPath = item.storageImageSrc;
			}
			else if (AvatarClass !== AvatarRound)
			{
				options.title = item.storageName ?? '';
			}

			const avatar = Dom.create('span', {
				attrs: { class: 'disk-docked-uploader-issue-card__chip-avatar', 'aria-hidden': 'true' },
			});
			new AvatarClass(options).renderTo(avatar);

			return avatar;
		},
		nodeId(suffix: string): string
		{
			return `${this.nodePrefix}-${suffix}`;
		},
	},
	template: `
		<div :class="rootClass" :data-testid="testId" :style="{ '--disk-docked-uploader-art-size': ART_SIZE + 'px' }">
			<span class="disk-docked-uploader-issue-card__art" :data-testid="nodeId('icon')">
				<UiIllustration :name="illustration" :size="ART_SIZE"/>
			</span>
			<div class="disk-docked-uploader-issue-card__body">
				<span class="disk-docked-uploader-issue-card__title" :data-testid="nodeId('title')">
					<HeadlineXs>{{ title }}</HeadlineXs>
				</span>
				<span v-if="text" class="disk-docked-uploader-issue-card__text">
					<span :data-testid="nodeId('text')">
						<TextSm className="disk-docked-uploader-text --secondary">{{ text }}</TextSm>
					</span>
					<template v-if="$slots.textAfter">{{ ' ' }}<slot name="textAfter"/></template>
				</span>
				<slot name="extra"/>
				<div
					v-if="queueChips.length > 0"
					ref="chips"
					class="disk-docked-uploader-issue-card__chips"
				/>
				<span
					v-else-if="meta"
					class="disk-docked-uploader-issue-card__text"
					:class="{ 'disk-docked-uploader-issue-card__for-reader': metaForReader }"
					:data-testid="nodeId('meta')"
				>
					<TextXs className="disk-docked-uploader-text --muted">{{ meta }}</TextXs>
				</span>
				<div v-if="$slots.actions" class="disk-docked-uploader-issue-card__actions">
					<slot name="actions"/>
				</div>
			</div>
		</div>
	`,
});
