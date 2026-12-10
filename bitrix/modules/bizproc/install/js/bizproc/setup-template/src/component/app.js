import { ajax, Dom, Runtime, Text, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { type NodeFormatter } from 'ui.bbcode.formatter';
import { BitrixVue } from 'ui.vue3';
import 'ui.alerts';
import 'ui.forms';
import 'ui.layout-form';
import 'ui.sidepanel-content';
import '../css/style.css';

import { CONSTANT_TYPES, ITEM_TYPES, TEMPLATE_SETUP_EVENT_NAME, VALUE_RULE_KEYS } from '../constants';
import { getValueRuleKind, readRuleBound, VALUE_RULE_KINDS } from '../lib/constant-value-rule/constant-value-rule';
import { createDescriptionNodeFormatters } from '../lib/description-markup/description-markup';
import { getVisibleItems, isValueEmpty, VISIBILITY_STATES } from '../lib/item-visibility/item-visibility';
import { buildRecipientWarningLines } from '../lib/recipient-warning/recipient-warning';
import { type Block, type ConstantItem, type ConstantValueRule, type FieldsSubmitReview } from '../types';
import { FormElement } from './item';
import { SetupTemplateMembers } from './members';

const TOTAL_STEPS_COUNT = 2;

const BEFORE_SUBMIT_EVENT = 'Bizproc:SetupTemplate:beforeSubmit';

const RECIPIENT_ACCESS_ACTION = 'biconnector.dashboard.getDigestRecipientAccessIssues';
// The recipients field reports every added and removed tag, and checking a person costs a right
// lookup of its own: without a pause ten names picked in a row would buy ten heavy answers, and
// they would come back in an order of their own.
const RECIPIENT_ACCESS_DELAY = 400;

// A period pinned to dates rather than named by a preset (VALUE-PERIOD-01): the digest keeps reading
// the same window, so the form says so whichever way it was opened.
const FIXED_RANGE_PERIOD_PATTERN = /^range:\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}$/;

// The description editor gives the author emphasis, lists and links and nothing else (DTO-01), while
// the formatter renders everything BBCode can express. Naming the nodes of the editor keeps the two
// sides together: media, spoilers, code blocks and smileys reach the column through import, the REST
// API and values stored before the editor existed, and the form shows them as the text they are.
const DESCRIPTION_ALLOWED_NODES = Object.freeze(['b', 'i', 'u', 's', 'url', 'list', '*', 'p']);
const DESCRIPTION_FORMATTER_OPTIONS = Object.freeze({
	formatters: createDescriptionNodeFormatters(DESCRIPTION_ALLOWED_NODES),
});

const FOCUSABLE_SELECTOR = 'input:not([type="hidden"]), textarea, select, button, [role="button"], [tabindex]:not([tabindex="-1"])';
const COMFORTABLE_VISIBLE_ZONE_TOP = 1 / 3;
const COMFORTABLE_VISIBLE_ZONE_BOTTOM = 2 / 3;

// @vue/component
export const ActivatorAppComponent = {
	name: 'ActivatorAppComponent',
	components: {
		FormElement,
		SetupTemplateMembers,
		// Loaded on demand: the html formatter drags code-parser, smiley, video-service and typography
		// along, and this extension rides on the agents grid and the step editor, where the form is
		// never mounted. The description block is the only user of it, and it is optional. The node
		// formatters of the description are built here, so the formatter core it takes them from —
		// with the model and the parser under it — is a dependency of this extension either way.
		HtmlFormatterComponent: BitrixVue.defineAsyncComponent(
			'ui.bbcode.formatter.html-formatter',
			'HtmlFormatterComponent',
		),
	},
	provide(): {templateId: number}
	{
		return {
			templateId: this.templateId,
		};
	},
	props: {
		templateId: {
			type: Number,
			required: true,
		},
		templateName: {
			type: String,
			default: '',
		},
		templateDescription: {
			type: String,
			default: '',
		},
		instanceId: {
			type: String,
			default: '',
		},
		/** @type Array<Block> */
		blocks: {
			type: Array,
			required: true,
		},
		/**
		 * Render-only mode: collect constant values and hand them to this
		 * callback instead of running a workflow fill session. Used by the
		 * agent upgrade fill scenario (Design A). Receives the prepared
		 * `{ <constantCode>: <value> }` map and returns a Promise resolving to a
		 * review payload (repeated needs_review — keep the panel open, re-render
		 * and explain why), `false` (keep open unchanged) or null/undefined
		 * (flow complete — close the panel).
		 * @type ?(constantValues: { [key: string]: any }) => Promise<?FieldsSubmitReview | boolean>
		 */
		onSubmit: {
			type: Function,
			default: null,
		},
		/** Skip the intro step and render the fields immediately. */
		singleStep: {
			type: Boolean,
			default: false,
		},
		/** Overrides the submit button caption on the fields step. */
		submitCaption: {
			type: String,
			default: '',
		},
		/** Overrides the panel header title (defaults to the common setup title). */
		title: {
			type: String,
			default: '',
		},
		/**
		 * Hears every submit of the fill flow, so the owner of the panel waits for the one still on
		 * its way when the panel closes (UI-01). The render-only callback flow is not tracked.
		 * @type ?FillTracker
		 */
		fillTracker: {
			type: Object,
			default: null,
		},
	},
	data(): {
		isLoading: boolean,
		submitError: string,
		formData: { [key: string]: any },
		validationErrors: { [key: string]: string },
		dateMissingConstants: { [key: string]: boolean },
		constantProvisions: { [key: string]: ?Array<string> },
		recipientSelections: { [key: string]: Array<{ id: number, name: string }> },
		departmentSelections: { [key: string]: Array<{ id: number, withSubdepartments: boolean, title: string }> },
		recipientWarnings: { [key: string]: Array<string> },
		currentStep: number,
		renderBlocks: Array<Block>,
		}
	{
		return {
			currentStep: this.singleStep ? TOTAL_STEPS_COUNT : 1,
			isLoading: false,
			submitError: '',
			validationErrors: {},
			// A date and time field with a time but no date: the value is empty while the field looks
			// filled in, so the check runs on submit and asks for the date by name.
			dateMissingConstants: {},
			// What the value of a field provides, as its type answered: a report tells which url parameters
			// it has, so a field asking for one is shown only by a report that has it.
			constantProvisions: {},
			// The people and the departments a user field names, as the field read its own tags: the names
			// and titles come along because the warning is written with them.
			recipientSelections: {},
			departmentSelections: {},
			// Lines of the warning under a recipients field, as the last answered check left them.
			recipientWarnings: {},
			// Local copy so the callback flow (Design A) can swap in the blocks
			// still required on a repeated needs_review without a remount.
			renderBlocks: this.blocks,
			formData: this.getFormDataWithDefaultValues(),
		};
	},
	computed:
	{
		descriptionFormatterOptions(): { formatters: Array<NodeFormatter> }
		{
			return DESCRIPTION_FORMATTER_OPTIONS;
		},
		/**
		 * Blocks as they are drawn: an item whose condition is not met is dropped, and a block left with
		 * nothing to show goes with it, so an empty panel with a heading alone never appears.
		 */
		visibleBlocks(): Array<Block>
		{
			return this.renderBlocks
				.map((block) => ({ ...block, items: getVisibleItems(block, this.formData, this.constantProvisions) }))
				.filter((block) => block.items.length > 0)
			;
		},
		/**
		 * Only the constants on screen: a hidden field is not validated and its value is not sent, so a
		 * value left over from an earlier choice cannot reach the server behind the user's back.
		 */
		allConstants(): Array<ConstantItem>
		{
			return this.visibleBlocks
				.flatMap((block) => block.items)
				.filter((item) => item.itemType === ITEM_TYPES.CONSTANT)
			;
		},
		isBtnDisabled(): boolean
		{
			// A form that cannot be sent does not offer the action: the step of the description is not
			// about saving, so its own button stays alive and still opens the fields.
			return this.isLoading || (!this.isFirstStep && this.isSetupSessionMissing);
		},
		/**
		 * The copy waits in no session of setup, and the submit of the constants needs one: a copy that
		 * already went through its setup carries no instance, which is how the wizard opened by the link
		 * of a notification about a request for access arrives. The values would reach no running step
		 * on the server, so the form says so instead of sending them nowhere.
		 *
		 * The render-only flow needs no session at all - it hands the values to its own callback.
		 */
		isSetupSessionMissing(): boolean
		{
			return !Type.isFunction(this.onSubmit) && !Type.isStringFilled(this.instanceId);
		},
		isFirstStep(): boolean
		{
			return this.currentStep === 1;
		},
		totalSteps(): number
		{
			return TOTAL_STEPS_COUNT;
		},
		buttonText(): string
		{
			if (!this.isFirstStep && this.submitCaption)
			{
				return this.submitCaption;
			}

			const messageCode = this.isFirstStep
				? 'BIZPROC_JS_AI_AGENTS_ACTIVATOR_CONTINUE_BUTTON'
				: 'BIZPROC_JS_AI_AGENTS_ACTIVATOR_RUN_BUTTON'
			;

			return this.$Bitrix.Loc.getMessage(messageCode);
		},
		showProgressBar(): boolean
		{
			return !this.singleStep;
		},
		/**
		 * The composition belongs to the setup of a launched copy alone. The render-only flow of the
		 * upgrade review opens the very same fields step (singleStep), and the composition is no part
		 * of it: the block would ask the server for it and offer managing it where the flow is about
		 * the constants of the new version.
		 */
		showMembers(): boolean
		{
			return !Type.isFunction(this.onSubmit);
		},
		panelTitle(): string
		{
			return this.title || this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_TITLE');
		},
		buttonClickHandler(): Function
		{
			return this.isFirstStep ? this.proceedToNextStep : this.handleSubmit;
		},
		/**
		 * The report the form is about, if it is about one at all. A form without such a field belongs
		 * to an agent the recipient check knows nothing about, and nothing is asked for it.
		 */
		dashboardConstant(): ?ConstantItem
		{
			return this.allConstants.find((item) => item.constantType === CONSTANT_TYPES.BI_DASHBOARD) ?? null;
		},
		selectedDashboardId(): ?number
		{
			const value = this.dashboardConstant ? this.formData[this.dashboardConstant.id] : null;
			const id = Text.toInteger(Type.isArray(value) ? value[0] : value);

			return id > 0 ? id : null;
		},
		/**
		 * Scope parameter code to the value chosen for it. A field standing for such a parameter is the
		 * one shown by the report that provides it, so its own condition names the parameter. Only the
		 * fields on screen are read: a value of a hidden field does not reach the server either.
		 */
		dashboardScopeValues(): { [key: string]: number }
		{
			const values = {};
			if (!this.dashboardConstant)
			{
				return values;
			}

			this.allConstants.forEach((item) => {
				const condition = item.settings?.visibleWhen;
				if (
					condition?.state !== VISIBILITY_STATES.PROVIDES
					|| condition.constantId !== this.dashboardConstant.id
					|| !Type.isStringFilled(condition.value)
				)
				{
					return;
				}

				const rawValue = this.formData[item.id];
				const selectedValue = Type.isArray(rawValue) ? rawValue[0] : rawValue;
				const value = Text.toInteger(
					Type.isPlainObject(selectedValue) ? selectedValue.id : selectedValue,
				);
				if (value > 0)
				{
					values[condition.value] = value;
				}
			});

			return values;
		},
		// What the check is asked about apart from the people themselves: the answer goes stale as
		// soon as any of it changes, and typing in an unrelated field never moves it.
		recipientAccessSubject(): string
		{
			return JSON.stringify([this.selectedDashboardId, this.dashboardScopeValues]);
		},
		/**
		 * Only the fields on screen are read, and the value alone tells a fixed range from a preset:
		 * the warning costs nothing to the submit and asks nothing of the module the period belongs to.
		 */
		periodWarnings(): { [key: string]: Array<string> }
		{
			const warnings = {};
			this.allConstants.forEach((item) => {
				if (this.isFixedRangeValue(this.formData[item.id]))
				{
					warnings[item.id] = [
						this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_PERIOD_FIXED_RANGE_WARNING'),
					];
				}
			});

			return warnings;
		},
		fieldWarnings(): { [key: string]: Array<string> }
		{
			const warnings = { ...this.recipientWarnings };
			Object.entries(this.periodWarnings).forEach(([constantId, lines]) => {
				warnings[constantId] = [...(warnings[constantId] ?? []), ...lines];
			});

			return warnings;
		},
	},
	watch: {
		recipientAccessSubject(): void
		{
			Object.keys(this.recipientSelections).forEach((constantId) => {
				this.scheduleRecipientAccessCheck(constantId);
			});
		},
	},
	created(): void
	{
		// Kept off the reactive state: a debounced runner per recipients field, and the number of the
		// last check asked for, by which an answer to an older one is recognised.
		this.recipientAccessRunners = {};
		this.recipientAccessSequence = 0;
	},
	methods: {
		getFormDataWithDefaultValues(blocks: Array<Block> = this.blocks): { [key: string]: any }
		{
			const initialData = {};
			blocks.forEach((block) => {
				block.items.forEach((item) => {
					if (item.itemType === ITEM_TYPES.CONSTANT)
					{
						initialData[item.id] = item.default ?? '';
					}
				});
			});

			return initialData;
		},
		getPreparedDataForRequest(): { [key: string]: any }
		{
			const preparedData = {};

			this.allConstants.forEach((item) => {
				const key = item.id;
				const value = this.formData[key];

				if (this.isValueEmpty(value))
				{
					return;
				}

				if (Type.isArray(value))
				{
					let preparedValues = value.filter((val) => !this.isValueEmpty(val));
					if (preparedValues.length === 0)
					{
						return;
					}

					if (item.constantType === CONSTANT_TYPES.INT)
					{
						preparedValues = preparedValues.map(Number);
					}

					preparedData[key] = preparedValues;
				}
				else if (item.constantType === CONSTANT_TYPES.INT)
				{
					preparedData[key] = Number(value);
				}
				else
				{
					preparedData[key] = value;
				}
			});

			return preparedData;
		},
		activateTemplateRequest(): Promise<void>
		{
			const FILL_TEMPLATE_ACTION = 'bizproc.v2.SetupTemplate.fill';

			const constantValues = this.getPreparedDataForRequest();

			return ajax.runAction(FILL_TEMPLATE_ACTION, {
				data: {
					templateId: this.templateId,
					instanceId: this.instanceId,
					constantValues,
				},
			});
		},
		getErrorFromResponse(response: Object): string
		{
			if (!response.errors)
			{
				return '';
			}

			if (!Type.isArrayFilled(response.errors))
			{
				return this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_UNEXPECTED_ERROR');
			}

			const [firstError] = response.errors;

			return firstError.message;
		},
		async handleSubmit(): Promise<void>
		{
			if (this.isSetupSessionMissing)
			{
				// Before the validation and before the beforeSubmit event: there is nothing to collect
				// and nobody to save it, and the nested controls must not start their own saves either.
				this.submitError = this.$Bitrix.Loc.getMessage(
					'BIZPROC_JS_AI_AGENTS_ACTIVATOR_SETUP_SESSION_MISSING',
				);

				return;
			}

			if (!this.validateForm())
			{
				// client-side validation only highlights fields; the screen reader
				// gets nothing unless we announce the summary and move focus to the
				// first invalid field (which then reads its aria-invalid + error text)
				LiveAnnouncer.announce(this.getValidationSummaryMessage(), 'assertive');
				const target = await this.syncErrorAnchors();
				this.focusInvalidTarget(target);

				return;
			}

			this.isLoading = true;
			this.submitError = '';

			const submission: Promise<void> = this.submit();
			if (!Type.isFunction(this.onSubmit))
			{
				// Handed to the tracker from the very start of the submit and not from the fill request:
				// the panel may close while the before-submit handlers still run or while the fill is on
				// its way, and the owner still has to wait for it to end.
				this.fillTracker?.track(submission);
			}

			try
			{
				await submission;
			}
			catch (error)
			{
				this.submitError = this.getErrorFromResponse(error);
			}

			this.isLoading = false;
		},
		async submit(): Promise<void>
		{
			const eventRes: boolean[] = await EventEmitter.emitAsync(BEFORE_SUBMIT_EVENT);
			if (eventRes.includes(false))
			{
				return;
			}

			if (Type.isFunction(this.onSubmit))
			{
				await this.submitViaCallback();

				return;
			}

			await this.submitViaFillRequest();
		},
		async submitViaFillRequest(): Promise<void>
		{
			await this.activateTemplateRequest();
			const event = new BaseEvent({
				data: {
					templateId: this.templateId,
				},
			});
			EventEmitter.emit(TEMPLATE_SETUP_EVENT_NAME.SUCCESS, event);
			BX.SidePanel.Instance.close();
		},
		/**
		 * Render-only mode: hand collected values to the owner callback. The
		 * server re-validates. The callback resolves:
		 *  - a review payload — repeated needs_review, re-render the prefilled
		 *    blocks, highlight the reported fields and explain why the panel
		 *    stayed open;
		 *  - `false` — keep the panel open unchanged (e.g. a handled error);
		 *  - null/undefined — the flow is complete, close the panel.
		 */
		async submitViaCallback(): Promise<void>
		{
			const result: ?FieldsSubmitReview | boolean = await this.onSubmit(this.getPreparedDataForRequest());

			if (result === false)
			{
				return;
			}

			if (Type.isPlainObject(result))
			{
				this.applyReview(result);

				return;
			}

			BX.SidePanel.Instance.close();
		},
		/**
		 * Repeated needs_review: re-render the blocks (already prefilled with the
		 * values the server echoed, so input is not lost), highlight the fields
		 * the server reported and show a non-blocking message explaining why the
		 * panel did not close.
		 */
		applyReview(review: FieldsSubmitReview): void
		{
			this.renderBlocks = review.blocks;
			this.formData = this.getFormDataWithDefaultValues(review.blocks);
			this.validationErrors = this.getReviewFieldErrors(review);
			this.submitError = this.getReviewMessage(review);
			void this.syncErrorAnchors();
		},
		getReviewFieldErrors(review: FieldsSubmitReview): { [key: string]: string }
		{
			const errors = {};
			const requiredMessage = this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR');
			const invalidMessage = this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR_GENERIC');

			(review.requiredConstants ?? []).forEach((code) => {
				errors[code] = requiredMessage;
			});
			(review.invalidConstants ?? []).forEach((code) => {
				errors[code] = invalidMessage;
			});

			return errors;
		},
		getReviewMessage(review: FieldsSubmitReview): string
		{
			if (Type.isArrayFilled(review.requiredConstants))
			{
				return this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_REQUIRED');
			}

			if (Type.isArrayFilled(review.invalidConstants))
			{
				return this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_INVALID');
			}

			return this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_GENERAL');
		},
		handleCancel(): void
		{
			BX.SidePanel.Instance.close();
		},
		onConstantUpdate(constantId: string, value: any): void
		{
			this.formData[constantId] = value;

			if (this.validationErrors[constantId] && !this.isValueEmpty(value))
			{
				delete this.validationErrors[constantId];
				void this.syncErrorAnchors();
			}
		},
		/**
		 * A date and time field reports a time picked with no date. The form keeps the flag and uses it
		 * on submit only: the field is not highlighted while the user is still filling it in.
		 */
		onConstantDateMissing(constantId: string, isDateMissing: boolean): void
		{
			this.dateMissingConstants[constantId] = isDateMissing;
		},
		/**
		 * `null` means the answer is still on its way; dropping the entry means nothing was answered at
		 * all, and a field conditioned on it is then shown rather than lost.
		 */
		onConstantProvisions(constantId: string, provided: ?Array<string>): void
		{
			if (provided === undefined)
			{
				delete this.constantProvisions[constantId];

				return;
			}

			this.constantProvisions[constantId] = provided;
		},
		/**
		 * The people and the departments a recipients field now holds, already told apart by the field.
		 */
		onConstantRecipients(
			constantId: string,
			recipients: Array<{ id: number, name: string }>,
			departments: Array<{ id: number, withSubdepartments: boolean, title: string }> = [],
		): void
		{
			this.recipientSelections[constantId] = recipients;
			this.departmentSelections[constantId] = departments;
			this.scheduleRecipientAccessCheck(constantId);
		},
		scheduleRecipientAccessCheck(constantId: string): void
		{
			if (!this.recipientAccessRunners[constantId])
			{
				this.recipientAccessRunners[constantId] = Runtime.debounce(() => {
					void this.checkRecipientAccess(constantId);
				}, RECIPIENT_ACCESS_DELAY);
			}

			this.recipientAccessRunners[constantId]();
		},
		/**
		 * Who of the chosen people and departments will not be sent the digest, asked of the module the
		 * report belongs to. A check that did not answer says nothing at all: a warning made out of a
		 * failed request would stand in the way of a setting it knows nothing about.
		 */
		async checkRecipientAccess(constantId: string): Promise<void>
		{
			const dashboardId = this.selectedDashboardId;
			const recipients = this.recipientSelections[constantId] ?? [];
			const departments = this.departmentSelections[constantId] ?? [];
			if (dashboardId === null || (recipients.length === 0 && departments.length === 0))
			{
				delete this.recipientWarnings[constantId];

				return;
			}

			this.recipientAccessSequence++;
			const sequence = this.recipientAccessSequence;

			try
			{
				const data = {
					id: dashboardId,
					recipients: recipients.map((recipient) => recipient.id),
					scopeValues: this.dashboardScopeValues,
				};
				if (departments.length > 0)
				{
					data.departments = departments.map(({ id, withSubdepartments }) => ({ id, withSubdepartments }));
				}

				const response = await this.requestRecipientAccessIssues(data);

				// An answer to a request that is no longer the last one describes a form that has moved on.
				if (sequence !== this.recipientAccessSequence)
				{
					return;
				}

				this.recipientWarnings[constantId] = this.getRecipientWarningLines(response?.data, recipients, departments);
			}
			catch
			{
				if (sequence === this.recipientAccessSequence)
				{
					delete this.recipientWarnings[constantId];
				}
			}
		},
		// The report goes under the key the action's own parameter is bound to: `id`, not its name.
		requestRecipientAccessIssues(
			data: {
				id: number,
				recipients: Array<number>,
				scopeValues: { [key: string]: number },
				departments?: Array<{ id: number, withSubdepartments: boolean }>,
			},
		): Promise<Object>
		{
			return ajax.runAction(RECIPIENT_ACCESS_ACTION, { data });
		},
		/**
		 * What leaves the digest with no one to reach at all goes first, as the server wrote it; the rest
		 * is grouped by reason, with the names and titles the form knows.
		 */
		getRecipientWarningLines(
			data: ?Object,
			recipients: Array<{ id: number, name: string }>,
			departments: Array<{ id: number, withSubdepartments: boolean, title: string }> = [],
		): Array<string>
		{
			if (!Type.isPlainObject(data))
			{
				return [];
			}

			const names = new Map(recipients.map((recipient) => [recipient.id, recipient.name]));
			const setupLines = (data.setupIssues ?? [])
				.map((issue) => issue.text)
				.filter((text) => Type.isStringFilled(text))
			;

			const recipientIssues = (data.recipients ?? [])
				.map((issue) => ({ name: names.get(Text.toInteger(issue.id)), code: issue.code, text: issue.text }))
				.filter((issue) => Type.isStringFilled(issue.name) && Type.isStringFilled(issue.text))
			;

			const departmentIssues = (data.departments ?? []).map((issue) => ({
				id: Text.toInteger(issue.id),
				state: issue.state,
				withoutAccess: Type.isNil(issue.withoutAccess) ? null : Text.toInteger(issue.withoutAccess),
				total: Type.isNil(issue.total) ? null : Text.toInteger(issue.total),
			}));

			return [
				...setupLines,
				...buildRecipientWarningLines({
					recipients: recipientIssues,
					departments: departmentIssues,
					departmentTitles: new Map(departments.map((department) => [department.id, department.title])),
					isTruncated: data.isTruncated === true,
					checkedCount: Text.toInteger(data.checkedCount),
					isDepartmentTruncated: data.isDepartmentTruncated === true,
					checkedDepartmentCount: Text.toInteger(data.checkedDepartmentCount),
					hasScopeValue: Object.keys(this.dashboardScopeValues ?? {}).length > 0,
				}),
			];
		},
		isValueEmpty(value: any): boolean
		{
			return isValueEmpty(value);
		},
		isFixedRangeValue(value: any): boolean
		{
			const values = Type.isArray(value) ? value : [value];

			return values.some((single) => {
				const id = Type.isPlainObject(single) ? single.id : single;

				return Type.isString(id) && FIXED_RANGE_PERIOD_PATTERN.test(id);
			});
		},
		validateForm(): boolean
		{
			this.validationErrors = {};
			const simpleConstants = this.allConstants.filter((item) => item.constantType !== CONSTANT_TYPES.KNOWLEDGE);

			simpleConstants.forEach((item) => {
				const value = this.formData[item.id];
				// A time picked with no date is not a value, so the process would start without the time
				// the field still shows: the date is asked for whether or not the constant is required.
				// This branch goes first, because "required field is empty" would read as wrong next to
				// a field showing the picked time.
				if (this.dateMissingConstants[item.id])
				{
					this.validationErrors[item.id] = this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR_DATE');
				}
				else if (item.required && this.isValueEmpty(value))
				{
					this.validationErrors[item.id] = this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR');
				}
				else if (item.constantType === CONSTANT_TYPES.INT && this.isNotNumber(value))
				{
					this.validationErrors[item.id] = this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR_INT', { '#FIELD_NAME#': item.name });
				}
				else
				{
					const valueRuleError = this.getValueRuleError(item, value);
					if (valueRuleError !== '')
					{
						this.validationErrors[item.id] = valueRuleError;
					}
				}
			});

			return Object.keys(this.validationErrors).length === 0;
		},
		isNotNumber(value: string): boolean
		{
			const check = (val) => {
				if (this.isValueEmpty(val))
				{
					return false;
				}

				return Number.isNaN(Number(val));
			};

			if (Type.isArray(value))
			{
				return value.some((item) => check(item));
			}

			return check(value);
		},
		/**
		 * The value rule of the constant settings (DTO-01). It warns earlier than the server and does
		 * not replace it. A multiple constant carries one message for the whole set: the error
		 * mechanism addresses a constant, not a row of it.
		 */
		getValueRuleError(item: ConstantItem, value: any): string
		{
			const rule = item.settings?.[VALUE_RULE_KEYS.ROOT];
			if (!Type.isPlainObject(rule))
			{
				return '';
			}

			const values = Type.isArray(value) ? value : [value];
			for (const single of values)
			{
				const error = this.getSingleValueRuleError(item, rule, single);
				if (error !== '')
				{
					return error;
				}
			}

			return '';
		},
		getSingleValueRuleError(item: ConstantItem, rule: ConstantValueRule, value: any): string
		{
			// An empty value is not checked against the rule: a required field is reported by its own
			// check, and an optional one stays valid while empty.
			if (this.isValueEmpty(value))
			{
				return '';
			}

			const kind = getValueRuleKind(item.constantType);
			if (kind === VALUE_RULE_KINDS.BOUNDS)
			{
				return this.getValueBoundsError(item, rule, value);
			}

			if (kind === VALUE_RULE_KINDS.LENGTH)
			{
				return this.getValueLengthError(item, rule, value);
			}

			return '';
		},
		getValueBoundsError(item: ConstantItem, rule: ConstantValueRule, value: any): string
		{
			const number = Number(value);
			// A value that is not a number at all is reported by the check of its own.
			if (Number.isNaN(number))
			{
				return '';
			}

			const min = readRuleBound(rule, VALUE_RULE_KEYS.MIN);
			if (min !== null && number < min)
			{
				return this.$Bitrix.Loc.getMessage(
					'BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR_VALUE_RULE_MIN',
					{ '#FIELD_NAME#': item.name, '#MIN#': min },
				);
			}

			const max = readRuleBound(rule, VALUE_RULE_KEYS.MAX);
			if (max !== null && number > max)
			{
				return this.$Bitrix.Loc.getMessage(
					'BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR_VALUE_RULE_MAX',
					{ '#FIELD_NAME#': item.name, '#MAX#': max },
				);
			}

			return '';
		},
		getValueLengthError(item: ConstantItem, rule: ConstantValueRule, value: any): string
		{
			const maxLength = readRuleBound(rule, VALUE_RULE_KEYS.MAX_LENGTH);
			if (maxLength === null)
			{
				return '';
			}

			// The length in code units is never below the number of code points, so a value short in
			// units needs no counting at all.
			const text = String(value);
			if (text.length <= maxLength)
			{
				return '';
			}

			// The length is counted in Unicode code points, the way the server counts it: UTF-16 code
			// units would disagree on composed characters and let through a value the server rejects.
			// A code point takes at most two units, so the leading units able to hold the limit already
			// tell whether the value is over it - the rest of the value is left alone.
			const measured = text.slice(0, 2 * (maxLength + 1));
			if ([...measured].length <= maxLength)
			{
				return '';
			}

			return this.$Bitrix.Loc.getMessage(
				'BIZPROC_JS_AI_AGENTS_ACTIVATOR_FORM_VALIDATION_ERROR_VALUE_RULE_MAX_LENGTH',
				{ '#FIELD_NAME#': item.name, '#LENGTH#': maxLength },
			);
		},
		proceedToNextStep(): void
		{
			this.currentStep++;
			this.focusFirstField();
		},
		async focusFirstField(): void
		{
			await this.$nextTick();
			const content = this.$refs.contentInner;
			if (!content)
			{
				return;
			}

			const focusable = content.querySelector(FOCUSABLE_SELECTOR);
			focusable?.focus();
		},
		focusInvalidTarget(target: ?HTMLElement): void
		{
			if (!target)
			{
				return;
			}

			try
			{
				target.focus({ preventScroll: true });
			}
			catch
			{
				target.focus();
			}

			this.scrollInvalidRowIntoView(target);
		},
		scrollInvalidRowIntoView(target: HTMLElement): void
		{
			const row = target.closest('.ui-form-row');
			if (!row)
			{
				return;
			}

			const container = this.findScrollableContainer(row);
			if (!container)
			{
				row.scrollIntoView({ block: 'center', inline: 'nearest' });

				return;
			}

			if (this.isInvalidRowComfortablyVisible(row, container))
			{
				return;
			}

			const rowBox = row.getBoundingClientRect();
			const containerBox = container.getBoundingClientRect();
			container.scrollTop += (rowBox.top + rowBox.height / 2) - (containerBox.top + containerBox.height / 2);
		},
		findScrollableContainer(row: HTMLElement): ?HTMLElement
		{
			let container = row.parentElement;
			while (container && container !== document.body)
			{
				if (this.isScrollableContainer(container))
				{
					return container;
				}

				container = container.parentElement;
			}

			return null;
		},
		isScrollableContainer(container: HTMLElement): boolean
		{
			if (container.scrollHeight <= container.clientHeight)
			{
				return false;
			}

			const overflowY = getComputedStyle(container).overflowY;

			return ['auto', 'scroll', 'overlay'].includes(overflowY);
		},
		isInvalidRowComfortablyVisible(row: HTMLElement, container: HTMLElement): boolean
		{
			const rowBox = row.getBoundingClientRect();
			const containerBox = container.getBoundingClientRect();
			const comfortableTop = containerBox.top + (containerBox.height * COMFORTABLE_VISIBLE_ZONE_TOP);
			const comfortableBottom = containerBox.top + (containerBox.height * COMFORTABLE_VISIBLE_ZONE_BOTTOM);
			const rowCenter = rowBox.top + (rowBox.height / 2);

			return rowCenter >= comfortableTop && rowCenter <= comfortableBottom;
		},
		/**
		 * Invalid rows carry the --error modifier (constant.js). A row whose control
		 * cannot take focus (the uploader drop zone) is turned into a real tab stop
		 * (tabindex="0") so the user reaches it during normal navigation and the
		 * screen reader reads its label + error (the row is aria-labelledby/
		 * aria-describedby). Anchors are removed once the field becomes valid or
		 * gains a focusable control. Returns the first field to focus.
		 */
		async syncErrorAnchors(): ?HTMLElement
		{
			await this.$nextTick();
			const content = this.$refs.contentInner;
			if (!content)
			{
				return null;
			}

			let firstTarget = null;
			content.querySelectorAll('.ui-form-row').forEach((row) => {
				const isInvalid = Dom.hasClass(row, '--error');
				const focusable = row.querySelector(FOCUSABLE_SELECTOR);

				if (isInvalid && !focusable)
				{
					row.setAttribute('tabindex', '0');
					row.setAttribute('data-a11y-error-anchor', 'true');
				}
				else if (row.getAttribute('data-a11y-error-anchor') === 'true')
				{
					row.removeAttribute('tabindex');
					row.removeAttribute('data-a11y-error-anchor');
				}

				if (isInvalid && !firstTarget)
				{
					firstTarget = focusable ?? row;
				}
			});

			return firstTarget;
		},
		getInvalidFieldNames(): Array<string>
		{
			return this.allConstants
				.filter((item) => this.validationErrors[item.id])
				.map((item) => item.name)
				.filter((name) => Type.isStringFilled(name))
			;
		},
		getValidationSummaryMessage(): string
		{
			const hasRequiredError = this.allConstants.some(
				(item) => item.required && this.isValueEmpty(this.formData[item.id]),
			);
			const fieldNames = this.getInvalidFieldNames();

			if (fieldNames.length === 0)
			{
				return hasRequiredError
					? this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_REQUIRED')
					: this.$Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_INVALID')
				;
			}

			const messageCode = hasRequiredError
				? 'BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_REQUIRED_FIELDS'
				: 'BIZPROC_JS_AI_AGENTS_ACTIVATOR_NEEDS_REVIEW_INVALID_FIELDS'
			;

			return this.$Bitrix.Loc.getMessage(messageCode, { '#FIELDS#': fieldNames.join(', ') });
		},
		isCurrentStep(step: number): boolean
		{
			return this.currentStep === step;
		},
	},
	template: `
		<div class="bizproc-setup-template__form" data-test-id="bizproc-setup-template__form-container">
			<div class="ui-sidepanel-layout-header">
				<div class="ui-sidepanel-layout-title">
					{{ panelTitle }}
				</div>
			</div>
			<div class="ui-sidepanel-layout-content ui-sidepanel-layout-content-margin">
				<div class="ui-sidepanel-layout-content-inner" ref="contentInner">
					<div v-if="showProgressBar" class="bizproc-setup-template__progress-bar">
						<div
							v-for="step in totalSteps"
							:key="step"
							class="bizproc-setup-template__progress-item"
							:class="{ '--active': isCurrentStep(step) }"
						></div>
					</div>
					<template v-if="isFirstStep">
						<div class="ui-slider-section">
							<div class="bizproc-setup-template__heading">
								{{ templateName }}
							</div>
							<HtmlFormatterComponent
								v-if="templateDescription"
								class="bizproc-setup-template__subject"
								data-test-id="bizproc-setup-template__form-description"
								:bbcode="templateDescription"
								:options="descriptionFormatterOptions"
							/>
						</div>
					</template>
					<template v-else>
						<div
							v-if="isSetupSessionMissing"
							class="ui-alert ui-alert-warning"
							data-test-id="bizproc-setup-template__form-session-warning"
						>
							<span class="ui-alert-message">
								{{ $Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_SETUP_SESSION_MISSING') }}
							</span>
						</div>
						<div v-if="submitError" class="ui-alert ui-alert-danger" role="alert">
							<span class="ui-alert-message">{{ submitError }}</span>
						</div>
						<template v-for="block in visibleBlocks" :key="block.id">
							<div class="ui-slider-section">
								<div class="ui-slider-content-box">
									<FormElement
										v-for="item in block.items"
										:key="item.id"
										:item="item"
										:formData="formData"
										:errors="validationErrors"
										:warnings="fieldWarnings"
										@constantUpdate="onConstantUpdate"
										@constantDateMissing="onConstantDateMissing"
										@constantProvisions="onConstantProvisions"
										@constantRecipients="onConstantRecipients"
									/>
								</div>
							</div>
						</template>
						<SetupTemplateMembers v-if="showMembers" :templateId="templateId"/>
					</template>
				</div>
			</div>
			<div class="ui-sidepanel-layout-footer-anchor"></div>
			<div class="ui-sidepanel-layout-footer">
				<div class="ui-sidepanel-layout-buttons ui-sidepanel-layout-buttons-align-left">
					<button
						class="ui-btn --air ui-btn-lg --style-filled ui-btn-no-caps"
						:class="{'ui-btn-wait': isLoading}"
						:disabled="isBtnDisabled"
						type="button"
						@click="buttonClickHandler"
						data-test-id="bizproc-setup-template__form-submit-button"
					>
						<span class="ui-btn-text">
							<span class="ui-btn-text-inner">
								{{ buttonText }}
							</span>
						</span>
					</button>
					<button
						class="ui-btn --air ui-btn-lg --style-plain ui-btn-no-caps"
						type="button"
						@click="handleCancel"
						data-test-id="bizproc-setup-template__form-cancel-button"
					>
						<span class="ui-btn-text">
							<span class="ui-btn-text-inner">
								{{ $Bitrix.Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_CANCEL_BUTTON') }}
							</span>
						</span>
					</button>
				</div>
			</div>
		</div>
	`,
};
