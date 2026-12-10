import { type Slider } from 'main.sidepanel';
import { Chip, ChipDesign, ChipSize, type ChipImage } from 'ui.system.chip.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, inject, ref } from 'ui.vue3';

import { Phrase } from '../../const';
import { senderSelectionKey, type SenderSelection } from '../../feature/select-sender/select-sender';
import { selectorSlidersKey } from '../../infrastructure/adapter/root-slider-message/root-slider-message';
import {
	SenderSelectorAdapter,
	type SenderSelectorWarmUpOptions,
} from '../../infrastructure/adapter/sender-selector/sender-selector';
import { loc } from '../../lib/loc/loc';
import { getSelectedSender, getSelectedSenderIdentity, useComposeState } from '../../model/compose/compose';
import { type SenderChoice, type SenderDto } from '../../model/compose/types';

import './sender-chip.css';

type ChipView = {
	$el: HTMLElement,
};

/**
 * The user may have gone on to another field while the list was on its way, and the selector would take the focus
 * from it. A click on the chip focuses it; a focused node that has left the page hands the focus to the body.
 */
function isFocusWithin(chip: HTMLElement): boolean
{
	const active = document.activeElement;

	return !active || active === document.body || chip.contains(active);
}

/**
 * The chip opens `BX.UI.Mail.SenderSelector`, the selector of the former form, over the list of the form; the
 * sender picked there is handed to the selection of the form by its exact identity.
 */
// @vue/component
export const SenderChip = defineComponent({
	name: 'MailComposeSenderChip',

	components: {
		Chip,
		TextSm,
	},

	setup()
	{
		// A chip mounted outside of a form has no selection to hand a choice to, so it opens nothing.
		const selection = inject(senderSelectionKey, null);
		// The form hears the mailboxes connected or saved in the sliders of its own selector alone.
		const selectorSliders = inject(selectorSlidersKey, null);
		const isSelectorOpen = ref(false);
		const chip = ref<ChipView | null>(null);
		const selector = new SenderSelectorAdapter({
			onSelect: (choice: SenderChoice): void => {
				void selection?.choose(choice);
			},
			onShow: (): void => {
				isSelectorOpen.value = true;
			},
			onHide: ({ focusInside }: { focusInside: boolean }): void => {
				isSelectorOpen.value = false;
				if (focusInside)
				{
					chip.value?.$el.focus();
				}
			},
			onSliderOpen: (slider: Slider): void => {
				selectorSliders?.add(slider);
			},
		});

		return {
			state: useComposeState(),
			selection,
			selector,
			isSelectorOpen,
			chip,
			chipDesign: ChipDesign.Tinted,
			chipSize: ChipSize.Md,
			/** The opening that waits for the list of the form; the clicks made meanwhile share it. */
			pendingOpening: null as Promise<void> | null,
		};
	},

	data()
	{
		return {
			failedAvatarUrls: new Set<string>(),
		};
	},

	computed: {
		sender(): SenderDto | null
		{
			return getSelectedSender(this.state);
		},

		chipText(): string
		{
			const { sender } = this;
			if (!sender)
			{
				return '';
			}

			return sender.name === '' ? sender.email : `${sender.name} (${sender.email})`;
		},

		label(): string
		{
			return loc(Phrase.SenderLabel);
		},

		/** The sender name stands right next to the avatar, so the image is decorative and gets an empty alt. */
		chipImage(): ChipImage | null
		{
			const avatar = this.sender?.avatar;

			return avatar && !this.failedAvatarUrls.has(avatar) ? { src: avatar, alt: '' } : null;
		},
	},

	/** A new list of the form or another sender leaves the selector built ahead behind. */
	watch: {
		'state.senders': {
			handler(): void
			{
				this.warmUpSelector();
			},
		},
		sender: {
			handler(): void
			{
				this.warmUpSelector();
			},
		},
	},

	mounted(): void
	{
		this.warmUpSelector();
	},

	beforeUnmount(): void
	{
		this.selector.destroy();
	},

	methods: {
		/**
		 * The clicks made while the list is on its way wait for the opening of the first of them, so an outdated
		 * selector costs one reread of the list and opens once.
		 */
		openSelector(): Promise<void>
		{
			if (!this.selection)
			{
				return Promise.resolve();
			}

			this.pendingOpening ??= this.openWhenSettled(this.selection).finally((): void => {
				this.pendingOpening = null;
			});

			return this.pendingOpening;
		},

		/**
		 * A refresh of the list may be running, and the selector is built from the list it brings. A sender may
		 * also have been renamed, removed or disabled in a slider of the previous selector, which the list of the
		 * form learns of only when it is read anew.
		 */
		async openWhenSettled(selection: SenderSelection): Promise<void>
		{
			if (this.selector.isOutdated())
			{
				void selection.refresh();
			}

			await selection.whenSettled();
			this.showSelector();
		},

		showSelector(): void
		{
			// The form may have been taken down while the list was on its way.
			const bindElement = this.chip?.$el;
			if (!bindElement || !isFocusWithin(bindElement))
			{
				return;
			}

			// The dialog is on the screen at once, while its `onShow` waits for the end of its opening animation; the
			// selector may also show nothing, or its showcase instead of the dialog.
			this.isSelectorOpen = this.selector.open({ bindElement, ...this.getSelectorOptions() });
		},

		/**
		 * The selector is built once the browser is idle, so that a click only shows it; an open selector and one
		 * about to open are left to their opening.
		 */
		warmUpSelector(): void
		{
			if (!this.selection)
			{
				return;
			}

			this.selector.warmUp((): SenderSelectorWarmUpOptions | null => {
				const isBusy = this.isSelectorOpen || this.pendingOpening !== null;

				return this.sender && !isBusy ? this.getSelectorOptions() : null;
			});
		},

		getSelectorOptions(): SenderSelectorWarmUpOptions
		{
			return {
				senders: this.state.senders,
				selected: getSelectedSenderIdentity(this.state),
				isSmtpAvailable: this.state.features.smtpSender,
			};
		},

		/**
		 * The chip answers Enter on its own; Space belongs to the button role just as much and would scroll
		 * the page instead of opening the selector.
		 */
		handleChipKeydown(event: KeyboardEvent): void
		{
			if (event.key === ' ')
			{
				event.preventDefault();
				void this.openSelector();
			}
		},

		handleImageError(event: Event): void
		{
			const failedUrl = (event.target as HTMLImageElement | null)?.getAttribute('src');
			if (failedUrl)
			{
				this.failedAvatarUrls.add(failedUrl);
			}
		},
	},

	/**
	 * The design system renders the chip as a `div`, so the role it plays and the state of the selector it opens
	 * are spelled out here.
	 */
	template: `
		<div v-if="sender" class="mail-compose-sender-chip" @error.capture="handleImageError">
			<TextSm class-name="mail-compose-sender-chip__label">{{ label }}:</TextSm>
			<Chip
				ref="chip"
				class="mail-compose-sender-chip__control"
				role="button"
				aria-haspopup="dialog"
				:aria-expanded="isSelectorOpen ? 'true' : 'false'"
				:design="chipDesign"
				:size="chipSize"
				:text="chipText"
				:image="chipImage"
				rounded
				dropdown
				data-testid="mail-compose-sender-chip"
				@click="openSelector"
				@keydown="handleChipKeydown"
			/>
		</div>
	`,
});
