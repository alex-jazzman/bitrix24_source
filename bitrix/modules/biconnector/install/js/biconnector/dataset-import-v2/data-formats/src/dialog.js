import { Dom, Loc, Reflection } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { SidePanel } from 'ui.sidepanel';
import { LiveAnnouncer } from 'ui.a11y';
import { nextTick } from 'ui.vue3';

const FIELD_KEYS = ['date', 'datetime', 'money', 'double', 'timezone'];
const CUSTOM_FORMAT_KEYS = ['date', 'datetime'];
const CUSTOM_OPTION_TYPE = 'custom';
const CUSTOM_OPTION_VALUE = 'custom';
const DATA_FORMATS_HELP_ARTICLE = '23378698';
const SAVE_EVENT = 'biconnector:dataset-import-v2:formats-save';
const RESULT_EVENT = 'BIConnector.DatasetImportV2.DataFormats:onSave';
const SAVE_BUTTON_ID = 'biconnector-dataset-import-v2-formats-save';
const BUTTON_WAIT_CLASS = 'ui-btn-wait';
const SLIDER_CLOSE_COMPLETE_EVENT = 'SidePanel.Slider:onCloseComplete';
const CUSTOM_INPUT_SELECTOR = '.biconnector-dataset-import-v2-formats__custom-input';

let dialogCounter = 0;

export const DataFormatsDialog = {
	props: {
		initial: {
			type: Object,
			required: true,
		},
	},
	data()
	{
		return {
			timezoneLabel: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_TIMEZONE_LABEL'),
			timezoneHint: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_TIMEZONE_HINT'),
			dateLabel: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_DATE_LABEL'),
			dateHint: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_DATE_HINT'),
			datetimeLabel: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_DATETIME_LABEL'),
			datetimeHint: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_DATETIME_HINT'),
			moneyLabel: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_MONEY_LABEL'),
			moneyHint: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_MONEY_HINT'),
			doubleLabel: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_DOUBLE_LABEL'),
			doubleHint: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_DOUBLE_HINT'),
			customFormatLabel: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_CUSTOM_FORMAT'),
			customFormatError: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_CUSTOM_FORMAT_ERROR'),
			datePlaceholder: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_CUSTOM_DATE_PLACEHOLDER'),
			datetimePlaceholder: Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_CUSTOM_DATETIME_PLACEHOLDER'),
			draft: this.makeDraft(),
			customDraft: this.makeCustomDraft(),
			invalidCustomKeys: [],
			errorIdPrefix: `biconnector-dataset-import-v2-formats-${++dialogCounter}`,
		};
	},
	computed:
	{
		hintParts()
		{
			const message = Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_HINT') ?? '';
			const [textBeforeLink, messageTail = ''] = message.split('[link]');
			const [linkText, textAfterLink = ''] = messageTail.split('[/link]');

			return { textBeforeLink, linkText, textAfterLink };
		},
		dateOptions() { return this.prepareOptions('date'); },
		datetimeOptions() { return this.prepareOptions('datetime'); },
		moneyOptions() { return this.initial?.templates?.money ?? []; },
		doubleOptions() { return this.initial?.templates?.double ?? []; },
		timezoneOptions() { return this.initial?.templates?.timezone ?? []; },
	},
	mounted()
	{
		this.onSaveClick = () => this.onSave();
		EventEmitter.subscribe(SAVE_EVENT, this.onSaveClick);
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(SAVE_EVENT, this.onSaveClick);
	},
	methods:
	{
		showHelpArticle(event)
		{
			const helper = Reflection.getClass('top.BX.Helper');
			if (!helper)
			{
				return;
			}

			this.focusLinkAfterHelper(event?.currentTarget);
			helper.show(`redirect=detail&code=${DATA_FORMATS_HELP_ARTICLE}`);
		},
		focusLinkAfterHelper(link)
		{
			const emitter = Reflection.getClass('top.BX.Event.EventEmitter');
			if (!link || !emitter)
			{
				return;
			}

			this.helperCloseUnsubscribe?.();
			const onCloseComplete = () => {
				this.helperCloseUnsubscribe?.();
				const active = document.activeElement;
				const isFocusLost = active === null || active === document.body || active === document.documentElement;
				if (isFocusLost && link.isConnected)
				{
					link.focus();
				}
			};
			emitter.subscribe(emitter.GLOBAL_TARGET, SLIDER_CLOSE_COMPLETE_EVENT, onCloseComplete);
			this.helperCloseUnsubscribe = () => {
				emitter.unsubscribe(emitter.GLOBAL_TARGET, SLIDER_CLOSE_COMPLETE_EVENT, onCloseComplete);
				this.helperCloseUnsubscribe = null;
			};
		},
		getCustomFormatAriaLabel(listLabel)
		{
			return Loc.getMessage('DATASET_IMPORT_V2_DATA_FORMATS_CUSTOM_FORMAT_ARIA', { '#LABEL#': listLabel });
		},
		getLabelId(key)
		{
			return `${this.errorIdPrefix}-${key}-label`;
		},
		getHintId(key)
		{
			return `${this.errorIdPrefix}-${key}-hint`;
		},
		getErrorId(key)
		{
			return `${this.errorIdPrefix}-${key}-error`;
		},
		isCustomInvalid(key)
		{
			return this.invalidCustomKeys.includes(key);
		},
		focusFirstInvalidField()
		{
			void nextTick(() => {
				this.$el?.querySelector?.(`${CUSTOM_INPUT_SELECTOR}[aria-invalid="true"]`)?.focus();
			});
		},
		makeDraft()
		{
			const current = this.initial?.current ?? {};
			const draft = {};
			FIELD_KEYS.forEach((key) => {
				const value = current[key] ?? '';
				draft[key] = this.isCustomFormat(key, value) ? CUSTOM_OPTION_VALUE : value;
			});

			return draft;
		},
		makeCustomDraft()
		{
			const customDraft = {};
			CUSTOM_FORMAT_KEYS.forEach((key) => {
				customDraft[key] = this.getCustomOption(key)?.value ?? '';
			});

			return customDraft;
		},
		getCustomOption(key)
		{
			return (this.initial?.templates?.[key] ?? []).find((option) => option.type === CUSTOM_OPTION_TYPE);
		},
		isCustomFormat(key, value)
		{
			if (!CUSTOM_FORMAT_KEYS.includes(key) || value === '')
			{
				return false;
			}

			return !(this.initial?.templates?.[key] ?? []).some(
				(option) => option.type !== CUSTOM_OPTION_TYPE && option.value === value,
			);
		},
		prepareOptions(key)
		{
			return (this.initial?.templates?.[key] ?? []).map((option) => (
				option.type === CUSTOM_OPTION_TYPE
					? { ...option, value: CUSTOM_OPTION_VALUE, title: this.customFormatLabel }
					: option
			));
		},
		isCustomSelected(key)
		{
			return CUSTOM_FORMAT_KEYS.includes(key) && this.draft[key] === CUSTOM_OPTION_VALUE;
		},
		onCustomInput(key)
		{
			this.invalidCustomKeys = this.invalidCustomKeys.filter((invalidKey) => invalidKey !== key);
		},
		validateCustomFormats()
		{
			this.invalidCustomKeys = CUSTOM_FORMAT_KEYS.filter(
				(key) => this.isCustomSelected(key) && this.customDraft[key].trim() === '',
			);

			return this.invalidCustomKeys.length === 0;
		},
		buildPayload()
		{
			const payload = {};
			FIELD_KEYS.forEach((key) => {
				payload[key] = this.isCustomSelected(key) ? this.customDraft[key].trim() : this.draft[key];
			});

			return payload;
		},
		releaseSaveButton()
		{
			// The button panel sets the waiting state on click and never clears it,
			// so drop it once that handler is done, otherwise the loader hangs forever.
			requestAnimationFrame(() => {
				Dom.removeClass(document.getElementById(SAVE_BUTTON_ID), BUTTON_WAIT_CLASS);
			});
		},
		onSave()
		{
			if (!this.validateCustomFormats())
			{
				this.releaseSaveButton();
				LiveAnnouncer.announce(this.customFormatError, 'polite');
				this.focusFirstInvalidField();

				return;
			}

			SidePanel.Instance.postMessage(window, RESULT_EVENT, this.buildPayload());
			const slider = SidePanel.Instance.getTopSlider?.();
			slider?.close();
		},
	},
	// language=Vue
	template: `
		<div class="biconnector-dataset-import-v2-formats">
			<div class="biconnector-dataset-import-v2-formats__body">
				<div class="biconnector-dataset-import-v2-formats__hint">
					{{ hintParts.textBeforeLink }}<a
						v-if="hintParts.linkText"
						href="#"
						class="biconnector-dataset-import-v2-formats__hint-link"
						@click.prevent="showHelpArticle"
					>{{ hintParts.linkText }}</a>{{ hintParts.textAfterLink }}
				</div>

				<label class="biconnector-dataset-import-v2-formats__field">
					<span
						:id="getLabelId('timezone')"
						class="biconnector-dataset-import-v2-formats__field-label"
					>{{ timezoneLabel }}</span>
					<span
						:id="getHintId('timezone')"
						class="biconnector-dataset-import-v2-formats__field-sublabel"
					>{{ timezoneHint }}</span>
					<select
						v-model="draft.timezone"
						class="biconnector-dataset-import-v2-formats__select"
						:aria-labelledby="getLabelId('timezone')"
						:aria-describedby="getHintId('timezone')"
					>
						<option
							v-for="opt in timezoneOptions"
							:key="opt.value"
							:value="opt.value"
						>{{ opt.title || opt.value }}</option>
					</select>
				</label>

				<label class="biconnector-dataset-import-v2-formats__field">
					<span
						:id="getLabelId('date')"
						class="biconnector-dataset-import-v2-formats__field-label"
					>{{ dateLabel }}</span>
					<span
						:id="getHintId('date')"
						class="biconnector-dataset-import-v2-formats__field-sublabel"
					>{{ dateHint }}</span>
					<select
						v-model="draft.date"
						class="biconnector-dataset-import-v2-formats__select"
						:aria-labelledby="getLabelId('date')"
						:aria-describedby="getHintId('date')"
					>
						<option
							v-for="opt in dateOptions"
							:key="opt.value"
							:value="opt.value"
						>{{ opt.title || opt.value }}</option>
					</select>
					<input
						v-if="isCustomSelected('date')"
						v-model="customDraft.date"
						type="text"
						class="biconnector-dataset-import-v2-formats__custom-input"
						:class="{ '--error': isCustomInvalid('date') }"
						:aria-label="getCustomFormatAriaLabel(dateLabel)"
						:aria-invalid="isCustomInvalid('date') ? 'true' : null"
						:aria-describedby="isCustomInvalid('date') ? getErrorId('date') : null"
						:placeholder="datePlaceholder"
						@input="onCustomInput('date')"
					>
					<span
						v-if="isCustomInvalid('date')"
						:id="getErrorId('date')"
						class="biconnector-dataset-import-v2-formats__error"
					>{{ customFormatError }}</span>
				</label>

				<label class="biconnector-dataset-import-v2-formats__field">
					<span
						:id="getLabelId('datetime')"
						class="biconnector-dataset-import-v2-formats__field-label"
					>{{ datetimeLabel }}</span>
					<span
						:id="getHintId('datetime')"
						class="biconnector-dataset-import-v2-formats__field-sublabel"
					>{{ datetimeHint }}</span>
					<select
						v-model="draft.datetime"
						class="biconnector-dataset-import-v2-formats__select"
						:aria-labelledby="getLabelId('datetime')"
						:aria-describedby="getHintId('datetime')"
					>
						<option
							v-for="opt in datetimeOptions"
							:key="opt.value"
							:value="opt.value"
						>{{ opt.title || opt.value }}</option>
					</select>
					<input
						v-if="isCustomSelected('datetime')"
						v-model="customDraft.datetime"
						type="text"
						class="biconnector-dataset-import-v2-formats__custom-input"
						:class="{ '--error': isCustomInvalid('datetime') }"
						:aria-label="getCustomFormatAriaLabel(datetimeLabel)"
						:aria-invalid="isCustomInvalid('datetime') ? 'true' : null"
						:aria-describedby="isCustomInvalid('datetime') ? getErrorId('datetime') : null"
						:placeholder="datetimePlaceholder"
						@input="onCustomInput('datetime')"
					>
					<span
						v-if="isCustomInvalid('datetime')"
						:id="getErrorId('datetime')"
						class="biconnector-dataset-import-v2-formats__error"
					>{{ customFormatError }}</span>
				</label>

				<label class="biconnector-dataset-import-v2-formats__field">
					<span
						:id="getLabelId('money')"
						class="biconnector-dataset-import-v2-formats__field-label"
					>{{ moneyLabel }}</span>
					<span
						:id="getHintId('money')"
						class="biconnector-dataset-import-v2-formats__field-sublabel"
					>{{ moneyHint }}</span>
					<select
						v-model="draft.money"
						class="biconnector-dataset-import-v2-formats__select"
						:aria-labelledby="getLabelId('money')"
						:aria-describedby="getHintId('money')"
					>
						<option
							v-for="opt in moneyOptions"
							:key="opt.value"
							:value="opt.value"
						>{{ opt.title || opt.value }}</option>
					</select>
				</label>

				<label class="biconnector-dataset-import-v2-formats__field">
					<span
						:id="getLabelId('double')"
						class="biconnector-dataset-import-v2-formats__field-label"
					>{{ doubleLabel }}</span>
					<span
						:id="getHintId('double')"
						class="biconnector-dataset-import-v2-formats__field-sublabel"
					>{{ doubleHint }}</span>
					<select
						v-model="draft.double"
						class="biconnector-dataset-import-v2-formats__select"
						:aria-labelledby="getLabelId('double')"
						:aria-describedby="getHintId('double')"
					>
						<option
							v-for="opt in doubleOptions"
							:key="opt.value"
							:value="opt.value"
						>{{ opt.title || opt.value }}</option>
					</select>
				</label>
			</div>
		</div>
	`,
};
