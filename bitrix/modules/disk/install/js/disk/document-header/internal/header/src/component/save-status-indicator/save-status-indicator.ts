import { Dom, Loc, Type } from 'main.core';
import { Loader } from 'main.loader';
import { LiveAnnouncer } from 'ui.a11y';
import { Main, Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';
import { TextXs } from 'ui.system.typography.vue';
import { defineComponent, inject, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';
import { mapState } from 'ui.vue3.pinia';

import {
	type EditModeAdapter,
	EditModeAdapterInjectionKey,
	type EditorAdapter,
	EditorAdapterInjectionKey,
	HeaderElement,
	type SaveState,
	type SaveStatus,
	SaveStatusInjectionKey,
} from 'disk.document-header';

import { HeaderTestId } from '../../const/testid';
import { useCompositionStore } from '../../model/composition/composition';

import './save-status-indicator.css';

/** One size for the icon of the result and for the spinner of the process alike. */
const IconSize = 18;

/** The name the node of the retry is addressed by, the way the other actions of the header are. */
const RetryControl = 'save-retry';

/** The loader is a class of its own: only the part of it the status uses is described here. */
type Spinner = {
	show: (target: HTMLElement) => void,
	hide: () => void,
	destroy: () => void,
};

type IndicatorState = {
	spinner: Spinner | null,
	isRetrying: boolean,
	// the focus was moved from the retry onto the status when the retry went away under it
	isFocusParked: boolean,
};

type IndicatorContext = {
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	ButtonState: typeof ButtonState,
	HeaderTestId: typeof HeaderTestId,
	IconSize: number,
	RetryControl: string,
	adapter: EditorAdapter | null,
	// a page which edits in place names a refusal by the phrase; an editor of documents names it by its own state
	editsInPlace: boolean,
	status: SaveStatus,
};

/**
 * State of saving of the opened object. The value comes from the editor through the adapter; a
 * neutral value is not drawn at all, so an object nothing is claimed about carries no status. Which
 * objects are claimed nothing about at rest is decided before the value reaches the indicator.
 *
 * An editor which saves by itself claims the mode instead of an outcome: the label of the autosaving
 * is drawn the way a confirmed saving is, and it stays for as long as the object is open.
 */
export const SaveStatusIndicator = defineComponent({
	name: 'DiskDocumentHeaderSaveStatus',
	components: {
		BIcon,
		TextXs,
		UiButton,
	},
	setup(): IndicatorContext
	{
		return {
			AirButtonStyle,
			ButtonSize,
			ButtonState,
			HeaderTestId,
			IconSize,
			RetryControl,
			adapter: inject<EditorAdapter | null>(EditorAdapterInjectionKey, null),
			editsInPlace: inject<EditModeAdapter | null>(EditModeAdapterInjectionKey, null) !== null,
			status: inject<SaveStatus>(SaveStatusInjectionKey, { state: 'neutral' }),
		};
	},
	data(): IndicatorState
	{
		return {
			spinner: null,
			isRetrying: false,
			isFocusParked: false,
		};
	},
	computed: {
		...mapState(useCompositionStore, ['hasElement']),
		state(): SaveState
		{
			return this.status.state;
		},
		isPresent(): boolean
		{
			return this.hasElement(HeaderElement.SaveStatus) && this.state !== 'neutral';
		},
		isSaving(): boolean
		{
			return this.state === 'saving';
		},
		isFailed(): boolean
		{
			return this.state === 'failed';
		},
		isAutosave(): boolean
		{
			return this.state === 'autosave';
		},
		icon(): string
		{
			return this.isFailed ? Main.WARNING_ALARM : Outline.CIRCLE_CHECK;
		},
		iconColor(): string
		{
			return this.isFailed
				? 'var(--ui-color-accent-main-alert)'
				: 'var(--ui-color-accent-main-success)'
			;
		},
		hasIcon(): boolean
		{
			return !this.isSaving;
		},
		/**
		 * A page which edits in place names a refusal by the phrase; the reason it gave is announced, and shown
		 * beside the phrase only when the page asks for it: the user has to act upon that reason. An editor of
		 * documents names the refusal by a state of its own (OnlyOffice: the save is not confirmed), which stays
		 * the label once its hint is gone, as before.
		 */
		message(): string
		{
			if (this.isSaving)
			{
				return Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_SAVING') ?? '';
			}

			if (this.isAutosave)
			{
				return Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_AUTOSAVE') ?? '';
			}

			if (!this.isFailed)
			{
				return Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_SAVED') ?? '';
			}

			if (!this.editsInPlace && Type.isStringFilled(this.status.errorMessage))
			{
				return this.status.errorMessage;
			}

			return Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_FAILED') ?? '';
		},
		/** The reason the label does not carry itself. */
		reason(): string
		{
			return this.isFailed && this.editsInPlace && Type.isStringFilled(this.status.errorMessage)
				? this.status.errorMessage
				: ''
			;
		},
		visibleReason(): string
		{
			const isShown = this.isFailed && this.status.isReasonVisible === true;

			return isShown ? this.reason : '';
		},
		announcement(): string
		{
			return this.reason === '' ? this.message : `${this.message}. ${this.reason}`;
		},
		canRetry(): boolean
		{
			return this.isFailed && this.adapter?.canRetrySave() === true;
		},
		retryCaption(): string
		{
			return Loc.getMessage('DISK_DOCUMENT_HEADER_RETRY_BUTTON') ?? '';
		},
	},
	watch: {
		state(): void
		{
			this.announceOutcome();
		},
		/**
		 * Runs before the node of the retry leaves the DOM: the focus it holds is moved onto the status, so it
		 * does not fall to the body; once the retry is back, a focus still parked on the status returns to it.
		 */
		canRetry(isOffered: boolean): void
		{
			if (!isOffered)
			{
				this.parkFocus();

				return;
			}

			void this.$nextTick(() => {
				this.restoreFocus();
			});
		},
	},
	mounted(): void
	{
		this.syncSpinner();
	},
	updated(): void
	{
		this.syncSpinner();
		this.syncRetryBusy();
	},
	beforeUnmount(): void
	{
		this.spinner?.destroy();
		this.spinner = null;
	},
	methods: {
		handleRetry(): void
		{
			void this.retry();
		},
		/**
		 * One press starts one attempt: while an attempt is being started the button waits in its place,
		 * keeping the focus, and answers nothing, so a row of presses does not turn into a row of attempts.
		 * The editor reports the outcome as the next status, and by then the button is gone unless the
		 * refusal repeated itself.
		 */
		async retry(): Promise<void>
		{
			if (this.isRetrying || this.adapter === null)
			{
				return;
			}

			this.isRetrying = true;
			this.syncRetryBusy();

			try
			{
				await this.adapter.retrySave();
			}
			finally
			{
				this.isRetrying = false;
				this.syncRetryBusy();
			}
		},
		/** The button is drawn by ui.buttons outside of the template, so its attribute is set on the node. */
		syncRetryBusy(): void
		{
			const control = this.findRetryControl();
			if (control !== null)
			{
				Dom.attr(control, 'aria-busy', String(this.isRetrying));
			}
		},
		findRetryControl(): HTMLElement | null
		{
			const control = this.$el instanceof HTMLElement
				? this.$el.querySelector(`[data-header-action="${RetryControl}"]`)
				: null
			;

			return control instanceof HTMLElement ? control : null;
		},
		parkFocus(): void
		{
			const control = this.findRetryControl();
			const focused = document.activeElement;
			if (control === null || focused === null || !control.contains(focused))
			{
				return;
			}

			// the status stays while the retry goes: whether it is saving or saved, it is the place of the outcome
			if (this.$el instanceof HTMLElement && this.isPresent)
			{
				this.$el.focus({ preventScroll: true });
				this.isFocusParked = document.activeElement === this.$el;
			}
		},
		restoreFocus(): void
		{
			const isParkedHere = this.isFocusParked && this.$el instanceof HTMLElement
				&& document.activeElement === this.$el;
			this.isFocusParked = false;
			if (isParkedHere)
			{
				this.findRetryControl()?.focus({ preventScroll: true });
			}
		},
		handleBlur(): void
		{
			this.isFocusParked = false;
		},
		/**
		 * The indicator appears together with the very message it would have to announce, and a live
		 * region born with its content is not read at all: the outcome goes through the announcer. The
		 * saving under way is not an outcome and is left to be seen rather than heard, and neither is
		 * the label of the autosaving: it states the mode of the opening and never changes afterwards.
		 */
		announceOutcome(): void
		{
			if (this.state === 'neutral' || this.isSaving || this.isAutosave)
			{
				return;
			}

			LiveAnnouncer.announce(this.announcement, this.isFailed ? 'assertive' : 'polite');
		},
		syncSpinner(): void
		{
			const target = this.$refs.spinnerBox;
			if (!(target instanceof HTMLElement))
			{
				this.spinner?.hide();

				return;
			}

			this.spinner ??= markRaw(new Loader({ size: IconSize, mode: 'inline' })) as unknown as Spinner;
			this.spinner.show(target);
		},
	},
	template: `
		<div
			v-if="isPresent"
			class="disk-document-header-save-status"
			:class="{ '--failed': isFailed }"
			:data-testid="HeaderTestId.SaveStatus"
			tabindex="-1"
			@blur="handleBlur"
		>
			<div v-if="isSaving" ref="spinnerBox" class="disk-document-header-save-status__spinner"></div>
			<BIcon
				v-if="hasIcon"
				class="disk-document-header-save-status__icon"
				:name="icon"
				:color="iconColor"
				:size="IconSize"
				aria-hidden="true"
			/>
			<TextXs class="disk-document-header-save-status__text">{{ message }}</TextXs>
			<TextXs
				v-if="visibleReason !== ''"
				class="disk-document-header-save-status__text disk-document-header-save-status__reason"
			>{{ visibleReason }}</TextXs>
			<UiButton
				v-if="canRetry"
				class="disk-document-header-save-status__retry"
				:text="retryCaption"
				:dataset="{ headerAction: RetryControl, testid: HeaderTestId.SaveStatusRetry }"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.FILLED"
				:state="isRetrying ? ButtonState.WAITING : null"
				@click="handleRetry"
			/>
		</div>
	`,
});
