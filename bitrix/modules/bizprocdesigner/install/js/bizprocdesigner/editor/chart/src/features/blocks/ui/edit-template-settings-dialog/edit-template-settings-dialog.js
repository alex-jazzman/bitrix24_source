import { Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button } from 'ui.buttons';
import { AirSwitcherStyle, SwitcherSize } from 'ui.switcher';
import { Dialog } from 'ui.system.dialog';
import { TextSm } from 'ui.system.typography.vue';
import { Switcher } from 'ui.vue3.components.switcher';
import { mapActions, mapState, mapWritableState } from 'ui.vue3.pinia';

import { diagramStore as useDiagramStore } from '../../../../entities/blocks';
import { captureDialogOpener, holdDialogFocus } from '../../../../shared/utils/dialog-focus';
import { getErrorCode, getErrorMessage, handleResponseError } from '../../../../shared/utils/response';
import { openTemplateJournal } from '../../../../shared/utils/template-journal';
import { TemplateDescriptionField } from '../template-description-field/template-description-field';
import './style.css';

// Wide enough to give the description editor a comfortable working area. Not driven by the
// toolbar: its buttons already fit on a single row well below this width.
const DIALOG_WIDTH = 600;

// API-01: the server rejects a description over its length limit with this code. Branching on
// the code (never on the message) keeps the check independent of the wording and of the locale.
// The code itself says nothing about the field, hence the extra condition in isDescriptionRejected().
const INVALID_PARAM_ARG_ERROR_CODE = 'INVALID_PARAM_ARG';

let dialogUidSeq = 0;

// @vue/component
export const EditTemplateSettingsDialog = {
	name: 'EditTemplateSettingsDialog',
	components: {
		TemplateDescriptionField,
		Switcher,
		TextSm,
	},
	props: {
		// The button the focus goes back to when the element the window was opened from can no longer
		// take it: an item of a menu closed along with the opening, or nothing at all.
		openerFallbackSelector: {
			type: [String, null],
			default: null,
		},
	},
	emits: ['close'],
	setup(): Object
	{
		dialogUidSeq += 1;

		// The switcher is a span with the role of a switch, named by the caption next to it.
		const trackingLabelId = `bizprocdesigner-template-settings-tracking-${dialogUidSeq}`;

		return {
			trackingLabelId,
			// Built once: the wrapper of the switcher redraws it on every new object of options.
			trackingSwitcherOptions: Object.freeze({
				size: SwitcherSize.small,
				useAirDesign: true,
				style: AirSwitcherStyle.FILLED,
				showStateTitle: false,
				accessible: true,
				ariaLabelledBy: trackingLabelId,
			}),
		};
	},
	data(): Object
	{
		return {
			localName: '',
			localDescription: '',
			localTrackOn: false,
			isSaving: false,
		};
	},
	computed: {
		// The window writes the store only once the server has accepted the values.
		...mapWritableState(useDiagramStore, [
			'template',
		]),
		...mapState(useDiagramStore, [
			'copilotOptions',
			'isWriteLocked',
			'templateTracking',
			'canToggleTemplateTracking',
			'journalUrl',
		]),
		// The end of the term as the server has it, not as the switcher stands: a switched on journaling
		// promises nothing until it is saved. The date reads as in the list of templates: the day and
		// the month, the year only when it is not the current one, and no seconds.
		trackingTillText(): ?string
		{
			const till = this.templateTracking.till;
			if (till === null)
			{
				return null;
			}

			const isThisYear = new Date(till * 1000).getFullYear() === new Date().getFullYear();
			const dateFormat = DateTimeFormat.getFormat(isThisYear ? 'DAY_MONTH_FORMAT' : 'LONG_DATE_FORMAT');
			const timeFormat = DateTimeFormat.getFormat('SHORT_TIME_FORMAT');

			return this.$bitrix.Loc.getMessage(
				'BIZPROCDESIGNER_EDITOR_SETTINGS_TRACKING_TILL',
				{ '#DATE#': DateTimeFormat.format(`${dateFormat}, ${timeFormat}`, till) },
			);
		},
	},
	watch: {
		isWriteLocked(isLocked: boolean): void
		{
			this.saveButton?.setDisabled(isLocked);
		},
	},
	created(): void
	{
		// Taken before the window is shown: from then on the focus belongs to the window.
		this.returnFocusTo = captureDialogOpener(this.openerFallbackSelector);
	},
	beforeMount(): void
	{
		this.localName = this.template?.NAME ?? '';
		this.localDescription = this.template?.DESCRIPTION ?? '';
		// Kept to tell a toggle from a mere save: sending the state as it was would start the term anew.
		this.initialTrackOn = this.templateTracking.till !== null;
		this.localTrackOn = this.initialTrackOn;
	},
	mounted(): void
	{
		this.getDialog().setContent(this.$refs.content);
		this.getDialog().show();
		this.focusHold = holdDialogFocus(this.$refs.content, this.returnFocusTo);
	},
	unmounted(): void
	{
		this.instance?.hide();
		this.focusHold?.release();
	},
	methods: {
		...mapActions(useDiagramStore, [
			'updateTemplateData',
		]),
		loc(locString: string): string
		{
			return this.$bitrix.Loc.getMessage(locString);
		},
		getDialog(): Dialog
		{
			if (!this.instance)
			{
				this.instance = this.createDialog();
			}

			return this.instance;
		},
		createDialog(): Dialog
		{
			// The dataset key is lower-case on purpose: dataset.testid renders as data-testid, the
			// attribute page.getByTestId() looks for. A camel-cased testId would render data-test-id.
			const confirm = new Button({
				text: this.loc('BIZPROCDESIGNER_EDITOR_SETTINGS_BUTTON_SAVE'),
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				dataset: { testid: 'bizprocdesigner-template-settings-save' },
				disabled: this.isWriteLocked,
			});

			this.saveButton = confirm;

			const cancel = new Button({
				text: this.loc('BIZPROCDESIGNER_EDITOR_SETTINGS_BUTTON_CANCEL'),
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE,
				dataset: { testid: 'bizprocdesigner-template-settings-cancel' },
			});

			const options = {
				title: this.loc('BIZPROCDESIGNER_EDITOR_SETTINGS_TITLE'),
				subtitle: this.loc('BIZPROCDESIGNER_EDITOR_SETTINGS_DESCRIPTION'),
				centerButtons: [
					confirm,
					cancel,
				],
				events: {
					onHide: this.closePopup,
				},
				width: DIALOG_WIDTH,
			};
			const dialog = new Dialog(options);
			cancel.bindEvent('click', () => {
				dialog.hide();
			});
			confirm.bindEvent('click', () => {
				this.saveSettings(dialog, confirm);
			});

			return dialog;
		},
		// The store is written only after the request came back without an error: a rejected
		// description left in the store would still reach the server with the next draft publish,
		// which carries the whole template and does not check the length. A refusal the editor
		// answers for itself arrives as `false` rather than an error and stops the write just the
		// same: those values never reached the server either.
		async saveSettings(dialog: Dialog, saveButton: Button): Promise<void>
		{
			// The window now outlives the request, so the button stays clickable: without the
			// flag every extra click sends the payload again and repeats the balloon, the
			// announcement and the focus jump into the editor.
			if (this.isSaving)
			{
				return;
			}

			// A locked editor accepts no write, and the store must not take one either: in version
			// view mode this.template carries a past version, and the metadata of the current one
			// would silently overwrite it. Nothing is left to fix here, so the window just closes.
			if (this.isWriteLocked)
			{
				dialog.hide();

				return;
			}

			// The field stays editable for the whole request, so every branch of the answer reads
			// this snapshot instead of the live value: the answer belongs to what was sent, and a
			// keystroke that arrived meanwhile must not pass for a value the server has seen.
			const submitted = {
				NAME: Type.isStringFilled(this.localName)
					? this.localName
					: this.loc('BIZPROCDESIGNER_EDITOR_DEFAULT_TITLE'),
				DESCRIPTION: this.localDescription,
			};

			// The journaling travels with the same request, and only when it was switched: every save
			// that carried it would prolong the term by another seven days.
			if (this.canToggleTemplateTracking && this.localTrackOn !== this.initialTrackOn)
			{
				submitted.TRACK_ON = this.localTrackOn ? 'Y' : 'N';
			}

			Object.freeze(submitted);

			this.isSaving = true;
			saveButton.setWaiting();

			let isSaved = false;

			try
			{
				// The refusals the editor answers for itself - a deleted template, a lost right to
				// write, a lease taken elsewhere - leave the window nothing to fix, and the store
				// says so with `false`. Everything else comes back as an error, because the only
				// refusal fixable right here is read off it.
				isSaved = await this.updateTemplateData(submitted, true);
			}
			catch (error)
			{
				handleResponseError(error);

				// The description over the limit is the only rejection the user can fix right
				// here, so the window stays open and keeps the text instead of losing it.
				if (this.isDescriptionRejected(error, submitted.DESCRIPTION))
				{
					this.reportDescriptionRejected(error, submitted.DESCRIPTION);
				}
				else
				{
					dialog.hide();
				}

				return;
			}
			finally
			{
				this.isSaving = false;
				saveButton.setWaiting(false);
			}

			if (!isSaved)
			{
				dialog.hide();

				return;
			}

			this.template.NAME = submitted.NAME;
			this.template.DESCRIPTION = submitted.DESCRIPTION;

			dialog.hide();
		},
		// INVALID_PARAM_ARG is a code shared by the whole bizproc api, so the field must not be
		// marked on the code alone. Diagram.updateTemplate validates a single argument, the
		// description, and an empty one it never rejects: with nothing sent the refusal belongs
		// to another field and only the balloon carries it. The verdict is read off the sent
		// description, not off the field: a text cleared while the request was in flight would
		// otherwise disown the refusal, close the window and drop the edit with it.
		isDescriptionRejected(error: Object, sentDescription: string): boolean
		{
			return getErrorCode(error) === INVALID_PARAM_ARG_ERROR_CODE
				&& Type.isStringFilled(sentDescription)
			;
		},
		// The balloon that shows the message lives outside the window and carries no live region,
		// so on its own the rejection reaches neither a screen reader nor the field it is about.
		reportDescriptionRejected(error: Object, sentDescription: string): void
		{
			// The field stayed editable for the whole request, so by now it may hold another text.
			// The refusal belongs to the one that was sent: marking the field would blame the new
			// text for the verdict on the old, and the focus is already where the user put it by
			// typing. The balloon has carried the message, so there is nothing left to add here.
			if (this.localDescription !== sentDescription)
			{
				return;
			}

			const message = (getErrorMessage(error) ?? '').trim();

			// A rejection without a text explains nothing: announcing it and marking the field
			// would leave the user with a broken field and silence. The window still stays open
			// with the text in it, so the focus has to come back into it all the same: waiting on
			// the save button put a real disabled on it, and the browser took the focus off.
			if (message === '')
			{
				this.$refs.descriptionField?.focus();

				return;
			}

			LiveAnnouncer.announce(message, 'assertive');
			this.$refs.descriptionField?.showError(message);
		},
		// The caption is a part of the switch, as the caption of a checkbox is a part of its box.
		toggleTrackingByCaption(): void
		{
			if (this.canToggleTemplateTracking)
			{
				this.localTrackOn = !this.localTrackOn;
			}
		},
		// The window stays open under the slider: the journal is read alongside the settings, not instead.
		openJournal(): void
		{
			openTemplateJournal(this.journalUrl);
		},
		closePopup(): void
		{
			this.$emit('close');
		},
	},
	template: `
		<div
			ref="content"
			class="bizproc-template-settings"
			data-testid="bizprocdesigner-template-settings"
		>
			<div class="bizproc-template-settings-lable">
				{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_SETTINGS_LABEL') }}
			</div>
			<div class="bizproc-template-settings-title">
				<div class="ui-ctl ui-ctl-textbox">
					<input
						v-model="localName"
						:readonly="isWriteLocked"
						:placeholder="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_DEFAULT_TITLE')"
						class="ui-ctl-element"
						data-testid="bizprocdesigner-template-settings-name"
					>
				</div>
			</div>
			<div
				class="bizproc-template-settings-description"
				data-testid="bizprocdesigner-template-settings-description"
			>
				<TemplateDescriptionField
					ref="descriptionField"
					v-model:text="localDescription"
					:copilotOptions="copilotOptions"
					:readonly="isWriteLocked"
					:placeholder="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_DESCRIPTION_PLACEHOLDER')"
				/>
			</div>
			<div
				v-if="templateTracking.isRestricted"
				class="bizproc-template-settings-tracking"
				data-testid="bizprocdesigner-template-settings-tracking"
			>
				<div class="bizproc-template-settings-tracking-option">
					<div class="bizproc-template-settings-tracking-text">
						<TextSm
							:id="trackingLabelId"
							:className="canToggleTemplateTracking
								? 'bizproc-template-settings-tracking-caption --toggleable'
								: 'bizproc-template-settings-tracking-caption'"
							@click="toggleTrackingByCaption"
						>
							{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_SETTINGS_TRACKING_LABEL') }}
						</TextSm>
						<TextSm
							v-if="trackingTillText !== null"
							:className="'bizproc-template-settings-tracking-till'"
							data-testid="bizprocdesigner-template-settings-tracking-till"
						>
							{{ trackingTillText }}
						</TextSm>
					</div>
					<div
						class="bizproc-template-settings-tracking-switcher"
						data-testid="bizprocdesigner-template-settings-tracking-switcher"
					>
						<Switcher
							:isChecked="localTrackOn"
							:isDisabled="!canToggleTemplateTracking"
							:options="trackingSwitcherOptions"
							@check="localTrackOn = true"
							@uncheck="localTrackOn = false"
						/>
					</div>
				</div>
			</div>
			<div
				v-if="journalUrl !== null"
				class="bizproc-template-settings-journal"
			>
				<button
					type="button"
					class="bizproc-template-settings-journal-link"
					data-testid="bizprocdesigner-template-settings-journal-link"
					@click="openJournal"
				>
					{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_SETTINGS_JOURNAL_LINK') }}
				</button>
			</div>
		</div>
	`,
};
