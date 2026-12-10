import 'window';
import { markRaw, toRaw } from 'ui.vue3';
import { useHistory } from 'bizprocdesigner.block-diagram';
import { Dom, Tag, Type, Event, Loc, ajax, Text } from 'main.core';
import { MenuManager, type MenuItem } from 'main.popup';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { MessageBox } from 'ui.dialogs.messagebox';
import { Icon } from 'ui.icon-set.api.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { LiveAnnouncer } from 'ui.a11y';

import { FeatureCode } from 'bizprocdesigner.feature';

import { copySaveInput, isSaveContinuationCurrent } from '../../../../shared/utils/node-save-context.ts';
import { editorAPI } from '../../../../shared/api';
import {
	collectLegacyFormFields,
	CustomControlMounts,
	documentFieldsCache,
	handleResponseError,
	hasVisibleFieldLabel,
	isRequiredField,
	locateFieldBox,
	locateOperableControl,
	lockReadOnlySurface,
	prepareSettingsControls,
	resolveBrokenLinkOwners,
	scrollRowIntoScrollArea,
	settingsControlsMemory,
	startSettingsControlsRenderAsync,
	takeLegacyBrokenLinkItems,
	type AfterFormRenderContext,
	type BrokenLinkFormField,
} from '../../../../shared/utils';
import { usePropertyDialog, useFeature } from '../../../../shared/composables';
import { BROKEN_LINKS_SCOPES, BrokenLinksNotice, renderFieldHint } from '../../../../shared/ui';
import { diagramStore } from '../../../../entities/blocks';
import { EVENT_NAMES } from '../../../../entities/node-settings/constants';
import { DataViewsSection } from '../../../../features/node-settings/ui/data-views-section/data-views-section';
import {
	closeExpressionBuilder,
	createSourcesProvider,
	mountExpressionBuilders,
} from '../../../../features/node-settings/utils/expression-builder-mount';
import { bindMultipleSelectBehavior } from '../../../../features/node-settings/utils/multiple-select-behavior';
import {
	getDeletedProjectIds,
	hasDeletedProjectTag,
	isDeletedProjectField,
	syncDeletedProjectCaption,
	syncDeletedProjectField,
	watchDeletedProjectField,
} from '../../../../features/node-settings/utils/project-field-state';
import { unmountFormVeneers } from '../../../../features/node-settings/utils/readable-expressions-veneer';
import {
	askBeforeBranchLoss,
	wantedButtonPorts,
	releasedButtonPorts,
	savedButtonsOf,
	syncButtonPortsAfterSave,
} from '../../../../features/task-node-ports';
import { useCommonNodeSettingsStore } from '../../stores/common-node-settings';
import { ValueSelector } from './value-selector';
import { stripInputPseudoBlock } from '../../../template-blocks/lib/settings-request.ts';
import { mountInputShortcuts } from '../../../../features/template-blocks/declare-input.ts';

import { type Block, type SettingsControls } from '../../../../shared/types';
import {
	BLOCK_TYPES,
	BROKEN_LINK_HIGHLIGHT_CLASS,
	BROKEN_LINK_HIGHLIGHT_DURATION,
	NODE_SETTINGS_TABS,
	TITLE_FIELD_NAME,
	isDataViewsAllowedBlockType,
} from '../../../../shared/constants';

import './style.css';

const SCROLL_ZONE = 50;
const SCROLL_SPEED = 10;
const RULE_FORM_ID = 'form-settings-rule';
const SETTINGS_FIELDS_IDS = new Set([
	'row_title',
	'row_activity_editor_comment',
]);
// The class the panel folds a row with, both from the caption links of the title row and from the
// jump to a folded row.
const HIDDEN_ROW_CLASS = 'hidden';
// The wrapper the field framework stands in place of a field whose type has not arrived yet; it is busy
// while the field waits.
const LAZY_PLACEHOLDER_CLASS = 'bizproc-fields-lazy-placeholder';
const PENDING_FIELD_SELECTOR = `.${LAZY_PLACEHOLDER_CLASS}[aria-busy]`;
/**
 * Rows the panel keeps on the screen even though the server marks their control hidden: the
 * stylesheet excludes the description of a node from the rule that hides `.hidden`
 * (`.hidden:not(#row_activity_editor_comment)` in `style.css`), so the row always has a box of its
 * own and a reference written in the description does have a place to lead to.
 *
 * Read off the id of the row and not off its box: at the moment a candidate is built the rows still
 * live in a detached fragment, where every row would measure as having no place on the screen.
 */
const ROWS_SHOWN_DESPITE_HIDDEN = new Set(['row_activity_editor_comment']);
// The boxes of a list field drawn as a dropdown or as chips (shared/utils/operable-field.js).
const FIELD_BOX_SELECTOR = '[data-testid^="bizproc-field-dropdown-"], [data-testid^="bizproc-field-chips-"]';
const RUSSIAN_ERROR_WORDS = {
	field: '\u043F\u043E\u043B\u0435',
	required: '\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E',
	must: '\u0434\u043E\u043B\u0436\u043D\u043E',
	be: '\u0431\u044B\u0442\u044C',
	user: '\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C',
	group: '\u0433\u0440\u0443\u043F\u043F\u0430',
	users: '\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u0435\u0439',
};
const USER_LOOKUP_ERROR_PATTERN_CASE_INSENSITIVE = new RegExp(
	[
		String.raw`user|group of users|`,
		String.raw`${RUSSIAN_ERROR_WORDS.user}|`,
		String.raw`${RUSSIAN_ERROR_WORDS.group} ${RUSSIAN_ERROR_WORDS.users}`,
	].join(''),
	'i',
);
const REQUIRED_FIELD_ERROR_PATTERN = new RegExp(
	[
		String.raw`(?:field|${RUSSIAN_ERROR_WORDS.field})`,
		String.raw`\s+['\"](.+?)['\"]\s+`,
		String.raw`(?:is\s+required|(?:${RUSSIAN_ERROR_WORDS.required}|`,
		String.raw`${RUSSIAN_ERROR_WORDS.must}\s+${RUSSIAN_ERROR_WORDS.be}\s+`,
		String.raw`${RUSSIAN_ERROR_WORDS.required}))`,
	].join(''),
	'i',
);
// Keeps the row clear of the top edge of the scrolled area, so the caption of the field is read
// together with the control the user was led to.
const BROKEN_LINK_SCROLL_OFFSET = 20;

function focusRequiredField(
	root: HTMLElement,
	message: string,
	constructionId: string | null = null,
	fieldCode: string | null = null,
	isCurrent = () => true,
): void
{
	const targetRoot = constructionId
		? root.querySelector(`[data-id="${CSS.escape(constructionId)}"]`)
		: root;
	if (!(targetRoot instanceof HTMLElement))
	{
		return;
	}

	const match = message.match(REQUIRED_FIELD_ERROR_PATTERN);
	const explicitName = (match?.[1] ?? match?.[2] ?? match?.[3])?.trim();
	const isUserLookupError = USER_LOOKUP_ERROR_PATTERN_CASE_INSENSITIVE.test(message);
	if (!fieldCode && !explicitName && !isUserLookupError)
	{
		return;
	}
	const fieldNames = fieldCode
		? [fieldCode, fieldCode.replaceAll(/([\da-z])([A-Z])/g, '$1_$2').toLowerCase()]
		: [];
	const fieldRow = fieldNames
		.map((name) => targetRoot.querySelector(
			`#row_${CSS.escape(name)}, [data-cid="${CSS.escape(name)}"]`,
		))
		.find((element) => element instanceof HTMLElement) ?? null;
	const normalizedMessage = message.replaceAll(/\s+/g, ' ').toLocaleLowerCase();
	const messageWords = new Set(
		normalizedMessage.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3),
	);
	const candidates = [
		...targetRoot.querySelectorAll('.node-settings-edit-caption'),
		...targetRoot.querySelectorAll('tr'),
		...targetRoot.querySelectorAll('[id^="row_"]'),
	].map((element) => {
		const text = element.matches('tr')
			? element.querySelector('td')?.textContent
			: element.textContent;

		const normalized = text?.replace(/\s+/g, ' ').replace(/\s*[*:]\s*$/, '').trim() ?? '';
		const words = normalized.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u);
		const score = words.filter((word) => messageWords.has(word)).length;

		return { element, normalized, score };
	}).filter(({ normalized }) => normalized);
	const fieldCandidate = fieldRow ?? (explicitName
		? candidates.find(({ normalized }) => normalized === explicitName)
		: candidates
			.sort((left, right) => right.score - left.score || right.normalized.length - left.normalized.length)
			.find(({ score, normalized }) => score > 0 || normalizedMessage.includes(normalized.toLocaleLowerCase())));
	const fieldName = fieldCode && fieldRow ? null : explicitName ?? fieldCandidate?.normalized;
	if (!fieldName && !(fieldRow instanceof HTMLElement) && !(fieldCandidate instanceof HTMLElement))
	{
		return;
	}

	const caption = fieldCode
		? null
		: [...targetRoot.querySelectorAll('.node-settings-edit-caption')].find((element) => {
			return element.textContent?.replace(/\s+/g, ' ').replace(/\s*[*:]\s*$/, '').trim() === fieldName;
		});
	const row = fieldRow
		?? caption?.closest('.node-settings-edit-box')
		?? (fieldCandidate instanceof HTMLElement ? fieldCandidate.closest('[id^="row_"]') : fieldCandidate?.element.closest('[id^="row_"]'))
		?? (fieldCandidate instanceof HTMLElement ? fieldCandidate : fieldCandidate?.element);
	const input = locateOperableControl(row)
		?? row?.querySelector('input:not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])');
	if (!(input instanceof HTMLElement))
	{
		return;
	}

	requestAnimationFrame(() => requestAnimationFrame(() => {
		if (!isCurrent() || !input.isConnected || input.getClientRects().length === 0)
		{
			return;
		}

		targetRoot.querySelectorAll('.node-settings-required-field-focus')
			.forEach((element) => Dom.removeClass(element, 'node-settings-required-field-focus'));
		const focusTarget = input.closest('.node-settings-edit-box')
			?? input.closest('.field-row')
			?? input;
		Dom.addClass(focusTarget, 'node-settings-required-field-focus');
		input.focus({ preventScroll: true });
		scrollFocusedRequiredField(input);
	}));
}

function scrollFocusedRequiredField(input: HTMLElement): void
{
	const container = input.closest(
		'.node-settings-content, .editor-chart-node-settings-rules-layout, '
		+ '.editor-chart-node-settings-rules-layout__content',
	);
	if (container instanceof HTMLElement)
	{
		const containerRect = container.getBoundingClientRect();
		const inputRect = input.getBoundingClientRect();
		container.scrollTop = Math.max(
			0,
			Math.min(
				container.scrollTop + inputRect.top - containerRect.top
					- (container.clientHeight - inputRect.height) / 2,
				container.scrollHeight - container.clientHeight,
			),
		);
	}
	else
	{
		input.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
	}
}
// A control that draws itself: the values shown to the user arrive in the Options of its property.
const CUSTOM_CONTROL_TYPE = 'custom';
// The only keys of `Options` that hold values written by the user: `currentFieldValues` of the
// `writeFields` control and `conditions` of the `filterFields` one
// ({@see \CBPWriteDataStorageActivity::getPropertiesDialog},
// {@see \CBPReadDataStorageActivity::getPropertiesDialog}). The rest of `Options` is the settings
// of the control - dictionaries, captions, maps of available fields - and an expression met there
// is not a use of the reference in this field.
const CUSTOM_CONTROL_VALUE_OPTIONS = ['currentFieldValues', 'conditions'];
// The areas of this panel in the order it lays them out: the first one with something to name speaks
// for the panel, so the trouble is announced once instead of once per area.
const BROKEN_LINK_SCOPES_IN_PANEL_ORDER = [BROKEN_LINKS_SCOPES.general, BROKEN_LINKS_SCOPES.rules];
// The base of the ids of this panel (DTO-01).
const BROKEN_LINKS_TEST_ID_BASE = 'bizprocdesigner-common-node-settings-broken-links';

type BrokenLinkTarget = {
	row: HTMLElement,
	isGeneral: boolean,
	fieldTitle: string,
};

// A control of the settings panel, in the shape the server sends it in.
type NodeSettingsControl = {
	fieldName: string,
	controlId: string,
	value: mixed,
	property: {
		Name?: string,
		FieldName?: string,
		Type?: string,
		CustomType?: string,
		Hidden?: boolean,
		Options?: { [string]: mixed },
	},
};

// A row of the panel offered to the matching as a holder of a reference.
type BrokenLinkCandidate = {
	ownerId: HTMLElement,
	value: mixed,
	isGeneral: boolean,
	isNavigable: boolean,
	title: string,
};

// A line of the opened list: the reference itself and the row it leads to, if there is one.
type BrokenLinkItem = {
	link: string,
	target: ?BrokenLinkTarget,
};

/**
 * The references the warnings name, one list per area. The snapshot is kept outside the graph of
 * reactivity: the target of a jump is the row of the form itself, and a proxy standing for it would
 * break every check the jump is made of - whether the row is still attached, which class it carries,
 * which row of the panel it is. Only the reference to the snapshot is reactive, so a new snapshot
 * redraws the warnings while the rows inside stay the very objects the panel built.
 */
function emptyBrokenLinkItems(): { [string]: Array<BrokenLinkItem> }
{
	return markRaw({
		[BROKEN_LINKS_SCOPES.general]: [],
		[BROKEN_LINKS_SCOPES.rules]: [],
	});
}

// @vue/component
export const CommonNodeSettingsForm = {
	name: 'CommonNodeSettingsForm',
	components: {
		BIcon,
		BrokenLinksNotice,
		DataViewsSection,
	},
	props:
	{
		block:
		{
			type: Object,
			required: true,
		},
		documentType:
		{
			type: Array,
			required: true,
		},
		panelAlreadyOpened:
		{
			type: Boolean,
			default: false,
		},
		isSetupTemplateActivity:
		{
			type: Boolean,
			required: true,
		},
		selectedTabId:
		{
			type: String,
			required: true,
		},
		defaultTitle:
		{
			type: String,
			default: '',
		},
		createSelectionProvider:
		{
			type: Function,
			default: null,
		},
	},
	emits: ['showPreview', 'close'],
	setup(): {
		iconSet: typeof Outline,
		store: diagramStore,
		settingsStore: useCommonNodeSettingsStore,
		isFeatureAvailable: (code: string) => boolean,
		makeSnapshot: () => Promise<void>,
		}
	{
		const store: diagramStore = diagramStore();
		const { isFeatureAvailable } = useFeature();
		const { makeSnapshot } = useHistory();

		return {
			iconSet: Outline,
			store,
			settingsStore: useCommonNodeSettingsStore(),
			isFeatureAvailable,
			makeSnapshot,
		};
	},
	data(): {
		isLoading: boolean,
		isVisible: boolean,
		hasErrors: boolean,
		isSubmitting: boolean,
		hasSettings: boolean,
		currentBlock: Block,
		nodeDefinitionId: ?string,
		settingsForm: HTMLElement | null,
		settingsFormTitle: string,
		nodeControls: Array<any> | null,
		inputListeners: [],
		isDragging: boolean,
		dragMouseY: number,
		autoScrollFrameId: number,
		scrollBoundaries: { top: number, bottom: number } | null,
		rendererInstance: ?Object,
		customControlMounts: CustomControlMounts,
		releaseControlsRender: ?Function,
		controlsRenderAbort: ?AbortController,
		whenControlsFieldsReady: ?Promise<void>,
		controlsRenderContext: ?AfterFormRenderContext,
		lastRenderRequestId: number,
		settingsControlsRequest: ?(XMLHttpRequest | AbortController),
		multipleSelectBehaviorDisposer: ?Function,
		projectFieldStateObservers: Array<MutationObserver>,
		highlightedRow: HTMLElement | null,
		brokenLinkHighlightTimeoutId: ?number,
		brokenLinkItems: { [string]: Array<BrokenLinkItem> },
		legacyBrokenLinks: Array<string>,
		}
	{
		return {
			isLoading: true,
			isVisible: this.panelAlreadyOpened,
			hasErrors: false,
			isSubmitting: false,
			hasSettings: false,
			currentBlock: this.block,
			// Where the node lives as the form opens it: a save answering after the template block was
			// left still writes there (see diagramStore.nodeDefinitionIdOf).
			nodeDefinitionId: this.store.nodeDefinitionIdOf?.(this.block?.id),
			useDocumentContext: false,
			settingsForm: null,
			settingsFormTitle: '',
			nodeControls: null,
			inputListeners: [],
			isDragging: false,
			dragMouseY: 0,
			autoScrollFrameId: null,
			scrollBoundaries: null,
			rendererInstance: null,
			customControlMounts: markRaw(new CustomControlMounts()),
			releaseControlsRender: null,
			controlsRenderAbort: null,
			// The fields of the current render some field of which still waits for its type: a save waits
			// for them (handleFormSave). `null` once nothing waits.
			whenControlsFieldsReady: null,
			controlsRenderContext: null,
			lastRenderRequestId: 0,
			formGeneration: 0,
			renderSession: null,
			settingsControlsRequest: null,
			multipleSelectBehaviorDisposer: null,
			projectFieldStateObservers: [],
			highlightedRow: null,
			brokenLinkHighlightTimeoutId: null,
			brokenLinkItems: emptyBrokenLinkItems(),
			legacyBrokenLinks: [],
		};
	},
	computed:
	{
		// Only an agent-driven show asks for the fade; a user click must stay instant. The flag has
		// to reach Transition as a strict boolean: `css` defaults to true, so an absent one would
		// animate what nobody asked to animate.
		shouldShowWithTransition(): boolean
		{
			return this.settingsStore.shouldShowWithTransition === true;
		},
		// The names of the inner nodes of a template block are derived for every usage, so their id is
		// not edited.
		isTemplateBlockInnerNode(): boolean
		{
			return Boolean(this.currentBlock) && this.store.isScopeBlock?.(this.currentBlock.id) === true;
		},
		isRuleHidden(): boolean
		{
			return this.selectedTabId === 'basic';
		},
		panelShow(): { generation: number, block: ?Block }
		{
			return {
				generation: this.settingsStore.panelGeneration,
				block: toRaw(this.settingsStore.block),
			};
		},
		isDataViewsSectionShown(): boolean
		{
			return isDataViewsAllowedBlockType(this.block?.type)
				&& this.isFeatureAvailable(FeatureCode.dataTables);
		},
		// Constants of the module reach the template as computed and not through setup(): setup() is
		// where the stores and the composables of the panel are built, and a test that stands in for it
		// has no reason to know of the names of the areas.
		brokenLinkScopes(): typeof BROKEN_LINKS_SCOPES
		{
			return BROKEN_LINKS_SCOPES;
		},
		brokenLinksTestIdBase(): string
		{
			return BROKEN_LINKS_TEST_ID_BASE;
		},
		/**
		 * The area whose warning speaks for the panel: the first one with something to name. One and the
		 * same trouble is written in one and the same phrase in every area, so announcing it once per
		 * area would repeat it (WCAG 4.1.3).
		 */
		announcingBrokenLinkScope(): ?string
		{
			return BROKEN_LINK_SCOPES_IN_PANEL_ORDER.find(
				(scope: string) => this.brokenLinkItems[scope].length > 0,
			) ?? null;
		},
	},
	watch: {
		block(newBlock): void
		{
			this.openForm(newBlock);
		},
		// A show of the node already in the panel starts a new session of the panel over the same block,
		// which the watcher of the block does not see, while the render of the old session is stale by now:
		// the form is opened anew, the way a show of another node opens it.
		panelShow(show, previousShow): void
		{
			if (show.block && show.block === previousShow.block)
			{
				this.openForm(this.block);
			}
		},
		isRuleHidden(isHidden: boolean): void
		{
			const session = this.captureFormSession();
			this.$nextTick(() => {
				if (!this.isFormSessionCurrent(session))
				{
					return;
				}

				if (!this.$refs.ruleContainer)
				{
					return;
				}

				const ruleSection = this.$refs.ruleContainer.parentElement;
				if (Dom.hasClass(ruleSection, '--empty'))
				{
					Dom.removeClass(ruleSection, '--empty');
				}

				if (!isHidden && this.$refs.ruleContainer.offsetHeight === 0)
				{
					Dom.addClass(ruleSection, '--empty');
				}
			});
		},
	},
	async mounted()
	{
		this.isVisible = true;
		this.currentBlock = this.block;
		const session = this.captureFormSession();
		await this.$nextTick();
		if (!this.isFormSessionCurrent(session))
		{
			return;
		}

		await this.renderControls();
		if (!this.isFormSessionCurrent(session))
		{
			return;
		}

		this.mountMultipleSelectBehavior();
		Event.bind(this.$refs.scrollContainer, 'scroll', this.handleScroll);
		EventEmitter.subscribe('BX.Bizproc:setuptemplateactivity:preview', this.showPreview);
		EventEmitter.subscribe('Bizproc.SetupTemplate:Draggable:start', this.onDragStart);
		EventEmitter.subscribe('Bizproc.SetupTemplate:Draggable:move', this.onDragMove);
		EventEmitter.subscribe('Bizproc.SetupTemplate:Draggable:end', this.onDragEnd);
		EventEmitter.subscribe('Bizproc.NodeSettings:askShowValueSelector', this.onAskShowValueSelector);

		window.BPAShowSelector = this.showSelector;
		window.HideShow = this.hideShow;
		this.blurActiveElementIfNeeded();
	},
	unmounted(): void
	{
		this.formGeneration += 1;
		this.stopAutoScroll();

		this.cleanupFormResources();

		this.unmountMultipleSelectBehavior();
		Event.unbind(this.$refs.scrollContainer, 'scroll', this.handleScroll);

		EventEmitter.unsubscribe('BX.Bizproc:setuptemplateactivity:preview', this.showPreview);
		EventEmitter.unsubscribe('Bizproc.SetupTemplate:Draggable:start', this.onDragStart);
		EventEmitter.unsubscribe('Bizproc.SetupTemplate:Draggable:move', this.onDragMove);
		EventEmitter.unsubscribe('Bizproc.SetupTemplate:Draggable:end', this.onDragEnd);
		EventEmitter.unsubscribe('Bizproc.NodeSettings:askShowValueSelector', this.onAskShowValueSelector);

		this.destroyRendererInstance();
	},
	methods: {
		openForm(block: Block): void
		{
			this.formGeneration += 1;
			this.isSubmitting = false;
			this.cleanupFormResources();

			this.hasSettings = false;
			this.isLoading = true;
			this.currentBlock = block;
			this.nodeDefinitionId = this.store.nodeDefinitionIdOf?.(block?.id);
			const session = this.captureFormSession();

			this.$nextTick(async () => {
				if (!this.isFormSessionCurrent(session))
				{
					return;
				}

				if (this.$refs.scrollContainer)
				{
					this.$refs.scrollContainer.scrollTop = 0;
				}
				await this.renderControls();
				if (!this.isFormSessionCurrent(session))
				{
					return;
				}

				window.BPAShowSelector = this.showSelector;
				window.HideShow = this.hideShow;
				this.blurActiveElementIfNeeded();
			});
		},
		captureFormSession()
		{
			return markRaw({
				generation: this.formGeneration,
				panelGeneration: this.settingsStore.panelGeneration,
				block: toRaw(this.currentBlock),
			});
		},
		isFormSessionCurrent(session)
		{
			return session?.generation === this.formGeneration
				&& session.panelGeneration === this.settingsStore.panelGeneration
				&& session.block === toRaw(this.currentBlock);
		},
		// The fade belongs to the show that asked for it, so the flag goes down as soon as it has
		// played: a repeated render of the same node raises and drops isLoading again, and that is
		// not a show anybody asked to animate.
		onContentShown(): void
		{
			this.settingsStore.finishShowTransition();
		},
		isRenderCancelled(requestId: number): boolean
		{
			return this.lastRenderRequestId !== requestId || !this.$refs.contentContainer
				|| !this.isFormSessionCurrent(this.renderSession);
		},
		cancelSettingsControlsRequest(): void
		{
			// The id is bumped before the abort, so the rejection that follows is
			// dropped by isRenderCancelled instead of being reported as a failure.
			this.lastRenderRequestId += 1;
			// The render still waiting for its loads gives the wait up at once instead of after its timeout.
			this.controlsRenderAbort?.abort();
			this.controlsRenderAbort = null;

			if (this.settingsControlsRequest)
			{
				this.settingsControlsRequest.abort();
				this.settingsControlsRequest = null;
			}
		},
		loc(phraseCode: string, replacements: { [p: string]: string } = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
		mountMultipleSelectBehavior(): void
		{
			if (this.multipleSelectBehaviorDisposer || !this.$el)
			{
				return;
			}

			this.multipleSelectBehaviorDisposer = bindMultipleSelectBehavior({
				roots: [this.$el],
			});
		},
		unmountMultipleSelectBehavior(): void
		{
			if (this.multipleSelectBehaviorDisposer)
			{
				this.multipleSelectBehaviorDisposer();
				this.multipleSelectBehaviorDisposer = null;
			}
		},
		showPreview(event: boolean): void
		{
			this.$emit('showPreview', event.data);
		},
		extractFormData(): { [key: string]: any }
		{
			const settingsFormData = ajax.prepareForm(this.settingsForm).data;
			const ruleFormData = this.ruleSettingsForm
				? ajax.prepareForm(this.ruleSettingsForm).data
				: {};
			const title = Type.isStringFilled(settingsFormData.title)
				? settingsFormData.title
				: (this.defaultTitle || this.currentBlock?.activity?.Properties?.Title || '');
			const formData = this.isSetupTemplateActivity
				? { ...settingsFormData, title }
				: {
					...ruleFormData,
					title,
					activity_editor_comment: settingsFormData.activity_editor_comment ?? '',
				};
			if (this.isSetupTemplateActivity && Object.hasOwn(ruleFormData, 'blocks'))
			{
				formData.blocks = ruleFormData.blocks;
			}

			formData.documentType = this.documentType;
			formData.activityType = this.currentBlock.activity?.Type ?? '';
			formData.id = this.currentBlock.activity?.Name ?? '';
			formData.arWorkflowTemplate = JSON.stringify([this.currentBlock.activity]);

			return formData;
		},
		prepareCommonSaveContext(formData, savedButtons = null)
		{
			const block = copySaveInput(this.currentBlock);
			const definitionId = this.nodeDefinitionId ?? null;
			const data = copySaveInput(formData);
			const identity = this.store.captureNodeIdentity(definitionId, block.id, this.currentBlock);
			if (definitionId !== null)
			{
				data.activity_id = block.id;
			}
			data.templateId = this.store.templateId ?? 0;
			data.draftId = this.store.draftId ?? 0;
			data.authoringDocumentType = this.store.documentType;
			data.arWorkflowParameters = JSON.stringify(this.store.template.PARAMETERS ?? {});
			data.arWorkflowVariables = JSON.stringify(this.store.template.VARIABLES ?? {});
			data.arWorkflowConstants = JSON.stringify(this.store.template.CONSTANTS ?? {});
			const activity = {
				...block.activity,
				Properties: {
					...block.activity.Properties,
					...(Object.hasOwn(data, 'blocks') ? { blocks: data.blocks } : {}),
				},
			};
			const activities = copySaveInput([
				activity,
				...this.store.getAllBlockAncestors(this.currentBlock).map(({ block: ancestor }) => ancestor.activity),
			]);
			data.arWorkflowTemplate = JSON.stringify(stripInputPseudoBlock([
				{ Type: 'NodeWorkflowActivity', Children: activities, Name: 'Template' },
			]));
			data.activated = block.activity.Activated;

			return {
				identity,
				session: this.settingsStore.capturePanelSession(),
				input: copySaveInput({
					formData,
					data,
					block,
					savedButtons,
					documentType: this.documentType,
					contract: identity.definition?.contract ?? null,
					buttonPorts: {
						wanted: wantedButtonPorts(data.Buttons),
						released: releasedButtonPorts(block, savedButtons, data.Buttons),
					},
					connections: this.store.graphConnectionsOf(definitionId),
				}),
			};
		},
		async saveTemplateBlockSettings(settingControls, context, request): Promise<boolean>
		{
			const block = { ...copySaveInput(context.input.block), id: context.identity.blockId };
			const releasedPortIds = syncButtonPortsAfterSave(
				{
					graphConnectionsOf: () => [],
					deleteConnectionByBlockIdAndPortId: () => {},
					setPorts: (id, ports) => {
						block.ports = ports;
					},
				},
				block,
				context.input.savedButtons,
				context.input.formData,
				context.identity.definitionId,
				null,
				context.input.buttonPorts,
			);
			this.store.requireOriginalNode(context.identity);
			if (!this.store.applyTemplateBlockSettings(
				context.identity.blockId,
				settingControls,
				block.ports,
				context.identity.definitionId,
				releasedPortIds,
			))
			{
				MessageBox.alert(this.loc('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_DEPENDENCIES'));

				return false;
			}

			if (!await this.store.saveDraftWithStatus())
			{
				return false;
			}

			if (this.settingsStore.isSaveOwner(request))
			{
				this.handleFormCancel();
			}

			return true;
		},
		async submitForm(formData, savedButtons = null, capturedContext = null): Promise<boolean>
		{
			const context = capturedContext ?? this.prepareCommonSaveContext(formData, savedButtons);
			const settings = this.settingsStore;
			const request = settings.beginSave(context);
			this.isSubmitting = true;

			try
			{
				this.validateForm(context.input.formData);
				if (this.hasErrors)
				{
					return false;
				}
				EventEmitter.emit('Bizproc.NodeSettings:nodeSettingsSaving', { formData: context.input.formData });
				const settingControls = await editorAPI.saveNodeSettings(context.input.data);
				if (!settingControls)
				{
					return false;
				}

				this.store.requireOriginalNode(context.identity);
				if (context.identity.definitionId)
				{
					return await this.saveTemplateBlockSettings(settingControls, context, request);
				}

				this.store.updateBlockActivityField(
					context.identity.blockId,
					settingControls,
					context.identity.definitionId,
					context.identity,
				);
				const newId = context.input.data.activity_id ?? settingControls.Name ?? context.identity.blockId;
				if (newId !== context.identity.blockId)
				{
					this.store.updateOriginalNodeId(context.identity, newId);
					context.session.blockId = newId;
				}
				this.store.requireOriginalNode(context.identity);
				const releasedPortIds = syncButtonPortsAfterSave(
					this.store,
					{ ...context.input.block, id: context.identity.blockId },
					context.input.savedButtons,
					context.input.formData,
					context.identity.definitionId,
					context.identity,
					context.input.buttonPorts,
				);
				this.store.requireOriginalNode(context.identity);
				this.store.syncTemplateBlockContract?.(
					context.identity.blockId,
					context.identity.definitionId,
					releasedPortIds,
					context.identity,
					context.input.contract,
				);
				await this.store.saveDraftWithStatus();
				if (settings.isSaveOwner(request))
				{
					this.handleFormCancel();
				}

				return true;
			}
			catch (error)
			{
				if (error.errors?.[0]?.message)
				{
					const message = error.errors[0].message;
					const constructionId = error.errors[0].customData?.constructionId
						?? (settings.isSaveOwner(request) ? this.$el?.closest?.('[data-id]')?.dataset?.id : null)
						?? null;
					const fieldCode = error.errors[0].customData?.parameter
						?? error.errors[0].customData?.fieldCode ?? null;
					MessageBox.alert(message, () => {
						const isCurrent = () => isSaveContinuationCurrent(settings, request);
						if (!isCurrent())
						{
							return true;
						}
						const settingsPanel = this.$refs.settingsPanel;
						if (settingsPanel instanceof HTMLElement)
						{
							focusRequiredField(settingsPanel, message, constructionId, fieldCode, isCurrent);

							return true;
						}
						EventEmitter.emit(EVENT_NAMES.REQUIRED_FIELD_ERROR, {
							constructionId, blockId: context.identity.blockId, fieldCode, message,
						});

						return true;
					});
				}

				return false;
			}
			finally
			{
				if (settings.isSaveOwner(request))
				{
					this.isSubmitting = false;
				}
				settings.finishSave(request);
			}
		},
		handleFormSave(): void
		{
			if (this.isSubmitting || !this.settingsForm || this.store.isWriteLocked)
			{
				return;
			}

			// The renderer of the activity adds to what is saved, and it runs only once no field waits for
			// its type: the save waits for it, under the usual wait of the button.
			if (this.whenControlsFieldsReady)
			{
				void this.saveWhenFieldsReady();

				return;
			}

			const context = this.prepareCommonSaveContext(
				this.extractFormData(),
				savedButtonsOf(this.currentBlock),
			);
			const saveRequestId = this.settingsStore.saveRequestId;
			askBeforeBranchLoss(
				this.store,
				context.input.block,
				context.input.savedButtons,
				context.input.formData,
				() => {
					if (this.settingsStore.isPanelCurrent(context.session)
						&& this.settingsStore.saveRequestId === saveRequestId
						&& this.store.resolveOriginalNode(context.identity))
					{
						void this.submitForm(context.input.formData, context.input.savedButtons, context);
					}
				},
			);
		},
		async saveWhenFieldsReady(): Promise<void>
		{
			this.isSubmitting = true;
			await this.whenControlsFieldsReady;
			this.isSubmitting = false;
			// A form closed or switched to another node meanwhile has given its form up, and the save with it.
			this.handleFormSave();
		},
		handleFormCancel(): void
		{
			closeExpressionBuilder();
			unmountFormVeneers(this.$refs.contentContainer);
			unmountFormVeneers(this.$refs.ruleContainer);
			this.$emit('close');
			this.isVisible = false;
			// A save answering after the panel was closed (the template block left) finds the form unmounted.
			if (this.$refs.contentContainer)
			{
				this.$refs.contentContainer.innerHTML = '';
			}
		},
		handleDocumentSelector(event): void
		{
			const documents: MenuItem[] = [
				{
					id: '@',
					text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_DOCUMENT'),
				},
				...this.getDocuments(),
			];

			const selectedDocument = this.currentBlock.activity?.Document ?? '@';
			const menuItems = documents.map((item: MenuItem) => {
				const text = item.id === selectedDocument ? `* ${item.text}` : item.text;
				const onclick = this.handleSelectDocument.bind(this);

				return { ...item, text, onclick };
			});

			MenuManager.show(
				'node-settings-document-selector',
				event.target,
				menuItems,
				{
					autoHide: true,
					cacheable: false,
				},
			);
		},
		handleSelectDocument(event, item: MenuItem): void
		{
			item.menuWindow.close();
			const selected = item.getId();
			if (selected === '@')
			{
				this.currentBlock.activity.Document = null;

				return;
			}

			this.currentBlock.activity.Document = selected;
		},
		hideShow(id: string = 'row_activity_id'): void
		{
			const formRow = BX(id);
			if (formRow)
			{
				Dom.toggleClass(formRow, 'hidden');
			}
		},
		showSelector(id: string, type: string): void
		{
			const selector = new ValueSelector(this.store, this.currentBlock);
			const targetElement = document.getElementById(id);
			selector
				.show(targetElement)
				.then((value) => {
					const beforePart = targetElement.selectionStart
						? targetElement.value.slice(0, targetElement.selectionStart)
						: targetElement.value
					;
					let middlePart = value;
					const afterPart = targetElement.selectionEnd
						? targetElement.value.slice(targetElement.selectionEnd)
						: ''
					;

					if (type === 'user')
					{
						if (beforePart.trim().length > 0 && beforePart.trim().slice(-1) !== ';')
						{
							middlePart = `; ${middlePart}`;
						}
						middlePart += '; ';
					}

					targetElement.value = beforePart + middlePart + afterPart;
					targetElement.selectionEnd = beforePart.length + middlePart.length;
					targetElement.focus();
					targetElement.dispatchEvent(new window.Event('change'));
				})
				.catch((error) => console.error(error));
		},
		shouldShowRequiredMark(field: Object): boolean
		{
			return (
				isRequiredField(field)
				&& field.fieldName !== TITLE_FIELD_NAME
				&& this.shouldShowFieldCaption(field)
			);
		},
		shouldShowFieldCaption(field: Object): boolean
		{
			if (ROWS_SHOWN_DESPITE_HIDDEN.has(`row_${field.fieldName}`))
			{
				return hasVisibleFieldLabel({
					...field,
					property: { ...field.property, Hidden: false },
				});
			}

			return hasVisibleFieldLabel(field);
		},
		isDeletedProjectField(field: Object): boolean
		{
			return isDeletedProjectField(field);
		},
		getDeletedProjectIds(field: Object): Array<string>
		{
			return getDeletedProjectIds(field);
		},
		hasDeletedProjectTag(control: HTMLElement, field: Object): boolean
		{
			return hasDeletedProjectTag(control, field);
		},
		syncDeletedProjectCaption(row: ?HTMLElement, field: Object, isDeletedProjectSelected: boolean): void
		{
			syncDeletedProjectCaption(
				row,
				field,
				isDeletedProjectSelected,
				(projectField) => this.shouldShowRequiredMark(projectField),
			);
		},
		syncDeletedProjectField(control: HTMLElement, field: Object, row: ?HTMLElement = null): void
		{
			if (!control)
			{
				return;
			}

			syncDeletedProjectField(
				control,
				field,
				row,
				this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PROJECT_DELETED_VALUE'),
				(projectField) => this.shouldShowRequiredMark(projectField),
			);
		},
		watchDeletedProjectField(control: HTMLElement, field: Object, row: HTMLElement): void
		{
			if (!control)
			{
				return;
			}

			const observer = watchDeletedProjectField(
				control,
				field,
				row,
				() => this.syncDeletedProjectField(control, field, row),
			);
			if (observer)
			{
				this.projectFieldStateObservers.push(observer);
			}
		},
		renderProjectDeletedWarning(): HTMLElement
		{
			const message = this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PROJECT_DELETED_HINT');
			const icon = new Icon({
				icon: Outline.ALERT_ACCENT,
				size: 16,
				color: 'var(--ui-color-accent-main-warning)',
			}).render();

			return Tag.render`
				<span
					class="node-settings-project-warning"
					title="${message}"
					aria-label="${message}"
					role="img"
					data-test-id="bizproc-node-settings-project-deleted-warning"
				>${icon}</span>
			`;
		},
		renderFieldCaption(field: Object): ?HTMLElement
		{
			if (!this.shouldShowFieldCaption(field))
			{
				return null;
			}

			const isDeletedProject = this.isDeletedProjectField(field);
			const requiredMark = isDeletedProject && this.shouldShowRequiredMark(field)
				? Tag.render`<span class="node-settings-edit-caption-required">*</span>`
				: null
			;
			const projectDeletedWarning = isDeletedProject ? this.renderProjectDeletedWarning() : null;
			const hint = renderFieldHint(field);
			const captionClassName = `node-settings-edit-caption${
				this.shouldShowRequiredMark(field) && !isDeletedProject ? ' --required' : ''
			}${isDeletedProject ? ' --project-deleted' : ''}${hint ? ' --with-hint' : ''}`;

			return Tag.render`
				<div class="${captionClassName}">
					<span>${Text.encode(field.property.Name)}</span>
					${requiredMark}
					${projectDeletedWarning}
					${hint}
				</div>
			`;
		},
		renderField(fieldProps: ?HTMLElement, field: Object): HTMLElement | null
		{
			const control = Type.isDomNode(fieldProps) ? fieldProps : null;
			if (!control)
			{
				return null;
			}

			const error = Tag.render`
				<div class="node-settings-alert-text">
					${this.loc(
				'BIZPROCDESIGNER_EDITOR_REQUIRED_FIELD_ERROR',
				{ '#FIELD#': Text.encode(field.property.Name) },
			)}
				</div>
			`;
			// A field waiting for its type comes as its wrapper alone, the target of the frame (getHighlightElement):
			// the text follows the wrapper in the row.
			const isPendingWrapper = !control.parentNode && control.matches(PENDING_FIELD_SELECTOR);
			if (!isPendingWrapper)
			{
				Dom.append(error, control.parentNode);
			}

			let className = 'node-settings-edit-box';
			if (field.property.Hidden)
			{
				className += ` ${HIDDEN_ROW_CLASS}`;
			}

			const row = Tag.render`
				<div class="${className}" id="row_${field.fieldName}">
					${this.renderFieldCaption(field)}
				    <div class="field-row">
				        ${control}
						${isPendingWrapper ? error : null}
						${field.fieldName === TITLE_FIELD_NAME ? `
							${this.isTemplateBlockInnerNode ? '' : `
								<a href="#" onclick="HideShow('row_activity_id'); return false;">
									${this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ID')}
								</a>
							`}
							<a href="#" onclick="HideShow('row_activity_editor_comment'); return false;">
								${this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_NODE_DESCRIPTION_LABEL')}
							</a>
						` : null}
				    </div>
				</div>
			`;

			this.syncDeletedProjectField(control, field, row);
			this.watchDeletedProjectField(control, field, row);

			return row;
		},
		async getNodeSettingsControls(requestId: number): Promise<{...}>
		{
			const documentType = copySaveInput(this.documentType);
			window.BPAShowSelector = this.showSelector;
			window.HideShow = this.hideShow;

			const compatibleTemplate = [{ Type: 'NodeWorkflowActivity', Children: [], Name: 'Template' }];
			compatibleTemplate[0].Children.push(
				this.currentBlock?.activity,
				...this.store.getAllBlockAncestors(this.currentBlock).map(({ block }) => block.activity),
			);
			const workflowParameters = this.store.template.PARAMETERS;
			const workflowVariables = this.store.template.VARIABLES;
			const workflowConstants = this.store.template.CONSTANTS;
			window.arWorkflowConstants = workflowConstants;

			if (window.CreateActivity)
			{
				const legacyTemplate = stripInputPseudoBlock(compatibleTemplate);
				window.arAllId = {};
				window.arWorkflowTemplate = legacyTemplate;
				window.rootActivity = window.CreateActivity(legacyTemplate[0]);
				window.arWorkflowParameters = workflowParameters;
				window.arWorkflowVariables = workflowVariables;
			}

			// A trigger is upgraded server-side against its own node, so its response is not a function
			// of the action type and keeps out of the memory under a null key. The memory answers at all
			// only while the legacy dialog behind an empty response is available, so a hit can never
			// leave the user without a form.
			const memorableType = this.currentBlock?.type === BLOCK_TYPES.TRIGGER
				? null
				: this.currentBlock?.activity?.Type
			;
			const isFallbackAvailable = Type.isFunction(window.CreateActivity);
			const templateContext = {
				templateId: this.store.templateId ?? 0,
				draftId: this.store.draftId ?? 0,
				...(this.store.documentType ? { authoringDocumentType: this.store.documentType } : {}),
			};

			if (isFallbackAvailable)
			{
				const remembered = settingsControlsMemory.get(memorableType, this.documentType, templateContext);
				if (remembered)
				{
					return remembered;
				}
			}

			let request = null;

			try
			{
				const { requestSettingsControls } = usePropertyDialog();
				const settingsControls = await requestSettingsControls(
					{
						documentType: this.documentType,
						activity: this.currentBlock?.activity,
						options: {
							...templateContext,
						},
						workflow: {
							workflowParameters: JSON.stringify(workflowParameters),
							workflowVariables: JSON.stringify(workflowVariables),
							workflowTemplate: JSON.stringify(compatibleTemplate),
							workflowConstants: JSON.stringify(workflowConstants),
						},
					},
					{
						onRequestStart: (xhr) => {
							request = markRaw(xhr);
							this.settingsControlsRequest = request;
						},
					},
					this.store.viewTemplateId,
				);
				if (this.isRenderCancelled(requestId))
				{
					return null;
				}
				settingsControlsMemory.remember(memorableType, documentType, settingsControls, templateContext);

				if (this.isRenderCancelled(requestId))
				{
					return null;
				}

				return settingsControls;
			}
			catch (error)
			{
				if (this.isRenderCancelled(requestId))
				{
					return null;
				}

				throw error;
			}
			finally
			{
				if (this.settingsControlsRequest === request)
				{
					this.settingsControlsRequest = null;
				}
			}
		},
		createFormData(): FormData
		{
			const id = this.currentBlock.activity.Name ?? '';
			const activity = this.currentBlock.activity.Type ?? '';
			const compatibleTemplate = [{ Type: 'NodeWorkflowActivity', Children: [], Name: 'Template' }];
			compatibleTemplate[0].Children.push(
				this.currentBlock?.activity,
				...this.store.getAllBlockAncestors(this.currentBlock).map(({ block }) => block.activity),
			);
			const { createFormData } = usePropertyDialog();

			return createFormData({
				id,
				documentType: this.documentType,
				activity,
				templateId: this.store.templateId,
				workflow: {
					parameters: this.store.template.PARAMETERS,
					variables: this.store.template.VARIABLES,
					template: compatibleTemplate,
					constants: this.store.template.CONSTANTS,
				},
				viewTemplateId: this.store.viewTemplateId,
				options: {
					templateId: this.store.templateId ?? 0,
					draftId: this.store.draftId ?? 0,
					authoringDocumentType: this.store.documentType,
				},
			});
		},
		clearDefaultTitleInput(form: ?HTMLElement): void
		{
			if (!form || !Type.isStringFilled(this.defaultTitle))
			{
				return;
			}
			const titleInput = form.querySelector('[name="title"]');
			if (titleInput && titleInput.value === this.defaultTitle)
			{
				titleInput.value = '';
			}
		},
		applyFieldPlaceholders(form: ?HTMLElement): void
		{
			if (!form)
			{
				return;
			}

			const titleInput = form.querySelector('[name="title"]');
			if (titleInput)
			{
				titleInput.placeholder = this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_NODE_NAME_PLACEHOLDER_MSGVER_1');
			}

			const commentInput = form.querySelector('[name="activity_editor_comment"]');
			if (commentInput)
			{
				commentInput.placeholder = this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_NODE_DESCRIPTION_PLACEHOLDER_MSGVER_1');
			}
		},
		async renderControls(): Promise<void>
		{
			// Warms the cache the readable layer resolves document fields from: the request is
			// memoized, so it costs nothing on repeated renders.
			if (Type.isArrayFilled(this.documentType))
			{
				documentFieldsCache.fetchFields(this.documentType);
			}

			// The markup the open builder is bound to goes away right below.
			closeExpressionBuilder();
			unmountFormVeneers(this.$refs.contentContainer);
			unmountFormVeneers(this.$refs.ruleContainer);

			this.cancelSettingsControlsRequest();
			const requestId = this.lastRenderRequestId;
			this.renderSession = this.captureFormSession();
			this.isLoading = true;
			if (this.$refs.contentContainer)
			{
				this.$refs.contentContainer.innerHTML = '';
			}

			if (this.$refs.ruleContainer)
			{
				this.$refs.ruleContainer.innerHTML = '';
			}

			this.hasErrors = false;
			this.nodeControls = [];
			// Both the form of the property map and the legacy dialog land in these containers; the lock
			// catches the controls they render later on.
			if (this.store?.isReadOnlySurface)
			{
				[this.$refs.contentContainer, this.$refs.ruleContainer]
					.filter(Boolean)
					.forEach((container) => lockReadOnlySurface(container))
				;
			}

			try
			{
				await this.loadControls(requestId);
			}
			catch (error)
			{
				if (!this.isRenderCancelled(requestId))
				{
					this.hasErrors = true;
					this.hasSettings = false;
					handleResponseError(error?.errors?.length > 0 ? error : {
						errors: [{
							message: this.loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_LOAD_ERROR'),
						}],
					});
				}
			}
			finally
			{
				this.finishCancelledRender(requestId);
			}
		},
		async loadControls(requestId: number): Promise<void>
		{
			const settingControls = await this.getNodeSettingsControls(requestId);
			if (this.isRenderCancelled(requestId))
			{
				this.finishCancelledRender(requestId);

				return;
			}

			this.useDocumentContext = Boolean(settingControls?.useDocumentContext);
			if (settingControls && Type.isArray(settingControls.controls))
			{
				this.settingsForm = Tag.render`<form id="form-settings" class="node-settings-form__general-form"></form>`;
				Dom.append(this.settingsForm, this.$refs.contentContainer);
				this.ruleSettingsForm = Tag.render`<form></form>`;
				Dom.append(this.ruleSettingsForm, this.$refs.ruleContainer);
				await this.renderNodeControls(settingControls, requestId);
			}
			else
			{
				const form = await this.renderPropertyDialog(requestId);
				if (this.isRenderCancelled(requestId))
				{
					this.finishCancelledRender(requestId);

					return;
				}

				this.settingsForm = form;
				if (this.settingsForm)
				{
					Dom.append(this.settingsForm, this.$refs.contentContainer);
					mountExpressionBuilders(this.settingsForm, { block: this.currentBlock });
					mountExpressionBuilders(this.ruleSettingsForm, { block: this.currentBlock });
					// Both copies of the form stand where they belong by now: a row is asked whether it is
					// shown, and a row outside the panel has no answer to give.
					this.collectLegacyBrokenLinkItems();
				}

				this.isLoading = false;
				this.hasSettings = Boolean(this.settingsForm);
			}

			if (!this.hasSettings || this.isSetupTemplateActivity || this.isRenderCancelled(requestId))
			{
				return;
			}

			this.settingsFormData = ajax.prepareForm(this.settingsForm).data;
			this.settingsFormTitle = this.settingsFormData.title ?? '';
			this.ruleSettingsForm.id = RULE_FORM_ID;
			Dom.addClass(this.ruleSettingsForm, RULE_FORM_ID);
		},
		finishCancelledRender(requestId: number): void
		{
			// A render superseded by a newer one leaves the loading state to it. A render
			// cancelled by the container going away has nobody to hand it over to, so the
			// skeleton has to come down here instead of standing forever.
			if (this.lastRenderRequestId === requestId && this.isFormSessionCurrent(this.renderSession))
			{
				this.isLoading = false;
			}
		},
		async renderNodeControls(settingControls: SettingsControls, requestId: number): Promise<void>
		{
			if (this.isSetupTemplateActivity && Type.isFunction(window.BizprocDesignerEnsureSetupTemplateActivity))
			{
				await window.BizprocDesignerEnsureSetupTemplateActivity();
				if (this.isRenderCancelled(requestId))
				{
					return;
				}
			}

			this.nodeControls = prepareSettingsControls(
				Type.isArray(settingControls.controls) ? settingControls.controls : [],
			);
			if (this.isSetupTemplateActivity)
			{
				const globalConstants = this.store.template.CONSTANTS ?? {};
				this.nodeControls = this.nodeControls.map((field) => {
					if (field.property?.CustomType !== 'setupTemplateActivity')
					{
						return field;
					}

					return {
						...field,
						property: {
							...field.property,
							ShowFieldLabel: false,
							Options: {
								...field.property.Options,
								globalConstants,
							},
						},
					};
				});
			}
			const brokenLinks = Type.isPlainObject(settingControls.brokenLinks)
				? settingControls.brokenLinks
				: {}
			;
			this.customControlMounts.unmount();

			// The release of the previous render belongs to that render and is spent before the next one
			// starts.
			this.releaseControlsRender?.();
			this.releaseControlsRender = null;
			this.controlsRenderContext = null;

			// One context for both points of insertion of a field: the value constructor collects its
			// sources over it, and the old value selector the owner of the form creates opens over it -
			// the same context the legacy path of this form opens it with (see onAskShowValueSelector).
			const block = this.currentBlock;
			const getNodeContext = () => ({ block });

			const controlsRenderAbort = markRaw(new AbortController());
			this.controlsRenderAbort = controlsRenderAbort;

			const render = await startSettingsControlsRenderAsync({
				documentType: this.documentType,
				fields: this.nodeControls,
				sourcesProvider: createSourcesProvider(getNodeContext),
				selectionProvider: this.createSelectionProvider?.(getNodeContext) ?? null,
				skipHiddenControls: false,
				isRenderCancelled: () => this.isRenderCancelled(requestId),
				signal: controlsRenderAbort.signal,
				resolveRendererType: () => block.activity?.Type ?? '',
				renderCustomControl: (field: NodeSettingsControl, customRenderers: Object) => {
					return this.customControlMounts.render(field, customRenderers);
				},
				onRendererCreated: (instance: Object) => {
					if (!this.isRenderCancelled(requestId))
					{
						this.rendererInstance = instance;
					}
				},
				guardForeignEvent: false,
				awaitRendererControls: true,
				awaitNextTick: null,
				onRenderFinished: () => this.onControlsRenderFinished(requestId),
				onFieldsDrawn: (nodes: Array<HTMLElement>) => this.onControlsFieldsDrawn(nodes),
				onFieldsReady: () => this.onControlsFieldsReady(requestId),
				resolveOnRelease: true,
			});

			if (this.isRenderCancelled(requestId))
			{
				render.release();
				await render.whenFinished;

				return;
			}
			this.releaseControlsRender = render.release;
			this.whenControlsFieldsReady = render.whenFieldsReady;
			void render.whenFieldsReady.then(() => {
				if (this.whenControlsFieldsReady === render.whenFieldsReady)
				{
					this.whenControlsFieldsReady = null;
				}
			});
			// Raw: the renderer gets the very context of the render, not a reactive proxy over it.
			this.controlsRenderContext = render.renderContext ? markRaw(render.renderContext) : null;

			if (render.controls)
			{
				this.layoutSettingsRows(render.controls, brokenLinks, requestId);
			}

			await render.whenFinished;
			this.mountInputDeclarationShortcuts(render, requestId);
		},
		mountInputDeclarationShortcuts(render: Object, requestId: number): void
		{
			if (!this.isRenderCancelled(requestId) && !this.store.isWriteLocked)
			{
				const unmount = mountInputShortcuts(
					this.nodeControls,
					render,
					this.nodeDefinitionId,
					() => !this.isRenderCancelled(requestId) && !this.store.isWriteLocked,
					this.makeSnapshot,
					{ activityName: this.currentBlock?.activity?.Name },
				);
				this.releaseControlsRender = () => {
					unmount();
					render.release();
				};
			}
		},
		/**
		 * The rows of the two forms out of the controls the slice handed back. Everything here is the
		 * shape of a row rather than the render of a control: the wrapper, the input listener, the split
		 * between the general form and the form of the rule, and the candidates a broken reference may
		 * belong to.
		 */
		layoutSettingsRows(controls: Object, brokenLinks: { [key: string]: string }, requestId: number): void
		{
			const settingsFragment = new DocumentFragment();
			const rulesFragment = new DocumentFragment();
			const brokenLinkCandidates = [];
			this.nodeControls.forEach((field) => {
				const control = controls[field.controlId];
				if (!control)
				{
					return;
				}

				const row = this.renderField(control, field);
				// Bound on the row: every element of the field raises its input through it, including a radio
				// of a group and a control the engine puts into the row after this layout. A pick in a dropdown
				// or in chips raises a change alone.
				Event.bind(row, 'input', this.handleFieldInput);
				Event.bind(row, 'change', this.handleFieldInput);
				this.inputListeners.push(row);

				const isGeneralRow = SETTINGS_FIELDS_IDS.has(row.id);
				Dom.append(row, isGeneralRow ? settingsFragment : rulesFragment);
				brokenLinkCandidates.push(this.buildBrokenLinkCandidate(field, row, isGeneralRow));
			});

			// Before the rows: the lists are read off the values the server sent, and the rows still
			// live in a detached fragment - a target is checked for being reachable when it is
			// pressed, not when it is collected.
			this.collectBrokenLinkItems(brokenLinks, brokenLinkCandidates);
			Dom.append(settingsFragment, this.settingsForm);
			Dom.append(rulesFragment, this.ruleSettingsForm);

			if (this.isRenderCancelled(requestId))
			{
				// The subscription already exists here - the slice made it - so a cancelled render has to
				// hand it back instead of leaving it alive until whenever the next render comes.
				this.releaseControlsRender?.();
				this.releaseControlsRender = null;
				this.controlsRenderContext = null;

				return;
			}

			this.customControlMounts.mount();
		},
		/**
		 * The tail belongs to the request that started this render.
		 */
		async onControlsRenderFinished(requestId: number = this.lastRenderRequestId): Promise<void>
		{
			try
			{
				if (this.isRenderCancelled(requestId))
				{
					return;
				}

				// A field still waiting for its type holds the renderer of the activity back until nothing
				// waits (onControlsFieldsReady); the rest of the tail does not wait for it.
				this.isRendererDeferred = [this.settingsForm, this.ruleSettingsForm].some(
					(form: ?HTMLElement) => Boolean(form?.querySelector(PENDING_FIELD_SELECTOR)),
				);
				if (!this.isRendererDeferred)
				{
					if (this.rendererInstance && Type.isFunction(this.rendererInstance.afterFormRender))
					{
						await this.callAfterFormRender();
					}

					if (this.isRenderCancelled(requestId))
					{
						return;
					}

					EventEmitter.emit('BX.Bizproc.CommonNodeSettings:onBlocksReady', {
						blocks: this.store.blocks,
					});
				}

				this.applyFieldPlaceholders(this.settingsForm);
				this.clearDefaultTitleInput(this.settingsForm);
				this.hasSettings = true;

				mountExpressionBuilders(this.settingsForm, { block: this.currentBlock });
				mountExpressionBuilders(this.ruleSettingsForm, { block: this.currentBlock });
			}
			finally
			{
				this.finishCancelledRender(requestId);
			}
		},
		/**
		 * The tail of the opening over the fields of one wave drawn after it: the same field is drawn
		 * into its wrapper or comes from the server, and the opening never saw it.
		 */
		onControlsFieldsDrawn(nodes: Array<HTMLElement>): void
		{
			nodes.forEach((node: HTMLElement) => {
				this.applyFieldPlaceholders(node);
				this.clearDefaultTitleInput(node);
				mountExpressionBuilders(node, { block: this.currentBlock });
			});
		},
		/**
		 * No field of the form waits for its type any more: the renderer the tail held back reads them all.
		 * Nothing held back answers synchronously, so the opening settles in the microtasks it always has.
		 */
		onControlsFieldsReady(requestId: number): ?Promise<void>
		{
			if (!this.isRendererDeferred)
			{
				return null;
			}

			this.isRendererDeferred = false;

			return this.callAfterFormRender().then(() => {
				if (this.isRenderCancelled(requestId))
				{
					return;
				}

				EventEmitter.emit('BX.Bizproc.CommonNodeSettings:onBlocksReady', {
					blocks: this.store.blocks,
				});
			});
		},
		async callAfterFormRender(): Promise<void>
		{
			if (!this.rendererInstance || !Type.isFunction(this.rendererInstance.afterFormRender))
			{
				return;
			}

			const activityFields = this.nodeControls.reduce((acc, field) => {
				if (field.controlId === 'title' || field.controlId === 'activity_editor_comment')
				{
					return acc;
				}

				acc[field.fieldName] = field;

				return acc;
			}, {});
			try
			{
				// The context goes as the third argument on the framework branch only: the legacy
				// branch keeps the call of two arguments it always had.
				const contextArgs = this.controlsRenderContext ? [this.controlsRenderContext] : [];
				await this.rendererInstance.afterFormRender(
					this.ruleSettingsForm,
					activityFields,
					...contextArgs,
				);
			}
			catch (error)
			{
				console.error('afterFormRender failed:', error);
			}
		},
		/**
		 * An addressing candidate for a single control row.
		 *
		 * The value is not taken from `value` alone. A control with its own renderer (`custom`) keeps
		 * the values shown to the user in the `Options` of its property: storage fields arrive in
		 * `Options.currentFieldValues`, filter conditions in `Options.conditions`, while the `value`
		 * of such a control is empty. The server sees those values through a separate property of the
		 * activity, which either has no control at all or has a hidden service one - there is nowhere
		 * to lead the user. Without reading `Options`, a reference from a storage field would address
		 * only the hidden row and would stay in the list as plain text. Only those two keys are read:
		 * the rest of `Options` belongs to the renderer, and a reference met there is written in no
		 * field of the user.
		 *
		 * The row itself stands for the owner: an id of a row repeats across the controls the server
		 * left without a `FieldName`, and a repeated id would hand the reference to a foreign row.
		 */
		buildBrokenLinkCandidate(
			field: NodeSettingsControl,
			row: HTMLElement,
			isGeneral: boolean,
		): BrokenLinkCandidate
		{
			const options = field.property.Options;
			const value = field.property.Type === CUSTOM_CONTROL_TYPE && Type.isPlainObject(options)
				? [field.value, ...CUSTOM_CONTROL_VALUE_OPTIONS.map((key) => options[key])]
				: field.value
			;

			return {
				ownerId: row,
				value,
				isGeneral,
				// A row of a hidden control has no place on the screen to lead to, while the
				// reference written in it still belongs to this block. The panel shows some of the
				// rows the server hides, and those are led to as any other.
				isNavigable: !field.property.Hidden || ROWS_SHOWN_DESPITE_HIDDEN.has(row.id),
				title: field.property.Name ?? '',
			};
		},
		/**
		 * Lays the broken references out by the block each of them is written in: a reference no row of
		 * the node claims goes to the general block, as the only place able to speak for the node as a
		 * whole. The owner is read off the value the server sent with the control and not off the DOM -
		 * a control renders on its own schedule and may not be there to read yet.
		 *
		 * The references arrive as the server sent them, keyed by themselves, or as the plain list a
		 * form that came as ready HTML was read for.
		 */
		collectBrokenLinkItems(
			brokenLinks: { [key: string]: string } | Array<string>,
			candidates: Array<BrokenLinkCandidate>,
		): void
		{
			const links = Object.values(brokenLinks);
			if (links.length === 0)
			{
				this.brokenLinkItems = emptyBrokenLinkItems();

				return;
			}

			const { owners } = resolveBrokenLinkOwners(
				links,
				candidates.map(({ ownerId, value }) => ({ ownerId, value })),
			);
			const candidateById = new Map(candidates.map((candidate) => [candidate.ownerId, candidate]));

			const generalItems = [];
			const ruleItems = [];
			links.forEach((link) => {
				// The utility answers with the very ids it was given, so every owner of a link is
				// found in the map built from the same candidates.
				const linkOwners = (owners.get(link) ?? []).map((ownerId) => candidateById.get(ownerId));

				if (linkOwners.length === 0)
				{
					generalItems.push({ link, target: null });

					return;
				}

				const generalOwners = linkOwners.filter((owner) => owner.isGeneral);
				if (generalOwners.length > 0)
				{
					generalItems.push({ link, target: this.buildBrokenLinkTarget(generalOwners, link) });
				}

				const ruleOwners = linkOwners.filter((owner) => !owner.isGeneral);
				if (ruleOwners.length > 0)
				{
					ruleItems.push({ link, target: this.buildBrokenLinkTarget(ruleOwners, link) });
				}
			});

			// The rule warning stands in the rules section of the main tab, not in the action form: a node
			// is opened on the main tab, and a warning on the second one does not reach it.
			this.brokenLinkItems = markRaw({
				[BROKEN_LINKS_SCOPES.general]: generalItems,
				[BROKEN_LINKS_SCOPES.rules]: ruleItems,
			});
		},
		/**
		 * The references the warning of the dialog names, taken off the markup it prints them in: the
		 * old warning goes away and the one of the panel takes its place, where the very same references
		 * are pressable. Until the removal the markup carries a warning per copy of the form - the copy
		 * of the main tab is cloned before it - so the removal walks over every copy, while the list is
		 * read from the first copy that has one.
		 */
		takeLegacyBrokenLinks(forms: Array<?HTMLElement>): Array<string>
		{
			return forms.reduce((links: Array<string>, form: ?HTMLElement) => {
				const formLinks = takeLegacyBrokenLinkItems(form).map(({ link }) => link);

				return links.length > 0 ? links : formLinks;
			}, []);
		},
		/**
		 * The lists of a node whose form came as ready HTML. The split between the areas is the split
		 * between the two copies of the form: the copy of the main tab holds the two rows of the node
		 * itself - its title and the comment of the editor - and the form of the rule holds everything
		 * else, which is the very split the descriptions of the controls give. A branch that keeps the
		 * whole dialog in one form has no form of a rule, so every reference of it lands in the general
		 * area.
		 */
		collectLegacyBrokenLinkItems(): void
		{
			// A node whose form carries no broken reference at all - nearly every node there is - pays
			// nothing for the lists: the candidates are the rows of both copies of the form, walked and
			// measured one by one, and with no reference to place there is nothing to walk them for.
			if (this.legacyBrokenLinks.length === 0)
			{
				this.collectBrokenLinkItems([], []);

				return;
			}

			this.collectBrokenLinkItems(this.legacyBrokenLinks, [
				...this.buildLegacyBrokenLinkCandidates(this.settingsForm, true),
				...this.buildLegacyBrokenLinkCandidates(this.ruleSettingsForm, false),
			]);
		},
		/**
		 * The addressing candidates of one copy of the form, read off its markup - the only source a
		 * form that came as ready HTML has. The title of the node and the comment of the editor are kept
		 * in the set: this panel draws both as rows of its own, unlike the forms of a construction,
		 * where a reference written in them has nowhere to lead.
		 */
		buildLegacyBrokenLinkCandidates(form: ?HTMLFormElement, isGeneral: boolean): Array<BrokenLinkCandidate>
		{
			if (!form)
			{
				return [];
			}

			const fields = collectLegacyFormFields(form, { keepNonAddressableFields: true });

			return fields.reduce((candidates: Array<BrokenLinkCandidate>, field: BrokenLinkFormField) => {
				if (field.row)
				{
					candidates.push({
						ownerId: field.row,
						value: field.value,
						isGeneral,
						isNavigable: this.isLegacyRowShown(field.row, form),
						title: field.title,
					});
				}

				return candidates;
			}, []);
		},
		/**
		 * Whether the row is shown by the form it stands in. Read off the markup between the row and the
		 * form and not off the box of the row: one of the two copies stands in a section of the panel
		 * the tab keeps hidden, where every row of it would measure as taking no place at all, while the
		 * row a jump has to step over is the one the activity itself hides.
		 */
		isLegacyRowShown(row: HTMLElement, form: HTMLElement): boolean
		{
			let node = row;
			while (node && node !== form)
			{
				if (node.hidden || Dom.style(node, 'display') === 'none')
				{
					return false;
				}

				node = node.parentElement;
			}

			return true;
		},
		buildBrokenLinkTarget(owners: Array<BrokenLinkCandidate>, link: string): ?BrokenLinkTarget
		{
			const owner = owners.find(({ isNavigable }) => isNavigable);
			if (!owner)
			{
				return null;
			}

			return {
				// The owner of a reference is the row itself: the utility is given the row as the id.
				row: owner.ownerId,
				isGeneral: owner.isGeneral,
				// A field with no caption of its own is named by the reference itself: the announcement
				// has to name the place it leads to.
				fieldTitle: Type.isStringFilled(owner.title) ? owner.title : link,
			};
		},
		goToBrokenLinkItem(item: BrokenLinkItem): void
		{
			void this.goToBrokenLinkField(item.target);
		},
		/**
		 * A warning the user has closed must not come back. The warning remembers the closing itself,
		 * but the rules section is declared through `v-if` and takes its warning down with it on the way
		 * to the rules tab - so the list of the area is emptied here, where it outlives the section.
		 */
		dismissBrokenLinks(scope: string): void
		{
			this.brokenLinkItems = markRaw({ ...this.brokenLinkItems, [scope]: [] });
		},
		// A node opened next must not be told about the references of the previous one. The only reset
		// point is cleanupFormResources(): rebuilding the settings always runs it, while the lists
		// themselves are collected only for a node whose controls the server sends.
		resetBrokenLinkItems(): void
		{
			this.brokenLinkItems = emptyBrokenLinkItems();
			this.legacyBrokenLinks = [];
		},
		/**
		 * Leads the user to the row the reference is written in: the block holding the row is opened
		 * first - a row of the rule form stands behind the preview of the rules - and only then, once
		 * the row has been rendered, the panel scrolls to it. A row still hidden has no height, and a
		 * scroll made before the render lands nowhere.
		 */
		async goToBrokenLinkField(target: BrokenLinkTarget): Promise<void>
		{
			const tabId = target.isGeneral ? NODE_SETTINGS_TABS.basic : NODE_SETTINGS_TABS.rules;
			if (this.settingsStore.selectedTabId !== tabId)
			{
				this.settingsStore.selectedTabId = tabId;
				await this.$nextTick();
			}

			const row = target.row;
			// A render that happened while the alert stood leaves its rows detached from the panel:
			// a row outside the document is nowhere to lead to, and there is nothing to say about it
			// either - the list it was pressed in belongs to a panel that is gone.
			if (!row.isConnected)
			{
				return;
			}

			// A row folded by the panel itself is unfolded before the jump: the reference is written in
			// it, and the fold is ours to undo. Rows folded by a renderer of their own stay as they are.
			if (!this.isSettingsRowReachable(row) && Dom.hasClass(row, HIDDEN_ROW_CLASS))
			{
				Dom.removeClass(row, HIDDEN_ROW_CLASS);
			}

			// Whatever keeps the row off the screen now, the press must not stay silent: it looks and
			// behaves as a button, so a jump that cannot happen is announced instead of being dropped.
			if (!this.isSettingsRowReachable(row))
			{
				LiveAnnouncer.announce(
					this.loc('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_FIELD_HIDDEN_ANNOUNCE', {
						'#FIELD#': target.fieldTitle,
					}),
				);

				return;
			}

			LiveAnnouncer.announce(
				this.loc('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_GO_TO_FIELD_ANNOUNCE', { '#FIELD#': target.fieldTitle }),
			);

			this.focusSettingsRow(row);
			this.scrollToSettingsRow(row);
			this.highlightSettingsRow(row);
		},
		// A folded row holds its height at zero and takes no box of its own: a scroll to it would land
		// nowhere.
		isSettingsRowReachable(row: HTMLElement): boolean
		{
			return row.getClientRects().length > 0;
		},
		/**
		 * The focus goes to the row itself and not to the control inside it: the value of the field and
		 * the state of the form stay untouched, while the focus stops dying together with the button -
		 * a reference of a rule is pressed in the section the tab switch destroys.
		 */
		focusSettingsRow(row: HTMLElement): void
		{
			Dom.attr(row, 'tabindex', '-1');
			row.focus({ preventScroll: true });
		},
		scrollToSettingsRow(row: HTMLElement): void
		{
			const container = this.$refs.scrollContainer;
			if (!container)
			{
				return;
			}

			// The area of this panel pins nothing over itself and declares no `scroll-padding-top`, so the
			// gap that keeps the caption of the field readable is named here.
			scrollRowIntoScrollArea(row, container, { fallbackOffset: BROKEN_LINK_SCROLL_OFFSET });
		},
		// A visual accent only: neither the value of the field nor the focus is touched.
		highlightSettingsRow(row: HTMLElement): void
		{
			this.clearSettingsRowHighlight();

			Dom.addClass(row, BROKEN_LINK_HIGHLIGHT_CLASS);
			this.highlightedRow = row;
			this.brokenLinkHighlightTimeoutId = setTimeout(
				this.clearSettingsRowHighlight,
				BROKEN_LINK_HIGHLIGHT_DURATION,
			);
		},
		clearSettingsRowHighlight(): void
		{
			if (this.brokenLinkHighlightTimeoutId)
			{
				clearTimeout(this.brokenLinkHighlightTimeoutId);
				this.brokenLinkHighlightTimeoutId = null;
			}

			if (this.highlightedRow)
			{
				Dom.removeClass(this.highlightedRow, BROKEN_LINK_HIGHLIGHT_CLASS);
				this.releaseSettingsRowFocus(this.highlightedRow);
				this.highlightedRow = null;
			}
		},
		/**
		 * A row that is no longer a target of a jump gives `tabindex` back, so that a click on its
		 * caption stops focusing a container nobody can act on. Taking the attribute off the row the
		 * focus stands on would drop the focus to the body, so such a row keeps it until it is left.
		 */
		releaseSettingsRowFocus(row: HTMLElement): void
		{
			if (document.activeElement === row)
			{
				Event.bindOnce(row, 'blur', () => Dom.attr(row, 'tabindex', null));

				return;
			}

			Dom.attr(row, 'tabindex', null);
		},
		createSettingsForm(form: HTMLElement, notRuleNodes: Array<HTMLElement>): HTMLElement
		{
			const settingsForm = form.cloneNode(true);
			const table = settingsForm.querySelector('.adm-detail-content-table');
			table.innerHTML = '';
			const tBody = Tag.render`<tbody></tbody>`;
			Dom.append(tBody, table);
			notRuleNodes.forEach((node) => Dom.append(node, tBody));

			return settingsForm;
		},
		async renderPropertyDialog(requestId: string): Promise<HTMLElement | null>
		{
			const { renderPropertyDialog } = usePropertyDialog();
			const formData = this.createFormData();
			const request = markRaw(new AbortController());
			this.settingsControlsRequest = request;
			let form = null;
			try
			{
				form = await renderPropertyDialog(
					this.$refs.ruleContainer,
					formData,
					this.store.isWriteLocked,
					request.signal,
					this.store.isReadOnlySurface,
				);
			}
			catch (error)
			{
				if (!this.isRenderCancelled(requestId))
				{
					throw error;
				}
			}
			finally
			{
				if (this.settingsControlsRequest === request)
				{
					this.settingsControlsRequest = null;
				}
			}

			if (this.isRenderCancelled(requestId))
			{
				if (form)
				{
					Dom.remove(form);
				}

				return null;
			}

			if (!form)
			{
				return null;
			}

			this.applyFieldPlaceholders(form);

			if (this.isSetupTemplateActivity)
			{
				this.clearDefaultTitleInput(form);
				// Whole dialog stays in one form here, so there is no separate rule form
				// to keep from a previously opened block.
				this.ruleSettingsForm = null;
				this.legacyBrokenLinks = this.takeLegacyBrokenLinks([form]);

				return form;
			}

			const settingsContainer = form.querySelector('.adm-detail-content-table > tbody:has(#bpastitle)');
			const notRuleNodes = settingsContainer.querySelectorAll('#id_activity_comment, :scope > tr:has(#bpastitle)');
			notRuleNodes.forEach((node) => Dom.remove(node));
			this.ruleSettingsForm = form;

			const settingsForm = this.createSettingsForm(form, notRuleNodes);
			settingsForm.name = `${settingsForm.name}_settings`;
			this.legacyBrokenLinks = this.takeLegacyBrokenLinks([this.ruleSettingsForm, settingsForm]);

			this.clearDefaultTitleInput(settingsForm);

			return settingsForm;
		},
		getDocuments(): [{ id: string, text: string }]
		{
			return this.store.getAllBlockAncestors(this.currentBlock).reduce((acc, { block }: Block) => {
				if (Type.isArrayFilled(block.activity.ReturnProperties))
				{
					block.activity.ReturnProperties.forEach((property) => {
						const id = `{=${block.id}:${property.Id}}`;

						if (property.Type === 'document')
						{
							acc.push({
								id,
								text: `${property.Name} (${block.activity.Properties.Title})`,
							});
						}
					});
				}

				return acc;
			}, []);
		},
		validateForm(formData: Object): void
		{
			if (!this.nodeControls)
			{
				return;
			}

			this.hasErrors = false;
			// Read off the node and not off the form: `activated` joins the data only after this check.
			const isNodeActivated = this.currentBlock.activity?.Activated !== 'N';
			this.nodeControls.forEach((field) => {
				const value = formData[field.fieldName];
				// Only the sign of the property map makes a field required here: `Required` is carried by the
				// fields of every activity, and the save of those is not refused on the client.
				const isSigned = field.property?.ValidateRequired === true;
				const required = isNodeActivated && isSigned;
				const escapedFieldName = field.fieldName.replaceAll(/[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~]/g, '\\$&');
				const forms = [this.ruleSettingsForm, this.settingsForm];
				// Before the named controls: empty chips have none, and the dropdown keeps its value in a hidden one.
				const box = forms.map((form) => locateFieldBox(form, field.fieldName)).find(Boolean);
				const input = box ?? forms
					.map((form) => form?.querySelector(`[name^="${escapedFieldName}"]`))
					.find(Boolean)
				;

				if (!input)
				{
					return;
				}

				const highlightElement = this.getHighlightElement(input, escapedFieldName, isSigned);

				if (required && (!value || (Type.isString(value) && value.trim() === '')))
				{
					this.hasErrors = true;

					Dom.addClass(highlightElement, 'has-error');
					if (box)
					{
						const control = locateOperableControl(box, field.fieldName);
						if (control && control.getClientRects().length > 0)
						{
							control.focus();
						}
					}
					else if (input.type !== 'hidden')
					{
						input.focus();
					}
				}
				else
				{
					Dom.removeClass(highlightElement, 'has-error');
					Dom.removeClass(input, 'has-error');
				}
			});
		},
		/**
		 * The element the frame of an empty required field goes on. An unsigned field is never framed, so
		 * nothing beyond its own input is touched.
		 */
		getHighlightElement(input: HTMLElement, escapedFieldName: string, isSigned: boolean): HTMLElement
		{
			if (!isSigned)
			{
				return input;
			}

			// A list the field framework draws as radios is one control, so the frame goes on the group.
			const radioGroup = input.closest(`[data-testid="bizproc-field-list-${escapedFieldName}"]`);
			if (radioGroup)
			{
				return radioGroup;
			}

			if (input.type !== 'hidden')
			{
				return input;
			}

			// A field waiting for its type holds its value in hidden inputs of its wrapper, and the wrapper is
			// what stands on screen in its place.
			const pendingWrapper = input.closest(PENDING_FIELD_SELECTOR);
			if (pendingWrapper)
			{
				return pendingWrapper;
			}

			// A hidden input has no box of its own, so the frame goes on the wrapper the control is drawn in.
			return input.closest(`div[id*="${escapedFieldName}"]`) ?? input;
		},
		handleFieldInput(event: InputEvent): void
		{
			if (!this.hasErrors)
			{
				return;
			}

			event.currentTarget.querySelectorAll('.has-error').forEach((node: HTMLElement) => {
				// A change takes off the frame of a dropdown or chips only: other fields keep it until an input.
				if (event.type === 'change' && !node.matches(FIELD_BOX_SELECTOR))
				{
					return;
				}

				Dom.removeClass(node, 'has-error');
			});
		},
		handleScroll(): void
		{
			EventEmitter.emit(EVENT_NAMES.SCROLL_EVENT);
		},
		onDragStart(): void
		{
			this.isDragging = true;
			if (this.$refs.scrollContainer)
			{
				const rect = this.$refs.scrollContainer.getBoundingClientRect();
				this.scrollBoundaries = {
					top: rect.top + SCROLL_ZONE,
					bottom: rect.bottom - SCROLL_ZONE,
				};
			}
			this.startAutoScroll();
		},
		onDragMove(event: BaseEvent): void
		{
			const { clientY } = event.getData();
			this.dragMouseY = clientY;
		},
		onDragEnd(): void
		{
			this.isDragging = false;
			this.scrollBoundaries = null;
			this.stopAutoScroll();
		},
		destroyRendererInstance(): void
		{
			if (this.rendererInstance && Type.isFunction(this.rendererInstance.destroy))
			{
				this.rendererInstance.destroy();
			}
			this.rendererInstance = null;
		},
		startAutoScroll(): void
		{
			this.autoScrollFrameId = requestAnimationFrame(this.processAutoScroll);
		},
		stopAutoScroll(): void
		{
			if (this.autoScrollFrameId)
			{
				cancelAnimationFrame(this.autoScrollFrameId);
				this.autoScrollFrameId = null;
			}
		},
		processAutoScroll(): void
		{
			if (!this.isDragging || !this.$refs.scrollContainer || !this.scrollBoundaries)
			{
				return;
			}

			const container = this.$refs.scrollContainer;
			const topScrollBoundary = this.scrollBoundaries.top;
			const bottomScrollBoundary = this.scrollBoundaries.bottom;

			let scrollDelta = 0;

			if (this.dragMouseY < topScrollBoundary)
			{
				scrollDelta = -SCROLL_SPEED;
			}
			else if (this.dragMouseY > bottomScrollBoundary)
			{
				scrollDelta = SCROLL_SPEED;
			}

			if (scrollDelta !== 0)
			{
				container.scrollTop += scrollDelta;
			}

			this.autoScrollFrameId = requestAnimationFrame(this.processAutoScroll);
		},
		cleanupFormResources(): void
		{
			this.cancelSettingsControlsRequest();
			this.clearSettingsRowHighlight();
			this.resetBrokenLinkItems();

			// The constructors of an activity live in the markup released below. A node switch keeps the form
			// mounted, so this is the only point that reaches them; a repeated ask must stay harmless.
			EventEmitter.emit('BX.Bizproc.Activity.unmount');

			closeExpressionBuilder();
			unmountFormVeneers(this.$refs.contentContainer);
			unmountFormVeneers(this.$refs.ruleContainer);
			this.releaseControlsRender?.();
			this.releaseControlsRender = null;
			this.controlsRenderContext = null;

			this.projectFieldStateObservers.forEach((observer: MutationObserver) => {
				observer.disconnect();
			});
			this.projectFieldStateObservers = [];

			if (this.inputListeners && this.handleFieldInput)
			{
				this.inputListeners.forEach((input) => {
					Event.unbind(input, 'input', this.handleFieldInput);
					Event.unbind(input, 'change', this.handleFieldInput);
				});
				this.inputListeners = [];
			}

			this.customControlMounts.unmount();

			if (Type.isFunction(this.rendererInstance?.destroy))
			{
				this.rendererInstance.destroy();
			}
			this.rendererInstance = null;
			this.settingsForm = null;
		},
		blurActiveElementIfNeeded(): void
		{
			setTimeout(() => {
				const activeElement = document.activeElement;
				if (activeElement && this.$refs.settingsPanel?.contains(activeElement))
				{
					activeElement.blur();
				}
			}, 150);
		},
		async onAskShowValueSelector(event: BaseEvent): void
		{
			const target = event.getTarget();
			const selector = new ValueSelector(this.store, this.currentBlock);
			const showOptions = {
				showOnlyRealProperties: event.getData().showOnlyRealProperties ?? false,
			};
			const onSelect = event.getData().onSelect ?? null;
			const value = await selector.show(target, showOptions);

			if (onSelect && value)
			{
				onSelect(
					value,
					selector.selectedItem?.getCustomData().get('property'),
				);
			}
		},
	},
	template: `
		<transition name="slide-fade">
			<div
				v-if="isVisible"
				class="node-settings-panel --common"
				:class="{ '--loading': isLoading, '--setup-template-activity': isSetupTemplateActivity }"
				ref="settingsPanel"
				data-testid="bizprocdesigner-editor-common-node-settings-panel"
			>
				<div class="node-settings-header">
					<h3 class="node-settings-title">
						{{loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_TITLE')}}
					</h3>
					<span
						class="node-settings-title-close-icon"
					data-testid="bizprocdesigner-editor-common-node-settings-close"
						@click="handleFormCancel"
					></span>
				</div>
				<slot name="header"/>
				<div class="node-settings-form__controls">
					<slot name="tabs" />
					<slot name="data-inspector-toggle" />
				</div>
				<Transition
					:css="shouldShowWithTransition"
					name="node-settings-transition"
					@after-enter="onContentShown"
				>
					<div v-show="!isLoading" class="node-settings-content" ref="scrollContainer">
						<div class="temp-block" v-show="!hasSettings && !hasErrors">
							<div class="node-settings-content_empty-block"></div>
							<p>{{loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_TEXT')}}</p>
						</div>
						<div class="temp-block" v-show="!hasSettings && hasErrors">
							<p>{{loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_LOAD_ERROR')}}</p>
						</div>
						<div class="bizprocdesigner-node-settings-sections">
							<div
								class="node-settings-form__section"
								:hidden="!isRuleHidden && !isSetupTemplateActivity"
							>
								<div class="node-settings-form__section-header">
									<div class="node-settings-form__section-header-main">
										<BIcon :name="iconSet.EDIT_M" :size="30"/>
										<span class="node-settings-form__section-title">
											{{ loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_GENERAL_SECTION_TITLE') }}
										</span>
									</div>
									<span class="node-settings-form__section-description">
										{{ loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_GENERAL_SECTION_DESCRIPTION') }}
									</span>
								</div>
								<BrokenLinksNotice
									:items="brokenLinkItems[brokenLinkScopes.general]"
									:scope="brokenLinkScopes.general"
									:goToLabel="loc('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_GO_TO_FIELD')"
									:shouldAnnounce="announcingBrokenLinkScope === brokenLinkScopes.general"
									:testIdBase="brokenLinksTestIdBase"
									@itemClick="goToBrokenLinkItem"
									@dismiss="dismissBrokenLinks(brokenLinkScopes.general)"
								/>
								<div ref="contentContainer"></div>
							</div>
							<DataViewsSection v-if="isRuleHidden && isDataViewsSectionShown" :block="block"/>
							<div
								v-if="isRuleHidden"
								class="node-settings-form__section --rules"
								:data-testid="$testId('bizprocdesigner-node-settings-rules-section')"
							>
								<div class="node-settings-form__section-header">
									<div class="node-settings-form__section-header-main">
										<BIcon :name="iconSet.DATA_READING" :size="28"/>
										<span class="node-settings-form__section-title">
											{{ loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RULE_SECTION_TITLE') }}
										</span>
									</div>
									<span class="node-settings-form__section-description">
										{{ loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RULE_SECTION_DESCRIPTION_MSGVER_1') }}
									</span>
								</div>
								<BrokenLinksNotice
									:items="brokenLinkItems[brokenLinkScopes.rules]"
									:scope="brokenLinkScopes.rules"
									:goToLabel="loc('BIZPROCDESIGNER_EDITOR_BROKEN_LINK_GO_TO_FIELD')"
									:shouldAnnounce="announcingBrokenLinkScope === brokenLinkScopes.rules"
									:testIdBase="brokenLinksTestIdBase"
									@itemClick="goToBrokenLinkItem"
									@dismiss="dismissBrokenLinks(brokenLinkScopes.rules)"
								/>
								<!-- The representation of the block travels next to the title: the form does not
								decide what of it is drawn, and a block without one passes null just as well. -->
								<slot
									name="common-node-settings-preview"
									:title="settingsFormTitle"
									:contentBlock="currentBlock?.activity?.ContentBlock ?? null"
								/>
							</div>
							<slot v-if="isRuleHidden" name="test-run-section" :blockId="block.id"/>
							<div
								class="node-settings-content__rule"
								:hidden="isRuleHidden && !isSetupTemplateActivity"
							>
								<div class="node-settings-content__rule_top">
									<span class="node-settings-content__rule_top-operator">
										{{ loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION') }}
									</span>
									<span class="node-settings-content__rule_top-description">
										{{ loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_DESCRIPTION') }}
									</span>
								</div>
								<div ref="ruleContainer"></div>
							</div>
						</div>
					</div>
				</Transition>
				<div
					v-show="isLoading || hasSettings"
					class="node-settings-footer"
				>
					<template v-if="hasSettings">
						<button
							v-if="!store.isWriteLocked"
							class="ui-btn --air ui-btn-lg --style-outline-fill-accent ui-btn-no-caps"
							:class="{ 'ui-btn-wait': isSubmitting }"
							:data-test-id="$testId('commonNodeSettingsSaveButton')"
							@click="handleFormSave"
						>
							{{loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SAVE')}}
						</button>
						<button
							class="ui-btn ui-btn-lg ui-btn-link ui-btn-no-caps"
						data-testid="bizprocdesigner-editor-common-node-settings-cancel"
							@click="handleFormCancel"
						>
							{{loc('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_CANCEL')}}
						</button>

						<div class="node-settings-document-selector" v-show="useDocumentContext">
							<BIcon
								name="document"
								:size="24"
								@click="handleDocumentSelector"
							/>
						</div>
					</template>
				</div>
			</div>
		</transition>
	`,
};
