import { Loc, Tag, Text } from 'main.core';
import { PopupManager } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Dialog } from 'ui.system.dialog';
import { BitrixVue, type BitrixVueComponentProps, type VueCreateAppResult } from 'ui.vue3';
import { createPinia, type Pinia } from 'ui.vue3.pinia';
import { DialogA11y } from 'biconnector.dialog-a11y';

import { RuleForm } from '../../component/rule-form/rule-form';
import { isDeniedError, isFeatureDisabledError, isNotFoundError, RuleError } from '../../const/rule-error/rule-error';
import { RuleEditFeature, type SaveResult } from '../../feature/rule-edit/rule-edit';
import { confirmDialog } from '../../lib/confirm/confirm';
import { closeFailure, notifyFailure } from '../../lib/notify-failure/notify-failure';
import { useCatalogStore } from '../../model/catalog/catalog';
import { useRuleDraftStore } from '../../model/rule-draft/rule-draft';
import type { DraftErrorField, Rule, RuleValue } from '../../model/rule/types';

import './rule-popup.css';

export type RowRulePopupParams = {
	id?: number,
	// The rule is made or edited from this table: the table is chosen already and cannot be changed.
	tableCode?: string,
	// A new rule with the definition of this rule: "Create a copy" of a rule that is only shown.
	copyOf?: number,
	onSaved?: (rule: Rule) => void,
	// The rule was deleted by someone else while it was being opened or edited.
	onGone?: () => void,
	// The right or the section is gone before the rule is shown: the page has to show its own state.
	onDenied?: () => void,
};

/**
 * The outcome of a save reaches the window by plain callbacks and not by events: the window may be closed while the
 * save goes on, and an unmounted component delivers no events.
 */
type SaveOutcome = {
	saved: (rule: Rule) => void,
	gone: (error: RuleError) => void,
	duplicate: (existingId: number) => void,
	readOnly: () => void,
	failed: (error: RuleError, retry: () => void) => void,
};

const DIALOG_WIDTH = 560;
const ERROR_SELECTOR = '.biconnector-row-rules-form__error, .biconnector-row-rules-values__error';
const INITIAL_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-table"] .ui-system-input-value';
const FIELD_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-field"] .ui-system-input-value';
// The table and the column of a used rule are fixed: the input starts from the description.
const USED_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-description"]';
const COPY_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-copy"]';
const SAVE_BUTTON_SELECTOR = '[data-testid="biconnector-row-rules-form-save"]';
const DIALOG_SELECTOR = '.ui-system-dialog';
const TITLE_SELECTOR = '.ui-system-dialog__header-left';
const TITLE_ID_PREFIX = 'biconnector-row-rules-popup-title-';

function getMessage(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

// The text of the server speaks of rights, while a switched off section is not a matter of rights.
function failureText(error: RuleError): string
{
	return isFeatureDisabledError(error) ? getMessage('BICONNECTOR_ROW_RULES_STATE_DISABLED') : error.message;
}

const RulePopupContent: BitrixVueComponentProps = {
	name: 'BIConnectorRowRulesPopupContent',
	components: { RuleForm, Alert },
	props: {
		ruleId: {
			type: Number,
			default: null,
		},
		copyOf: {
			type: Number,
			default: null,
		},
		tableCode: {
			type: String,
			default: '',
		},
		outcome: {
			type: Object,
			required: true,
		},
	},
	emits: ['ready', 'loadFailed', 'copy', 'formLoading', 'formLoaded', 'selectorsFailed', 'reload'],
	setup(): Object
	{
		return {
			draft: useRuleDraftStore(),
			catalog: useCatalogStore(),
			AlertDesign,
		};
	},
	data(): Object
	{
		return {
			saving: false,
			isDuplicate: false,
			// An answer that marks the rule used loads its table and column again: the focus waits for the form.
			isSaveFocusPending: false,
		};
	},
	computed: {
		isTableLocked(): boolean
		{
			return this.tableCode !== '';
		},
		inUseText(): string
		{
			return getMessage('BICONNECTOR_ROW_RULES_IN_USE_NOTICE')
				.replace('#CELL_COUNT#', String(this.draft.usageCount));
		},
	},
	created(): void
	{
		this.feature = new RuleEditFeature();
	},
	methods: {
		getMessage,
		async load(): Promise<void>
		{
			try
			{
				if (this.copyOf === null)
				{
					await this.feature.open(this.ruleId);
				}
				else
				{
					await this.feature.openCopy(this.copyOf);
				}

				if (this.ruleId === null && this.copyOf === null && this.isTableLocked)
				{
					this.feature.selectTable(this.tableCode);
					// The column selector is rendered for the table before the window shows and takes the focus.
					await this.$nextTick();
					// The table given beforehand is not a change of the user.
					this.draft.takeBaseline();
				}
			}
			catch (reason)
			{
				this.$emit('loadFailed', RuleError.from(reason));

				return;
			}

			// The selectors render on the next tick: the window shows with the form already under its loader.
			await this.$nextTick();
			this.$emit('ready');
			this.announceUsage();
		},
		announceUsage(): void
		{
			if (this.draft.isReadOnly)
			{
				LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_READ_ONLY_ARIA'));
			}
			else if (this.draft.isUsed)
			{
				LiveAnnouncer.announce(
					getMessage('BICONNECTOR_ROW_RULES_IN_USE_NOTICE_ARIA')
						.replace('#CELL_COUNT#', String(this.draft.usageCount)),
				);
			}
		},
		clearError(key: DraftErrorField): void
		{
			if (this.draft.errors[key] !== undefined)
			{
				const errors = { ...this.draft.errors };
				delete errors[key];
				this.draft.errors = errors;
			}
		},
		selectTable(code: string): void
		{
			this.feature.selectTable(code);
		},
		selectField(code: string, descriptor: Record<string, unknown> | null): void
		{
			this.feature.selectField(code, descriptor);
		},
		changeValues(values: RuleValue[]): void
		{
			this.draft.values = values;
			this.clearError('values');
		},
		changeDescription(description: string): void
		{
			this.draft.description = description;
			this.clearError('description');
		},
		async save(confirmToken?: string): Promise<void>
		{
			if (this.saving || this.draft.isReadOnly)
			{
				return;
			}

			this.saving = true;
			this.isSaveFocusPending = false;
			let result: SaveResult;
			try
			{
				result = await this.feature.save(confirmToken);
			}
			finally
			{
				this.saving = false;
			}

			switch (result.status)
			{
				case 'confirm':
					await this.confirmSave(result.usageCount, result.confirmToken);
					break;
				case 'locked':
					LiveAnnouncer.announce(
						getMessage('BICONNECTOR_ROW_RULES_IN_USE_NOTICE_ARIA')
							.replace('#CELL_COUNT#', String(result.usageCount)),
						'assertive',
					);
					this.focusSaveButton();
					break;
				case 'readOnly':
					LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_READ_ONLY_ARIA'), 'assertive');
					this.outcome.readOnly();
					break;
				case 'saved':
					this.outcome.saved(result.rule);
					break;
				case 'duplicate':
					this.isDuplicate = true;
					LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_DUPLICATE_ARIA'));
					this.outcome.duplicate(result.existingId);
					break;
				case 'failed':
					// the retry keeps the token: the user has confirmed the change already
					this.outcome.failed(result.error, () => void this.save(confirmToken));
					break;
				case 'denied':
					notifyFailure(failureText(result.error), null);
					break;
				case 'gone':
					this.outcome.gone(result.error);
					break;
				case 'invalid':
					await this.announceErrors();
					this.focusSaveButton();
					break;
				default:
					break;
			}
		},
		// "No" keeps the window and the input; "Yes" saves with the token, a new token asks again.
		async confirmSave(usageCount: number, confirmToken: string): Promise<void>
		{
			const isConfirmed = await confirmDialog.ask({
				title: getMessage('BICONNECTOR_ROW_RULES_CONFIRM_EDIT_TITLE'),
				message: getMessage('BICONNECTOR_ROW_RULES_CONFIRM_EDIT_TEXT')
					.replace('#CELL_COUNT#', String(usageCount)),
				okCaption: getMessage('BICONNECTOR_ROW_RULES_CONFIRM_EDIT_OK'),
				dataTestId: 'biconnector-row-rules-confirm-edit',
				returnFocusTo: (): HTMLElement | null => this.getSaveButton(),
			});
			if (isConfirmed)
			{
				await this.save(confirmToken);
			}
		},
		// The form may be inert while it loads the rule again: the focus is put on the button once more after it loads.
		focusSaveButton(): void
		{
			this.isSaveFocusPending = true;
			this.getSaveButton()?.focus();
		},
		handleFormLoaded(): void
		{
			const saveButton = this.isSaveFocusPending ? this.getSaveButton() : null;
			this.isSaveFocusPending = false;
			if (saveButton === null)
			{
				this.$emit('formLoaded');

				return;
			}

			saveButton.focus();
		},
		announceSaveBlocked(text: string): void
		{
			LiveAnnouncer.announce(text, 'assertive');
		},
		getSaveButton(): HTMLElement | null
		{
			return this.$el?.querySelector(SAVE_BUTTON_SELECTOR) ?? null;
		},
		copy(): void
		{
			if (this.draft.id !== null)
			{
				this.$emit('copy', this.draft.id);
			}
		},
		// The errors are drawn under the fields while the focus stays on the Save button: they are read out as well.
		async announceErrors(): Promise<void>
		{
			await this.$nextTick();
			const texts: string[] = [...this.$el.querySelectorAll(ERROR_SELECTOR)]
				.map((node: HTMLElement) => node.textContent.trim())
				.filter((text: string) => text !== '');
			if (texts.length > 0)
			{
				LiveAnnouncer.announce(texts.join('. '), 'assertive');
			}
		},
	},
	// language=Vue
	template: `
		<div class="biconnector-row-rules-popup" data-testid="biconnector-row-rules-popup">
			<Alert
				v-if="draft.isUsed"
				:design="AlertDesign.tintedWarning"
				class="biconnector-row-rules-popup__in-use"
				data-testid="biconnector-row-rules-popup-in-use"
			>
				<span>{{ inUseText }}</span>
				<span
					v-if="draft.isReadOnly"
					class="biconnector-row-rules-popup__read-only"
					data-testid="biconnector-row-rules-popup-read-only"
				>{{ getMessage('BICONNECTOR_ROW_RULES_READ_ONLY_NOTICE') }}</span>
			</Alert>
			<div
				v-if="isDuplicate"
				class="biconnector-row-rules-popup__notice"
				data-testid="biconnector-row-rules-popup-duplicate"
			>{{ getMessage('BICONNECTOR_ROW_RULES_DUPLICATE') }}</div>
			<RuleForm
				ref="form"
				:draft="draft"
				:field="catalog.field"
				:saving="saving"
				:isTableLocked="isTableLocked"
				:isFieldLocked="draft.isUsed"
				:isReadOnly="draft.isReadOnly"
				@copy="copy"
				@table="selectTable"
				@field="selectField"
				@values="changeValues"
				@typed="draft.setTypedValue($event)"
				@description="changeDescription"
				@save="save()"
				@loading="$emit('formLoading')"
				@loaded="handleFormLoaded"
				@loadError="$emit('selectorsFailed', () => $refs.form?.reloadFailed())"
				@reload="$emit('reload', () => $refs.form?.reloadFailed())"
				@saveBlocked="announceSaveBlocked"
			/>
		</div>
	`,
};

/**
 * The window of a rule over ui.system.dialog: it creates a rule or edits the one with the given ID.
 * The dialog is shown once the rule and its tables are loaded; a failure of the save keeps the window and the input.
 */
export class RowRulePopup
{
	// One window at a time: the window shows only after its data loads, and a second click must not open another.
	static #current: RowRulePopup | null = null;

	readonly #params: RowRulePopupParams;
	readonly #opener: HTMLElement | null;
	readonly #contentNode: HTMLElement;
	#app: VueCreateAppResult | null = null;
	#dialog: Dialog | null = null;
	#isClosed: boolean = false;
	#pinia: Pinia | null = null;
	#unsubscribeDraft: (() => void) | null = null;
	// The toast with a retry of a failed save: it goes away with the window it would save from.
	#retryFailure: number = 0;

	static open(params: RowRulePopupParams = {}): RowRulePopup
	{
		if (RowRulePopup.#current !== null)
		{
			return RowRulePopup.#current;
		}

		const popup = new RowRulePopup(params);
		RowRulePopup.#current = popup;
		popup.#start();

		return popup;
	}

	constructor(params: RowRulePopupParams)
	{
		this.#params = params;
		const active = document.activeElement;
		this.#opener = active instanceof HTMLElement && active !== document.body ? active : null;
		this.#contentNode = Tag.render`<div class="biconnector-row-rules-popup-container"></div>`;
	}

	close(): void
	{
		this.#isClosed = true;
		if (this.#dialog === null)
		{
			this.#destroy();

			return;
		}

		this.#dialog.hide();
	}

	#start(): void
	{
		const ruleId = this.#params.id ?? null;
		const copyOf = ruleId === null ? (this.#params.copyOf ?? null) : null;
		const outcome: SaveOutcome = {
			saved: (rule: Rule): void => this.#handleSaved(rule),
			gone: (error: RuleError): void => this.#handleGone(error),
			duplicate: (): void => this.#updateTitle(),
			readOnly: (): void => this.#updateTitle(),
			failed: (error: RuleError, retry: () => void): void => this.#handleSaveFailed(error, retry),
		};
		this.#app = BitrixVue.createApp(RulePopupContent, {
			ruleId,
			copyOf,
			tableCode: this.#params.tableCode ?? '',
			outcome,
			onReady: (): void => this.#show(),
			onLoadFailed: (error: RuleError): void => this.#handleLoadFailed(error),
			onCopy: (id: number): void => this.#handleCopy(id),
			onFormLoading: (): void => this.#announceLoading(),
			onFormLoaded: (): void => this.#handleFormLoaded(),
			onSelectorsFailed: (retry: () => void): void => this.#handleSelectorsFailed(retry),
			onReload: (retry: () => void): void => this.#reloadSelectors(retry),
		});
		this.#pinia = createPinia();
		this.#app.use(this.#pinia);
		const content = this.#app.mount(this.#contentNode) as unknown as { load: () => Promise<void> };
		void content.load();
	}

	#show(): void
	{
		if (this.#isClosed || this.#dialog !== null)
		{
			return;
		}

		// The width is read by the dialog, its options type does not list it.
		const options = {
			title: this.#getTitle(),
			content: this.#contentNode,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			// A click outside closes the window only while it has no input to lose: see #bindClickOutside.
			closeByClickOutside: false,
			closeByEsc: true,
		};
		this.#dialog = new Dialog(options);
		this.#dialog.subscribe('onAfterHide', (): void => this.#destroy());
		DialogA11y.bind(this.#dialog, this.#contentNode, {
			opener: this.#opener,
			// With the table chosen beforehand the input starts from its column.
			// The form is inert while it loads: the focus waits on the window and goes to the form once it loads.
			initialFocus: (): HTMLElement | null => (
				this.#contentNode.querySelector('[aria-busy="true"]') === null
					? this.#contentNode.querySelector(this.#getFocusSelector())
					: null
			),
		});
		this.#dialog.show();
		this.#bindClickOutside();
		this.#announceLoading();
	}

	// The input is kept: a click outside closes the window only while the rule is as it was loaded or saved.
	#bindClickOutside(): void
	{
		const container = this.#contentNode.closest(DIALOG_SELECTOR);
		const popup = container?.id ? PopupManager.getPopupById(container.id) : null;
		if (!popup)
		{
			return;
		}

		const draft = useRuleDraftStore(this.#pinia);
		popup.setAutoHide(!draft.isChanged);
		this.#unsubscribeDraft = draft.$subscribe((): void => {
			popup.setAutoHide(!draft.isChanged);
		});
	}

	// The loader is drawn over an inert form, which a screen reader does not reach: the loading is told aloud.
	#announceLoading(): void
	{
		if (!this.#isClosed && this.#dialog !== null && this.#contentNode.querySelector('[aria-busy="true"]') !== null)
		{
			LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_FORM_LOADING_ARIA'));
		}
	}

	#getTitle(): string
	{
		const draft = useRuleDraftStore(this.#pinia);
		if (draft.id === null)
		{
			return getMessage('BICONNECTOR_ROW_RULES_POPUP_TITLE_NEW');
		}

		return getMessage(
			draft.isReadOnly ? 'BICONNECTOR_ROW_RULES_POPUP_TITLE_VIEW' : 'BICONNECTOR_ROW_RULES_POPUP_TITLE_EDIT',
		);
	}

	// The dialog renders its header anew on a new title, so the name of the window is linked to the new node.
	#updateTitle(): void
	{
		if (this.#dialog === null)
		{
			return;
		}

		this.#dialog.setTitle(this.#getTitle());
		const container = this.#contentNode.closest(DIALOG_SELECTOR);
		const titleNode = container?.querySelector(TITLE_SELECTOR);
		if (container && titleNode instanceof HTMLElement)
		{
			titleNode.id ||= `${TITLE_ID_PREFIX}${Text.getRandom(8).toLowerCase()}`;
			container.setAttribute('aria-labelledby', titleNode.id);
		}
	}

	// The form is inert while its table and column load: the focus given to it on showing is put in place now.
	#handleFormLoaded(): void
	{
		const active = document.activeElement;
		if (this.#isClosed || this.#dialog === null || (active !== null && this.#contentNode.contains(active)))
		{
			return;
		}

		this.#contentNode.querySelector<HTMLElement>(this.#getFocusSelector())?.focus();
	}

	// Without its table and column a rule would be saved as something else: the toast offers to load them again.
	#handleSelectorsFailed(retry: () => void): void
	{
		if (this.#isClosed)
		{
			return;
		}

		this.#retryFailure = notifyFailure(
			getMessage('BICONNECTOR_ROW_RULES_FORM_LOAD_ERROR'),
			(): void => this.#reloadSelectors(retry),
		);
	}

	// The toast is out of the window and of its focus trap: the form offers the same retry from the keyboard.
	#reloadSelectors(retry: () => void): void
	{
		if (this.#isClosed)
		{
			return;
		}

		closeFailure(this.#retryFailure);
		this.#retryFailure = 0;
		retry();
		this.#focusWindow();
	}

	// The toast goes away and the form is inert again while it loads: the focus waits on the window meanwhile.
	#focusWindow(): void
	{
		const container = this.#contentNode.closest(DIALOG_SELECTOR);
		if (container instanceof HTMLElement)
		{
			container.setAttribute('tabindex', '-1');
			container.focus({ preventScroll: true });
		}
	}

	#getFocusSelector(): string
	{
		const draft = useRuleDraftStore(this.#pinia);
		if (draft.isReadOnly)
		{
			return COPY_FOCUS_SELECTOR;
		}

		if (draft.isUsed)
		{
			return USED_FOCUS_SELECTOR;
		}

		// From its table the input starts from the column, the rule being new or edited.
		return this.#params.tableCode ? FIELD_FOCUS_SELECTOR : INITIAL_FOCUS_SELECTOR;
	}

	// The window of the copy replaces this one; the copy is a new rule, so it is saved without a confirmation.
	#handleCopy(id: number): void
	{
		this.close();
		if (RowRulePopup.#current === this)
		{
			RowRulePopup.#current = null;
		}

		RowRulePopup.open({
			copyOf: id,
			onSaved: this.#params.onSaved,
			onGone: this.#params.onGone,
			onDenied: this.#params.onDenied,
		});
	}

	// Nothing is left on the screen to close: the content is unmounted, a retry mounts it anew.
	#handleLoadFailed(error: RuleError): void
	{
		if (this.#isClosed)
		{
			return;
		}

		if (isNotFoundError(error))
		{
			this.#handleGone(error);

			return;
		}

		this.#destroy();
		if (isDeniedError(error) && this.#params.onDenied)
		{
			this.#params.onDenied();

			return;
		}

		notifyFailure(failureText(error), isDeniedError(error) ? null : (): void => this.#restart());
	}

	#handleGone(error: RuleError): void
	{
		// The toast about the deleted rule takes the place of the retry: the window has nothing of its own to close.
		this.#retryFailure = 0;
		this.close();
		notifyFailure(error.message, null);
		this.#params.onGone?.();
	}

	#restart(): void
	{
		if (this.#app !== null || RowRulePopup.#current !== null)
		{
			return;
		}

		RowRulePopup.#current = this;
		this.#isClosed = false;
		this.#start();
	}

	#handleSaved(rule: Rule): void
	{
		this.close();
		LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_SAVED_ARIA'));
		this.#params.onSaved?.(rule);
	}

	// A retry belongs to the open window: once it is closed, the toast offers nothing and an earlier toast does nothing.
	#handleSaveFailed(error: RuleError, retry: () => void): void
	{
		if (this.#isClosed)
		{
			notifyFailure(error.message, null);

			return;
		}

		this.#retryFailure = notifyFailure(error.message, (): void => {
			if (!this.#isClosed)
			{
				retry();
			}
		});
	}

	#destroy(): void
	{
		if (RowRulePopup.#current === this)
		{
			RowRulePopup.#current = null;
		}

		this.#isClosed = true;
		this.#unsubscribeDraft?.();
		this.#unsubscribeDraft = null;
		closeFailure(this.#retryFailure);
		this.#retryFailure = 0;
		this.#app?.unmount();
		this.#app = null;
		this.#dialog = null;
	}
}
