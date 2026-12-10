import { Dom, Event, Text, Type, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { isKeyboardBusyByOverlay, useBlockDiagram, useHistory, KEY_TOKEN, type InputState } from 'bizprocdesigner.block-diagram';
import { MessageBox } from 'ui.dialogs.messagebox';
import { type Ref } from 'ui.vue3';
import { type MenuItemOptions } from 'ui.vue3.components.menu';
import { mapState, mapWritableState, mapActions } from 'ui.vue3.pinia';

import { useAppStore } from '../../../entities/app';
import { diagramStore as useDiagramStore } from '../../../entities/blocks';
import {
	NodeSettingsLayout,
	useNodeSettingsStore,
	EVENT_NAMES,
	getPortsSignature,
	type NodeBrokenLinkRulePort,
} from '../../../entities/node-settings';
import { useLoc } from '../../../shared/composables';
import {
	BROKEN_LINK_FOCUS_RECAPTURE_WINDOW,
	BROKEN_LINK_FORM_WAIT_TIMEOUT,
	BROKEN_LINK_HIGHLIGHT_CLASS,
	BROKEN_LINK_HIGHLIGHT_DURATION,
	NODE_SETTINGS_TABS,
	PORT_TYPES,
} from '../../../shared/constants';
import { useNodeDataInspectorStore } from '../../../shared/stores/node-data-inspector-store';
import { type Block, type Port } from '../../../shared/types';
import { EditorChartTabs, SaveSettingsButton, CancelSettingsButton } from '../../../shared/ui';
import {
	getBackgroundImage,
	isEditableElement,
	isOperableControl,
	locateOperableControl,
	resolveBrokenLinkFieldNames,
	resolveScrollBehavior,
	scrollRowIntoScrollArea,
	type BrokenLinkFormField,
} from '../../../shared/utils';
import {
	isSaveContinuationCurrent,
	isSaveSuperseded,
	markSaveApplied,
} from '../../../shared/utils/node-save-context.ts';
import { releaseFocusFromSettings } from '../../../shared/utils/focus-rescue';
import { BlockMediator } from '../../blocks/lib';
import { BasicNodeSettings } from './basic-node-settings';
import { NodeSettingsRules } from './node-settings-rules';
import { UsageSettings } from '../../../features/template-blocks/index.ts';
import { useDefaultTitle } from '../../../features/catalog';
import { useDataViewDefinitionStore } from '../../../features/data-view-editor';
import { isExpressionBuilderOpenOrClosing } from '../../../features/node-settings/utils/expression-builder-mount';

type NodeSettingsSetup = {
	getMessage: () => string;
	getBackgroundImage: () => string;
	blockMediator: BlockMediator;
	makeSnapshot: () => void;
	inputState: InputState;
	blockDiagramRef: Ref<?HTMLElement>;
};

type SaveAttemptOwner = {
	requiredFieldFocusGeneration: number,
	block: Block | null,
	selectedTabId: string,
	isShown: boolean,
};

type SaveAttemptContext = {
	isCurrentSaveSession: () => boolean,
	isCurrentSave: (error?: mixed) => boolean,
	onRefusalNavigation: (error: mixed) => void,
	isRefusalTabTransition: (error: mixed) => boolean,
};

type HandlerRequiredAddress = {
	constructionId: string,
	fieldCode: string,
};

type HandlerRequiredError = HandlerRequiredAddress & {
	message: string,
	block: Block | null,
	selectedTabId: string,
	construction: HTMLElement | null,
	form: HTMLFormElement | null,
	descriptionId: string,
	control: HTMLElement | null,
	element: HTMLElement | null,
	ownedFocusTarget?: HTMLElement,
	unsubscribe: (() => void) | null,
	observer?: MutationObserver,
	priorInvalid?: string | null,
	onEdit?: () => void,
};

// A refusal of the server that named a construction: the address it sent, where the store found that
// construction (useNodeSettingsStore.resolveConstructionLocation) and the refusal it arrived with.
type AddressedFailure = {
	constructionId: string,
	location: Object,
	reason: Object,
};

// The rows of the rules tab as the panel addresses them in its own DOM. One selector for every
// approach the panel makes: a second one would drift from the rows the first one means.
const RULE_CONSTRUCTION_ROW_SELECTOR = '.editor-chart-node-settings-rule-construction[data-id]';

// The warning a press into the approach was made in (TPL-02). The focus of such a press travels on to
// the row the approach ends at, just as the focus put on the row of a construction does.
const BROKEN_LINKS_NOTICE_SELECTOR = '.editor-chart-broken-links-notice';

// The mark the row an approach has led to carries for the eye, while the announcement speaks for the
// screen reader. It is a state and not a flash: the row keeps it until the next approach, so it is
// still marked when the smooth scrolling arrives at it.
const HIGHLIGHTED_ROW_CLASS = '--highlighted';
const HIGHLIGHTED_ROW_SELECTOR = `${RULE_CONSTRUCTION_ROW_SELECTOR}.${HIGHLIGHTED_ROW_CLASS}`;

// The rows of a form of a construction as its renderers address them (DTO-01): one id per control.
const FIELD_ROW_ID_PREFIX = 'row_';
const HANDLER_REQUIRED_CODE = 'emptyHandler';
const HANDLER_FIELD_CODES = ['Handler', 'handler'];
let handlerRequiredErrorId = 0;

// A legacy dialog draws a field able to hold an expression as a pair of controls standing on one
// row - `<field>` and `<field>_text` (Base::renderControlSelector, locateValueTarget). The
// expression, and with it the broken reference, is written in the second one, while the row both
// stand on is the row of the first.
const PAIRED_EXPRESSION_CONTROL_SUFFIX = '_text';

/**
 * Where an approach made for a broken reference ends (ALG-02): at the row of the field the reference
 * is written in, at a row of a field that cannot be brought on the screen, or at the card of the
 * construction - which is as far as the panel got before it asked the form.
 */
const FIELD_REQUEST_OUTCOME = Object.freeze({
	field: 'field',
	unreachable: 'unreachable',
	card: 'card',
});

/**
 * The form of a construction while it stands on the screen (TPL-01). The two answers are asked for at
 * the moment of the request and not kept: the values change while the person edits the form, and the
 * markup of the controls is written asynchronously.
 */
type ConstructionForm = {
	readFields: () => Array<BrokenLinkFormField>,
	getFormElement: () => HTMLElement | null,
};

/**
 * The single request of an approach waiting for the form of a construction to answer (ALG-02). Only
 * strings live here: what the request ends on is looked up in the DOM at that very moment, because a
 * node written down at the press is gone by the time a form has rendered over it.
 */
type PendingFieldRequest = {
	constructionId: string,
	link: string,
	// What the approach has already earned at the card of the construction, held back until the
	// request ends without a field to lead to.
	cardAnnouncement: string | null,
	// The warning the press was made in, where it came from one standing inside the form of the
	// construction: the focus of that press is the one allowed to travel on to the row of the field.
	originNotice: HTMLElement | null,
	timeoutId: ?number,
};
const RUSSIAN_ERROR_WORDS = {
	field: '\u043F\u043E\u043B\u0435',
	required: '\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E',
	mandatory: '\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E\u0435',
	must: '\u0434\u043E\u043B\u0436\u043D\u043E',
	be: '\u0431\u044B\u0442\u044C',
	user: '\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C',
	group: '\u0433\u0440\u0443\u043F\u043F\u0430',
	users: '\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u0435\u0439',
};
const USER_LOOKUP_ERROR_PATTERN_CASE_INSENSITIVE = new RegExp(
	[
		String.raw`${RUSSIAN_ERROR_WORDS.user}|`,
		String.raw`${RUSSIAN_ERROR_WORDS.group} ${RUSSIAN_ERROR_WORDS.users}`,
	].join(''),
	'i',
);
const USER_LOOKUP_ERROR_PATTERN = new RegExp(
	[
		String.raw`${RUSSIAN_ERROR_WORDS.user}|`,
		String.raw`${RUSSIAN_ERROR_WORDS.group} ${RUSSIAN_ERROR_WORDS.users}`,
	].join(''),
	'',
);
const REQUIRED_FIELD_ERROR_PATTERNS = [
	/field\s+["'](.+?)["']\s+(?:is\s+)?required/i,
	new RegExp(
		[
			String.raw`${RUSSIAN_ERROR_WORDS.field}\s+['\"](.+?)['\"]\s+`,
			String.raw`(?:${RUSSIAN_ERROR_WORDS.required}|`,
			String.raw`${RUSSIAN_ERROR_WORDS.must}\s+${RUSSIAN_ERROR_WORDS.be}\s+`,
			String.raw`${RUSSIAN_ERROR_WORDS.required})`,
		].join(''),
		'i',
	),
	/required\s+field\s*:\s*(.+)$/i,
	new RegExp(
		[
			String.raw`${RUSSIAN_ERROR_WORDS.mandatory}\s+${RUSSIAN_ERROR_WORDS.field}\s*:\s*(.+)$`,
		].join(''),
		'i',
	),
];

// The save error report voices the first error of the collection, as it voices a refusal of the server.
function createSaveRefusal(message: string): Error
{
	const error = new Error(message);
	error.errors = [{ message, customData: null }];

	return error;
}

function extractRequiredFieldName(message: string): string | null
{
	for (const pattern of REQUIRED_FIELD_ERROR_PATTERNS)
	{
		const match = message.match(pattern);
		if (match?.[1])
		{
			return match[1].trim();
		}
	}

	return null;
}

function normalizeFieldLabel(value: string): string
{
	return value.replaceAll(/\s+/g, ' ').replace(/\s*[*:]\s*$/, '').trim();
}

function resolveRequiredFieldName(root: HTMLElement | null, message: string): string | null
{
	if (!(root instanceof HTMLElement) || !message)
	{
		return null;
	}

	const explicitName = extractRequiredFieldName(message);
	if (explicitName)
	{
		return explicitName;
	}

	const normalizedMessage = normalizeFieldLabel(message).toLocaleLowerCase();
	const candidates = [
		...root.querySelectorAll('.node-settings-edit-caption'),
		...root.querySelectorAll('tr'),
	].map((element) => {
		const text = element.matches('tr')
			? element.querySelector('td')?.textContent
			: element.textContent;

		return normalizeFieldLabel(text ?? '');
	}).filter(Boolean);

	return candidates
		.sort((left, right) => right.length - left.length)
		.find((candidate) => normalizedMessage.includes(candidate.toLocaleLowerCase()))
		?? null;
}

function findRequiredFieldInput(
	root: HTMLElement | null,
	fieldName: string,
	constructionId: string | null = null,
): HTMLElement | null
{
	if (!root || !fieldName)
	{
		return null;
	}

	const fieldRoot = constructionId
		? root.querySelector(`[data-id="${CSS.escape(constructionId)}"]`)
		: root;
	if (!(fieldRoot instanceof HTMLElement))
	{
		return null;
	}

	const normalizedFieldName = normalizeFieldLabel(fieldName);
	const normalizedFieldNameLower = normalizedFieldName.toLocaleLowerCase();
	const fieldKey = normalizedFieldNameLower.split(/\s+/).at(-1);
	const isMatchingFieldLabel = (label: string): boolean => {
		const normalizedLabel = normalizeFieldLabel(label).toLocaleLowerCase();

		return normalizedLabel === normalizedFieldNameLower || normalizedLabel.endsWith(` ${normalizedFieldNameLower}`);
	};
	const labels = [...fieldRoot.querySelectorAll('label, .node-settings-edit-caption, [id^="row_"]')];
	const label = labels.find((candidate) => {
		return normalizeFieldLabel(candidate.textContent ?? '').toLocaleLowerCase() === normalizedFieldNameLower;
	}) ?? labels.find((candidate) => {
		if (candidate.matches('[id^="row_"]') && fieldKey)
		{
			return candidate.id.slice(4).toLocaleLowerCase() === fieldKey;
		}

		return isMatchingFieldLabel(candidate.textContent ?? '');
	});
	const tableRows = [...fieldRoot.querySelectorAll('tr')];
	const tableRow = tableRows.find((candidate) => {
		return normalizeFieldLabel(candidate.querySelector('td')?.textContent ?? '').toLocaleLowerCase()
			=== normalizedFieldNameLower;
	}) ?? tableRows.find((candidate) => isMatchingFieldLabel(candidate.querySelector('td')?.textContent ?? ''));
	if (!label && !tableRow)
	{
		return null;
	}

	const control = label instanceof HTMLLabelElement
		? (label.control ?? (label.htmlFor ? document.getElementById(label.htmlFor) : null))
		: null;
	const isFieldRow = label?.matches('[id^="row_"]') === true;
	const fieldRow = label
		? (isFieldRow ? label : (label.closest('.node-settings-edit-box') ?? label.parentElement))
		: tableRow;
	const fieldControl = control ?? locateOperableControl(fieldRow) ?? fieldRow?.querySelector(
		'input:not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])',
	)
	;

	return fieldControl instanceof HTMLElement ? fieldControl : null;
}

function findRequiredFieldInputByCode(
	root: HTMLElement | null,
	fieldCode: string | null,
	constructionId: string | null = null,
): HTMLElement | null
{
	if (!(root instanceof HTMLElement) || !fieldCode)
	{
		return null;
	}

	const fieldRoot = constructionId
		? root.querySelector(`[data-id="${CSS.escape(constructionId)}"]`)
		: root;
	if (!(fieldRoot instanceof HTMLElement))
	{
		return null;
	}

	const fieldNames = [fieldCode, fieldCode.replaceAll(/([\da-z])([A-Z])/g, '$1_$2').toLowerCase()];
	for (const fieldName of fieldNames)
	{
		const row = fieldRoot.querySelector(
			`#row_${CSS.escape(fieldName)}, [data-cid="${CSS.escape(fieldName)}"]`,
		);
		const input = row instanceof HTMLElement
			? (locateOperableControl(row)
				?? row.querySelector('input:not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])'))
			: null;
		if (input instanceof HTMLElement)
		{
			return input;
		}
	}

	return null;
}

function isRequiredFieldInputEmpty(input: HTMLElement): boolean
{
	// The operated control of a list field carries no value of its own: like a radio of a group, it never
	// decides which card the error is in.
	if (isOperableControl(input))
	{
		return false;
	}

	if (input instanceof HTMLSelectElement)
	{
		return input.value === '';
	}

	return String('value' in input ? input.value : input.textContent ?? '').trim() === '';
}

function isUserLookupError(message: string): boolean
{
	return USER_LOOKUP_ERROR_PATTERN_CASE_INSENSITIVE.test(message);
}

function isFieldNavigationError(message: string, fieldCode: string | null = null): boolean
{
	return Boolean(fieldCode) || Boolean(extractRequiredFieldName(message)) || isUserLookupError(message);
}

function findEmptyRequiredFieldConstructionId(root: HTMLElement, message: string): string | null
{
	if (!(root instanceof HTMLElement))
	{
		return null;
	}

	const fieldName = resolveRequiredFieldName(root, message);
	if (!fieldName)
	{
		return null;
	}

	// A rule may contain several action cards. The validation message names a field, but the
	// matching field must be resolved inside each action card; searching the whole rule makes the
	// first card win when another card has the actual empty value.
	const constructions = [...root.querySelectorAll(RULE_CONSTRUCTION_ROW_SELECTOR)];
	if (isUserLookupError(message))
	{
		for (const construction of constructions)
		{
			if (!(construction instanceof HTMLElement) || !construction.dataset.id)
			{
				continue;
			}

			if (findInputMentionedInError(root, message, construction.dataset.id))
			{
				return construction.dataset.id;
			}
		}
	}

	const messageWords = new Set(normalizeFieldLabel(message).toLocaleLowerCase().split(/\s+/));
	for (const construction of constructions)
	{
		if (!(construction instanceof HTMLElement) || !construction.dataset.id)
		{
			continue;
		}

		for (const row of construction.querySelectorAll('[id^="row_"]'))
		{
			const rowKey = row.id.slice(4).toLocaleLowerCase();
			if (!rowKey || !messageWords.has(rowKey))
			{
				continue;
			}

			const input = locateOperableControl(row)
				?? row.querySelector('input:not([type="hidden"]), textarea, select')
			;
			if (input instanceof HTMLElement && isRequiredFieldInputEmpty(input))
			{
				return construction.dataset.id;
			}
		}
	}

	for (const construction of constructions)
	{
		if (!(construction instanceof HTMLElement) || !construction.dataset.id)
		{
			continue;
		}

		const exactInput = findRequiredFieldInput(construction, fieldName);
		if (exactInput && isRequiredFieldInputEmpty(exactInput))
		{
			return construction.dataset.id;
		}

		// Some backend messages use a shortened semantic name ("responsible person") while the
		// control is labelled more precisely ("New responsible person"). If the exact-name
		// control in this card is already filled, try labels sharing a meaningful word and
		// keep the card whose matching control is actually empty.
		const alternativeLabels = [...construction.querySelectorAll('label, [id^="row_"]')]
			.map((label) => normalizeFieldLabel((label.textContent ?? '').replace(/\s*\.{3}\s*$/, '')))
			.filter((label) => label && label.toLocaleLowerCase() !== fieldName.toLocaleLowerCase())
		;
		for (const alternativeLabel of alternativeLabels)
		{
			const hasSharedWord = alternativeLabel.toLocaleLowerCase().split(/\s+/)
				.some((word) => word.length > 3 && messageWords.has(word));
			if (!hasSharedWord)
			{
				continue;
			}

			const alternativeInput = findRequiredFieldInput(construction, alternativeLabel);
			if (alternativeInput && isRequiredFieldInputEmpty(alternativeInput))
			{
				return construction.dataset.id;
			}
		}
	}

	return null;
}

function findEmptyRequiredFieldInput(
	root: HTMLElement,
	message: string,
	constructionId: string | null,
): HTMLElement | null
{
	if (!(root instanceof HTMLElement))
	{
		return null;
	}

	const construction = constructionId
		? root.querySelector(`[data-id="${CSS.escape(constructionId)}"]`)
		: null;
	if (constructionId && !(construction instanceof HTMLElement))
	{
		return null;
	}
	const constructions = construction instanceof HTMLElement
		? [construction]
		: [...root.querySelectorAll(RULE_CONSTRUCTION_ROW_SELECTOR)];
	const fieldName = resolveRequiredFieldName(root, message);
	const messageWords = new Set(normalizeFieldLabel(message).toLocaleLowerCase().split(/\s+/));
	const isRelatedLabel = (label: string): boolean => {
		const words = normalizeFieldLabel(label).toLocaleLowerCase().split(/\s+/);

		return words.some((word) => word.length > 3 && messageWords.has(word));
	};

	for (const action of constructions)
	{
		if (!(action instanceof HTMLElement))
		{
			continue;
		}

		const exactInput = fieldName ? findRequiredFieldInput(action, fieldName) : null;
		if (exactInput && isRequiredFieldInputEmpty(exactInput))
		{
			return exactInput;
		}

		// Backend validation can use a shortened label. Prefer an empty semantically related
		// control in this card over a filled control with the exact message text.
		const alternativeLabels = [...action.querySelectorAll('label, .node-settings-edit-caption, [id^="row_"]')]
			.map((element) => normalizeFieldLabel(
				(element.textContent ?? '').replace(/\s*\.{3}\s*$/, ''),
			))
			.filter((label) => label && label.toLocaleLowerCase() !== fieldName?.toLocaleLowerCase())
			.filter((label) => isRelatedLabel(label));
		for (const alternativeLabel of alternativeLabels)
		{
			const alternativeInput = findRequiredFieldInput(action, alternativeLabel);
			if (alternativeInput && isRequiredFieldInputEmpty(alternativeInput))
			{
				return alternativeInput;
			}
		}

		for (const row of action.querySelectorAll('[id^="row_"]'))
		{
			if (!messageWords.has(row.id.slice(4).toLocaleLowerCase()))
			{
				continue;
			}

			const input = locateOperableControl(row)
				?? row.querySelector('input:not([type="hidden"]), textarea, select')
			;
			if (input instanceof HTMLElement && isRequiredFieldInputEmpty(input))
			{
				return input;
			}
		}
	}

	return null;
}

function findInputMentionedInError(
	root: HTMLElement,
	message: string,
	constructionId: string | null,
): HTMLElement | null
{
	if (!(root instanceof HTMLElement) || !message)
	{
		return null;
	}

	const construction = constructionId
		? root.querySelector(`[data-id="${CSS.escape(constructionId)}"]`)
		: null;
	if (constructionId && !(construction instanceof HTMLElement))
	{
		return null;
	}
	const scope = construction instanceof HTMLElement ? construction : root;
	const normalizedMessage = message.toLocaleLowerCase();
	const isUserLookupError = USER_LOOKUP_ERROR_PATTERN.test(normalizedMessage);
	const candidates = [...scope.querySelectorAll('input:not([type="hidden"]):not([type="button"]), textarea, select')]
		.filter((input) => String(input.value ?? '').trim().length > 1)
		.filter((input) => normalizedMessage.includes(String(input.value).trim().toLocaleLowerCase()))
		.sort((left, right) => {
			const getScore = (input) => {
				const selector = input.parentElement?.parentElement?.querySelector('[data-role="bp-selector-button"]');
				const props = selector?.getAttribute('data-bp-selector-props') ?? '';
				const userScore = isUserLookupError && /"baseType":"user"/.test(props) ? 10000 : 0;

				return userScore + String(input.value).length;
			};

			return getScore(right) - getScore(left);
		})
	;

	return candidates[0] ?? null;
}

function resolveRequiredFieldConstructionId(
	root: HTMLElement | null,
	message: string,
	explicitConstructionId: string | null,
	fieldCode: string | null = null,
): string | null
{
	if (!(root instanceof HTMLElement))
	{
		return explicitConstructionId;
	}

	// The server address is authoritative. A field with the same label in another card must never
	// replace an addressed construction, even while its form is still loading.
	if (explicitConstructionId)
	{
		return explicitConstructionId;
	}

	if (fieldCode)
	{
		for (const construction of root.querySelectorAll(RULE_CONSTRUCTION_ROW_SELECTOR))
		{
			if (!(construction instanceof HTMLElement) || !construction.dataset.id)
			{
				continue;
			}

			const input = findRequiredFieldInputByCode(root, fieldCode, construction.dataset.id);
			if (input && isRequiredFieldInputEmpty(input))
			{
				return construction.dataset.id;
			}
		}
	}

	const fieldName = resolveRequiredFieldName(root, message);

	return fieldName ? findEmptyRequiredFieldConstructionId(root, message) : null;
}

function scrollRequiredFieldIntoView(input: HTMLElement, root: HTMLElement): void
{
	const scrollableAncestors = [
		...root.querySelectorAll(
			'.node-settings-content, .editor-chart-node-settings-rules-layout, '
			+ '.editor-chart-node-settings-rules-layout__content',
		),
	].filter((element) => {
		return element instanceof HTMLElement
			&& element.contains(input)
			&& element.scrollHeight > element.clientHeight;
	});
	let ancestor = input.parentElement;
	while (ancestor && ancestor !== root)
	{
		const style = getComputedStyle(ancestor);
		if (ancestor.scrollHeight > ancestor.clientHeight && /(auto|scroll|overlay)/.test(style.overflowY) && !scrollableAncestors.includes(ancestor))
		{
			scrollableAncestors.push(ancestor);
		}

		ancestor = ancestor.parentElement;
	}

	if (scrollableAncestors.length === 0)
	{
		input.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });

		return;
	}

	for (const scrollableAncestor of scrollableAncestors)
	{
		const ancestorRect = scrollableAncestor.getBoundingClientRect();
		const inputRect = input.getBoundingClientRect();
		const targetTop = scrollableAncestor.scrollTop
			+ inputRect.top
			- ancestorRect.top
			- (scrollableAncestor.clientHeight - inputRect.height) / 2;

		scrollableAncestor.scrollTo({
			top: Math.max(0, Math.min(targetTop, scrollableAncestor.scrollHeight - scrollableAncestor.clientHeight)),
			behavior: 'auto',
		});
	}

	// The settings form can replace its scroll container while a blocked action is being expanded.
	// Let the browser perform the final nearest-container alignment after the explicit offsets above.
	input.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
}

/**
 * A place of the node an approach leads to: the construction to reach, and the rule that construction
 * belongs to. The rows a blocked save reports and the references the broken-links warning lists are
 * named in the very same shape, so one approach serves both.
 *
 * The last three are named by the rows of a blocked save alone - they are what its announcement is
 * built from - and are absent from a reference of the warning.
 */
type ConstructionTarget = {
	constructionId: string,
	rulePort: NodeBrokenLinkRulePort | null,
	actionTitle?: string,
	hasAutofillConflict?: boolean,
	isServerReported?: boolean,
};

type ConstructionRow = {
	block: ConstructionTarget,
	element: HTMLElement | null,
	isRowHidden?: boolean,
};

/**
 * Where the shared approach ended: the target of the row it reached - which of the set that is, is not
 * known before the search - and nothing where no row could be brought on screen. The word the approach
 * earned travels with it, so that a caller that deferred the announcement says it itself.
 */
type ConstructionApproach = {
	reached: ConstructionTarget | null,
	announcement: string | null,
};

/**
 * What tells the approaches apart: what is announced once the row is reached, what is announced when
 * it cannot be reached at all, and whether the row is marked on arrival.
 *
 * `getReachedAnnouncement` is given the row that was actually found - which of the targets it is, is
 * not known before the search - and answers with nothing for a row that is to be reached silently.
 * `unreachableAnnouncement` left out keeps the approach silent about a row it could not bring on
 * screen: a blocked save leads to the inline errors of the row, and those are flagged whether the row
 * is scrolled to or not.
 *
 * `shouldDeferAnnouncement` hands the word over to the caller: the approach of the broken-links
 * warning goes on asking the form of the construction about its fields, and until that is answered it
 * is not yet known whether the card or a row of a field is the place the user was led to. The word the
 * approach earned is answered with instead of being spoken.
 */
type LeadToConstructionOptions = {
	targets: Array<ConstructionTarget>,
	getReachedAnnouncement: (target: ConstructionTarget) => string | null,
	unreachableAnnouncement?: string | null,
	shouldHighlightRow?: boolean,
	shouldDeferAnnouncement?: boolean,
	// The reference the approach was made for, and whether the construction it leads to has a form
	// described by fields. Read by leadToConstruction alone (ALG-02); the shared body knows neither.
	link?: string,
	hasFieldForm?: boolean,
};

/**
 * The rule as the panel knows it. A target names the rule by id and type alone, while the switcher of
 * the tab names the rule it shows by the title of its port: a rule opened by such a descriptor would
 * be named by the fallback phrase instead of by itself. The reserved container of a node without
 * input ports is no port of the node and never joins its ports - it stands for itself, and so does a
 * rule whose port is gone.
 */
function resolveRulePort(rulePort: NodeBrokenLinkRulePort, ports: ?Array<Port>): NodeBrokenLinkRulePort
{
	const port = (ports ?? []).find(
		(candidate) => candidate.id === rulePort.id && candidate.type === rulePort.type,
	);

	return port ?? rulePort;
}

/**
 * Brings the panel to the first of the given constructions its rules tab lays out: the tab is brought
 * back, the row is looked up, the rules mode that hides it is opened, and the row is scrolled to.
 * One approach and one announcement for the whole set of targets: without this every blocked row of a
 * press would scroll to itself (leaving the user at the last) and announce the same thing again.
 *
 * Answers with what the approach reached and with the word it earned - the one it spoke, or the one a
 * caller that deferred the announcement is to speak later.
 */
async function leadToConstructionRow(
	panel: Object,
	options: LeadToConstructionOptions,
): Promise<ConstructionApproach>
{
	const {
		targets,
		getReachedAnnouncement,
		unreachableAnnouncement = null,
		shouldHighlightRow = false,
		shouldDeferAnnouncement = false,
	} = options;
	if (targets.length === 0)
	{
		return { reached: null, announcement: null };
	}

	// The rows live on the rules tab. An approach made from another tab keeps that tab detached
	// (KeepAlive), where no row can be found or scrolled to - so the tab is brought back first, and
	// the search below runs against its rendered rows.
	if (panel.selectedTabId !== NODE_SETTINGS_TABS.rules)
	{
		useNodeSettingsStore().selectedTabId = NODE_SETTINGS_TABS.rules;
		await panel.$nextTick();
	}

	let row = panel.findFirstBlockedRow(targets);
	// Every row that is not on screen is worth a try, not only one the mode keeps hidden: the section
	// of a rule the overview never lists - a relation rule, the reserved container of a portless node -
	// is not in the DOM at all until the panel has shown that rule (renderedRuleSections), so its row
	// is missing rather than hidden. Opening the rule is what brings it in either way.
	if (row && !row.element)
	{
		await panel.revealBlockedRow(row.block);
		row = panel.findFirstBlockedRow(targets);
	}

	// A row that could not be brought on screen answers with a word of its own where the caller asked
	// for one: an approach that cannot take place must not pass for one that did.
	if (!row?.element && unreachableAnnouncement !== null)
	{
		if (!shouldDeferAnnouncement)
		{
			LiveAnnouncer.announce(unreachableAnnouncement);
		}

		return { reached: null, announcement: unreachableAnnouncement };
	}

	if (!row)
	{
		return { reached: null, announcement: null };
	}

	// Before the row is spoken of and scrolled to: the element the approach was made from is gone by
	// now - the switch of the tab takes the detached tab down with it - so a focus left on it would
	// land on <body>, and the place the user was led to would be marked for the eye alone. The row
	// takes the focus itself (RuleConstruction carries tabindex="-1" for it).
	row.element?.focus?.({ preventScroll: true });
	const announcement = getReachedAnnouncement(row.block);
	if (announcement && !shouldDeferAnnouncement)
	{
		LiveAnnouncer.announce(announcement);
	}
	// One place at a time carries a mark: an approach takes off whatever the previous one left -
	// the ring of a card or the accent of a row of a field - whether it marks a place of its own or not.
	clearApproachMarks(panel);
	if (shouldHighlightRow)
	{
		Dom.addClass(row.element, HIGHLIGHTED_ROW_CLASS);
	}

	// After the expansion of the rows has been rendered: a row grows as its form comes back, and
	// 'start' plus the scroll-padding-top of the layout lands it right below the sticky header.
	panel.$nextTick(() => {
		// The forms of a rule just expanded mount asynchronously, so the row may still be absent. The
		// expanded rule itself is on screen either way, and leading there beats leading nowhere.
		const target = row.element ?? panel.findRuleSectionElement(row.block?.rulePort?.id);
		target?.scrollIntoView({ behavior: resolveScrollBehavior(), block: 'start' });
	});

	// Reached is the row that came on screen. A caller that named no word for a row it could not reach -
	// the blocked save, whose inline errors flag themselves either way - walks on to here without one.
	return { reached: row.element ? row.block : null, announcement };
}

/**
 * A row that is no longer the place of an approach gives `tabindex` back, so that a click on the
 * caption of a field stops focusing a container nobody can act on. Taking the attribute off the row
 * the focus stands on would drop the focus to the body, so such a row keeps it until it is left.
 */
function releaseFieldRowFocus(row: HTMLElement): void
{
	if (document.activeElement === row)
	{
		Event.bindOnce(row, 'blur', () => Dom.attr(row, 'tabindex', null));

		return;
	}

	Dom.attr(row, 'tabindex', null);
}

/**
 * Takes off whatever mark the panel has left - the ring of a card or the accent of a row of a field.
 * One place at a time carries a mark: two of them would point at two places at once.
 *
 * A function over the panel and not a method of it, as the approach itself is: the shared body of the
 * approach is what calls it, and that body is given a panel and nothing more. The timer of the accent
 * goes with the mark it was armed for: left burning, it would fire over the mark the next approach has
 * just put up - the ring of a card is the whole visible answer such an approach gets - and take that
 * one off instead.
 */
function clearApproachMarks(panel: Object): void
{
	clearTimeout(panel.fieldMarkTimeoutId);
	Dom.removeClass(panel.$el?.querySelector?.(HIGHLIGHTED_ROW_SELECTOR), HIGHLIGHTED_ROW_CLASS);
	const markedRow = panel.$el?.querySelector?.(`.${BROKEN_LINK_HIGHLIGHT_CLASS}`);
	if (markedRow)
	{
		Dom.removeClass(markedRow, BROKEN_LINK_HIGHLIGHT_CLASS);
		releaseFieldRowFocus(markedRow);
	}
}

function resolveRequiredFieldFocusInput(
	root: HTMLElement,
	message: string,
	constructionId: string | null,
	fieldCode: string | null,
	fieldName: string | null,
): HTMLElement | null
{
	return (isUserLookupError(message)
		? findInputMentionedInError(root, message, constructionId)
		: null)
		?? findRequiredFieldInputByCode(root, fieldCode, constructionId)
		?? findEmptyRequiredFieldInput(root, message, constructionId)
		?? (() => {
			const exactCurrentInput = findRequiredFieldInput(root, fieldName, constructionId);

			return exactCurrentInput && isRequiredFieldInputEmpty(exactCurrentInput)
				? exactCurrentInput
				: null;
		})()
		?? findInputMentionedInError(root, message, constructionId)
	;
}

function createSaveAttemptContext(panel: SaveAttemptOwner): SaveAttemptContext
{
	const generation = panel.requiredFieldFocusGeneration;
	const block = panel.block;
	const selectedTabId = panel.selectedTabId;
	let navigationRefusal = null;
	const onRefusalNavigation = (error: mixed): void => {
		navigationRefusal = error;
	};
	const isRefusalTabTransition = (error: mixed): boolean => error !== null && error === navigationRefusal
		&& selectedTabId !== NODE_SETTINGS_TABS.rules && panel.selectedTabId === NODE_SETTINGS_TABS.rules
	;
	const isCurrentSaveSession = (): boolean => generation === panel.requiredFieldFocusGeneration
		&& block === panel.block
		&& panel.isShown !== false
	;
	const isCurrentSave = (error: mixed = null): boolean => isCurrentSaveSession()
		&& (selectedTabId === panel.selectedTabId || isRefusalTabTransition(error))
	;

	return { isCurrentSaveSession, isCurrentSave, onRefusalNavigation, isRefusalTabTransition };
}

// @vue/component
export const NodeSettings = {
	name: 'NodeSettings',
	components: {
		UsageSettings,
		BasicNodeSettings,
		NodeSettingsRules,
		EditorChartTabs,
		SaveSettingsButton,
		CancelSettingsButton,
		NodeSettingsLayout,
	},
	/**
	 * The approach is the panel's own: the rows it leads to are laid out in its DOM and the tab and the
	 * rules mode that hide them are its state. A surface that names a place to lead to - the broken-
	 * links warning of a section - stands deep inside the tabs and reaches the approach from there.
	 *
	 * The three below are the whole of what the forms of the constructions know about the approach
	 * (TPL-01): a form reports itself while it is on the screen, reports a loading that failed, and
	 * names a reference of its own to be led to. It reads no list of references, matches nothing and
	 * marks nothing.
	 */
	provide(): Object
	{
		return {
			leadToConstruction: this.leadToConstruction,
			registerConstructionForm: this.registerConstructionForm,
			reportConstructionFormFailed: this.reportConstructionFormFailed,
			leadToFieldInConstruction: this.leadToFieldInConstruction,
		};
	},
	setup(): NodeSettingsSetup
	{
		const { getMessage } = useLoc();
		const { makeSnapshot } = useHistory();
		const { inputState, blockDiagramRef } = useBlockDiagram();

		return {
			getMessage,
			getBackgroundImage,
			blockMediator: new BlockMediator(),
			makeSnapshot,
			inputState,
			blockDiagramRef,
		};
	},
	created(): void
	{
		// Kept off `data`: neither the claim nor the focus answer is display state.
		this.escapeClaim = null;
		this.isFieldFocused = isEditableElement(document.activeElement);
		// The forms of the constructions that are on the screen right now, by the construction each of
		// them shows (TPL-01), and the single request waiting for one of them to answer (ALG-02).
		this.constructionForms = new Map();
		this.pendingFieldRequest = null;
		this.fieldMarkTimeoutId = null;
		this.focusRecaptureCleanup = null;
		this.requiredFieldFocusTimeoutIds = [];
		this.requiredFieldFocusFrameIds = [];
		this.requiredFieldFocusGeneration = 0;
		this.handlerRequiredError = null;
	},
	mounted(): void
	{
		Event.bind(document, 'focusin', this.onFocusChanged);
		Event.bind(document, 'focusout', this.onFocusChanged);
		EventEmitter.subscribe(EVENT_NAMES.REQUIRED_FIELD_ERROR, this.onRequiredFieldError);
		this.syncEscapeClaim();
	},
	beforeUnmount(): void
	{
		Event.unbind(document, 'focusin', this.onFocusChanged);
		Event.unbind(document, 'focusout', this.onFocusChanged);
		EventEmitter.unsubscribe(EVENT_NAMES.REQUIRED_FIELD_ERROR, this.onRequiredFieldError);
		this.releaseEscapeClaim();
		// The timers and the listeners of the approach outlive the panel unless taken down with it.
		this.discardFieldRequest();
		this.cancelFocusRecapture();
		this.cancelRequiredFieldFocus();
		this.clearHandlerRequiredError?.();
		clearTimeout(this.fieldMarkTimeoutId);
	},
	watch: {
		// The node the panel is about has changed: a request raised over the previous one has nowhere
		// left to lead and goes without a word - the place it would name is off the screen already.
		block(): void
		{
			this.discardFieldRequest();
			this.cancelRequiredFieldFocus();
			this.clearHandlerRequiredError?.();
		},
		isShown(): void
		{
			if (!this.isShown)
			{
				this.cancelRequiredFieldFocus();
				this.clearHandlerRequiredError?.();
			}
			this.syncEscapeClaim();
		},
		selectedTabId(): void
		{
			this.clearHandlerRequiredError?.();
		},
		isDataViewEditorOpen(): void
		{
			this.syncEscapeClaim();
		},
	},
	computed:
	{
		...mapState(useDiagramStore, ['documentType', 'blocks', 'isWriteLocked', 'templateBlockScope']),
		...mapState(useDataViewDefinitionStore, { isDataViewEditorOpen: 'isOpen' }),
		...mapState(useNodeSettingsStore, [
			'isLoading',
			'loadError',
			'isShown',
			'block',
			'blockDefinitionId',
			'nodeSettings',
			'ports',
			'prevSavedPorts',
			'releasedPortIds',
			'isResolvingActionPrefill',
			'requiredFieldsBlocks',
			'currentRule',
		]),
		...mapWritableState(useNodeSettingsStore, ['isSaving', 'selectedTabId']),
		isTemplateBlockUsage(): boolean
		{
			return this.block?.activity?.Type === 'NodeSubWorkflowActivity';
		},
		moreMenuItems(): Array<MenuItemOptions>
		{
			return this.block && !this.templateBlockScope ? this.blockMediator.getSettingsBlockMenuOptions(this.block) : [];
		},
		tabs(): Map
		{
			return new Map(
				[
					[
						NODE_SETTINGS_TABS.basic,
						{
							id: NODE_SETTINGS_TABS.basic,
							title: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_TAB_BASIC'),
							content: BasicNodeSettings,
						},
					],
					[
						NODE_SETTINGS_TABS.rules,
						{
							id: NODE_SETTINGS_TABS.rules,
							title: this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_TAB_RULES'),
							content: NodeSettingsRules,
						},
					],
				],
			);
		},
	},
	methods:
	{
		...mapActions(useAppStore, [
			'hideRightPanel',
		]),
		...mapActions(useNodeSettingsStore, [
			'discardFormSettings',
			'toggleVisibility',
			'reset',
			'prepareRuleSaveActivityContext',
			'saveRule',
			'saveForm',
			'syncRelation',
			'syncAuxPorts',
			'beginRequiredFieldsBlockPass',
			'reportRequiredFieldsBlock',
			'resolveConstructionLocation',
			'setCurrentRule',
			'setRelationsSurface',
			'expandConstruction',
			'markPortsAsSaved',
			'dropUnboundDraftOutputPorts',
		]),
		...mapActions(useNodeDataInspectorStore, ['resetDataInspector']),
		...mapActions(useDiagramStore, [
			'updateBlockActivityField',
			'setPorts',
			'syncTemplateBlockContract',
			'saveDraftWithStatus',
		]),
		// Every way out of the panel goes through here - the cross, Escape and a finished save - so
		// they all leave the keyboard in the same place: on the canvas root.
		hideSettings(): void
		{
			// A request raised over a panel that is going away has nowhere left to lead, and the card it
			// would name is going with the panel: it goes without a word.
			this.discardFieldRequest();
			this.clearHandlerRequiredError?.();
			this.returnFocusToCanvas();
			this.hideRightPanel();
			this.toggleVisibility(false);
			this.reset();
			this.resetDataInspector();
			this.$nextTick(() => {
				requestAnimationFrame(() => {
					if (document.activeElement === document.body)
					{
						this.blockDiagramRef?.focus({ preventScroll: true });
					}
				});
			});
		},
		returnFocusToCanvas(): void
		{
			releaseFocusFromSettings([this.blockDiagramRef]);
		},
		async onClose(): Promise<void>
		{
			const isDiagramChanged = this.discardFormSettings();
			if (isDiagramChanged)
			{
				void this.saveDraftWithStatus();
			}

			this.hideSettings();
		},
		// Escape repeats the cross of this branch whole: closing here starts by discarding the
		// form, which `hideSettings()` alone does not do. The cross is blocked by CSS while a save
		// is in flight, and discarding the form under a pending save leaves its response without
		// the settings it writes back, so Escape stands down for the same stretch.
		onEscapeClose(): void
		{
			if (isKeyboardBusyByOverlay() || isExpressionBuilderOpenOrClosing() || this.isSaving)
			{
				return;
			}

			this.onClose();
		},
		// Escape typed in a field belongs to the field, and closing here discards the whole form -
		// a press meant to undo the typing must not take the edits with it. The data view editor
		// window is a modal of its own and is unknown to `isKeyboardBusyByOverlay()`, so the claim
		// is given up for as long as it stands open.
		syncEscapeClaim(): void
		{
			if (this.isShown && !this.isFieldFocused && !this.isDataViewEditorOpen)
			{
				this.claimEscape();

				return;
			}

			this.releaseEscapeClaim();
		},
		// `focusout` names where the focus goes next, `focusin` where it landed; see `catalog.js`.
		onFocusChanged(event: FocusEvent): void
		{
			this.isFieldFocused = isEditableElement(
				event.type === 'focusout' ? event.relatedTarget : event.target,
			);
			this.syncEscapeClaim();
		},
		async onRequiredFieldError(event): Promise<void>
		{
			const data = event?.getData?.() ?? event?.data ?? {};
			const message = data.message;
			if (data.blockId && data.blockId !== this.block?.id)
			{
				return;
			}
			const constructionId = message
				? resolveRequiredFieldConstructionId(
					this.$el,
					message,
					data.constructionId ?? this.requiredFieldsBlocks[0]?.constructionId ?? null,
					data.fieldCode ?? null,
				)
				: data.constructionId ?? this.requiredFieldsBlocks[0]?.constructionId ?? null
			;
			if (!constructionId || !message)
			{
				if (message && this.isShown && this.$el instanceof HTMLElement)
				{
					this.focusRequiredField(message, null, data.fieldCode ?? null);
				}

				return;
			}

			const location = this.resolveConstructionLocation(constructionId);
			if (!location)
			{
				this.focusRequiredField(message, constructionId, data.fieldCode ?? null);

				return;
			}

			await this.revealBlockedRow({ constructionId, rulePort: location.rulePort });
			this.focusRequiredField(message, constructionId, data.fieldCode ?? null);
		},
		claimEscape(): void
		{
			if (this.escapeClaim === null)
			{
				this.escapeClaim = this.inputState.onExclusive(KEY_TOKEN.ESCAPE, this.onEscapeClose);
			}
		},
		releaseEscapeClaim(): void
		{
			this.escapeClaim?.();
			this.escapeClaim = null;
		},
		/**
		 * Leads the user to the block their press ran into, at the first blocked row of the tab. Each
		 * blocked row has already expanded itself, so the inline errors are there once the row is
		 * reached. A press blocked by another form (base settings, filter) reports no row and is left
		 * as it was: that form flags itself where the user already is.
		 *
		 * An approach of its own, so it takes the place of a request still waiting for a form, the way
		 * a new press does: that form has the whole of BROKEN_LINK_FORM_WAIT_TIMEOUT to register itself
		 * in, and its outcome would move the person off the row this approach has just led them to.
		 */
		async leadToRequiredFieldsBlock(): Promise<void>
		{
			this.discardFieldRequest();
			await leadToConstructionRow(this, {
				targets: this.requiredFieldsBlocks,
				getReachedAnnouncement: (target: ConstructionTarget) => {
					// Only the pre-save check of the panel speaks here: its phrase says the required fields of
					// the action are empty, which is true of that check by definition. A record built from a
					// refusal of the server reaches the same approach for reasons of another nature as well - a
					// value the field type rejects, a document type the user has no access to - and the phrase
					// would then name the wrong cause. That cause is already voiced by the message of the
					// refusal itself, which names the field.
					if (target.isServerReported === true)
					{
						return null;
					}

					// A conflict of the relation is answered by clearing the field, not by filling it in: telling
					// the user to fill the required fields would name the opposite of what the row asks for.
					return this.getMessage(
						target.hasAutofillConflict === true
							? 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RELATION_CONFLICT_BLOCKED_ANNOUNCE'
							: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_REQUIRED_FIELDS_BLOCKED_ANNOUNCE',
						{ '#ACTION#': target.actionTitle },
					);
				},
			});
		},
		/**
		 * Leads the user to a construction named from outside the panel - a press on a reference of the
		 * broken-links warning. The very approach a blocked save makes, told apart by what it announces
		 * and by the mark it leaves on the row it reaches.
		 *
		 * The card of the construction is only half of it (ALG-02). Where that construction has a form
		 * described by fields, the panel goes on to ask that form which of its fields the reference is
		 * written in, and the approach ends at a row of a field instead. The form may still be loading,
		 * so the answer is waited for - and until it arrives the word of the approach is held back, or
		 * the user would be told about the card and then moved somewhere else.
		 *
		 * A construction of another kind - a condition, a filter, an output - has no such form and
		 * nothing to be asked: the approach ends where it always did, at once. So does an approach that
		 * did not reach the card at all - there is no form on the screen to ask, and waiting for one
		 * would answer a press with silence.
		 */
		async leadToConstruction(options: LeadToConstructionOptions): Promise<void>
		{
			const { link = '', hasFieldForm = false } = options;
			const { reached, announcement } = await leadToConstructionRow(this, {
				...options,
				shouldDeferAnnouncement: true,
			});
			// The construction of the row the approach ended at, which is not bound to be the first of the
			// set: the search walks the targets until it finds one with a row on the screen.
			const constructionId = reached?.constructionId ?? null;
			if (!hasFieldForm || !Type.isStringFilled(constructionId) || !Type.isStringFilled(link))
			{
				if (announcement)
				{
					LiveAnnouncer.announce(announcement);
				}

				return;
			}

			this.requestFieldInConstruction(constructionId, link, announcement);
		},
		/**
		 * Registers the form of a construction for as long as it stands on the screen (TPL-01), and
		 * answers with the way to take it off - the form calls that on its own cleanup and unmount.
		 *
		 * Both answers are functions and not values: they are asked at the moment of a request, because
		 * the values change while the person edits the form and the markup of the controls is written
		 * asynchronously. A form rendered anew replaces the previous registration, and the cleanup of
		 * that previous one no longer takes the living form down with it.
		 */
		registerConstructionForm(
			constructionId: string,
			readFields: () => Array<BrokenLinkFormField>,
			getFormElement: () => HTMLElement | null,
		): () => void
		{
			const form: ConstructionForm = { readFields, getFormElement };
			this.constructionForms.set(constructionId, form);
			if (this.pendingFieldRequest?.constructionId === constructionId)
			{
				// A form reports itself in the middle of its own mounting, so the whole approach runs in
				// that stack: an error of the panel let out here would reach the loading of the form and
				// leave it in Status.Error. The press is lost, the form is not.
				try
				{
					this.resolveFieldRequest();
				}
				catch
				{
					this.discardFieldRequest();
				}
			}

			return () => {
				if (this.constructionForms.get(constructionId) !== form)
				{
					return;
				}

				this.constructionForms.delete(constructionId);
				if (this.pendingFieldRequest?.constructionId === constructionId)
				{
					this.finishFieldRequest(FIELD_REQUEST_OUTCOME.card);
				}
			};
		},
		/** The form of the construction could not be loaded: there will be no fields to ask about. */
		reportConstructionFormFailed(constructionId: string): void
		{
			if (this.pendingFieldRequest?.constructionId === constructionId)
			{
				this.finishFieldRequest(FIELD_REQUEST_OUTCOME.card);
			}
		},
		/**
		 * The second way into the approach (TPL-01): a press made inside the form of a construction that
		 * is already open. The half that leads to the card is not needed - the person is already there -
		 * and what is left is the very same request for a field.
		 *
		 * A request that ends at a field of its own that cannot be shown says so (the unreachable
		 * outcome). One that ends with no field at all - the reference has been edited out of the form
		 * meanwhile, the form is gone - has no card to fall back on and nothing truthful to say about a
		 * field that is not there, so it is answered for the eye alone.
		 *
		 * The ring of the card is put on all the same, as the first half of the panel path puts it: a
		 * press has to be answered for the eye too, and where the request ends without a field the ring
		 * is the whole of that answer. A request that does end at a field takes it off (markFieldRow).
		 */
		leadToFieldInConstruction(constructionId: string, link: string): void
		{
			clearApproachMarks(this);
			const card = this.findFirstBlockedRow([{ constructionId, rulePort: null }]);
			Dom.addClass(card?.element, HIGHLIGHTED_ROW_CLASS);

			this.requestFieldInConstruction(
				constructionId,
				link,
				null,
				document.activeElement?.closest?.(BROKEN_LINKS_NOTICE_SELECTOR) ?? null,
			);
		},
		/**
		 * Raises the single request of the approach, taking the place of whatever was waiting before:
		 * two requests at once would mark two places and speak twice. The one taken over says nothing -
		 * the press that took it over speaks for itself.
		 */
		requestFieldInConstruction(
			constructionId: string,
			link: string,
			cardAnnouncement: string | null,
			originNotice: HTMLElement | null = null,
		): void
		{
			this.discardFieldRequest();
			this.pendingFieldRequest = {
				constructionId,
				link,
				cardAnnouncement,
				originNotice,
				timeoutId: setTimeout(
					() => this.finishFieldRequest(FIELD_REQUEST_OUTCOME.card),
					BROKEN_LINK_FORM_WAIT_TIMEOUT,
				),
			};

			if (this.constructionForms.has(constructionId))
			{
				this.resolveFieldRequest();
			}
		},
		/**
		 * Asks the form of the construction the request is waiting for which of its fields the reference
		 * is written in, and ends the request at the first of them the user can be brought to. A field
		 * whose row the form does not lay out at all is no place to lead to and is passed over; one that
		 * is laid out but cannot be shown is what makes the approach say so instead of leading nowhere.
		 */
		resolveFieldRequest(): void
		{
			const { constructionId, link } = this.pendingFieldRequest;
			const form = this.constructionForms.get(constructionId);
			const formElement = form.getFormElement();
			const fields = form.readFields() ?? [];
			const ownerNames = new Set(resolveBrokenLinkFieldNames(link, fields));
			let unreachableTitle = null;
			// The fields keep the order of the form, and so do the owners among them: the first owner
			// the user can be brought to is where the approach ends.
			for (const field: BrokenLinkFormField of fields.filter((item) => ownerNames.has(item.name)))
			{
				// The row a field was read off the markup on comes with the field itself. Looking it up
				// again by `row_<name>` would lose a row the markup of the activity gave an id of its
				// own, which the addressing of the rows leaves alone.
				const row = field.row
					?? this.findFieldRow(formElement, field.name)
					?? this.findFieldRow(formElement, this.getPairedRowFieldName(field.name, fields));
				if (!row)
				{
					continue;
				}

				// A row folded away holds its height at zero and takes no box of its own: a scroll to it
				// would land nowhere.
				if (row.getClientRects().length > 0)
				{
					this.finishFieldRequest(
						FIELD_REQUEST_OUTCOME.field,
						row,
						Type.isStringFilled(field.title) ? field.title : link,
					);

					return;
				}

				// The first owner that could not be brought on screen names the word of the approach,
				// just as the one reached does: a reference is no name the person reads next to a field.
				unreachableTitle ??= Type.isStringFilled(field.title) ? field.title : link;
			}

			this.finishFieldRequest(
				unreachableTitle === null ? FIELD_REQUEST_OUTCOME.card : FIELD_REQUEST_OUTCOME.unreachable,
				null,
				unreachableTitle ?? '',
			);
		},
		/**
		 * The row of a field inside the form of a construction (DTO-01). Looked up within that form
		 * alone: the same id stands in the document as many times as the node has live constructions.
		 */
		findFieldRow(form: HTMLElement | null, name: string): HTMLElement | null
		{
			if (!form || !Type.isStringFilled(name))
			{
				return null;
			}

			return form.querySelector(`#${CSS.escape(FIELD_ROW_ID_PREFIX + name)}`);
		},
		/**
		 * The name the row of a paired expression control is addressed by: the one of the main control
		 * of the pair. Answers with nothing unless this very form holds both controls, so a control that
		 * is simply named `..._text` keeps being addressed by its own name and its own row.
		 */
		getPairedRowFieldName(name: string, fields: Array<BrokenLinkFormField>): string
		{
			if (!Type.isStringFilled(name) || !name.endsWith(PAIRED_EXPRESSION_CONTROL_SUFFIX))
			{
				return '';
			}

			const mainName = name.slice(0, -PAIRED_EXPRESSION_CONTROL_SUFFIX.length);

			return fields.some((field: BrokenLinkFormField) => field.name === mainName) ? mainName : '';
		},
		/**
		 * Ends the request with one of the three outcomes (ALG-02) and says the one word the approach is
		 * worth. Called where nothing is waiting - a second outcome for the same press, the closing of a
		 * panel that asked nothing - it does nothing at all.
		 *
		 * `title` is the caption of the field the two outcomes that know one speak of: the one reached
		 * and the one that could not be brought on screen. Both name the field the person reads, not the
		 * reference written in it.
		 */
		finishFieldRequest(outcome: string, row: HTMLElement | null = null, title: string = ''): void
		{
			const request: PendingFieldRequest | null = this.pendingFieldRequest;
			if (!request)
			{
				return;
			}

			this.discardFieldRequest();

			if (outcome === FIELD_REQUEST_OUTCOME.field)
			{
				this.markFieldRow(
					row,
					request.originNotice,
					this.constructionForms.get(request.constructionId)?.getFormElement() ?? null,
				);
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_GO_TO_FIELD_ANNOUNCE', { '#FIELD#': title }),
				);

				return;
			}

			if (outcome === FIELD_REQUEST_OUTCOME.unreachable)
			{
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_FIELD_HIDDEN_ANNOUNCE', {
						'#FIELD#': Type.isStringFilled(title) ? title : request.link,
					}),
				);

				return;
			}

			// The ring of the card stays where the approach left it: that is where the user was led. The
			// press made inside the form of the construction earned no word here - it was already there,
			// and there is no field to speak of.
			if (request.cardAnnouncement)
			{
				LiveAnnouncer.announce(request.cardAnnouncement);
			}
		},
		/** Lets the request go without a word: the press that took it over is the one that speaks. */
		discardFieldRequest(): void
		{
			if (this.pendingFieldRequest?.timeoutId)
			{
				clearTimeout(this.pendingFieldRequest.timeoutId);
			}

			this.pendingFieldRequest = null;
			this.cancelFocusRecapture();
		},
		/**
		 * Marks the row of the field the approach ended at. The focus follows only while it still stands
		 * where the press left it - on the row of the construction the first half of the approach led to,
		 * or inside the warning the press was made in: a person who has meanwhile gone elsewhere must not
		 * be pulled back, but the one who pressed and waited is led where the announcement says.
		 */
		markFieldRow(row: HTMLElement, originNotice: HTMLElement | null = null, form: HTMLElement | null = null): void
		{
			clearApproachMarks(this);

			const focused = document.activeElement;
			if (focused?.matches?.(RULE_CONSTRUCTION_ROW_SELECTOR) || originNotice?.contains?.(focused) === true)
			{
				Dom.attr(row, 'tabindex', '-1');
				row.focus({ preventScroll: true });
				this.armFocusRecapture(row, form);
			}

			this.scrollFieldRowIntoView(row);
			Dom.addClass(row, BROKEN_LINK_HIGHLIGHT_CLASS);
			this.fieldMarkTimeoutId = setTimeout(() => clearApproachMarks(this), BROKEN_LINK_HIGHLIGHT_DURATION);
		},
		/**
		 * Lets the row of the field take its focus back, once, from the form that is still mounting under
		 * it. A form registers itself in the middle of its own mounting (setRenderedForm), so on the cold
		 * path - the first press, the form loading - the tail of that mounting focuses a control of its
		 * own right after the approach has focused the row: the legacy dialog focuses its title control
		 * 100 ms after its markup runs (bizprocdesigner/admin/bizproc_activity_settings.php). The
		 * announcement says the person was led to the field, and the focus has to be where it says.
		 *
		 * Three things keep this from becoming a fight over the focus: it happens at most once, only
		 * within the short window after the approach placed the focus, and only for a focus that landed
		 * inside that very form. A move the person made themselves is theirs and is never taken back:
		 * the mounting of a form presses and types nothing, so a trusted press or keystroke tells the
		 * two apart. Any first move out of the row ends the interception, whichever way it is resolved.
		 */
		armFocusRecapture(row: HTMLElement, form: HTMLElement | null): void
		{
			this.cancelFocusRecapture();
			if (!form)
			{
				return;
			}

			let isMovedByUser = false;
			const noteUserMove = (event: Event) => {
				isMovedByUser = isMovedByUser || event.isTrusted;
			};

			const onFocusMoved = (event: FocusEvent) => {
				if (row.contains(event.target))
				{
					return;
				}

				const isTakenByMountingForm = !isMovedByUser && form.contains(event.target);
				this.cancelFocusRecapture();
				if (isTakenByMountingForm)
				{
					row.focus({ preventScroll: true });
				}
			};

			// Capture: a dialog that stops a focus or a key event on its way up must not hide it here.
			const options = { capture: true };
			Event.bind(document, 'focusin', onFocusMoved, options);
			Event.bind(document, 'pointerdown', noteUserMove, options);
			Event.bind(document, 'keydown', noteUserMove, options);
			const windowTimeoutId = setTimeout(
				() => this.cancelFocusRecapture(),
				BROKEN_LINK_FOCUS_RECAPTURE_WINDOW,
			);

			this.focusRecaptureCleanup = () => {
				clearTimeout(windowTimeoutId);
				Event.unbind(document, 'focusin', onFocusMoved, options);
				Event.unbind(document, 'pointerdown', noteUserMove, options);
				Event.unbind(document, 'keydown', noteUserMove, options);
			};
		},
		/** Takes the interception down: once it has resolved, once its window is out, and with the panel. */
		cancelFocusRecapture(): void
		{
			const cleanup = this.focusRecaptureCleanup;
			this.focusRecaptureCleanup = null;
			cleanup?.();
		},
		/**
		 * Brings the row of the field on screen by scrolling the area it lives in, the way the panel of
		 * simple nodes does (scrollToSettingsRow): `scrollIntoView` moves every scrollable ancestor, and
		 * at a large zoom on a narrow screen that carries the surroundings of the panel along with it.
		 */
		scrollFieldRowIntoView(row: HTMLElement): void
		{
			const container = this.findRowScrollContainer(row);
			if (!container)
			{
				row.scrollIntoView({ behavior: resolveScrollBehavior(), block: 'start' });

				return;
			}

			// The sticky header of the rules is what the `scroll-padding-top` of this area stands for,
			// so the shared scroll keeps the row from under it with nothing named here.
			scrollRowIntoScrollArea(row, container);
		},
		/** The scrolled area the row lives in, looked for no further up than the panel itself. */
		findRowScrollContainer(row: HTMLElement): HTMLElement | null
		{
			for (let element = row.parentElement; element; element = element.parentElement)
			{
				const { overflowY } = getComputedStyle(element);
				if ((overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight)
				{
					return element;
				}

				if (element === this.$el)
				{
					return null;
				}
			}

			return null;
		},
		focusRequiredField(
			message: string,
			constructionId: string | null = null,
			fieldCode: string | null = null,
			requiredError: HandlerRequiredError | null = null,
		): void
		{
			const handlerError = requiredError;
			if (!(this.$el instanceof HTMLElement) || !this.isShown || !isFieldNavigationError(message, fieldCode))
			{
				return;
			}

			const fieldName = resolveRequiredFieldName(this.$el, message);
			const settings = useNodeSettingsStore();
			const session = settings.capturePanelSession();
			const requestId = settings.saveRequestId;

			// MessageBox closes after its callback and the settings form may be replaced while the
			// construction is revealed. Resolve the control again after each repaint instead of keeping
			// a detached reference from before the panel update.
			this.cancelRequiredFieldFocus();
			const generation = this.requiredFieldFocusGeneration;
			let attempts = 0;
			let retryTimeoutId = null;
			const maxAttempts = handlerError ? BROKEN_LINK_FORM_WAIT_TIMEOUT / 100 : 10;
			const focusInput = (currentInput: HTMLElement): void => {
				if (handlerError && !this.applyHandlerRequiredError(handlerError, currentInput))
				{
					return;
				}

				if (handlerError)
				{
					this.cancelRequiredFieldFocus();
				}

				if (!handlerError)
				{
					this.$el.querySelectorAll('.node-settings-required-field-focus')
						.forEach((element) => Dom.removeClass(element, 'node-settings-required-field-focus'));
				}
				const focusTarget = currentInput.closest('.node-settings-edit-box')
					?? currentInput.closest('.field-row')
					?? currentInput;
				if (handlerError && !Dom.hasClass(focusTarget, 'node-settings-required-field-focus'))
				{
					handlerError.ownedFocusTarget = focusTarget;
				}
				Dom.addClass(focusTarget, 'node-settings-required-field-focus');
				currentInput.focus({ preventScroll: true });
				scrollRequiredFieldIntoView(currentInput, this.$el);
			};

			const focusAfterRepaint = (): void => {
				if (!(this.$el instanceof HTMLElement) || !this.isShown
					|| generation !== this.requiredFieldFocusGeneration
					|| !settings.isPanelCurrent(session) || settings.saveRequestId !== requestId
					|| (handlerError && !this.isCurrentHandlerRequiredError(handlerError)))
				{
					return;
				}

				if (handlerError)
				{
					clearTimeout(retryTimeoutId);
				}

				const currentInput = handlerError
					? findRequiredFieldInputByCode(this.$el, fieldCode, constructionId)
					: resolveRequiredFieldFocusInput(this.$el, message, constructionId, fieldCode, fieldName)
				;
				if (!currentInput?.isConnected || currentInput.getClientRects().length === 0
					|| currentInput.matches(':disabled'))
				{
					if (attempts++ < maxAttempts)
					{
						retryTimeoutId = setTimeout(focusAfterRepaint, 100);
						this.requiredFieldFocusTimeoutIds.push(retryTimeoutId);
					}
					else if (handlerError)
					{
						this.clearHandlerRequiredError();
					}

					return;
				}

				focusInput(currentInput);
			};

			const firstFrameId = requestAnimationFrame(() => {
				if (generation !== this.requiredFieldFocusGeneration)
				{
					return;
				}
				const secondFrameId = requestAnimationFrame(focusAfterRepaint);
				this.requiredFieldFocusFrameIds.push(secondFrameId);
			});
			this.requiredFieldFocusFrameIds.push(firstFrameId);
			retryTimeoutId = setTimeout(focusAfterRepaint, 100);
			this.requiredFieldFocusTimeoutIds.push(retryTimeoutId);
		},
		cancelRequiredFieldFocus(): void
		{
			this.requiredFieldFocusGeneration = (this.requiredFieldFocusGeneration ?? 0) + 1;
			this.requiredFieldFocusTimeoutIds?.forEach((timeoutId) => clearTimeout(timeoutId));
			this.requiredFieldFocusTimeoutIds = [];
			this.requiredFieldFocusFrameIds?.forEach((frameId) => cancelAnimationFrame(frameId));
			this.requiredFieldFocusFrameIds = [];
		},
		isCurrentHandlerRequiredError(requiredError: HandlerRequiredError): boolean
		{
			const error = requiredError;
			if (this.handlerRequiredError !== error || !this.isShown || this.block !== error.block
				|| this.selectedTabId !== error.selectedTabId || !(this.$el instanceof HTMLElement))
			{
				return false;
			}

			const construction = this.$el.querySelector(
				`${RULE_CONSTRUCTION_ROW_SELECTOR}[data-id="${CSS.escape(error.constructionId)}"]`,
			);
			const form = construction?.querySelector('form') ?? construction?.closest('form') ?? null;
			if ((error.construction && construction !== error.construction) || (error.form && form !== error.form))
			{
				return false;
			}

			// A cold property dialog mounts its first form after the construction itself.
			error.construction ??= construction;
			error.form ??= form;

			return !error.control || (
				error.control.isConnected
				&& error.control.getClientRects().length > 0
				&& !error.control.closest('[aria-hidden="true"]')
				&& findRequiredFieldInputByCode(this.$el, error.fieldCode, error.constructionId) === error.control
			)
			;
		},
		resolveHandlerRequiredAddress(
			constructionId: string | null,
			fieldCode: string | null,
		): HandlerRequiredAddress | null
		{
			if (!(this.$el instanceof HTMLElement) || !this.isShown
				|| this.block?.activity?.Type !== 'WebHookActivity')
			{
				return null;
			}

			const code = HANDLER_FIELD_CODES.includes(fieldCode) ? fieldCode : null;
			if (fieldCode && !code)
			{
				return null;
			}

			if (constructionId)
			{
				const construction = this.$el.querySelector(
					`${RULE_CONSTRUCTION_ROW_SELECTOR}[data-id="${CSS.escape(constructionId)}"]`,
				);
				if (!construction && !this.resolveConstructionLocation(constructionId))
				{
					return null;
				}

				return { constructionId, fieldCode: code ?? HANDLER_FIELD_CODES[0] };
			}

			const constructions = [...this.$el.querySelectorAll(RULE_CONSTRUCTION_ROW_SELECTOR)];
			const matches = constructions.filter((construction) => {
				if (!(construction instanceof HTMLElement))
				{
					return false;
				}

				return HANDLER_FIELD_CODES.some((name) => {
					const input = findRequiredFieldInputByCode(this.$el, name, construction.dataset.id);

					return input && isRequiredFieldInputEmpty(input);
				});
			});
			if (matches.length !== 1)
			{
				return null;
			}

			const resolvedCode = code
				&& findRequiredFieldInputByCode(this.$el, code, matches[0].dataset.id)
				? code
				: HANDLER_FIELD_CODES.find((name) => findRequiredFieldInputByCode(
					this.$el,
					name,
					matches[0].dataset.id,
				))
			;

			return { constructionId: matches[0].dataset.id, fieldCode: resolvedCode };
		},
		clearHandlerRequiredError(): void
		{
			const error = this.handlerRequiredError;
			if (!error)
			{
				return;
			}

			this.handlerRequiredError = null;
			error.unsubscribe?.();
			error.observer?.disconnect();
			this.cancelRequiredFieldFocus();
			if (error.ownedFocusTarget)
			{
				Dom.removeClass(error.ownedFocusTarget, 'node-settings-required-field-focus');
			}

			if (error.control)
			{
				Event.unbind(error.control, 'input', error.onEdit);
				Event.unbind(error.control, 'change', error.onEdit);
				const tokens = (error.control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
					.filter((token) => token !== error.descriptionId);
				if (tokens.length > 0)
				{
					error.control.setAttribute('aria-describedby', tokens.join(' '));
				}
				else
				{
					error.control.removeAttribute('aria-describedby');
				}

				if (error.control.getAttribute('aria-invalid') === 'true')
				{
					if (error.priorInvalid === null)
					{
						error.control.removeAttribute('aria-invalid');
					}
					else
					{
						error.control.setAttribute('aria-invalid', error.priorInvalid);
					}
				}
			}
			error.element?.remove();
		},
		applyHandlerRequiredError(requiredError: HandlerRequiredError, control: HTMLElement): boolean
		{
			const error = requiredError;
			if (!this.isCurrentHandlerRequiredError(error))
			{
				return false;
			}

			if (error.control && error.control !== control)
			{
				this.clearHandlerRequiredError();

				return false;
			}

			if (!isRequiredFieldInputEmpty(control))
			{
				this.clearHandlerRequiredError();

				return false;
			}

			if (!error.control)
			{
				error.control = control;
				error.priorInvalid = control.getAttribute('aria-invalid');
				error.onEdit = () => this.clearHandlerRequiredError();
				Event.bind(control, 'input', error.onEdit);
				Event.bind(control, 'change', error.onEdit);
			}

			if (!error.element)
			{
				error.element = document.createElement('div');
				error.element.id = error.descriptionId;
				error.element.className = 'node-settings-required-field-error';
				error.element.textContent = error.message;
				(control.closest('.node-settings-edit-box, .field-row, td') ?? control.parentElement)
					?.append(error.element);
			}
			const tokens = (control.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
			if (!tokens.includes(error.descriptionId))
			{
				control.setAttribute('aria-describedby', [...tokens, error.descriptionId].join(' '));
			}
			control.setAttribute('aria-invalid', 'true');

			return true;
		},
		showHandlerRequiredError(message: string, address: HandlerRequiredAddress, box: MessageBox): void
		{
			this.clearHandlerRequiredError();
			this.handlerRequiredDescriptionId ??= `node-settings-required-error-${++handlerRequiredErrorId}`;
			const construction = this.$el.querySelector(
				`${RULE_CONSTRUCTION_ROW_SELECTOR}[data-id="${CSS.escape(address.constructionId)}"]`,
			);
			const error: HandlerRequiredError = {
				...address,
				message,
				block: this.block,
				selectedTabId: this.selectedTabId,
				construction,
				form: construction?.querySelector('form') ?? construction?.closest('form') ?? null,
				descriptionId: this.handlerRequiredDescriptionId,
				control: null,
				element: null,
				unsubscribe: null,
			};
			this.handlerRequiredError = error;
			const popup = box.getPopupWindow();
			error.observer = new MutationObserver(() => {
				if (this.handlerRequiredError === error && !this.isCurrentHandlerRequiredError(error))
				{
					this.clearHandlerRequiredError();
				}
			});
			error.observer.observe(this.$el, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'],
			});
			const afterClose = (): void => {
				popup.unsubscribe('onAfterClose', afterClose);
				error.unsubscribe = null;
				void Promise.resolve().then(async () => {
					if (!this.isCurrentHandlerRequiredError(error))
					{
						return;
					}
					const location = this.resolveConstructionLocation(error.constructionId);
					if (location)
					{
						await this.revealBlockedRow({ constructionId: error.constructionId, rulePort: location.rulePort });
					}

					if (!this.isCurrentHandlerRequiredError(error))
					{
						return;
					}
					await this.$nextTick();
					if (this.isCurrentHandlerRequiredError(error))
					{
						this.focusRequiredField(error.message, error.constructionId, error.fieldCode, error);
					}
				});
			};
			error.unsubscribe = () => popup.unsubscribe('onAfterClose', afterClose);
			popup.subscribe('onAfterClose', afterClose);
		},
		/**
		 * Brings onto the screen the mode that shows the rule of a row. The overview is the one mode
		 * that shows every ordinary rule of the node at once, and it is where a row of such a rule is
		 * reachable. A rule the overview never lists - a relation rule, the reserved container of a
		 * node without input ports - is shown by opening that very rule instead: in the overview its
		 * section stays rendered and hidden, so the row would otherwise be announced and never reached.
		 * A record naming no rule (a row of an action of the basic tab) is left to the overview.
		 */
		async revealBlockedRow(block: ConstructionTarget): Promise<void>
		{
			// The row of an ordinary rule is hidden by its own collapsing now, not only by the mode:
			// a collapsed rule keeps no row in the DOM until it has been expanded once.
			this.expandConstruction(block.constructionId);

			const rulePort = block.rulePort ?? null;
			// The surface first: a blocked row of an input is not reachable while the relations are on
			// screen, and the other way round. Then the rule itself - a relation and the reserved
			// container are shown alone, an input inside the list of inputs. Both are set without asking
			// whether that rule is the current one already: the surface of a relation rule is named nowhere
			// else, and setting them again is what keeps the panel where it is.
			this.setRelationsSurface(rulePort?.type === PORT_TYPES.inputRelation);
			const targetRule = rulePort && rulePort.type !== PORT_TYPES.input
				? resolveRulePort(rulePort, this.ports)
				: null
			;
			this.setCurrentRule(targetRule);

			await this.$nextTick();
		},
		/** Section of a rule as the tab renders it, for the fallback of leadToConstructionRow. */
		findRuleSectionElement(rulePortId: ?string): HTMLElement | null
		{
			if (!rulePortId)
			{
				return null;
			}

			return this.$el?.querySelector?.(`[data-rule-port-id="${rulePortId}"]`) ?? null;
		},
		/**
		 * The first of the given rows as the tab lays them out, with the element to bring into view.
		 * The rows the save press blocked are what this answers for by default, and any other set of
		 * places to lead to is asked for by naming it.
		 *
		 * The rows are read off the DOM and not off the order they were named in: a row that was mounted
		 * later (a section reached after the others, a card just added) is named later while sitting
		 * above them. A row rendered but hidden - its section belongs to another rules mode - cannot be
		 * led to as it is, so it is named with `isRowHidden` and no element; a row the panel cannot find
		 * at all is named the same way, only without the flag. Either way there is no element to bring
		 * into view, and the approach opens the rule of the row before looking again
		 * (leadToConstructionRow).
		 */
		findFirstBlockedRow(targets: Array<ConstructionTarget> = this.requiredFieldsBlocks): ConstructionRow | null
		{
			if (targets.length === 0)
			{
				return null;
			}

			const targetByConstructionId = new Map(targets.map((target) => [target.constructionId, target]));
			const rows = this.$el?.querySelectorAll?.(RULE_CONSTRUCTION_ROW_SELECTOR) ?? [];
			let hidden = null;
			for (const element of rows)
			{
				const block = targetByConstructionId.get(element.dataset.id);
				if (!block)
				{
					continue;
				}

				if (element.offsetParent !== null)
				{
					return { block, element };
				}
				hidden ??= { block, element: null, isRowHidden: true };
			}

			return hidden ?? { block: targets[0], element: null };
		},
		/**
		 * The addresses the errors of the given refusals name: the construction, where the store found
		 * it and the refusal it arrived with. A refusal carrying several errors carries one address for
		 * all of them, so every error of it answers with the same construction.
		 * An error without customData, an error whose customData names no construction and an address
		 * the store does not know are all legal: such a refusal belongs to no construction at all.
		 */
		resolveAddressedFailures(reasons: Array<Object>): Array<AddressedFailure>
		{
			const failures = [];
			reasons.forEach((reason: Object) => {
				(reason?.errors ?? []).forEach((error: Object) => {
					const constructionId = error?.customData?.constructionId;
					const location = constructionId ? this.resolveConstructionLocation(constructionId) : null;
					if (location)
					{
						failures.push({ constructionId, location, reason });
					}
				});
			});

			return failures;
		},
		/**
		 * Raises one of the refusals of a save and, when it names a construction, leads the user to that
		 * very row first (ALG-01). The target is the construction standing first in the traversal order
		 * of the panel, so the row reached does not depend on the order the requests answered in.
		 * Nothing named a construction - the first refusal is raised as before: the catch of onSave
		 * voices its message and nothing is opened.
		 */
		raiseSaveRefusal(
			reasons: Array<Object>,
			isCurrentSave: (() => boolean) | null = null,
			onRefusalNavigation: ((error: mixed) => void) | null = null,
		): void
		{
			if (isCurrentSave && !isCurrentSave())
			{
				throw reasons[0];
			}

			const target = this.resolveAddressedFailures(reasons).reduce(
				(first: AddressedFailure | null, failure: AddressedFailure) => {
					return first === null || failure.location.order < first.location.order ? failure : first;
				},
				null,
			);
			if (!target)
			{
				throw reasons[0];
			}

			this.reportRequiredFieldsBlock({
				constructionId: target.constructionId,
				// The rule of the row: without it the panel could not open the section a blocked row of a
				// relation rule or of the reserved container sits in.
				rulePort: target.location.rulePort,
				// No actionTitle: it is read by the announcement alone, and a record of the server is not
				// announced (see leadToRequiredFieldsBlock).
				isServerReported: true,
			});
			const error = target.reason;
			error.requiredFieldConstructionId = target.constructionId;
			onRefusalNavigation?.(error);

			// Not awaited, exactly as the pre-save branch of onSave does it: the approach runs at its own
			// pace while the refusal travels on to the catch that voices it.
			this.leadToRequiredFieldsBlock();

			throw error;
		},
		/**
		 * Sends every rule of the node, in parallel as before, and waits for all of them to settle: the
		 * refusal raised is chosen by the order of the rows on screen and not by the order of the
		 * answers, so one press always leads to the same row.
		 * Waiting for all of them is what that costs: the button stays busy until the last request
		 * settles, and for refusals carrying no address the message shown is the one of the first rule
		 * instead of the one of whichever rule answered first.
		 */
		prepareComplexSaveContext()
		{
			return useNodeSettingsStore().prepareComplexSaveContext(this.documentType);
		},
		async saveRules(
			context = null,
			isCurrentSave: (() => boolean) | null = null,
			onRefusalNavigation: ((error: mixed) => void) | null = null,
		): Promise<void>
		{
			const rulesIds = context ? Object.keys(context.input.settings.rules) : [...this.nodeSettings.rules.keys()];
			const activityContext = context ? context.input.activityContext : this.prepareRuleSaveActivityContext();
			const settled = await Promise.allSettled(
				rulesIds.map((ruleId) => this.saveRule(
					ruleId,
					context ? context.input.documentType : this.documentType,
					activityContext,
					context,
				)),
			);
			const reasons = settled
				.filter((outcome) => outcome.status === 'rejected')
				.map((outcome) => outcome.reason)
			;
			if (reasons.length > 0)
			{
				if (!context || useNodeSettingsStore().isSaveOwner(context.request))
				{
					this.raiseSaveRefusal(reasons, isCurrentSave, onRefusalNavigation);
				}

				throw reasons[0];
			}
		},
		syncRelations(): void
		{
			const relationsIds = [...this.nodeSettings.relations.keys()];
			relationsIds.forEach((relationId) => this.syncRelation(relationId));
		},
		async saveSettings(context = this.prepareComplexSaveContext()): Promise<void>
		{
			const { waitForCatalog, getDefaultTitle } = useDefaultTitle();
			await waitForCatalog();
			const activityData = await this.saveForm(
				context.input.documentType,
				getDefaultTitle(context.input.block.activity, context.input.block.node?.defaultTitle),
				context,
			);
			const settings = useNodeSettingsStore();
			Object.keys(context.working.settings.relations).forEach((id) => settings.syncRelation(id, context));
			settings.syncAuxPorts(context);
			settings.dropUnboundDraftOutputPorts(null, context);
			settings.markPortsAsSaved(context);
			const diagram = useDiagramStore();
			diagram.requireOriginalNode(context.identity);
			// A save pressed later has already written the node: this answer would put the older settings back.
			if (isSaveSuperseded(context.identity, context.saveRevision))
			{
				return;
			}

			if (context.identity.definitionId)
			{
				// The node of a shared definition takes its activity and ports in one guarded edit: a refusal
				// leaves the definition and every usage as they were.
				diagram.requireOriginalNode(context.identity);
				if (!diagram.applyTemplateBlockSettings(
					context.identity.blockId,
					activityData,
					context.working.ports,
					context.identity.definitionId,
					context.working.releasedPortIds,
					context.connectionDeletions,
				))
				{
					throw createSaveRefusal(
						this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_DEPENDENCIES'),
					);
				}

				context.appliedSaveRevision = markSaveApplied(context.identity, context.saveRevision);
				// The node already holds the saved activity: a failed draft below must not take its ports back.
				context.isNodeWritten = true;
				if (settings.isSaveOwner(context.request))
				{
					settings.ports = context.working.ports;
				}

				if (!await this.saveDraftWithStatus())
				{
					throw createSaveRefusal(
						this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_SAVE_ERROR'),
					);
				}

				if (settings.isSaveOwner(context.request))
				{
					for (const [id, relation] of Object.entries(context.working.settings.relations))
					{
						settings.prevSavedNodeSettings?.relations.set(id, Runtime.clone(relation));
					}
					this.makeSnapshot();
				}

				return;
			}

			context.appliedSaveRevision = markSaveApplied(context.identity, context.saveRevision);
			diagram.updateBlockActivityField(
				context.identity.blockId,
				activityData,
				context.identity.definitionId,
				context.identity,
			);
			for (const portId of context.connectionDeletions)
			{
				diagram.requireOriginalNode(context.identity);
				diagram.deleteConnectionByBlockIdAndPortId(
					context.identity.blockId,
					portId,
					context.identity.definitionId,
				);
			}
			diagram.requireOriginalNode(context.identity);
			diagram.setPorts(context.identity.blockId, context.working.ports, context.identity.definitionId);
			diagram.requireOriginalNode(context.identity);
			diagram.syncTemplateBlockContract?.(
				context.identity.blockId,
				context.identity.definitionId,
				context.working.releasedPortIds,
				context.identity,
				context.input.contract,
			);
			if (settings.isSaveOwner(context.request))
			{
				settings.ports = context.working.ports;
			}
			await this.saveDraftWithStatus();
			if (settings.isSaveOwner(context.request) && diagram.resolveOriginalNode(context.identity)
				&& getPortsSignature(context.working.ports) !== getPortsSignature(context.input.prevPorts))
			{
				this.makeSnapshot();
			}
		},
		async focusSaveError(message, constructionId, fieldCode, rulePort, request, isCurrentSave = null)
		{
			await this.revealBlockedRow({ constructionId, rulePort });
			if (isSaveContinuationCurrent(useNodeSettingsStore(), request) && (!isCurrentSave || isCurrentSave()))
			{
				this.focusRequiredField(message, constructionId, fieldCode);
			}
		},
		reportSaveError(error, request, isCurrentSave: ((error: mixed) => boolean) | null = null)
		{
			const settings = useNodeSettingsStore();
			const isCurrentRefusal = (): boolean => !isCurrentSave || isCurrentSave(error);
			// The required-fields case is already flagged inline; everything else must be voiced,
			// including plain Error instances that carry no server error collection.
			if (error?.required !== true)
			{
				const message = error?.errors?.[0]?.message
					?? this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SAVE_ERROR');
				if (!isCurrentRefusal())
				{
					MessageBox.alert(Text.encode(message), () => true);

					return;
				}

				const fieldCode = error?.errors?.[0]?.customData?.parameter
					?? error?.errors?.[0]?.customData?.fieldCode
					?? null;
				const constructionId = resolveRequiredFieldConstructionId(
					settings.isSaveOwner(request) ? this.$el : null,
					message,
					error?.requiredFieldConstructionId ?? null,
					fieldCode,
				);
				const handlerAddress = error?.errors?.[0]?.code === HANDLER_REQUIRED_CODE
					&& isSaveContinuationCurrent(settings, request)
					? this.resolveHandlerRequiredAddress(
						error?.requiredFieldConstructionId ?? error?.errors?.[0]?.customData?.constructionId ?? null,
						fieldCode,
					)
					: null;
				if (handlerAddress)
				{
					const box = MessageBox.alert(Text.encode(message), () => true);
					this.showHandlerRequiredError(message, handlerAddress, box);

					return;
				}
				MessageBox.alert(Text.encode(message), () => {
					if (!isSaveContinuationCurrent(settings, request) || !isCurrentRefusal())
					{
						return true;
					}

					if (constructionId)
					{
						const location = this.resolveConstructionLocation(constructionId);
						if (location)
						{
							void NodeSettings.methods.focusSaveError.call(
								this,
								message,
								constructionId,
								fieldCode,
								location.rulePort,
								request,
								isCurrentRefusal,
							);

							return true;
						}
					}

					this.focusRequiredField(message, constructionId, fieldCode);

					return true;
				});
			}
		},
		async handleSaveFailure(error, context, attempt: SaveAttemptContext): Promise<void>
		{
			if (attempt.isRefusalTabTransition(error))
			{
				await this.$nextTick();
			}

			NodeSettings.methods.reportSaveError.call(this, error, context.request, attempt.isCurrentSave);

			const settings = useNodeSettingsStore();
			if (!context.isNodeWritten && !settings.isPanelCurrent(context.session)
				&& settings.restorePortsSnapshot(context))
			{
				await this.saveDraftWithStatus();
			}
		},
		async onSave(): Promise<void>
		{
			// Settings travel to the server on their own action, outside the draft write the store
			// guards, so the lock is checked here and not only by hiding the button.
			if (this.isWriteLocked || this.loadError || this.isLoading)
			{
				return;
			}

			// An action being added is still resolving what it inherits: saving now would persist the
			// rules without it and close the panel, and the insertion landing afterwards would be
			// rejected by its own context check — the user would see a successful save and lose the
			// action silently. The dimmed button is out of neither the mouse's nor the keyboard's
			// reach (aria-disabled keeps it live), so the press is answered instead of ignored.
			if (this.isResolvingActionPrefill)
			{
				LiveAnnouncer.announce(this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ADD_PENDING_ANNOUNCE'));

				return;
			}

			this.clearHandlerRequiredError?.();
			this.cancelRequiredFieldFocus?.();
			const settings = useNodeSettingsStore();
			const context = settings.prepareComplexSaveContext(this.documentType);
			const request = settings.beginSave(context);
			context.request = request;
			const attempt = createSaveAttemptContext(this);
			const { isCurrentSave, onRefusalNavigation } = attempt;
			try
			{
				// A subscribed "Create" form returns true from its BEFORE_SUBMIT handler when it still has empty
				// required fields (already flagged inline). Block the save so an invalid node is not persisted;
				// the inline errors explain why, so no extra alert is raised.
				// The rows whose own form is off screen answer the same check and report themselves here
				// instead (see leadToRequiredFieldsBlock): the tab shows every rule of the node at once, so
				// one press can block several of them.
				this.beginRequiredFieldsBlockPass();
				const validations = await EventEmitter.emitAsync(EVENT_NAMES.BEFORE_SUBMIT_EVENT);
				if (Array.isArray(validations) && validations.some(Boolean))
				{
					if (settings.isSaveOwner(request))
					{
						this.leadToRequiredFieldsBlock();
					}

					const error = new Error('Required fields validation failed');
					error.required = true;

					throw error;
				}

				// The handlers above commit the last edits of the forms (a pending debounce among them) into
				// the store, so the data is read again after them.
				settings.refreshComplexSaveContext(context);

				await this.saveRules(context, isCurrentSave, onRefusalNavigation);
				// The same parse for the node itself: an address can reach it from a relation rule, the
				// only kind of rule this action normalizes.
				try
				{
					await this.saveSettings(context);
				}
				catch (error)
				{
					if (settings.isSaveOwner(request))
					{
						this.raiseSaveRefusal([error], isCurrentSave, onRefusalNavigation);
					}

					throw error;
				}

				if (settings.isSaveOwner(request))
				{
					this.hideSettings();
				}
			}
			catch (error)
			{
				await NodeSettings.methods.handleSaveFailure.call(this, error, context, attempt);
			}
			finally
			{
				settings.finishSave(request);
			}
		},
	},
	template: `
		<NodeSettingsLayout
			:class="{ 'bizprocdesigner-template-block-panel': isTemplateBlockUsage }"
			:isLoading="isLoading"
			:isSaving="isSaving"
			:isShown="isShown"
			@close="onClose"
		>
			<template #header>
				<slot v-if="!isTemplateBlockUsage"
					name="header"
					:block="block"
					:title="nodeSettings?.title"
					:moreMenuItems="moreMenuItems"
					:onDeletedBlock="onClose"
				/>
			</template>

			<template v-if="!isTemplateBlockUsage" #tabs>
				<EditorChartTabs
					v-if="!loadError"
					v-model="selectedTabId"
					:tabs="tabs"
				/>
			</template>

			<template #data-inspector-toggle>
				<slot name="data-inspector-toggle" />
			</template>

			<template #content>
				<p v-if="loadError" role="alert">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_LOAD_ERROR') }}
				</p>
				<UsageSettings v-else-if="isTemplateBlockUsage" :block="block" @close="onClose" />
				<KeepAlive v-else>
					<component
						:is="tabs.get(this.selectedTabId).content"
					/>
				</KeepALive>
			</template>

			<template v-if="!isTemplateBlockUsage" #actions>
				<SaveSettingsButton
					v-if="!isWriteLocked && !loadError"
					:isSaving="isSaving"
					:isDisabled="isResolvingActionPrefill"
					:data-testid="$testId('complexNodeSettingsSave')"
					@click="onSave"
				/>
				<CancelSettingsButton
					:data-testid="$testId('complexNodeSettingsDiscard')"
					@click="onClose"
				/>
			</template>
		</NodeSettingsLayout>
	`,
};
