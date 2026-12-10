import { Type, Runtime, Event, Dom } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.design-tokens';
import { TextMd, Text2Xs, Text3Xs } from 'ui.system.typography.vue';
import { BInput, InputSize, InputDesign } from 'ui.system.input.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BMenu, type MenuOptions } from 'ui.system.menu.vue';
import { Popup } from 'main.popup';
// The skin of the product tooltip: the hint of a parenthesis looks like every other hint, only the
// way it is raised differs, see showUngroupHint.
import 'ui.hint';

import { useLoc } from '../../lib/use-loc/use-loc';

import {
	loadFunctionItems,
	withFunctionArgument,
	type Section,
	type SourceItem,
} from '../../lib/expression-source/expression-source';
import {
	appendOperand,
	buildFormulaString,
	canGroupOperands,
	canRoundAt,
	describeFormulaParts,
	describeOperandParts,
	evaluateFormulaDraft,
	fitsOperandLength,
	groupOperands,
	isCanonicalDraft,
	isSingleTerm,
	recognizeFieldValue,
	removeOperand,
	setOperand,
	setRoundSign,
	setSign,
	ungroupOperands,
	isSourceReference,
	omitsGroupParens,
	CALC_OP,
	CALC_OPERATIONS,
	FORMULA_PART,
	MAX_CHAIN_OPERANDS,
	PREVIEW_KIND,
	PREVIEW_WARNING,
	type FormulaDraft,
	type FormulaGroup,
	type FormulaPart,
} from '../../lib/formula-assembler/formula-assembler';
import { FormulaParts, parenDepthClass } from '../formula-parts/formula-parts';
import { FormulaTree, TREE_ACTION } from '../formula-tree/formula-tree';
import { EntityPicker } from '../../lib/entity-picker/entity-picker';
import {
	addArgumentAt,
	buildCallTreeString,
	canGrowTree,
	clearNodeAt,
	emptyNode,
	getNodeAt,
	insertCallAt,
	isCompleteTree,
	isExpressibleTree,
	removeArgumentAt,
	renameCallAt,
	setTermAt,
	termNode,
	unwrapCallAt,
	wrapInCallAt,
	FN_NODE,
	MAX_TREE_DEPTH,
	type FnNode,
} from '../../lib/function-tree/function-tree';
import {
	getApplicableModifiers,
	isSourceTypeKnown,
	findModifierById,
	applyModifier,
	MODIFIERS,
	type SourceTypes,
} from '../../lib/modifier-catalog/modifier-catalog';

import './expression-builder-body.css';

export type ExpressionBuilderMode = 'functions' | 'calculator' | 'modification';

export const EXPRESSION_BUILDER_MODES: { [key: string]: ExpressionBuilderMode } = Object.freeze({
	functions: 'functions',
	calculator: 'calculator',
	modification: 'modification',
});

export type FunctionsMode = 'tree' | 'insert';

/**
 * The two ways the Functions mode works, see the `functionsMode` prop: the tree the window assembles
 * by clicks, and the bare insertion of a call for a host that owns the formula field itself.
 */
export const FUNCTIONS_MODE: { [key: string]: FunctionsMode } = Object.freeze({
	tree: 'tree',
	insert: 'insert',
});

/**
 * A chain the window works with: canonical to the model, and no longer than the ceiling above. The
 * two halves are one rule and not a guard on the button alone - a chain the window will not grow is
 * a chain it will not open either, see prefillFromValue: a value the window would neither apply nor
 * read back is shown as it is and rewritten by nothing, the way any unreadable value is.
 */
const isExpressibleChain = (draft: mixed): boolean => {
	return isCanonicalDraft(draft) && draft.operands.length <= MAX_CHAIN_OPERANDS;
};

/**
 * How many parts one operand of the chain adds to the highlight, taken from the widest chain of the
 * ceiling length there is: fifty references padded in every gap the grammar allows, laid out in
 * twenty-five groups, was measured at 849 parts. It splits into thirteen parts per reference (the
 * two braces, the object, the field, both modifiers, the `>` and the six fillers between them),
 * three per sign and one group parenthesis per operand. The value a part more would have to be is
 * past the parse already, so 849 is the widest a chain can get and 18 per operand is the nearest
 * budget above it.
 */
const MAX_PARTS_PER_OPERAND = 18;

/**
 * How many parts a value may be shown in. Every part is an element of the document, and the length
 * the parse reads back allows a value of some five hundred operands - around two thousand parts
 * built and mounted at once for a value the window does not open as a chain anyway, see
 * isExpressibleChain. Past the ceiling the value is shown as it is, in the one filler part.
 *
 * Derived from the ceiling of the chain and not chosen on its own: what the window paints in full
 * is what it can also assemble, so moving MAX_CHAIN_OPERANDS moves this along with it and the two
 * cannot drift apart. Nothing a chain of the ceiling length can be assembled of falls out of the
 * highlight - the budget above is the widest one operand of such a chain was measured to be, and
 * the test of the window guards the margin between the two.
 */
const MAX_HIGHLIGHT_PARTS = MAX_CHAIN_OPERANDS * MAX_PARTS_PER_OPERAND;

/**
 * The mode a saved value belongs to: a reference with an output modifier is what the modification
 * mode assembles, a chain the window expresses is what the calculator assembles, and a bare
 * reference is what a chain grows out of - the calculator takes it as its first operand. Everything
 * else - a function call, a hand-written expression, a chain past the ceiling of operands, an empty
 * value - starts in functions.
 *
 * The answer is the one the window itself opens on, and it has to stay that: a host that owns the
 * mode chooses by this and hands the choice back to the window, so a mode of its own would leave the
 * host naming one mode while the window has the state of another ready, see prefillFromValue.
 */
export function resolveExpressionMode(value: string): ExpressionBuilderMode
{
	const recognized = recognizeFieldValue(value);

	if (recognized.kind === 'reference')
	{
		return recognized.modifier
			? EXPRESSION_BUILDER_MODES.modification
			: EXPRESSION_BUILDER_MODES.calculator;
	}

	if (recognized.kind === 'draft')
	{
		return isExpressibleChain(recognized.draft)
			? EXPRESSION_BUILDER_MODES.calculator
			: EXPRESSION_BUILDER_MODES.functions;
	}

	return EXPRESSION_BUILDER_MODES.functions;
}

// Which operand is open in its field right now: the chain shows a chip for every other one.
type EditedOperand = ?number;

// One sign of the chain: the gap of that index between two neighbouring operands.
type SignView = {
	index: number,
	// What stands in the chain: the infix operator, or the display sign of an operation without one.
	text: string,
	ariaLabel: string,
	isRound: boolean,
	testId: string,
};

/**
 * One parenthesis of the chain. The pair of a group is a control that takes the group off; the pair
 * of a rounding call only shows how far the call reaches and is no control at all: rounding is
 * taken off by changing the operation of its own sign. Where the assembly leaves the parentheses of
 * a group out because the call already stands on both of its boundaries, the one pair written is
 * the pair of the group - the role and the name go to it, see groupOpenings.
 */
type BracketView = {
	key: string,
	text: string,
	isGroup: boolean,
	// The name of a group parenthesis; a parenthesis of a call is hidden from the reader instead.
	ariaLabel: ?string,
	// The operand the click hands over to ungroupOperands; a parenthesis of a call hands none.
	ungroupAt: ?number,
	// The rounding this parenthesis belongs to: after the closing one stand its sign and then the
	// button that takes the rounding off. `null` for a parenthesis of a group.
	roundSignIndex: ?number,
	// The class of the nesting cycle the pair is painted with, see withBracketDepth.
	depthClass: string,
	testId: string,
};

type OperandView = {
	index: number,
	label: string,
	name: string,
	canPickSource: boolean,
	// The canonical value of the operand, split into the roles it is painted by. What the reader of
	// the screen hears instead is the readable title, see chipAriaLabel.
	chipParts: Array<FormulaPart>,
	chipAriaLabel: string,
	removeLabel: string,
	// The sign of the gap before the operand; the first operand of the chain has none.
	sign: ?SignView,
	// The parentheses that stand right before and right after the operand, in the order the
	// assembled string carries them.
	openBrackets: Array<BracketView>,
	closeBrackets: Array<BracketView>,
	// Whether the operand is inside the range picked in the selection mode.
	isSelected: boolean,
	testId: string,
	chipTestId: string,
	pickSourceTestId: string,
};

// The chain the calculator opens with: one empty operand and no sign at all. It is also what is
// left once the last operand is removed (see removeOperandAt) - the chain always shows an operand,
// and longer chains are grown from here.
const initialDraft = (): FormulaDraft => ({ operands: [''], signs: [], groups: [] });

// What stands in for an operand that is not ready yet while the chain is measured against the
// limits of the parse: the shortest term there is, so what is measured is the chain and not the
// text half-typed into one of its operands (see canAddOperand).
const PROBE_TERM = '0';

// How many decimal places a rounding starts with. The call needs the number to say anything at all,
// and an empty one would leave the chain unconfirmable right after a click that did nothing wrong;
// two decimals is what money is written in, and the operand is an ordinary chip to change.
const ROUND_PRECISION_DEFAULT = '2';

// The one element under the mode chips: it describes the chip of the current mode and only it -
// the hint tells what that mode does, and a description put on the group itself is what NVDA and
// JAWS announce unevenly. See the template.
const MODE_HINT_ID = 'bizprocdesigner-expression-builder-mode-hint';

// A section is named by the title above it: the group of mode chips by the one, the formula
// section by the other.
const MODES_TITLE_ID = 'bizprocdesigner-expression-builder-modes-title';
const FORMULA_TITLE_ID = 'bizprocdesigner-expression-builder-formula-title';

// The hint that explains why the modifier chip is disabled, see the template.
const NO_MODIFIERS_HINT_ID = 'bizprocdesigner-expression-builder-no-modifiers';

// The hint that explains why the picked range cannot be grouped, see the template.
const GROUP_BLOCK_HINT_ID = 'bizprocdesigner-expression-builder-calc-group-block';

// The hint that explains why the chain cannot be applied, see the template.
const CALC_BLOCK_HINT_ID = 'bizprocdesigner-expression-builder-calc-block';

// The hint that explains why the tree cannot be applied, see the template.
const TREE_BLOCK_HINT_ID = 'bizprocdesigner-expression-builder-tree-block';

// The tooltip of a group parenthesis: the layer itself and the element inside it that the
// parenthesis is described by, see showUngroupHint.
const UNGROUP_HINT_POPUP_ID = 'bizprocdesigner-expression-builder-ungroup-hint-popup';
const UNGROUP_HINT_ID = 'bizprocdesigner-expression-builder-ungroup-hint';
const HINT_POPUP_CLASS = 'ui-hint-popup';
const HINT_CONTENT_CLASS = 'ui-hint-content';

// The chain and the parentheses of its groups: a parenthesis looks for the other one of its pair
// among the parentheses of the same chain, see showGroupPair.
const CHAIN_CLASS = 'bizprocdesigner-expression-builder__chips';
const GROUP_BRACKET_CLASS = 'bizprocdesigner-expression-builder__group-bracket';
const PAIRED_BRACKET_CLASS = '--paired';

type ModeItem = {
	id: ExpressionBuilderMode,
	title: string,
	icon: string,
	// What the mode does, shown under the mode chips.
	hint: string,
	// How the formula of the mode is worked with, shown under the formula block.
	note: string,
	noteTestId: string,
};

const isSameTreePath = (one: ?Array<number>, other: ?Array<number>): boolean => {
	return Type.isArray(one)
		&& Type.isArray(other)
		&& one.length === other.length
		&& one.every((step: number, at: number) => step === other[at])
	;
};

function matchModifierId(modifierText: ?string): ?string
{
	if (!Type.isStringFilled(modifierText))
	{
		return null;
	}

	const normalized = modifierText.trim().toLowerCase();
	const modifier = MODIFIERS.find(
		(item) => item.id === normalized || item.nameInCode.toLowerCase() === normalized,
	);

	return modifier?.id ?? null;
}

/**
 * A chip of the value chain: its body opens the layer that fills it (the source list, the modifier
 * menu), the clear button empties it. Every chip of the window is this one - the source and the
 * modifier here, the calculator operands later - so the chain reads the same everywhere.
 *
 * Two buttons and not the design-system chip: its own clear is an icon without an accessible name of
 * its own, while clearing must be a control a screen reader can find and name.
 *
 * @vue/component
 */
const FormulaChip = {
	name: 'ExpressionBuilderFormulaChip',
	components: { BIcon, FormulaParts, BxTextMd: TextMd },
	props:
	{
		// A value shown as one label: the readable title of a source, the name of a modifier. A chip
		// that holds a value of the workflow shows it by its parts instead, see below.
		text:
		{
			type: String,
			default: '',
		},
		/**
		 * The value of the chip split into the typed parts of the formula: every part is painted by
		 * its own role, so a reference with a modifier reads inside one chip the way it reads in the
		 * formula. Parts and a label are the two ways one chip shows a value, and never both at once.
		 *
		 * @type Array<FormulaPart>
		 */
		parts:
		{
			type: Array,
			default: () => [],
		},
		// Shown instead of an empty text, as the placeholder of a field does.
		placeholder:
		{
			type: String,
			default: '',
		},
		// Names the readonly chip as well: it is a scrollable region of its own (see expression-builder-body.css) and
		// takes the focus so that its value can be scrolled from the keyboard, so it needs a name -
		// its own one, the title of the section around it already names the section.
		ariaLabel:
		{
			type: String,
			default: '',
		},
		// Names the element that explains the state of the chip: the hint of a disabled chip.
		ariaDescribedby:
		{
			type: String,
			default: '',
		},
		// What the body of the chip opens, for a reader: the standard selector of the product is a
		// dialog, so a chip that opens one says so.
		ariaHaspopup:
		{
			type: String,
			default: '',
		},
		// What a chip showing a label holds, in the vocabulary of the formula parts (FORMULA_PART):
		// it paints the label in the same palette the parts are painted with. A chip that shows
		// parts needs none: every part of it carries its own role.
		kind:
		{
			type: String,
			default: '',
		},
		// A filled label is what turns the clear button on: it is also its accessible name.
		clearLabel:
		{
			type: String,
			default: '',
		},
		// Marks the chip as one of those a rounding sign of the chain reaches over, see showSignScope.
		highlighted:
		{
			type: Boolean,
			default: false,
		},
		// Marks a chip the range being picked may still take in, see isOperandGroupable: in the
		// range-selection mode the outline of such a chip is the accent one, so what is left to
		// choose is seen before the click and not after it.
		groupable:
		{
			type: Boolean,
			default: false,
		},
		/**
		 * Turns the chip into a toggle: in the range-selection mode its body does not open a layer
		 * but adds the operand to the range and takes it back out. The pressed state is what says
		 * so: a chip told apart by its color alone says nothing to a screen reader.
		 */
		toggle:
		{
			type: Boolean,
			default: false,
		},
		pressed:
		{
			type: Boolean,
			default: false,
		},
		disabled:
		{
			type: Boolean,
			default: false,
		},
		// The chip only shows its value: no layer to open, nothing to clear, so it is no control at
		// all and must not be one for a screen reader either.
		readonly:
		{
			type: Boolean,
			default: false,
		},
		testId:
		{
			type: String,
			default: '',
		},
	},
	emits: ['click', 'clear'],
	setup(): Object
	{
		return { Outline };
	},
	computed:
	{
		isEmpty(): boolean
		{
			return this.parts.length === 0 && !Type.isStringFilled(this.text);
		},
		// The placeholder of an empty chip; a chip showing parts never gets here.
		label(): string
		{
			return this.isEmpty ? this.placeholder : this.text;
		},
		// The kind belongs to the value, so an empty chip has none: its own muted color stays the one
		// the placeholder is shown in.
		kindClass(): ?string
		{
			return (this.isEmpty || !Type.isStringFilled(this.kind)) ? null : `--${this.kind}`;
		},
	},
	methods:
	{
		// The control the layer belongs to: it carries aria-haspopup / aria-expanded and takes the
		// focus back when the layer closes. The wrapper around it would mean nothing to a reader.
		getTriggerElement(): ?HTMLElement
		{
			return this.$refs.body ?? null;
		},
	},
	template: `
		<span
			class="bizprocdesigner-expression-builder-chip"
			:class="[kindClass, {
				'--empty': isEmpty,
				'--disabled': disabled,
				'--scope': highlighted,
				'--selected': pressed,
				'--groupable': groupable,
			}]"
		>
			<span
				v-if="readonly"
				class="bizprocdesigner-expression-builder-chip__value"
				role="group"
				tabindex="0"
				:aria-label="ariaLabel || null"
				:data-testid="testId || null"
			>
				<BxTextMd tag="span" className="bizprocdesigner-expression-builder-chip__text">
					<FormulaParts v-if="parts.length" :parts="parts"/>
					<template v-else>{{ label }}</template>
				</BxTextMd>
			</span>
			<template v-else>
				<button
					ref="body"
					type="button"
					class="bizprocdesigner-expression-builder-chip__body"
					:disabled="disabled"
					:aria-label="ariaLabel || null"
					:aria-describedby="ariaDescribedby || null"
					:aria-haspopup="ariaHaspopup || null"
					:aria-pressed="toggle ? String(pressed) : null"
					:data-testid="testId || null"
					@click="$emit('click')"
				>
					<BxTextMd tag="span" className="bizprocdesigner-expression-builder-chip__text">
						<FormulaParts v-if="parts.length" :parts="parts"/>
						<template v-else>{{ label }}</template>
					</BxTextMd>
				</button>
				<button
					v-if="clearLabel"
					type="button"
					class="bizprocdesigner-expression-builder-chip__clear"
					:aria-label="clearLabel"
					:data-testid="testId ? testId + '-clear' : null"
					@click="$emit('clear')"
				>
					<BIcon :name="Outline.CIRCLE_CROSS" :size="20" color="currentColor" aria-hidden="true"/>
				</button>
			</template>
		</span>
	`,
};

/**
 * Everything the value constructor shows: the assembled formula, the mode switch, the three mode
 * panels and the footer. Kept apart from the popup around it ({@see ExpressionBuilder}) so a host
 * with a window of its own — the data view "modify value" dialog — embeds the same body instead of
 * a second implementation of it.
 *
 * A host that drives the mode itself passes `mode` (the own switch is then not drawn) and takes the
 * value through `applyOnChange` (the own footer is then not drawn either).
 */
// @vue/component
export const ExpressionBuilderBody = {
	name: 'ExpressionBuilderBody',
	components: {
		Chip,
		UiButton,
		BInput,
		BMenu,
		BIcon,
		FormulaChip,
		FormulaTree,
		BxTextMd: TextMd,
		BxText2Xs: Text2Xs,
		BxText3Xs: Text3Xs,
	},
	// The nodes of the tree put their own buttons down here, see registerTreeNode: a recursive
	// component cannot be addressed through $refs, and the owner of the state has to move the focus
	// onto a node of it.
	provide(): Object
	{
		return { registerTreeNode: this.registerTreeNode };
	},
	props:
	{
		initialValue:
		{
			type: String,
			default: '',
		},
		/** Mode owned by the host: a filled one replaces the own switch, null keeps it. */
		mode:
		{
			type: String,
			default: null,
		},
		/**
		 * The sections of the source list, ready made: the window owns no source of its own and
		 * shows what the host gives it, headings and all. A host that has them at hand passes them
		 * here; one that has to collect them passes `sourcesProvider` instead, and the two are never
		 * passed together — a filled list is the answer, and nothing is collected for it. Neither of
		 * the two means a window with no source to offer, which is a state of its own and no error.
		 *
		 * @type ?Array<Section>
		 */
		sourceSections:
		{
			type: Array,
			default: null,
		},
		/**
		 * Collects the sections of the source list, once per window and not before that list is first
		 * shown: the sources of a host are worth a walk of its own — the schema of a workflow, a
		 * request for the fields of a document — and a window that opens on the functions shows none
		 * of them until the entry into the list.
		 *
		 * Gives the sections back, a promise of them, or — for a host whose sections are ready in
		 * parts — what is ready now along with a promise of the next stage, which answers the same
		 * way again: so a host with several sources of its own hands each one over as soon as it is
		 * there, and the chain ends on the stage that answers with the sections themselves. What a
		 * stage brought is shown before the wait for the next one starts, and every stage replaces
		 * the set whole — a host repeats in it what it has already given.
		 *
		 * Collecting fails in one state, whichever way the failure comes: a promise that rejects, a
		 * throw out of the provider itself and an answer that is no list of sections all leave the
		 * list saying so, instead of any of them passing for a host with nothing to offer. What the
		 * stages before published stays on the screen next to that state.
		 *
		 * @type ?() => Answer, where Answer is
		 *   Array<Section>
		 *   | Promise<Answer>
		 *   | { sections: Array<Section>, pending: Promise<Answer> }
		 */
		sourcesProvider:
		{
			type: Function,
			default: null,
		},
		/**
		 * Lets the window name the values of `sourceSections` on the chips: a value the host handed
		 * in outright wears the title of its item instead of the reference behind it. Off unless the
		 * host says otherwise — the sections it brought are the host's, see loadedSourceItems. Says
		 * nothing about the sections `sourcesProvider` collects: those the window names always.
		 */
		allowSourceSectionLabels:
		{
			type: Boolean,
			default: false,
		},
		/** Emit `apply` on every assembled value instead of drawing the own footer. */
		applyOnChange:
		{
			type: Boolean,
			default: false,
		},
		/**
		 * The source the formula is about, as a reference. A host that binds the formula to something
		 * — the data view dialog binds it to a column — passes it, and every mode starts from it
		 * instead of from nothing. Empty for a host where the formula is about nothing in particular.
		 * A bound source is also fixed: modification applies to it and offers no source to pick.
		 */
		boundSource:
		{
			type: String,
			default: '',
		},
		/** Types of `boundSource` when the host knows them — what the modifier chips are filtered by. */
		boundSourceTypes:
		{
			type: Object,
			default: (): SourceTypes => ({ type: null, baseType: null }),
		},
		/**
		 * Types of the value the field already holds, as the host knows them. The set of modifiers
		 * follows the type of the value, and the lists that carry types are collected on the first
		 * pick of a source - so without this a saved value would open with an unknown type and the
		 * mode would offer every modifier there is. A host that cannot tell the type passes none.
		 */
		initialValueTypes:
		{
			type: Object,
			default: (): SourceTypes => ({ type: null, baseType: null }),
		},
		/**
		 * Names of the functions the host accepts — a host that takes only part of the catalog, as the
		 * data view does, passes them and the rest are not offered. `null` is the whole catalog.
		 */
		allowedFunctions:
		{
			type: Array,
			default: null,
		},
		/**
		 * The source picker of the host: called with the element the pick was started from and
		 * answering with the canonical reference of the picked source, or with `null` when nothing was
		 * picked. A host that already has one - the editor, where the same selector opens from every
		 * field - passes it, so the choice of a source looks the same inside the window and outside
		 * it. Without it the window picks from the sections it was given.
		 *
		 * The second argument is the `onOpen` of the window: a host that opens a dialog of its own
		 * hands it the way to close that dialog, and the window closes it on the way out the same way
		 * it closes its own list, see pickSourceValue and beforeUnmount. A host that ignores the
		 * argument keeps its dialog to itself.
		 */
		sourcePicker:
		{
			type: Function,
			default: null,
		},
		/**
		 * How the Functions mode works. `tree` assembles the call by clicks: the formula is a tree of
		 * slots and the window owns the whole value. `insert` puts the call of the picked function into
		 * the field as it is and leaves its arguments to be typed - what a host with a formula field of
		 * its own needs, since there the window writes into a field it does not own (see the data view
		 * dialog).
		 */
		functionsMode:
		{
			type: String,
			default: FUNCTIONS_MODE.tree,
			validator: (value: string): boolean => Object.values(FUNCTIONS_MODE).includes(value),
		},
	},
	emits: ['apply', 'close'],
	setup(): Object
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			Outline,
			ChipSize,
			InputSize,
			InputDesign,
			AirButtonStyle,
			ButtonSize,
			EXPRESSION_BUILDER_MODES,
			CALC_OP,
			FORMULA_PART,
			MODE_HINT_ID,
			MODES_TITLE_ID,
			FORMULA_TITLE_ID,
			NO_MODIFIERS_HINT_ID,
			GROUP_BLOCK_HINT_ID,
			CALC_BLOCK_HINT_ID,
			TREE_BLOCK_HINT_ID,
		};
	},
	data(): {
		currentMode: ExpressionBuilderMode,
		draft: FormulaDraft,
		editingOperand: EditedOperand,
		modifierSource: string,
		modifierSourceTypes: SourceTypes,
		isEditingModifierSource: boolean,
		modifierId: ?string,
		functionItems: Array<SourceItem>,
		providedSections: Array<Section>,
		isLoadingFunctions: boolean,
		hasFunctionsError: boolean,
		functionsLoaded: boolean,
		hasSourcesError: boolean,
		openSignIndex: ?number,
		operationMenuBindElement: ?HTMLElement,
		scopeSignIndex: ?number,
		isSelectingGroup: boolean,
		groupSelection: ?FormulaGroup,
		functionTree: FnNode,
		editingTreePath: ?Array<number>,
		hasUnexpressedValue: boolean,
		}
	{
		return {
			currentMode: EXPRESSION_BUILDER_MODES.functions,
			draft: initialDraft(),
			editingOperand: null,
			modifierSource: '',
			modifierSourceTypes: { type: null, baseType: null },
			isEditingModifierSource: false,
			modifierId: null,
			functionItems: [],
			providedSections: [],
			isLoadingFunctions: false,
			hasFunctionsError: false,
			functionsLoaded: false,
			hasSourcesError: false,
			openSignIndex: null,
			operationMenuBindElement: null,
			scopeSignIndex: null,
			isSelectingGroup: false,
			groupSelection: null,
			functionTree: emptyNode(),
			editingTreePath: null,
			hasUnexpressedValue: false,
		};
	},
	computed:
	{
		activeMode(): ExpressionBuilderMode
		{
			return Type.isStringFilled(this.mode) ? this.mode : this.currentMode;
		},
		hasOwnModeSwitch(): boolean
		{
			return !Type.isStringFilled(this.mode);
		},
		modes(): Array<ModeItem>
		{
			return [
				{
					id: EXPRESSION_BUILDER_MODES.functions,
					title: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODE_FUNCTIONS'),
					icon: Outline.FUNCTION,
					hint: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_HINT'),
					// The note tells what to do with the formula, and the two ways of this mode are two
					// different things to do: click the parts of the tree, or pick a call to insert.
					note: this.functionsMode === FUNCTIONS_MODE.tree
						? this.getMessage(
							'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_HINT',
							{ '#LIMIT#': String(MAX_TREE_DEPTH) },
						)
						: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_INSERT_HINT'),
					noteTestId: this.functionsMode === FUNCTIONS_MODE.tree
						? 'bizprocdesigner-expression-builder-functions-tree-hint'
						: 'bizprocdesigner-expression-builder-functions-insert-hint',
				},
				{
					id: EXPRESSION_BUILDER_MODES.modification,
					title: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODE_MODIFICATION'),
					icon: Outline.ARROW_RIGHT_M,
					hint: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_HINT'),
					note: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_TYPE_HINT'),
					noteTestId: 'bizprocdesigner-expression-builder-modifier-type-hint',
				},
				{
					id: EXPRESSION_BUILDER_MODES.calculator,
					title: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODE_CALCULATOR'),
					icon: Outline.DIGITS_123,
					hint: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_HINT'),
					note: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_CHAIN_HINT'),
					noteTestId: 'bizprocdesigner-expression-builder-calc-chain-hint',
				},
			];
		},
		currentModeItem(): ?ModeItem
		{
			return this.modes.find((mode) => mode.id === this.activeMode) ?? null;
		},
		currentModeHint(): string
		{
			return this.currentModeItem?.hint ?? '';
		},
		currentModeNote(): string
		{
			return this.currentModeItem?.note ?? '';
		},
		currentModeNoteTestId(): ?string
		{
			return this.currentModeItem?.noteTestId ?? null;
		},
		/**
		 * The operations as the window shows them, with the two signs each of them stands by. The
		 * chain stands for the expression, so it shows the infix operator; the menu names the
		 * operations, so it shows the typographic sign of every one. Rounding has no infix operator
		 * at all, and its rounding sign is the one sign that stands in both places - and in neither assembled
		 * string, which is built from `symbol` alone (see buildFormulaString).
		 */
		operations(): Array<{ id: string, title: string, chainSign: string, menuSign: string }>
		{
			return CALC_OPERATIONS.map((operation) => ({
				id: operation.id,
				title: this.getMessage(operation.labelKey),
				chainSign: operation.symbol ?? operation.displaySymbol,
				menuSign: operation.displaySymbol ?? operation.symbol,
			}));
		},
		// Every gap of the chain has a sign of its own, and every sign is a control of its own.
		signViews(): Array<SignView>
		{
			return this.draft.signs.map((signId: string, index: number) => {
				const operation = this.operations.find((item) => item.id === signId) ?? null;
				const title = operation?.title ?? '';

				return {
					index,
					text: operation?.chainSign ?? title,
					// A bare symbol says nothing to a screen reader, so the sign is named after its
					// operation and its place in the chain: every sign offers the same operations,
					// and named after the operation alone they would all be called the same.
					ariaLabel: this.getMessage(
						'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERATION_ARIA',
						{ '#NUMBER#': String(index + 1), '#OPERATION#': title },
					),
					isRound: signId === CALC_OP.round,
					testId: `bizprocdesigner-expression-builder-sign-${index}`,
				};
			});
		},
		// The one menu of the window is open on exactly one sign, or on none at all.
		isOperationMenuShown(): boolean
		{
			return this.openSignIndex !== null;
		},
		/**
		 * The operands a shown rounding scope covers, or none while no scope is shown. A rounding
		 * takes as its argument the one term standing right before it (see roundArgumentStart), so
		 * that term is what the sign marks while it is hovered or focused - one value, or the whole
		 * of the group the rounding takes. The mark is the main way the reach of a rounding is seen.
		 */
		roundScope(): ?FormulaGroup
		{
			const index = this.scopeSignIndex;

			if (index === null || this.signViews[index]?.isRound !== true)
			{
				return null;
			}

			return { from: this.roundArgumentStart(index), to: index };
		},
		operationMenuOptions(): MenuOptions
		{
			return {
				bindElement: this.operationMenuBindElement,
				width: 220,
				// main.popup always gives the container role="dialog", so the menu needs its own name.
				ariaLabel: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_MENU_LABEL'),
				// The menu is a popup of its own in document.body, outside the window container the
				// window trap loops Tab inside, so without a trap around the menu itself its items
				// are unreachable from the keyboard. Closing it returns the focus to the button of
				// the sign that opened it - the element itself and not its index, which the closing
				// has already cleared. initialFocus: true is the first tabbable item of the menu.
				focusTrap: {
					initialFocus: true,
					restoreFocus: () => this.operationMenuBindElement,
				},
				autoHideHandler: this.shouldOperationMenuAutoHide,
				items: this.operations.map((operation) => this.buildOperationItem(operation)),
			};
		},
		/** Function names are lowercase on both sides, but the server compares them case-insensitively. */
		offeredFunctionItems(): Array<SourceItem>
		{
			if (!Type.isArray(this.allowedFunctions))
			{
				return this.functionItems;
			}

			const allowed = new Set(this.allowedFunctions.map((name) => String(name).toLowerCase()));

			return this.functionItems.filter((item) => allowed.has(item.title.toLowerCase()));
		},
		// A load failure is told apart from a portal without functions: the list must not pass an
		// empty result off as the answer when it never got one.
		functionsErrorText(): string
		{
			return this.hasFunctionsError
				? this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_LOAD_ERROR')
				: '';
		},
		// The same failure the function list has, and told apart from a host with nothing to offer for
		// the same reason: an answer that never arrived must not pass for an empty one.
		sourcesErrorText(): string
		{
			return this.hasSourcesError
				? this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_SOURCES_LOAD_ERROR')
				: '';
		},
		// Whichever of the two inputs the host filled, see ensureSourcesLoaded; neither of them means
		// a window with no source to offer.
		visibleSourceSections(): Array<Section>
		{
			return this.sourceSections ?? this.providedSections;
		},
		/**
		 * The collected sources by their value: the chain asks for a label once per operand, and a
		 * walk over every section per operand is what that costs otherwise. Rebuilt when the sections
		 * arrive and never before - the map reads what the window already has and starts no
		 * collection of its own, see findLoadedSourceItem.
		 *
		 * What the provider collected is always read; the sections a host handed in outright are read
		 * only when that host allows it, see allowSourceSectionLabels. A value found here loses its
		 * reference on the chip and wears a title instead, and that is a naming not every host asks
		 * for - the value modifier of the data view brings its columns in itself and shows
		 * `{=Column:CODE}` as written, so by default what the host brought stays the host's. A host
		 * whose titles are the better name - the fields of a form know theirs before the window opens -
		 * turns the naming on, and then a value is named the same whichever of the two inputs it came
		 * from.
		 *
		 * With the naming on the map reads what the list itself shows, precedence and all: naming a
		 * value the list does not offer would be a rule of its own, free to drift away from the list.
		 *
		 * The section an item is first found in wins, as the walk over the three lists did: a document
		 * field stands for a value before a schema source, and a schema source before a system
		 * variable.
		 */
		loadedSourceItems(): Map<string, SourceItem>
		{
			const items = new Map();
			const namedSections = this.allowSourceSectionLabels
				? this.visibleSourceSections
				: this.providedSections;

			for (const section of namedSections)
			{
				for (const item of section.items)
				{
					if (!items.has(item.value))
					{
						items.set(item.value, item);
					}
				}
			}

			return items;
		},
		/**
		 * Everything the chain needs about its operands, in order: every operand reads the same way
		 * and keeps its own name in every label, see buildOperandView.
		 *
		 * A view is built once for the state it belongs to and kept for as long as that state holds:
		 * a keystroke rebuilds the operand it lands in and leaves the rest of the chain alone - both
		 * the parse behind every other chip and, since those views stay the same objects, the
		 * re-render of every other chip. Everything a view is built from besides the text of its own
		 * operand belongs to the chain as a whole, and that is what the memo is dropped by, see
		 * keptOperandViews.
		 *
		 * The memo is written where it is owned and not from here: a computed property has to read
		 * as one, see rememberOperandViews.
		 */
		operandViews(): Array<OperandView>
		{
			return this.withBracketDepth(this.rememberOperandViews());
		},
		// The value of the one operand open in its field: the field writes into the model through it.
		editedOperandValue: {
			get(): string
			{
				return this.editingOperand === null ? '' : (this.draft.operands[this.editingOperand] ?? '');
			},
			set(value: string): void
			{
				if (this.editingOperand !== null)
				{
					this.draft = setOperand(this.draft, this.editingOperand, value);
				}
			},
		},
		// The value of the modification slot while its field is open: the field writes the canonical
		// value, and the chip shows the readable label of it once the field is folded back.
		editedModifierSource: {
			get(): string
			{
				return this.modifierSource;
			},
			set(value: string): void
			{
				this.modifierSource = value;
			},
		},
		/**
		 * The chain as it is assembled and computed: an operand carries no padding of its own into
		 * the expression, and the round trip through the parse would bring it back trimmed anyway.
		 */
		trimmedDraft(): FormulaDraft
		{
			return { ...this.draft, operands: this.draft.operands.map((operand: string) => operand.trim()) };
		},
		/**
		 * Confirmation is available on a chain the window expresses and on no other: the predicate
		 * of the domain answers at once for the chain being complete, for every operand being a
		 * single term and for the assembled string staying inside the limits of the parse -
		 * everything that would otherwise be lost without a word on the next open of the window.
		 */
		canApplyCalculator(): boolean
		{
			return isExpressibleChain(this.trimmedDraft);
		},
		/**
		 * Why confirmation is unavailable, said in the words of the chain: a disabled button with no
		 * reason beside it leaves the one who filled the operands guessing. The reasons go from the
		 * most particular to the most general, and the general one is the chain itself - what it
		 * assembles no longer fits what the parse reads back.
		 *
		 * A chain the window would express and still refuses is the one case the arithmetic answers
		 * for: a division by a nought the preview knows is an error whatever stands beside it, see
		 * isLiteralDivisionByZero.
		 */
		calcBlockReason(): string
		{
			if (this.canApplyCalculator)
			{
				return this.isLiteralDivisionByZero
					? this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_WARNING_DIV_ZERO')
					: ''
				;
			}

			const operands = this.trimmedDraft.operands;

			const emptyIndex = operands.findIndex((operand: string) => !Type.isStringFilled(operand));
			if (emptyIndex >= 0)
			{
				return this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_BLOCK_OPERAND_EMPTY',
					{ '#OPERAND#': this.operandViews[emptyIndex].name },
				);
			}

			// The length of the operand is asked before its form and not after: the scan refuses an
			// operand past the ceiling before it reads a token of it, so every such operand answers
			// "not a term" as well - and calling a length a broken form would send the one who
			// filled it to rewrite what is written right.
			if (operands.some((operand: string) => !fitsOperandLength(operand)))
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_BLOCK_TOO_LONG');
			}

			// The lexical form of the operand alone: an operand that is a term and too long for the
			// formula around it is no fault of its form, and the length above is what says so.
			const brokenIndex = operands.findIndex((operand: string) => !isSingleTerm(operand));
			if (brokenIndex >= 0)
			{
				return this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_BLOCK_OPERAND_TERM',
					{ '#OPERAND#': this.operandViews[brokenIndex].name },
				);
			}

			// A sign with no operand after it: the chain the window builds never has one, but a
			// chain read out of a saved value might, and it must not be blamed on the length below.
			if (this.trimmedDraft.signs.length !== operands.length - 1)
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_BLOCK_DANGLING_SIGN');
			}

			return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_BLOCK_TOO_LONG');
		},
		/**
		 * Whether the chain has room for one more operand - the guard paired with the predicate of an
		 * expressible chain: the window does not offer to assemble what it would neither read back
		 * nor open again. Measured on the chain as it would be right after the click, with every
		 * operand that is not a term yet standing in as the shortest term there is: what decides is
		 * the chain, not the text half-typed into one of its operands.
		 *
		 * An operand too long for the formula around it stands in for nothing and goes in as it is:
		 * it is no term either, but its length is the whole matter here, and a probe term put in its
		 * place would offer to grow a chain that could never be applied.
		 */
		canAddOperand(): boolean
		{
			const operands = this.trimmedDraft.operands.map(
				(operand: string) => (
					isSingleTerm(operand) || !fitsOperandLength(operand) ? operand : PROBE_TERM
				),
			);

			return isExpressibleChain(appendOperand({ ...this.trimmedDraft, operands }, PROBE_TERM, CALC_OP.add));
		},
		/**
		 * Whether the range-selection mode can be entered: a group is two neighbouring operands at
		 * the least, and the mode is not entered twice.
		 */
		/**
		 * Whether there is anything left to group: a range of two operands or more that the model
		 * would take (see canGroupOperands). A chain with every placement of it taken - the whole
		 * chain already closed into one group, for one - offers the mode nothing, and the button
		 * that enters it is disabled instead of opening a mode with no move in it.
		 */
		canStartGrouping(): boolean
		{
			if (this.isSelectingGroup)
			{
				return false;
			}

			const count = this.draft.operands.length;

			for (let from = 0; from < count - 1; from++)
			{
				for (let to = from + 1; to < count; to++)
				{
					if (canGroupOperands(this.draft, from, to))
					{
						return true;
					}
				}
			}

			return false;
		},
		/**
		 * Whether the picked range may become a group. What makes a range groupable is the model's
		 * to answer (see canGroupOperands): the window only adds the length of a group, which is a
		 * rule of the interface and not of the expression - the model reads `(A)` back just fine.
		 */
		canConfirmGroup(): boolean
		{
			const selection = this.groupSelection;

			return selection !== null
				&& selection.to > selection.from
				&& canGroupOperands(this.draft, selection.from, selection.to);
		},
		/**
		 * Why the picked range cannot be grouped, said in the words of the chain. One refusal is
		 * left to say: a range the model would not take is one the clicks never assemble (see
		 * nextSelection), so what stops the confirmation is the range being one value long.
		 */
		groupBlockReason(): string
		{
			if (!this.isSelectingGroup || this.groupSelection === null || this.canConfirmGroup)
			{
				return '';
			}

			return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_BLOCK_SHORT');
		},
		// What the picked range is, in the names the chain gives its operands: the selection is a
		// state of the window with no reading of its own, so this is what announces it.
		groupSelectionText(): string
		{
			const selection = this.groupSelection;

			if (selection === null)
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_SELECTION_NONE');
			}

			if (selection.from === selection.to)
			{
				return this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_SELECTION_ONE',
					{ '#OPERAND#': this.operandViews[selection.from].name },
				);
			}

			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_SELECTION_RANGE',
				{
					'#FROM#': this.operandViews[selection.from].name,
					'#TO#': this.operandViews[selection.to].name,
				},
			);
		},
		/**
		 * The tooltip of a parenthesis of a group: the one word for what a click on it does. The
		 * aria-label of the same button names the group and its bounds, because a reader of the
		 * label has no cursor to point with; whoever sees the tooltip is already pointing at the
		 * group and needs the action alone.
		 */
		ungroupHintText(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_UNGROUP_HINT');
		},
		assembledFormula(): string
		{
			return buildFormulaString(this.trimmedDraft);
		},
		preview(): Object
		{
			return evaluateFormulaDraft(this.trimmedDraft);
		},
		/** What the preview warns about, or nothing at all: the warnings are the model's own. */
		previewWarningCode(): ?string
		{
			return this.preview.kind === PREVIEW_KIND.warning ? this.preview.code : null;
		},
		/**
		 * A guaranteed runtime error, so it is the only warning that blocks Apply: the preview
		 * raises div-by-zero for a divisor it knows to be nought, and it knows one whatever the
		 * references beside it are worth - an operation over an unknown value is unknown, and a
		 * division by nought is an error. not-a-number must NOT block: such an operand may well be a
		 * runtime numeric expression the preview cannot evaluate.
		 */
		isLiteralDivisionByZero(): boolean
		{
			return this.previewWarningCode === PREVIEW_WARNING.divByZero;
		},
		/** A host that binds the formula owns the source too: there is nothing here to pick or change. */
		isModifierSourceFixed(): boolean
		{
			return Type.isStringFilled(this.boundSource);
		},
		/** Types of the source in hand: known to the host for the one it binds, picked up with the rest. */
		modifierTypes(): SourceTypes
		{
			return this.modifierSource === this.boundSource ? this.boundSourceTypes : this.modifierSourceTypes;
		},
		hasSelectedSource(): boolean
		{
			return Type.isStringFilled(this.modifierSource);
		},
		modifierList(): Array<Object>
		{
			return this.hasSelectedSource ? getApplicableModifiers(this.modifierTypes) : [];
		},
		hasModifiers(): boolean
		{
			return this.modifierList.length > 0;
		},
		// Recomputed both when the source changes and when the loaded lists arrive, see sourceChipLabel.
		modifierSourceLabel(): string
		{
			return this.sourceChipLabel(this.modifierSource);
		},
		sourceChipAriaLabel(): string
		{
			return this.hasSelectedSource
				? this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_CHANGE_VALUE_ARIA',
					{ '#VALUE#': this.modifierSourceLabel },
				)
				: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_CHANGE_VALUE');
		},
		// Named after the modifier itself, as the operation button is named after its operation: the
		// chip is the value, and the menu behind it is how the value is changed.
		modifierChipText(): string
		{
			return this.selectedModifier ? this.getMessage(this.selectedModifier.labelKey) : '';
		},
		showModifierWarning(): boolean
		{
			return this.hasSelectedSource && !isSourceTypeKnown(this.modifierTypes);
		},
		noModifiersForType(): boolean
		{
			return this.hasSelectedSource
				&& isSourceTypeKnown(this.modifierTypes)
				&& this.modifierList.length === 0;
		},
		selectedModifier(): ?Object
		{
			return findModifierById(this.modifierId);
		},
		hasSelectedModifier(): boolean
		{
			return this.selectedModifier !== null;
		},
		modifierExpression(): string
		{
			return (this.hasSelectedSource && this.selectedModifier)
				? applyModifier(this.modifierSource, this.selectedModifier.wire)
				: '';
		},
		/**
		 * What the formula block shows in Functions mode: the value the field holds right now, as it
		 * is stored and split into its typed parts. The mode inserts a call into the field itself,
		 * so there is no chain of its own to show, and the chip only shows the value - see the
		 * readonly prop of FormulaChip. A value the model does not express comes back as the one
		 * filler part, so such a value is shown as it is and nothing of it is rewritten.
		 *
		 * A value of more parts than the window paints is shown the same way, see
		 * MAX_HIGHLIGHT_PARTS: the chip is one element per part, and a value the parse still reads
		 * back is thousands of them at once.
		 */
		fieldValueParts(): Array<FormulaPart>
		{
			return describeFormulaParts(this.initialValue ?? '', MAX_HIGHLIGHT_PARTS);
		},
		// The name of the value chip, which is a scrollable region and needs one. Its own phrase, not
		// the one of the placeholder: the placeholder stands in for a missing value, so an empty chip
		// would be read out twice over - once as its text, once as its name. The title above the
		// section names the section.
		formulaValueLabel(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FORMULA_VALUE_LABEL');
		},
		// The value of the field shown beside the tree: only while the tree expresses none of it, and
		// only in the mode such a value opens in.
		showsUnexpressedValue(): boolean
		{
			return this.isTreeFunctions && this.hasUnexpressedValue;
		},
		// Functions as a tree of slots, as opposed to the bare insertion of a call.
		isTreeFunctions(): boolean
		{
			return this.activeMode === EXPRESSION_BUILDER_MODES.functions
				&& this.functionsMode === FUNCTIONS_MODE.tree
			;
		},
		isInsertFunctions(): boolean
		{
			return this.activeMode === EXPRESSION_BUILDER_MODES.functions
				&& this.functionsMode === FUNCTIONS_MODE.insert
			;
		},
		// Which calls offer no argument to add: what the catalog declares about them (`args: false`).
		noArgumentFunctions(): Array<string>
		{
			return this.functionItems
				.filter((item: SourceItem) => item.acceptsArguments === false)
				.map((item: SourceItem) => item.title.toLowerCase())
			;
		},
		// What stands in the open field of the tree; a slot that has not been typed into is empty.
		editedTreeTerm(): string
		{
			const node = this.editingTreePath === null
				? null
				: getNodeAt(this.functionTree, this.editingTreePath)
			;

			return node?.kind === FN_NODE.term ? node.term : '';
		},
		treeFormula(): string
		{
			return buildCallTreeString(this.functionTree);
		},
		/**
		 * Why the tree cannot be applied, in the words of what is missing. The same three answers the
		 * chain gives about itself: a slot no one filled, a slot filled with something the workflow
		 * parser does not read, and a formula past the length of the parse.
		 */
		treeBlockReason(): string
		{
			if (isExpressibleTree(this.functionTree))
			{
				return '';
			}

			if (!isCompleteTree(this.functionTree))
			{
				return this.getMessage(
					this.hasUntypedTreeSlot
						? 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_BLOCK_EMPTY'
						: 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_BLOCK_TERM',
				);
			}

			return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_BLOCK_TOO_LONG');
		},
		// Tells the two ways a tree is unfinished apart: a slot nobody filled, or one filled with
		// something that is not a term. The reason of the block names the one the user can act on.
		hasUntypedTreeSlot(): boolean
		{
			const hasEmpty = (node: FnNode): boolean => {
				if (node.kind === FN_NODE.call)
				{
					return node.args.some(hasEmpty);
				}

				return node.kind === FN_NODE.empty || !Type.isStringFilled(node.term?.trim());
			};

			return hasEmpty(this.functionTree);
		},
		/**
		 * Whether the tree may take one more node. The ceiling is the one the reader of a saved value
		 * holds to (see canGrowTree): a tree the window will not open is a tree it will not grow by
		 * clicks either, the way the plus of the chain answers for its own ceiling.
		 */
		canGrowFunctionTree(): boolean
		{
			return canGrowTree(this.functionTree);
		},
		/**
		 * Whether the footer has anything to apply. The bare insertion of a call never has: the call
		 * goes into the field on click, so the button of the footer stays in place and inactive there -
		 * a button that comes and goes with the mode reads as a failure of the window. The tree does:
		 * it owns the whole value, and the footer is what writes it.
		 */
		canApplyCurrent(): boolean
		{
			if (this.activeMode === EXPRESSION_BUILDER_MODES.calculator)
			{
				return this.canApplyCalculator && !this.isLiteralDivisionByZero;
			}

			if (this.activeMode === EXPRESSION_BUILDER_MODES.modification)
			{
				return Type.isStringFilled(this.modifierExpression);
			}

			return this.isTreeFunctions && isExpressibleTree(this.functionTree);
		},
		/**
		 * The element that explains why Apply is unavailable in the mode in hand, or none while the
		 * button is available: the reason stands under the formula, and a reader that reaches the
		 * disabled button is told which of the hints on screen is about it.
		 */
		applyBlockHintId(): ?string
		{
			if (this.activeMode === EXPRESSION_BUILDER_MODES.calculator)
			{
				return this.calcBlockReason ? CALC_BLOCK_HINT_ID : null;
			}

			return (this.isTreeFunctions && this.treeBlockReason) ? TREE_BLOCK_HINT_ID : null;
		},
		// What the mode in hand has assembled, whether or not it may be applied yet.
		currentFormula(): string
		{
			if (this.activeMode === EXPRESSION_BUILDER_MODES.calculator)
			{
				return this.assembledFormula;
			}

			if (this.activeMode === EXPRESSION_BUILDER_MODES.modification)
			{
				return this.modifierExpression;
			}

			return this.isTreeFunctions ? this.treeFormula : '';
		},
	},
	watch:
	{
		showModifierWarning(shown: boolean): void
		{
			if (shown)
			{
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_UNKNOWN_TYPE_WARNING'),
				);
			}
		},
		// The hint appears after a source is picked, when the focus has already moved on to its
		// chip: nothing else tells a reader that there is no modifier to choose here.
		noModifiersForType(shown: boolean): void
		{
			if (shown)
			{
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_NO_MODIFIERS'),
				);
			}
		},
		// Every state that re-creates the calculator buttons or changes what they announce, see
		// syncButtonsAria.
		activeMode: ['scheduleButtonsAriaSync', 'leaveMode'],
		/**
		 * A host that took the footer takes the value as it is assembled instead - but only what a
		 * human has assembled: while the formula is still the one the prefill put together, the
		 * field of the host keeps the value it had. The latch is one-way, so an edit that comes back
		 * to the hint reaches the host like any other, see created().
		 *
		 * The latch itself belongs to the window and not to that host: both ways a value leaves the
		 * window go by it, see handleApply.
		 */
		currentFormula(formula: string): void
		{
			this.isFormulaTouched ||= !this.prefilledFormulas.has(formula);

			if (this.applyOnChange && this.isFormulaTouched && this.canApplyCurrent)
			{
				this.$emit('apply', formula);
			}
		},
		/**
		 * Why the picked range cannot be grouped is told the same way the chain tells why it cannot
		 * be applied: on the same pause, through the same channel. The selection itself is announced
		 * at once by the click that changed it (see toggleOperandSelection) - the reason follows it
		 * and does not race it.
		 */
		groupBlockReason(reason: string): void
		{
			if (Type.isStringFilled(reason))
			{
				this.announceChainState(reason);
			}
		},
		/**
		 * The reason confirmation is unavailable stands under the chain, and the chain is what has
		 * the focus while it is being filled: the reader hears the reason from here, on the same
		 * pause the rest of what the chain says about itself is announced on. The same change moves
		 * the hint the disabled button points at, hence the sync beside it.
		 */
		calcBlockReason: ['scheduleButtonsAriaSync', 'announceBlockReason'],
		// The tree says why it cannot be applied the same way the chain does: the same channel, the
		// same pause, and the same hint the disabled button of the footer points at.
		treeBlockReason: ['scheduleButtonsAriaSync', 'announceBlockReason'],
		// The chain re-creates its buttons whenever it grows, shrinks or changes what a sign says.
		draft: 'scheduleButtonsAriaSync',
		editingOperand: ['scheduleButtonsAriaSync', 'syncOperandDocumentListeners'],
		openSignIndex: 'scheduleButtonsAriaSync',
		isSelectingGroup: 'scheduleButtonsAriaSync',
		groupSelection: 'scheduleButtonsAriaSync',
	},
	created(): void
	{
		this.prefillFromValue(this.initialValue);
		// Opening the window changes no value of the field: what the prefill has assembled is a
		// starting hint and not a formula anyone has built, so a host that takes the value as it is
		// assembled gets nothing until an edit moves the formula off that hint, see the watcher of
		// currentFormula. Non-reactive, as everything the template does not draw.
		// The empty formula of the functions mode is one of them: that mode assembles nothing (see
		// currentFormula), so a visit to it and back is no edit of the value.
		this.prefilledFormulas = new Set([
			'',
			this.assembledFormula,
			this.modifierExpression,
			this.treeFormula,
		]);
		this.isFormulaTouched = false;
		this.isDestroyed = false;
		// Not in data(): a promise is no part of the render state, see ensureSourcesLoaded.
		this.sourcesPromise = null;
		// Neither is the dialog of the list open right now, see pickFromList: the template draws
		// none of it, and a dialog in reactive state would be wrapped into a proxy its own private
		// fields do not survive.
		this.openedPicker = null;
		// The same for the dialog of the picker of the host, which the window does not own: what it
		// holds is the way to close it, see pickSourceValue.
		this.closeHostPicker = null;
		// Neither is the tooltip of a group parenthesis nor the parenthesis it stands by: the
		// template draws neither, and raising the tooltip must not re-render the chain, see
		// showUngroupHint.
		this.ungroupHintPopup = null;
		this.hintedBracketElement = null;
		// Neither is the map of the tree nodes, filled by the nodes themselves and read only to move
		// the focus, see registerTreeNode.
		this.treeNodeElements = new Map();
		// Neither is the map of the chain elements: the template does not draw it and nothing
		// re-renders by it, see registerChainElement. The ref functions that fill it are kept the
		// same way and for the same reason, see chainElementRef.
		this.chainElements = new Map();
		this.chainElementSetters = new Map();
		// Neither the memo of the operand views: it is read and written while operandViews is
		// computed, and a reactive memo would make that computation depend on itself.
		this.operandViewMemo = new Map();
		this.operandViewMemoKey = null;
		this.operandViewMemoSources = null;
		// Neither the state of the pointer nor the fold waiting for its click is drawn by the
		// template, see handleOperandBlur - and neither is whether the document listeners those two
		// belong to are bound right now, see setOperandDocumentListeners.
		this.isPointerPressed = false;
		this.operandToFoldOnClick = null;
		this.isOperandDocumentBound = false;
		// Debounced: what the chain says about itself - the preview, or the reason it cannot be
		// applied - changes on every keystroke, and one announcement per pause is enough.
		// Runtime.debounce gives no cancel, so a pending call is dropped by the flag instead —
		// after the window is closed the announcement would read out a stale preview.
		this.announceChainState = Runtime.debounce((text: string) => {
			if (!this.isDestroyed)
			{
				LiveAnnouncer.announce(text);
			}
		}, 400, this);
		// Not in data(): a promise is no part of the render state, see ensureSourcesLoaded.
		this.functionsPromise = this.loadFunctions();
	},
	mounted(): void
	{
		this.syncButtonsAria();
	},
	beforeUnmount(): void
	{
		this.isDestroyed = true;
		this.setOperandDocumentListeners(false);
		// The list of the standard selector stands outside the markup of the window, so the window
		// going away leaves it in the document - holding the answer of a pick nobody waits for any
		// more, and through it this very component. Hiding it is the way it ends: the dialog
		// destroys itself on hide and the promise is answered there, see EntityPicker.pickOne.
		this.openedPicker?.hide();
		// The dialog of the picker of the host stands outside the window just the same, and the
		// window is the one that opened it: closing it is what ends that pick, see pickSourceValue.
		this.closeHostPicker?.();
		// The tooltip of a parenthesis stands outside the markup of the window too, and nothing is
		// left to take it off the screen once the chain is gone.
		this.hideUngroupHint();
		// The markup of the chain is gone, what it filled is not: the elements of its places, the
		// ref functions filling them, the views kept for them and the lists of sources those were
		// built from live on for as long as anything holds the component - the debounced
		// announcement waiting out its pause among such holders.
		this.chainElements.clear();
		this.chainElementSetters.clear();
		this.treeNodeElements.clear();
		this.operandViewMemo = new Map();
		this.operandViewMemoKey = null;
		this.operandViewMemoSources = null;
	},
	methods:
	{
		/**
		 * UiButton builds its native button imperatively, so attributes put on the component in the
		 * template never reach it: they are written straight to the button elements. The whole
		 * markup is a slot of Popup, so this component itself never re-renders and cannot rely on
		 * updated(): every relevant state calls this through scheduleButtonsAriaSync.
		 *
		 * aria-haspopup is "menu" because ui.system.menu gives its popup role="menu" and every item
		 * inside it role="menuitem": what opens is a menu, and the reader has to name it as one.
		 *
		 * The signs of the chain go the same way even though they are own markup: ui.system.menu
		 * stamps the same two attributes on its trigger and rolls them back when the menu is
		 * destroyed, which would strip a value a template binding believes it has already written.
		 * Writing them after every state change repairs that. A node absent from the current mode is
		 * a no-op here (Dom.attr ignores a nil node).
		 */
		syncButtonsAria(): void
		{
			// The whole chain and not the open sign alone: a sign the menu has left, and a sign that
			// took the index of a deleted one, would otherwise keep the state of another one.
			for (const sign of this.signViews)
			{
				const signEl = this.signElement(sign.index);
				Dom.attr(signEl, 'aria-haspopup', 'menu');
				Dom.attr(signEl, 'aria-expanded', this.openSignIndex === sign.index ? 'true' : 'false');
			}

			// The reason the range cannot be grouped stands under the button that is disabled by it,
			// and a reader that reaches the button is told which one it is.
			Dom.attr(
				this.groupConfirmElement(),
				'aria-describedby',
				this.groupBlockReason ? GROUP_BLOCK_HINT_ID : null,
			);

			// The same for the button of the footer: it is disabled by the state of the formula, and
			// the reason for that stands under the formula, see applyBlockHintId.
			Dom.attr(this.applyElement(), 'aria-describedby', this.applyBlockHintId);

			// The list of functions is the standard selector of the product, and that is a dialog:
			// the button that opens one says so, the way the chip of the modifier does. Written here
			// and not in the template for the reason the rest of this method exists - UiButton builds
			// its own button imperatively.
			Dom.attr(this.insertFunctionElement(), 'aria-haspopup', 'dialog');
		},
		// What the chain says about itself when it refuses to be confirmed: read out on the pause,
		// through the channel the rest of it speaks on, see announceChainState.
		announceBlockReason(reason: string): void
		{
			if (Type.isStringFilled(reason))
			{
				this.announceChainState(reason);
			}
		},
		/**
		 * The views kept from the previous state of the chain, or none at all when that state is
		 * gone: what an operand view carries besides its own text is the sign before it, the
		 * parentheses around it, whether the range being picked covers it and the readable title of
		 * the source behind it - so the memo lives exactly as long as the signs, the groups, the
		 * picked range and the loaded source lists all stay as they were.
		 *
		 * The key answers for the depth of the parentheses as well: withBracketDepth writes that
		 * depth into the very bracket objects of a kept view, and counts it from the signs and the
		 * groups - both of them in the key already. Whatever the depth ever starts counting from
		 * has to enter the key too: the objects stay the same ones, so a class left over from the
		 * previous state is a class nothing re-renders.
		 */
		keptOperandViews(): Map<string, OperandView>
		{
			const selection = this.groupSelection;
			const chainKey = [
				this.draft.signs.join(','),
				this.draft.groups.map((group: FormulaGroup) => `${group.from}-${group.to}`).join(','),
				this.isSelectingGroup ? '1' : '0',
				selection === null ? '' : `${selection.from}-${selection.to}`,
			].join('|');

			if (chainKey !== this.operandViewMemoKey || this.loadedSourceItems !== this.operandViewMemoSources)
			{
				this.operandViewMemo = new Map();
				this.operandViewMemoKey = chainKey;
				this.operandViewMemoSources = this.loadedSourceItems;
			}

			return this.operandViewMemo;
		},
		/**
		 * The views of the chain as it stands, each of them either kept from the previous state or
		 * built now, and the memo left holding exactly these: an operand left behind by an edit is
		 * of no use to anyone, and the memo would grow with every keystroke otherwise.
		 */
		rememberOperandViews(): Array<OperandView>
		{
			const memo = this.keptOperandViews();
			const kept = new Map();

			const views = this.draft.operands.map((value: string, index: number) => {
				const key = `${index}:${value}`;
				const view = memo.get(key) ?? this.buildOperandView(value, index);
				kept.set(key, view);

				return view;
			});

			this.operandViewMemo = kept;

			return views;
		},
		scheduleButtonsAriaSync(): void
		{
			void this.$nextTick(this.syncButtonsAria);
		},
		getChipElement(ref: string): ?HTMLElement
		{
			return this.$refs[ref]?.getTriggerElement?.() ?? null;
		},
		/**
		 * Where an element of the chain is put down and taken away. The repeater cannot address its
		 * elements through $refs: same-named refs inside it are collected into an array whose order
		 * is not guaranteed to follow the model, so the row registers what it renders by its place
		 * instead. A function ref is called with null on unmount, which is what keeps a shrunken
		 * chain from leaving the element of a gone operand behind - and the ref function of that
		 * place goes with it, so both maps of the chain shrink as the chain does.
		 *
		 * A kind is one place of the template, never one role of the chain drawn in two places: the
		 * null of an unmount names no node, and it arrives after the node that took the same place
		 * in the chain has registered, so two places sharing a kind would have the leaving node take
		 * the record of the standing one with it.
		 */
		registerChainElement(kind: string, index: number, element: mixed): void
		{
			const key = `${kind}:${index}`;

			if (Type.isNil(element))
			{
				this.chainElements.delete(key);
				this.chainElementSetters.delete(key);

				return;
			}

			this.chainElements.set(key, element);
		},
		/**
		 * The ref of one element of the chain: one function per place in it, and always the same
		 * one for as long as that place is drawn. An arrow written in the template is a fresh
		 * function for every element of the chain on every render, and the chain re-renders on
		 * every keystroke - a chain of any length would allocate a closure per element and per
		 * keystroke, and every one of them would reach the bookkeeping of refs as a ref it has
		 * never seen before.
		 */
		chainElementRef(kind: string, index: number): Function
		{
			const key = `${kind}:${index}`;
			let setElement = this.chainElementSetters.get(key);

			if (!setElement)
			{
				setElement = (element: mixed) => this.registerChainElement(kind, index, element);
				this.chainElementSetters.set(key, setElement);
			}

			return setElement;
		},
		/**
		 * Where a node of the tree is put down and taken away. A node is addressed by the path it
		 * stands at, the same address its every action carries, and it registers its own button
		 * because the tree draws itself recursively and nothing outside it holds a ref to a node.
		 */
		registerTreeNode(path: Array<number>, element: ?HTMLElement): void
		{
			const key = this.treeNodeKey(path);

			if (Type.isNil(element))
			{
				this.treeNodeElements.delete(key);

				return;
			}

			this.treeNodeElements.set(key, element);
		},
		treeNodeKey(path: Array<number>): string
		{
			return path.join(',');
		},
		/**
		 * The focus onto the node standing at the path, once the tree has been redrawn. Every change
		 * of the tree destroys the button it was made by - the cross of a slot, the cross of a call,
		 * the button that picked a source - and without this the focus would fall back to the body,
		 * the way the chain never lets it (see focusOperandChip).
		 */
		focusTreeNode(path: Array<number>): void
		{
			void this.$nextTick(() => {
				this.treeNodeElements.get(this.treeNodeKey(path))?.focus();
			});
		},
		chainElement(kind: string, index: ?number): mixed
		{
			return Type.isNumber(index) ? (this.chainElements.get(`${kind}:${index}`) ?? null) : null;
		},
		// The sign of the chain is the trigger of the operation menu: a control of its own, so the
		// menu names itself after it, stamps it and gives the focus back to it. A rounding draws the
		// sign of its gap inside the closing pair of its call, so a gap stands under one of the two
		// kinds - never both at once, and every gap under whichever one draws it now.
		signElement(index: ?number): ?HTMLElement
		{
			return this.chainElement('sign', index) ?? this.chainElement('round-sign', index);
		},
		operandChipElement(index: ?number): ?HTMLElement
		{
			return this.chainElement('chip', index)?.getTriggerElement?.() ?? null;
		},
		// Not elements of the chain and so not in its map: the buttons stand under the chain and
		// there is one of each. Their markup is built imperatively, hence the walk to the container.
		groupStartElement(): ?HTMLElement
		{
			return this.$refs.groupStartButton?.button?.getContainer?.() ?? null;
		},
		groupConfirmElement(): ?HTMLElement
		{
			return this.$refs.groupConfirmButton?.button?.getContainer?.() ?? null;
		},
		applyElement(): ?HTMLElement
		{
			return this.$refs.applyButton?.button?.getContainer?.() ?? null;
		},
		insertFunctionElement(): ?HTMLElement
		{
			return this.$refs.insertFunctionButton?.button?.getContainer?.() ?? null;
		},
		// The field of the open operand and the row it lives in: there is at most one of each.
		openOperandField(): ?Object
		{
			return this.chainElement('field', this.editingOperand);
		},
		openOperandRow(): ?HTMLElement
		{
			return this.chainElement('row', this.editingOperand);
		},
		showOperationMenu(index: number): void
		{
			this.operationMenuBindElement = this.signElement(index);
			this.openSignIndex = index;
		},
		/**
		 * The bound element outlives the closing on purpose: the menu gives the focus back to its
		 * trigger while it is being destroyed, and the index of the open sign is gone by then. The
		 * next opening puts the trigger of its own sign in its place.
		 */
		closeOperationMenu(): void
		{
			this.openSignIndex = null;
		},
		pickSourceLabel(operandLabel: string): string
		{
			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_PICK_SOURCE_ARIA',
				{ '#OPERAND#': operandLabel },
			);
		},
		shouldOperationMenuAutoHide(event: MouseEvent): boolean
		{
			return this.shouldMenuAutoHide('operationMenu', event);
		},
		/**
		 * Outside click closes an in-window menu, as the default handler of ui.system.menu does, but
		 * the focus stays where the click landed: the menu trap would otherwise pull it back to the
		 * control the menu belongs to, off the one the user has just clicked.
		 */
		shouldMenuAutoHide(menuRef: string, { target }: MouseEvent): boolean
		{
			const popupInstance = this.$refs[menuRef]?.menu?.getPopup?.();
			const containerEl = popupInstance?.getPopupContainer?.();
			if (containerEl && Type.isDomNode(target) && (containerEl === target || containerEl.contains(target)))
			{
				return false;
			}

			popupInstance?.getFocusTrap?.()?.setRestoreFocus(false);

			return true;
		},
		async loadFunctions(): Promise<void>
		{
			this.isLoadingFunctions = true;
			this.hasFunctionsError = false;
			try
			{
				this.functionItems = await loadFunctionItems();
				this.functionsLoaded = true;
			}
			catch
			{
				// The reason is already in the console (see loadFunctionItems); here it only has to
				// become a state the list can show instead of a plain "nothing found".
				this.hasFunctionsError = true;
			}
			finally
			{
				this.isLoadingFunctions = false;
			}
		},
		/**
		 * Sources are asked of the provider when a source is first picked and not before: collecting
		 * is worth a walk of the host's own - the schema of a workflow, a request for the fields of a
		 * document - and a window nobody picks a source in never pays for it. Memoized by the
		 * promise, so a second pick asks nothing twice. A host that gave the sections outright has
		 * nothing to ask for, and a host that gave neither input has no one to ask.
		 */
		async ensureSourcesLoaded(): Promise<void>
		{
			if (this.sourceSections !== null || !Type.isFunction(this.sourcesProvider))
			{
				return;
			}

			this.sourcesPromise ??= this.loadSources();

			await this.sourcesPromise;
		},
		/**
		 * Walks the stages of the answer of the provider: keeps the loading indicator over the
		 * sections a stage already published and turns every kind of failure into the error state of
		 * the list. For the staged contract itself see the `sourcesProvider` prop docblock.
		 */
		async loadSources(): Promise<void>
		{
			// Flow checks nothing at runtime and the answer is another module's to shape: an answer of
			// another kind would break the search of the list and loadedSourceItems instead of failing
			// into the error state. Guarded is the answer of the provider, not the `sourceSections`
			// prop, and not a section item - its fields are read where they are shown.
			const accept = (sections: mixed): void => {
				const isSectionShaped = (section: mixed): boolean => {
					return Type.isPlainObject(section) && Type.isArray(section.items);
				};

				if (!Type.isArray(sections) || !sections.every(isSectionShaped))
				{
					throw new TypeError('the sources are no list of sections');
				}

				this.providedSections = sections;
				this.hasSourcesError = false;
			};

			try
			{
				let answer = this.sourcesProvider();

				// Walks the stages of the answer: every one either hands the whole set over or
				// publishes what it has and points at the next. What a stage published is read by
				// the chips right away - the pick itself waits for the last stage, see
				// ensureSourcesLoaded.
				for (;;)
				{
					if (Type.isPlainObject(answer) && answer.pending instanceof Promise)
					{
						// The rest is kept observed before the ready sections are checked: accept()
						// throws on an answer that is no list, and the await below is then never
						// reached, so a rejection of the rest would land in the console as unhandled
						// instead of in the failure state. The sink changes nothing about where the
						// failure goes - the same promise is awaited below, and its rejection travels
						// to the catch of this method.
						answer.pending.catch(() => null);
						accept(answer.sections);

						answer = await answer.pending;

						continue;
					}

					if (answer instanceof Promise)
					{
						answer = await answer;

						continue;
					}

					accept(answer);

					return;
				}
			}
			catch (error)
			{
				// The window shows a state of its own for this, instead of passing the failure off
				// as a host with nothing to offer; the reason stays traceable in the console.
				console.error('expression builder: failed to collect the sources', error);
				this.hasSourcesError = true;
			}
		},
		/**
		 * What the window opens on: the mode the saved value belongs to and the state that mode
		 * starts from. The chain is taken from the read model whole, wherever its rounding stands,
		 * as long as it is one the window works with - a chain past the ceiling of operands, like
		 * any value the model does not express, fills nothing in and is left to the value chip of
		 * the functions mode, which shows it as it is.
		 *
		 * A reference alone is what the value picker of the field leaves behind, and the calculator
		 * is where a formula grows out of it: the reference takes the first operand of the chain, so
		 * the window opens on the value it was called over instead of beside it.
		 */
		prefillFromValue(value: string): void
		{
			const recognized = recognizeFieldValue(value);

			if (recognized.kind === 'reference')
			{
				this.prefillFromReference(recognized);
			}
			else if (recognized.kind === 'function' && recognized.tree !== null)
			{
				// A call the constructor expresses opens as the tree of it; one it does not comes with
				// no tree at all, and the mode opens empty over a value it rewrites with nothing.
				this.currentMode = EXPRESSION_BUILDER_MODES.functions;
				this.functionTree = recognized.tree;
			}
			else if (recognized.kind === 'draft' && isExpressibleChain(recognized.draft))
			{
				this.currentMode = EXPRESSION_BUILDER_MODES.calculator;
				this.draft = recognized.draft;
			}
			else if (recognized.kind === 'empty' && Type.isStringFilled(this.boundSource))
			{
				// Only with nothing saved yet: a formula already built is what the user left here.
				// The bound source goes into the operand the modes share, the one of index zero.
				this.draft = setOperand(this.draft, 0, this.boundSource);
				this.functionTree = termNode(this.boundSource);
			}

			if (this.isModifierSourceFixed && !Type.isStringFilled(this.modifierSource))
			{
				this.modifierSource = this.boundSource;
			}

			// A value the tree does not express - a hand-written expression, a call nested deeper than
			// the constructor reaches - is still the value of the field, and the mode shows it beside
			// the empty tree instead of leaving the user in front of a blank one. Nothing rewrites it:
			// the tree assembles a formula of its own, and until it does the footer has nothing to
			// apply (see canApplyCurrent).
			this.hasUnexpressedValue = recognized.kind === 'raw'
				|| (recognized.kind === 'function' && recognized.tree === null)
				|| (recognized.kind === 'draft' && !isExpressibleChain(recognized.draft))
			;
		},
		/**
		 * A saved reference, laid out over the modes. It goes in canonical, the way it will be stored,
		 * and into every mode at once: the value of the field is the value whatever is done to it, so
		 * a mode entered afterwards finds it already there instead of an empty slot. The modifier is
		 * the one thing that stays with its own mode - it is the transformation and not the value -
		 * and it is what decides which mode the window opens on.
		 */
		prefillFromReference(recognized: Object): void
		{
			const reference = `{=${recognized.object}:${recognized.field}}`;

			this.currentMode = recognized.modifier
				? EXPRESSION_BUILDER_MODES.modification
				: EXPRESSION_BUILDER_MODES.calculator
			;
			this.draft = setOperand(this.draft, 0, reference);
			this.functionTree = termNode(reference);
			this.modifierSource = reference;
			// The types come from the host: it knows them for the value it opened the window over,
			// while the lists of the window are collected on the first pick of a source. A host that
			// passes none leaves the type unknown, and the mode says so itself - see
			// showModifierWarning.
			this.modifierSourceTypes = {
				type: this.initialValueTypes?.type ?? null,
				baseType: this.initialValueTypes?.baseType ?? null,
			};
			this.modifierId = recognized.modifier ? matchModifierId(recognized.modifier) : null;
		},
		modeDesign(modeId: ExpressionBuilderMode): string
		{
			return this.activeMode === modeId ? ChipDesign.Filled : ChipDesign.TintedNoAccent;
		},
		/**
		 * The source item of a value among the ones already collected. Never starts the collection:
		 * the sources are loaded on the first entry into the source list (see ensureSourcesLoaded),
		 * and a label must not be a reason to walk the diagram and fetch the document fields.
		 */
		findLoadedSourceItem(value: string): ?SourceItem
		{
			return this.loadedSourceItems.get(value) ?? null;
		},
		/**
		 * What a chip shows for a value: the readable title of the field when the window knows it,
		 * the canonical reference otherwise. Display only - the value that goes into the expression
		 * stays the canonical one.
		 */
		sourceChipLabel(value: string): string
		{
			if (!Type.isStringFilled(value))
			{
				return '';
			}

			if (!isSourceReference(value))
			{
				return value;
			}

			return this.findLoadedSourceItem(value)?.title ?? value;
		},
		/**
		 * What the button of the operand does, as its accessible name - and whether the operand
		 * carries one at all.
		 *
		 * The number of decimals carries none: it is the second argument of the rounding and goes
		 * away with it, by the button behind the closing parenthesis. The first operand carries one
		 * that clears the value: the chain starts with it and never stands without one, so its slot
		 * stays where it is and only what fills it goes - and while it is empty there is nothing to
		 * clear and no button either. The rest are taken out of the chain whole, and keep the button
		 * even while empty: an empty operand blocks confirmation, and with nothing to remove it with
		 * the chain would be stuck.
		 */
		operandRemoveLabel(index: number, name: string, isRoundArgument: boolean, isFilled: boolean): string
		{
			if (isRoundArgument)
			{
				return '';
			}

			if (index === 0)
			{
				return isFilled
					? this.getMessage(
						'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_CLEAR',
						{ '#OPERAND#': name },
					)
					: ''
				;
			}

			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_REMOVE',
				{ '#OPERAND#': name },
			);
		},
		/**
		 * How one operand shows up in the chain. What it is called follows the sign on its left: the
		 * operand right after a rounding sign is the number of decimal places of that rounding, and
		 * a source is no such number. The accessible labels carry the name of the operand along with
		 * its value: the chips are the same control otherwise, and a reader would not tell one value
		 * from another.
		 *
		 * The chip shows the operand the way it will be stored, split into its parts and painted by
		 * their roles - a title of a field carries no roles to paint. The readable title is kept
		 * where the reader of the screen needs it, in the accessible name of the same chip, so the
		 * reader still hears the name of the field and not the reference behind it.
		 */
		buildOperandView(value: string, index: number): OperandView
		{
			const sign = this.signViews[index - 1] ?? null;
			const isRoundArgument = sign?.isRound === true;
			const readableValue = this.sourceChipLabel(value);
			const isFilled = Type.isStringFilled(value.trim());
			const testId = `bizprocdesigner-expression-builder-operand-${index}`;
			const name = this.operandName(index, isRoundArgument);

			return {
				index,
				label: this.operandLabel(index, isRoundArgument),
				name,
				// Rounding takes a number of decimal places, and a source is no such number.
				canPickSource: !isRoundArgument,
				sign,
				openBrackets: this.openBrackets(index),
				closeBrackets: this.closeBrackets(index),
				isSelected: this.isOperandSelected(index),
				testId,
				chipTestId: `${testId}-chip`,
				pickSourceTestId: `bizprocdesigner-expression-builder-pick-source-${index}`,
				chipParts: describeOperandParts(value),
				chipAriaLabel: this.chipAriaLabel(index, name, readableValue, isFilled),
				removeLabel: this.operandRemoveLabel(index, name, isRoundArgument, isFilled),
			};
		},
		// The sign of a gap, for the rounding drawn away from it: its button stands after the closing
		// parenthesis of the call, while the gap itself carries the comma of the arguments.
		signAt(signIndex: ?number): ?SignView
		{
			return signIndex === null ? null : (this.signViews[signIndex] ?? null);
		},
		/**
		 * Takes the rounding off, leaving the value it rounded: the number of decimals is the second
		 * argument of the call and belongs to it, so it goes away together with the sign. Removing
		 * that argument is what does both - the shrink takes the sign along, see removeOperand.
		 */
		removeRoundAt(signIndex: number): void
		{
			this.removeOperandAt(signIndex + 1);
		},
		/**
		 * The caption above the field of the operand. Named by its place in the chain and numbered
		 * from one: the chain is of any length, so there is no other name to give the fourth operand
		 * of it - and the numbering is recounted from the model, which is what keeps it unbroken
		 * after an operand has been removed from the middle.
		 */
		operandLabel(index: number, isRoundArgument: boolean): string
		{
			if (isRoundArgument)
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_N');
			}

			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND',
				{ '#NUMBER#': String(index + 1) },
			);
		},
		// The name the chip and the accessible labels of the operand are built from: the caption of
		// the field is too long for a sentence.
		operandName(index: number, isRoundArgument: boolean): string
		{
			if (isRoundArgument)
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_N_SHORT');
			}

			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_SHORT',
				{ '#NUMBER#': String(index + 1) },
			);
		},
		/**
		 * The name of the chip. In the selection mode it is a toggle that takes the operand into the
		 * range, so it is named after that and not after opening the operand for editing; the value
		 * is left out of the name there - what the range is picked by is the place in the chain. The
		 * number of decimals of a rounding is picked by no click of its own (see isRoundPrecision),
		 * so there it is named and nothing more: it is shown picked with the value it rounds, and a
		 * name promising a pick would promise what the chip does not do.
		 *
		 * The value in the name is the readable one and not the canonical one the chip shows: the
		 * reader of the screen is told the title of the field, see sourceChipLabel.
		 */
		chipAriaLabel(index: number, name: string, readableValue: string, isFilled: boolean): string
		{
			if (this.isSelectingGroup)
			{
				return this.isRoundPrecision(index)
					? name
					: this.getMessage(
						'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_PICK_ARIA',
						{ '#OPERAND#': name },
					)
				;
			}

			return isFilled
				? this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_CHANGE_ARIA',
					{ '#OPERAND#': name, '#VALUE#': readableValue },
				)
				: this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_SET_ARIA',
					{ '#OPERAND#': name },
				);
		},
		/**
		 * How deep every parenthesis of the chain stands, counted by walking the chain itself: an
		 * opening one takes the level it opens, and the closing one of the pair takes the same, so a
		 * pair is painted with one color. The walk and not the nesting rules of groups and rounding
		 * calls read a second time - the order of the parentheses in the markup is the order
		 * buildFormulaString puts them in, and counting along it is what keeps the two from drifting.
		 */
		withBracketDepth(views: Array<OperandView>): Array<OperandView>
		{
			let depth = 0;

			for (const view of views)
			{
				for (const bracket of view.openBrackets)
				{
					depth += 1;
					bracket.depthClass = parenDepthClass(depth);
				}

				for (const bracket of view.closeBrackets)
				{
					bracket.depthClass = parenDepthClass(depth);
					depth -= 1;
				}
			}

			return views;
		},
		/**
		 * Whether the rounding standing right after the group takes that whole group as its
		 * argument. Such a call puts its own parentheses on both boundaries of the range, so the
		 * group draws none of its own: one pair carries both roles at once, it is named after the
		 * group, and taking the group off narrows the rounding to the one value the range ends with.
		 * The chain draws as many pairs as the string carries, so the rule of the assembly is asked
		 * of the assembly itself (see omitsGroupParens) and not kept here as a second copy of it.
		 */
		isGroupRounded(group: FormulaGroup): boolean
		{
			return omitsGroupParens(this.draft, group);
		},
		/**
		 * Where the argument of the rounding standing on this gap begins. A rounding closes into its
		 * call the one term right before it (see assembleChain): the group ending on that gap, if
		 * there is one; otherwise the operand itself - and where that operand is already the result
		 * of a rounding, the term begins where that earlier call does.
		 */
		roundArgumentStart(signIndex: number): number
		{
			const rounded = this.groupEndingAt(signIndex);
			if (rounded !== null)
			{
				return rounded.from;
			}

			let start = signIndex;
			while (start > 0 && this.draft.signs[start - 1] === CALC_OP.round)
			{
				start -= 1;

				const inner = this.groupEndingAt(start);
				if (inner !== null)
				{
					return inner.from;
				}
			}

			return start;
		},
		// The group whose range ends on this gap, if the chain holds one.
		groupEndingAt(index: number): ?FormulaGroup
		{
			return this.draft.groups.find((group: FormulaGroup) => group.to === index) ?? null;
		},
		/**
		 * The parentheses standing right before an operand: what the group starting here opens, and
		 * inside it the calls whose argument begins here. A group encloses such a call: the argument
		 * of the call is a range that starts where the group starts and ends no further than it does
		 * - and a call that takes the whole group instead is the one pair of the two (see
		 * roundOpeningsAt), so the order never puts a group inside its own call.
		 */
		openBrackets(index: number): Array<BracketView>
		{
			const groupIndex = this.draft.groups.findIndex((group: FormulaGroup) => group.from === index);
			const brackets = groupIndex >= 0 ? this.groupOpenings(groupIndex) : [];

			return [...brackets, ...this.roundOpeningsAt(index)];
		},
		/**
		 * The calls opening on this operand, outermost first: a rounding over a rounded value begins
		 * where the earlier call does, so of two calls starting on one operand the later sign is the
		 * outer one - hence the walk from the tail.
		 */
		roundOpeningsAt(index: number): Array<BracketView>
		{
			const brackets = [];

			for (let signIndex = this.draft.signs.length - 1; signIndex >= 0; signIndex--)
			{
				if (this.draft.signs[signIndex] !== CALC_OP.round || this.roundArgumentStart(signIndex) !== index)
				{
					continue;
				}

				// A call taking a whole group as its argument puts its parentheses on the boundaries
				// of that range, and the group draws none of its own: that one pair carries the role
				// and the name of the group parenthesis (see groupOpenings).
				const group = this.draft.groups.findIndex((item: FormulaGroup) => item.to === signIndex);

				brackets.push(group >= 0 && this.isGroupRounded(this.draft.groups[group])
					? this.groupBracket(group, true, signIndex)
					: this.roundBracket(signIndex, true));
			}

			return brackets;
		},
		/**
		 * What opens on the first operand of a group: its own parenthesis, unless a rounding right
		 * after the group already put a pair on the very same boundaries - that pair is drawn by
		 * roundOpeningsAt and carries the name of the group parenthesis.
		 */
		groupOpenings(groupIndex: number): Array<BracketView>
		{
			const group = this.draft.groups[groupIndex];

			return this.isGroupRounded(group) ? [] : [this.groupBracket(groupIndex, true)];
		},
		/**
		 * The parentheses standing right after an operand: the rounding call whose number of decimal
		 * places this operand is, and around it the group whose range ends here - the closing order
		 * of what openBrackets opens. A call closes one operand past the range it took, the number
		 * of decimals being the last thing inside it, so a group the call takes whole ends on the
		 * operand before this one and its closing half is that very parenthesis of the call - the
		 * one the group is taken off by, drawn in the place the assembly puts it.
		 */
		closeBrackets(index: number): Array<BracketView>
		{
			const brackets = [];
			const roundSignIndex = index > 0 && this.draft.signs[index - 1] === CALC_OP.round
				? index - 1
				: null
			;

			if (roundSignIndex !== null)
			{
				const rounded = this.draft.groups.findIndex((group: FormulaGroup) => {
					return group.to === roundSignIndex && this.isGroupRounded(group);
				});

				brackets.push(rounded >= 0
					? this.groupBracket(rounded, false, roundSignIndex)
					: this.roundBracket(roundSignIndex, false));
			}

			const groupIndex = this.draft.groups.findIndex((group: FormulaGroup) => group.to === index);

			if (groupIndex >= 0 && !this.isGroupRounded(this.draft.groups[groupIndex]))
			{
				brackets.push(this.groupBracket(groupIndex, false));
			}

			return brackets;
		},
		// How many roundings the chain carries: a change that leaves the groups alone can still take
		// one of them away, see removeOperandAt.
		roundSignCount(): number
		{
			return this.draft.signs.filter((sign: string) => sign === CALC_OP.round).length;
		},
		/**
		 * A parenthesis of a group: a control that takes its own group off, named after the place of
		 * that group in the chain - the chain can hold several groups, and a name shared by all of
		 * them would leave a reader with no way to tell which one is being taken off. A group a
		 * rounding takes whole is named by what taking it off leads to and not by the action alone:
		 * the rounding is about to narrow to the one value the range ends with.
		 */
		groupBracket(groupIndex: number, isOpening: boolean, roundSignIndex: ?number = null): BracketView
		{
			const group = this.draft.groups[groupIndex];
			const side = isOpening ? 'open' : 'close';
			const labelKey = this.isGroupRounded(group)
				? 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_UNGROUP_ROUND_ARIA'
				: 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_UNGROUP_ARIA'
			;

			return {
				key: `group-${side}-${groupIndex}`,
				text: isOpening ? '(' : ')',
				isGroup: true,
				roundSignIndex,
				ariaLabel: this.getMessage(labelKey, {
					'#NUMBER#': String(groupIndex + 1),
					'#FROM#': this.operandName(group.from, false),
					'#TO#': this.operandName(group.to, false),
				}),
				ungroupAt: group.from,
				testId: `bizprocdesigner-expression-builder-group-${side}-${isOpening ? group.from : group.to}`,
			};
		},
		/**
		 * A parenthesis of a rounding call that is not the boundary of a group: it shows how far the
		 * call reaches, next to the mark the sign raises while it is hovered (see showSignScope),
		 * and that is all it does. Rounding is taken off in the menu of its own sign, so this is no
		 * control and no stop of the keyboard walk either.
		 */
		roundBracket(signIndex: number, isOpening: boolean): BracketView
		{
			const side = isOpening ? 'open' : 'close';

			return {
				key: `round-${side}-${signIndex}`,
				text: isOpening ? '(' : ')',
				isGroup: false,
				ariaLabel: null,
				ungroupAt: null,
				roundSignIndex: signIndex,
				testId: `bizprocdesigner-expression-builder-round-${side}-${signIndex}`,
			};
		},
		selectMode(modeId: ExpressionBuilderMode): void
		{
			this.currentMode = modeId;
			this.leaveMode();
			// The mode redraws the whole formula block, and aria-pressed alone does not tell what is
			// in the window now: the hint of the mode does.
			LiveAnnouncer.announce(this.currentModeHint);
		},
		/**
		 * What no mode carries into the next one: the open operand and the picked range are of the
		 * chain, the open value is of the modification, and both are out of reach everywhere but
		 * their own mode.
		 *
		 * Both ways the mode changes lead here - the own switch and the host that owns the mode
		 * through its prop, see the watcher of activeMode - so an unfinished range never waits out
		 * a visit to another tab.
		 */
		leaveMode(): void
		{
			this.editingOperand = null;
			this.isEditingModifierSource = false;
			this.exitGrouping();
		},
		/**
		 * One row of the sign menu. Rounding closes into a call the one term standing right before
		 * the sign, so it is unavailable wherever the model would refuse such a draft: the item
		 * stays reachable and names the reason instead of going silent (the disabled option of
		 * ui.system.menu keeps the item focusable and still calls the handler).
		 */
		buildOperationItem(operation: Object): Object
		{
			const gapIndex = this.openSignIndex ?? 0;
			const isBlocked = operation.id === CALC_OP.round && !this.isRoundAllowedAt(gapIndex);
			// The one term a rounding cannot take: the call standing left of the sign has a group
			// inside it already, and a group inside a call is a nesting the model does not express.
			const reason = isBlocked
				? this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_ROUND_BLOCK_ROUNDED_GROUP')
				: ''
			;

			return {
				id: `bizprocdesigner-expression-builder-sign-${gapIndex}-operation-${operation.id}`,
				// The sign leads the name, as it stands in the chain itself.
				title: operation.menuSign ? `${operation.menuSign} ${operation.title}` : operation.title,
				subtitle: reason,
				disabled: isBlocked,
				onClick: () => {
					if (isBlocked)
					{
						LiveAnnouncer.announce(reason);

						return;
					}

					this.selectOperation(operation.id);
				},
			};
		},
		/**
		 * Whether the sign can become a rounding one. The number of decimal places comes with the
		 * rounding and takes no value of the chain (see setRoundSign), so nothing in the chain is
		 * about to lose its place: the one refusal left is a term the model cannot write out inside
		 * a call, and which one that is the model itself answers (see canRoundAt).
		 */
		isRoundAllowedAt(gapIndex: number): boolean
		{
			return canRoundAt(this.draft, gapIndex);
		},
		/**
		 * Whether the rounding on the gap takes a whole group as its argument and not one value.
		 * Asked of one gap where isGroupRounded is asked of a whole range - the group ending right
		 * on the gap is the term the call closes around (see roundArgumentStart).
		 */
		isRoundOverGroup(gapIndex: number): boolean
		{
			return this.draft.signs[gapIndex] === CALC_OP.round && this.groupEndingAt(gapIndex) !== null;
		},
		/**
		 * Choosing the sign right after a group is what hands that whole group to a rounding and
		 * what takes it back again, and the chain says so both ways - the same change said out loud
		 * when the group itself is taken off, see ungroupAt. The parentheses of the group give way
		 * to the ones of the call here, so a reader left without the announcement would only learn
		 * the new reach of the rounding by walking the parentheses again.
		 *
		 * A rounding comes with a number of decimal places of its own and leaves every value of the
		 * chain in its place, so it is put in by an action of the model and not by a sign swapped
		 * for another (see setRoundSign).
		 */
		selectOperation(operationId: string): void
		{
			if (this.openSignIndex !== null)
			{
				const gapIndex = this.openSignIndex;
				const wasOverGroup = this.isRoundOverGroup(gapIndex);
				this.draft = operationId === CALC_OP.round
					? setRoundSign(this.draft, gapIndex, ROUND_PRECISION_DEFAULT)
					: setSign(this.draft, gapIndex, operationId)
				;
				const isOverGroup = this.isRoundOverGroup(gapIndex);

				if (isOverGroup !== wasOverGroup)
				{
					LiveAnnouncer.announce(this.getMessage(isOverGroup
						? 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_ROUND_LIMITED'
						: 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_ROUND_UNDONE'));
				}
			}

			this.closeOperationMenu();
		},
		/**
		 * A rounding takes the one term standing right before it, so it marks that term while it is
		 * hovered or focused: the group it reaches over is seen nowhere else, and read one sign at a
		 * time the chain would leave a reader to guess how far the call goes. Decoration only - the
		 * model is not touched and the mark takes no part in the assembly.
		 */
		showSignScope(index: number): void
		{
			this.scopeSignIndex = index;
		},
		hideSignScope(): void
		{
			this.scopeSignIndex = null;
		},
		/**
		 * The parentheses of a group answer the cursor as a pair: a group is what stands between
		 * them, and lighting up the one under the cursor alone would leave the other end of the
		 * group - the very thing the click takes off - unmarked. Both parentheses of a pair carry
		 * the place the group starts at (data-group, see ungroupAt), so the one under the cursor
		 * finds its twin by that.
		 *
		 * The pair answers the keyboard the same way it answers the cursor - the way the sign of a
		 * rounding shows its reach on focus as well as on hover: a parenthesis reached by Tab and
		 * lighting up alone would leave the other end of the group unmarked, and the click about to
		 * be made takes both.
		 *
		 * The class goes onto the nodes and not into the state of the component on purpose: the
		 * chain is a wrapping inline flow inside a window that measures itself, so a render on every
		 * pointer move would re-lay the formula and re-fit the window under the cursor. The tooltip
		 * of the same parenthesis is kept out of the render state for that very reason, see
		 * showUngroupHint.
		 */
		showGroupPair(bracket: HTMLElement): void
		{
			this.groupPairElements(bracket).forEach((element: HTMLElement) => {
				Dom.addClass(element, PAIRED_BRACKET_CLASS);
			});
		},
		hideGroupPair(bracket: HTMLElement): void
		{
			this.groupPairElements(bracket).forEach((element: HTMLElement) => {
				Dom.removeClass(element, PAIRED_BRACKET_CLASS);
			});
		},
		/**
		 * The cursor or the focus has reached a parenthesis of a group: both mark the pair it belongs
		 * to and both raise its tooltip. One pair of entry points for the two, because what the user
		 * is told about the parenthesis does not depend on how it was reached - a formula walked by
		 * Tab showed neither the pair nor the word for what the click does.
		 */
		enterGroupBracket(bracket: HTMLElement): void
		{
			this.showGroupPair(bracket);
			this.showUngroupHint(bracket);
		},
		leaveGroupBracket(bracket: HTMLElement): void
		{
			this.hideGroupPair(bracket);
			this.hideUngroupHint();
		},
		/**
		 * The tooltip of a parenthesis, raised by the pointer and by the keyboard alike and taken off
		 * by Esc (WCAG 1.4.13). A layer of its own and not the hint directive of the design system:
		 * that directive listens to the pointer only, and the window has no way to reach the tooltip
		 * it holds.
		 *
		 * Esc is answered by the layer itself (closeByEsc): of all the popups that see one Esc,
		 * main.popup lets the topmost one act, and the tooltip stands above the window - so the same
		 * keystroke takes the tooltip off and leaves the window open, the way it works for the menu
		 * of an operation sign. Answering Esc here instead would close the tooltip first and let the
		 * window take the very same keystroke as its own.
		 *
		 * The parenthesis is described by the tooltip while it stands: the directive never tied the
		 * two together, so what the tooltip says reached no reader of the screen at all.
		 */
		showUngroupHint(bracket: HTMLElement): void
		{
			this.hideUngroupHint();

			const content = Dom.create('span', {
				attrs: { class: HINT_CONTENT_CLASS, id: UNGROUP_HINT_ID },
				text: this.ungroupHintText,
			});

			this.ungroupHintPopup = new Popup({
				id: UNGROUP_HINT_POPUP_ID,
				bindElement: bracket,
				bindOptions: { position: 'bottom' },
				content,
				className: HINT_POPUP_CLASS,
				darkMode: true,
				angle: true,
				animation: 'fading',
				autoHide: false,
				closeByEsc: true,
				cacheable: false,
				focusTrap: false,
				events: { onPopupClose: this.hideUngroupHint },
			});

			this.ungroupHintPopup.show();
			Dom.attr(bracket, 'aria-describedby', UNGROUP_HINT_ID);
			this.hintedBracketElement = bracket;
		},
		// Held in hand and dropped in one place: the tooltip goes away by the pointer, by the focus,
		// by Esc and with the window, and closing it by Esc lands here as well.
		hideUngroupHint(): void
		{
			Dom.attr(this.hintedBracketElement, 'aria-describedby', null);
			this.hintedBracketElement = null;

			// Taken out of hand before it is destroyed: the closing raises the event this method is
			// subscribed to, and a second pass would destroy a popup that is already gone.
			const popup = this.ungroupHintPopup;
			this.ungroupHintPopup = null;
			popup?.destroy();
		},
		// Both parentheses of the group the given one belongs to, itself included.
		groupPairElements(bracket: HTMLElement): Array<HTMLElement>
		{
			const group = bracket.dataset.group;
			const chain = bracket.closest(`.${CHAIN_CLASS}`);

			if (!Type.isStringFilled(group) || chain === null)
			{
				return [bracket];
			}

			return [...chain.querySelectorAll(`.${GROUP_BRACKET_CLASS}[data-group="${group}"]`)];
		},
		// Whether the operand is one of those the shown rounding scope covers, see roundScope.
		isOperandInRoundScope(index: number): boolean
		{
			const scope = this.roundScope;

			return scope !== null && scope.from <= index && index <= scope.to;
		},
		// Whether the sign stands between two operands the shown rounding scope covers.
		isSignInRoundScope(index: number): boolean
		{
			const scope = this.roundScope;

			return scope !== null && scope.from <= index && index < scope.to;
		},
		focusOperandChip(index: number): void
		{
			void this.$nextTick(() => {
				this.operandChipElement(index)?.focus();
			});
		},
		/**
		 * Whether the range being picked may still take this operand in. Nothing picked yet - the
		 * operand belongs to at least one range the model would accept; a range already picked - the
		 * operand stands right beside it and widens it into a range the model still accepts. Marked
		 * chips are what the mode offers, so what is left to choose is seen before the click.
		 */
		isOperandGroupable(index: number): boolean
		{
			if (!this.isSelectingGroup || this.isOperandSelected(index) || this.isRoundPrecision(index))
			{
				return false;
			}

			const selection = this.groupSelection;

			if (selection === null)
			{
				return this.draft.operands.some((operand: string, other: number) => (
					canGroupOperands(this.draft, Math.min(index, other), Math.max(index, other))
					&& other !== index
				));
			}

			return (index < selection.from && canGroupOperands(this.draft, index, selection.to))
				|| (index > selection.to && canGroupOperands(this.draft, selection.from, index))
			;
		},
		/**
		 * Whether the operand is the number of decimals of a rounding. Such an operand belongs to
		 * the call of that rounding and not to the chain: the range is picked over values, and this
		 * one is no value of the formula - it gets into the range with the value it rounds, and is
		 * never an end of it.
		 */
		isRoundPrecision(index: number): boolean
		{
			return index > 0 && this.draft.signs[index - 1] === CALC_OP.round;
		},
		/**
		 * Whether the operand is shown as picked. The number of decimals of a rounding is picked
		 * with the value it rounds and never on its own (see isRoundPrecision), so it carries the
		 * state of the operand before it - the range is drawn over the chain, and a gap in the paint
		 * where the decimals stand would read as a range broken in two.
		 */
		isOperandSelected(index: number): boolean
		{
			const selection = this.groupSelection;

			if (selection === null)
			{
				return false;
			}

			const picked = this.isRoundPrecision(index) ? index - 1 : index;

			return selection.from <= picked && picked <= selection.to;
		},
		/**
		 * What a click on a chip does: in the selection mode it moves the border of the range, and
		 * everywhere else it opens the operand for editing. The two never overlap - entering the
		 * mode folds the open operand back into its chip first, see startGrouping.
		 */
		handleOperandClick(index: number): void
		{
			if (this.isSelectingGroup)
			{
				this.toggleOperandSelection(index);

				return;
			}

			this.startEditingOperand(index);
		},
		/**
		 * How the picked range follows the clicks. The range is a continuous one: a click outside it
		 * stretches it up to the value clicked, and a click inside trims it back to there. A value
		 * the range cannot reach - a group already standing in the way of it - leaves the range as
		 * it was, so every range the window shows is one it can group. Nothing of this reaches the
		 * model: the chain is untouched until the range is confirmed, which is what makes cancelling
		 * free by construction.
		 */
		toggleOperandSelection(index: number): void
		{
			// The number of decimals is no value of the chain and no end of a range: it travels with
			// the value it rounds (see isRoundPrecision).
			if (this.isRoundPrecision(index))
			{
				return;
			}

			this.groupSelection = this.nextSelection(index);
			LiveAnnouncer.announce(this.groupSelectionText);
		},
		nextSelection(index: number): ?FormulaGroup
		{
			const selection = this.groupSelection;

			if (selection === null)
			{
				return { from: index, to: index };
			}

			const { from, to } = selection;

			// A range grows over values, and the decimals of a rounding standing between them come
			// along: a click on the next value is what widens the range across them (see
			// isRoundPrecision).
			if (index < from)
			{
				return canGroupOperands(this.draft, index, to) ? { from: index, to } : selection;
			}

			if (index > to)
			{
				return canGroupOperands(this.draft, from, index) ? { from, to: index } : selection;
			}

			if (index === from)
			{
				return from === to ? null : { from: from + 1, to };
			}

			// Inside the range, its far end included: the click trims the range down to the operand
			// it landed on, and the last operand of the range takes the range off it altogether.
			return { from, to: index === to ? to - 1 : index };
		},
		/**
		 * Enters the range-selection mode. The open operand is folded back into its chip first: the
		 * chain holds at most one open operand, and in this mode a chip is a toggle and not the
		 * opener of a field. The mode changes what every chip of the chain does, and the pressed
		 * state of one chip is no announcement of that - the mode says so itself.
		 *
		 * The focus goes to the first chip of the chain: the button the mode was entered by goes
		 * disabled with it and holds the focus no longer, and the chips are what the mode is for.
		 */
		startGrouping(): void
		{
			this.editingOperand = null;
			this.groupSelection = null;
			this.isSelectingGroup = true;
			LiveAnnouncer.announce(
				this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_MODE_ON'),
			);
			this.focusOperandChip(0);
		},
		/**
		 * Puts the picked range into the model. The focus goes to the opening parenthesis of the new
		 * group: the button just pressed is gone with the mode, and the parenthesis is what the
		 * group can be taken off by.
		 *
		 * A range picked right before a rounding sign already standing there is what hands the whole
		 * range to that rounding - the same change said out loud from the other side when the sign
		 * itself is chosen, see selectOperation. The parentheses drawn here are the ones of the
		 * call, so a reader told only of the grouping would learn the new reach of the rounding by
		 * walking the parentheses again.
		 */
		confirmGrouping(): void
		{
			const selection = this.groupSelection;
			const grouped = selection === null ? null : groupOperands(this.draft, selection.from, selection.to);

			if (grouped === null)
			{
				return;
			}

			const from = selection.from;
			this.draft = grouped;
			this.exitGrouping();
			LiveAnnouncer.announce(
				this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_DONE'),
			);

			const group = this.draft.groups.find((item: FormulaGroup) => item.from === from) ?? null;

			if (group !== null && this.isGroupRounded(group))
			{
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_ROUND_LIMITED'),
				);
			}

			void this.$nextTick(() => {
				this.chainElement('group-open', from)?.focus();
			});
		},
		/**
		 * Leaves the mode with the chain as it was - and it cannot be otherwise: the range never
		 * reached the model. The focus goes back to the button the mode was entered by.
		 */
		cancelGrouping(): void
		{
			this.exitGrouping();
			LiveAnnouncer.announce(
				this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_CANCELLED'),
			);
			void this.$nextTick(() => {
				this.groupStartElement()?.focus();
			});
		},
		exitGrouping(): void
		{
			this.isSelectingGroup = false;
			this.groupSelection = null;
		},
		/**
		 * Takes off the group the operand belongs to - which group that is the model counts itself
		 * (see ungroupOperands), so both parentheses of a pair lead here with the same operand. The
		 * parenthesis just clicked goes away with the group, so the focus moves to the chip of the
		 * operand the group started at.
		 *
		 * A group a rounding takes whole is taken off with the consequence said out loud: the call
		 * loses every value of the range but the last one, which is the only one left standing right
		 * before the sign. Which case it is the chain being left behind answers, not the one just
		 * built - the group is what the call reached over, and it is no longer there to be asked.
		 */
		ungroupAt(index: number): void
		{
			const group = this.draft.groups.find((item: FormulaGroup) => {
				return item.from <= index && index <= item.to;
			});
			const isRoundNarrowed = group !== undefined && this.isGroupRounded(group);

			// The parenthesis the tooltip stands by goes away with the group it took off.
			this.hideUngroupHint();
			this.draft = ungroupOperands(this.draft, index);
			LiveAnnouncer.announce(this.getMessage(
				isRoundNarrowed
					? 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_UNDONE_ROUND'
					: 'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_UNDONE',
			));
			this.focusOperandChip(index);
		},
		/**
		 * Opens the operand in the field its chip stands for - the field keeps the canonical value,
		 * the one that goes into the expression, while the chip shows the readable label of it. One
		 * operand at a time: opening another one folds this one back into its chip.
		 */
		startEditingOperand(index: number): void
		{
			this.editingOperand = index;
			void this.$nextTick(() => {
				this.openOperandField()?.focus();
			});
		},
		/**
		 * Enter finishes the input: the operand folds back into its chip, and the focus follows it,
		 * because the field it was in is gone. Escape is left to the window, where it closes it.
		 *
		 * The keystroke has to be cancelled (see the template): the focus lands on the chip button
		 * while the very same Enter is still being processed, and the keypress that follows would
		 * activate it - the operand would open right back into its field.
		 */
		finishEditingOperand(): void
		{
			const index = this.editingOperand;
			this.editingOperand = null;
			// Only ever called from the open field, so there is an operand to fold; a chip is
			// focused for that operand and never for another one.
			if (index !== null)
			{
				this.focusOperandChip(index);
			}
		},
		/**
		 * Leaving the field for another control finishes the input as well, and the focus stays where
		 * it went. A blur to nowhere (no relatedTarget: a click on non-focusable markup, and any
		 * click on a button in Safari) says nothing about where the click went, so the click itself
		 * decides: the fold waits for it, and handleDocumentClick keeps the field open for a click
		 * that stayed in the row.
		 *
		 * A pointer gesture is the same case: the blur it causes comes before its own click, so the
		 * fold waits for that click - see handleDocumentPointerUp and handleDocumentClick. With no
		 * gesture there is no click to wait for, and a blur to nowhere is a programmatic one - the
		 * field stays open.
		 */
		handleOperandBlur({ relatedTarget }: FocusEvent): void
		{
			const rowEl = this.openOperandRow();
			if (Type.isDomNode(relatedTarget) && rowEl?.contains(relatedTarget))
			{
				return;
			}

			if (this.isPointerPressed)
			{
				this.operandToFoldOnClick = this.editingOperand;

				return;
			}

			if (!Type.isDomNode(relatedTarget))
			{
				return;
			}

			this.editingOperand = null;
		},
		handleDocumentPointerDown(): void
		{
			this.isPointerPressed = true;
		},
		/**
		 * A mouse leaves the field while its button is still down, so for it the press alone tells
		 * that a click is on its way. A touch is released earlier than that: the compatibility mouse
		 * events that move the focus come after pointerup, so for anything but a mouse the gesture is
		 * only over once its click has been delivered - see handleDocumentClick. A cancelled pointer
		 * brings no click at all and ends the gesture right here.
		 */
		handleDocumentPointerUp(event: PointerEvent): void
		{
			this.isPointerPressed = event.type === 'pointerup' && event.pointerType !== 'mouse';
		},
		/**
		 * The listeners below serve one state - an operand opened into its field - so they live
		 * exactly as long as it does: with the chain folded, and in the two modes where the chain is
		 * out of reach, every click in the editor behind the window would pass through them for
		 * nothing. The pressed pointer and the fold waiting for its click belong to a gesture over
		 * that open field, so they go away together with the listeners instead of waiting for a click
		 * that may never come.
		 */
		syncOperandDocumentListeners(): void
		{
			this.setOperandDocumentListeners(this.editingOperand !== null);
		},
		setOperandDocumentListeners(isBound: boolean): void
		{
			if (isBound === this.isOperandDocumentBound)
			{
				return;
			}

			this.isOperandDocumentBound = isBound;
			const subscribe = isBound ? Event.bind : Event.unbind;
			subscribe(document, 'pointerdown', this.handleDocumentPointerDown);
			subscribe(document, 'pointerup', this.handleDocumentPointerUp);
			subscribe(document, 'pointercancel', this.handleDocumentPointerUp);
			subscribe(document, 'click', this.handleDocumentClick);
			if (!isBound)
			{
				this.isPointerPressed = false;
				this.operandToFoldOnClick = null;
			}
		},
		/**
		 * Finishes the input a click started elsewhere, now that the click has been delivered: the
		 * document sees it after the control it landed on, so the row was still in place while it
		 * travelled there. Folding it any earlier moves everything below - the footer buttons and the
		 * chip of the other operand - out from under the cursor, and the click lands on nothing.
		 *
		 * The operand is only folded if it is still the one the field was left for: a click on the
		 * chip of the other operand opens that one instead, and there is nothing to fold any more.
		 * A click that landed in the row itself leaves the field open - the source button of the
		 * operand lives there, and a blur to nowhere is the only thing its click reports in Safari.
		 */
		handleDocumentClick({ target }: MouseEvent): void
		{
			// The click ends the gesture, whether or not anything was waiting for it.
			this.isPointerPressed = false;
			const index = this.operandToFoldOnClick;
			this.operandToFoldOnClick = null;
			if (index === null || this.editingOperand !== index)
			{
				return;
			}

			const rowEl = this.openOperandRow();
			if (Type.isDomNode(target) && rowEl?.contains(target))
			{
				return;
			}

			this.editingOperand = null;
		},
		/**
		 * Grows the chain by one empty operand and opens it right away: the button is pressed to
		 * fill the operand it adds, and the field is where that is done. The sign of the new operand
		 * is the sum - the first operation of the catalogue and the neutral one for adding things up.
		 */
		addOperand(): void
		{
			this.draft = appendOperand(this.draft, '', CALC_OP.add);
			this.startEditingOperand(this.draft.operands.length - 1);
		},
		/**
		 * Removing an operand takes the sign that belongs to it along, so the chain stays connected;
		 * which sign that is the domain counts itself (see removeOperand). The last operand is not
		 * removed but replaced by an empty chain of one: the calculator always shows an operand, and
		 * an empty one is the state it opens in.
		 *
		 * The focus goes to the chip that took the place of the removed operand, or to the last chip
		 * of a chain that has just lost its tail - the button just pressed is gone with the operand.
		 */
		// The button of the first operand empties it, the button of any other takes it out of the
		// chain: see operandRemoveLabel, which is the name the button carries for a reader.
		clearOrRemoveOperandAt(index: number): void
		{
			if (index === 0)
			{
				this.draft = setOperand(this.draft, index, '');
				this.focusOperandChip(index);

				return;
			}

			this.removeOperandAt(index);
		},
		removeOperandAt(index: number): void
		{
			const groupCount = this.draft.groups.length;
			const roundCount = this.roundSignCount();
			this.draft = this.draft.operands.length > 1
				? removeOperand(this.draft, index)
				: initialDraft()
			;
			// The shrink can take a group along: the operand was the only one it held, or the range
			// left over assembles the very string the chain assembles without it (see removeOperand).
			// The parenthesis that took the group off leaves the chain with it, and the chip the
			// focus lands on says nothing about a grouping that is no longer there.
			if (this.draft.groups.length < groupCount)
			{
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_UNDONE'),
				);
			}
			// The first operand of a group is the first argument of the rounding that group holds,
			// so the shrink can take the sign along while the group itself lives on (see
			// removeOperand). That is an operation gone and not a range narrowed, and neither the
			// chain that keeps its parentheses nor the preview of a reference says so on its own.
			if (this.roundSignCount() < roundCount)
			{
				LiveAnnouncer.announce(
					this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_ROUND_UNDONE'),
				);
			}
			// The removed operand is a folded chip, so no field of its own was open; a field opened
			// on another operand is being left by this very click, and its index has just shifted.
			this.editingOperand = null;
			this.focusOperandChip(Math.min(index, this.draft.operands.length - 1));
		},
		selectModifier(modifierId: string): void
		{
			this.modifierId = modifierId;
		},
		/**
		 * Every list of the window goes through here and not straight to the picker: the dialog it
		 * opens lives outside the markup of the window, and the window may be taken down while the
		 * list stands open - by its host and not by the user, see closeExpressionBuilder of the
		 * mount. Held in hand, the dialog is hidden on the way out (see beforeUnmount); left to
		 * itself, it would stay in the document until someone closes it by hand.
		 */
		async pickFromList(options: Object): Promise<?string>
		{
			try
			{
				return await EntityPicker.pickOne({
					...options,
					onOpen: (dialog: Object) => {
						this.openedPicker = dialog;
					},
				});
			}
			finally
			{
				this.openedPicker = null;
			}
		},
		/**
		 * The modifier of the chain, picked in the standard selector bound to the chip that holds it.
		 * The set offered is the one applicable to the type of the source in hand, see modifierList.
		 */
		async openModifierPicker(): Promise<void>
		{
			const targetNode = this.getChipElement('modifierChip');

			if (!Type.isDomNode(targetNode))
			{
				return;
			}

			const picked = await this.pickFromList({
				targetNode,
				ariaLabel: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFIERS_LIST_LABEL'),
				tabTitle: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODE_MODIFICATION'),
				items: this.modifierList.map((modifier: Object) => ({
					id: modifier.id,
					title: this.getMessage(modifier.labelKey),
					subtitle: this.getMessage(modifier.descriptionKey),
				})),
			});

			if (this.isDestroyed)
			{
				return;
			}

			if (Type.isStringFilled(picked))
			{
				this.selectModifier(picked);
			}

			// The dialog took the focus with it, and the chip it was opened from is the control it
			// has to come back to - whether something was picked or the dialog was just closed.
			this.getChipElement('modifierChip')?.focus();
		},
		/**
		 * Clearing the source drops its types and the chosen modifier with it: a modifier is only
		 * applicable to a type, and the type is gone. The clear button goes away with the value, so
		 * the focus moves to the chip body - the control that fills the chip again.
		 */
		clearModifierSource(): void
		{
			this.modifierSource = '';
			this.modifierSourceTypes = { type: null, baseType: null };
			this.modifierId = null;
			void this.$nextTick(() => {
				this.getChipElement('sourceChip')?.focus();
			});
		},
		/**
		 * Clearing the modifier leaves the source and its types alone: the source is where the set of
		 * modifiers comes from, and it stays chosen. The clear button goes away with the value, so the
		 * focus moves to the chip body - the control that fills the chip again.
		 */
		clearModifier(): void
		{
			this.modifierId = null;
			void this.$nextTick(() => {
				this.getChipElement('modifierChip')?.focus();
			});
		},
		/**
		 * The value of one operand of the chain, picked in the standard selector. A pick folds the
		 * operand back into its chip: the chip now has a value to show.
		 */
		async pickOperandSource(index: number, targetNode: ?HTMLElement): Promise<void>
		{
			const value = await this.pickSourceValue(targetNode);

			if (this.isDestroyed || !Type.isStringFilled(value))
			{
				return;
			}

			this.draft = setOperand(this.draft, index, value);
			this.editingOperand = null;
			this.focusOperandChip(index);
		},
		/**
		 * Opens the value of the modification in the field its chip stands for: the value is typed by
		 * hand the same way the leaf of a tree and the operand of a chain are, and the source button
		 * standing in that row is the other way to fill it. A source bound by the host is fixed -
		 * there is nothing to type into and no field to open.
		 */
		startEditingModifierSource(): void
		{
			if (this.isModifierSourceFixed)
			{
				return;
			}

			this.isEditingModifierSource = true;
			void this.$nextTick(() => {
				this.$refs.modifierSourceField?.focus();
			});
		},
		/**
		 * The typing is over: the value folds back into its chip, and the focus follows it because
		 * the field it was in is gone. Enter is cancelled in the template for the reason the chain
		 * cancels it - the focus lands on the chip button while the same Enter is still travelling,
		 * and the keypress that follows would open the field right back.
		 */
		finishEditingModifierSource(): void
		{
			this.isEditingModifierSource = false;
			void this.syncModifierSourceTypes();
			void this.$nextTick(() => {
				this.getChipElement('sourceChip')?.focus();
			});
		},
		/**
		 * Leaving the field for another control finishes the typing - unless that control belongs to
		 * the row of the value itself: the button that picks a source stands there, and a blur
		 * towards it would fold the row away before its own click is delivered. A blur to nowhere
		 * says nothing about where the click went (a click on non-focusable markup, and any click on
		 * a button in Safari), so the row stays open - the same rule the slot of the tree goes by.
		 */
		handleModifierSourceBlur({ relatedTarget }: FocusEvent): void
		{
			if (relatedTarget === null || this.$refs.modifierSourceRow?.contains(relatedTarget))
			{
				return;
			}

			this.finishEditingModifierSource();
		},
		/**
		 * The types of the value in hand, looked up anew after it was typed: only the lists of the
		 * window carry types, so they have to be collected before the lookup - a value typed before
		 * the first pick would otherwise always read as one of an unknown type. The value is checked
		 * again after the wait: the one the types are written for has to be the one still in hand.
		 */
		async syncModifierSourceTypes(): Promise<void>
		{
			const value = this.modifierSource;

			await this.ensureSourcesLoaded();

			if (this.isDestroyed || this.modifierSource !== value)
			{
				return;
			}

			this.modifierSourceTypes = this.findSourceTypes(value);
			this.dropInapplicableModifier();
		},
		/**
		 * A modifier belongs to the type it is applicable to, so a value of another type leaves it
		 * without one: the modifier the window no longer offers is no modifier of this formula.
		 */
		dropInapplicableModifier(): void
		{
			if (this.modifierId === null)
			{
				return;
			}

			const isApplicable = this.modifierList.some(
				(modifier: Object) => modifier.id === this.modifierId,
			);

			if (!isApplicable)
			{
				this.modifierId = null;
			}
		},
		/**
		 * The source the modification applies to, picked in the standard selector bound to the button
		 * that was pressed. What the modifiers are filtered by is the type of that source, and only
		 * the lists of the window carry types - so the type of a picked value is looked up in them,
		 * whichever picker answered. A value none of them offers is a value of an unknown type, which
		 * is a state of its own: all the modifiers are offered and the window says so.
		 */
		async pickModifierSource(targetNode: ?HTMLElement): Promise<void>
		{
			const value = await this.pickSourceValue(targetNode ?? this.getChipElement('sourceChip'));

			if (this.isDestroyed)
			{
				return;
			}

			if (Type.isStringFilled(value))
			{
				this.modifierSource = value;
				this.modifierSourceTypes = this.findSourceTypes(value);
				this.modifierId = null;
				// The picker of the host answers before the sections are collected (see pickSourceValue),
				// and the type of a value lives in them alone: read now, it would stay unknown for good.
				// The lookup is made again once they arrive, over the value still in hand by then.
				void this.syncModifierSourceTypes();
			}

			this.isEditingModifierSource = false;
			void this.$nextTick(() => {
				this.getChipElement('sourceChip')?.focus();
			});
		},
		/** The two type strings of a value the lists of the window offer, see SourceTypes. */
		findSourceTypes(value: string): SourceTypes
		{
			for (const section of this.visibleSourceSections)
			{
				const item = section.items.find((candidate: SourceItem) => candidate.value === value);

				if (item)
				{
					return { type: item.type ?? null, baseType: item.baseType ?? null };
				}
			}

			return { type: null, baseType: null };
		},
		/**
		 * The call of a function put into the field of a host that owns the formula itself, see the
		 * `insert` way of the mode: the pick is the whole gesture, and the arguments are typed into
		 * that field afterwards.
		 */
		async pickFunctionToInsert(): Promise<void>
		{
			const name = await this.pickFunctionName(this.insertFunctionElement());

			if (this.isDestroyed || !Type.isStringFilled(name))
			{
				return;
			}

			const item = this.offeredFunctionItems.find(
				(candidate: SourceItem) => candidate.title === name,
			);

			if (item && Type.isStringFilled(item.value))
			{
				this.$emit('apply', withFunctionArgument(item, this.boundSource));
			}
		},
		/**
		 * One gesture over the tree, applied to the model. The tree itself draws and never changes
		 * (see FormulaTree): every click arrives here with the path it happened at, so the whole of
		 * the state stays with the one owner whatever the tree grows into.
		 */
		handleTreeAction(
			{ type, path, value, targetNode }: {
				type: string,
				path: Array<number>,
				value?: string,
				targetNode?: HTMLElement,
			},
		): void
		{
			switch (type)
			{
				case TREE_ACTION.insertFunction:
				case TREE_ACTION.wrapFunction:
				case TREE_ACTION.replaceFunction:
					this.editingTreePath = null;
					void this.pickFunctionFor(path, type, targetNode);
					break;

				case TREE_ACTION.unwrap:
				{
					// The name goes with the call, so it is read while the call is still there.
					const name = this.treeCallName(path);
					this.functionTree = unwrapCallAt(this.functionTree, path);
					// What the call held stands in its place now, and the cross just pressed went away
					// with the call.
					this.focusTreeNode(path);
					this.announceTree('FUNCTIONS_TREE_UNWRAP_DONE', { '#NAME#': name });
					break;
				}

				case TREE_ACTION.clear:
					this.functionTree = clearNodeAt(this.functionTree, path);
					this.closeTreeField(path);
					// The slot stays where it was and is empty again, so the focus stays on it too.
					this.focusTreeNode(path);
					this.announceTree('FUNCTIONS_TREE_VALUE_CLEARED');
					break;

				case TREE_ACTION.removeArgument:
				{
					const parentPath = path.slice(0, -1);
					const name = this.treeCallName(parentPath);
					this.functionTree = removeArgumentAt(
						this.functionTree,
						parentPath,
						path[path.length - 1],
					);
					this.closeTreeField(path);
					// The argument that took the place of the removed one, or the last one left of a
					// call that has just lost its tail - the way the chain moves the focus after a
					// shrink, see removeOperandAt.
					this.focusTreeNode(this.argumentAfterRemoval(path));
					this.announceTree('FUNCTIONS_TREE_ARGUMENT_REMOVED', {
						'#NUMBER#': String(path[path.length - 1] + 1),
						'#NAME#': name,
					});
					break;
				}

				case TREE_ACTION.addArgument:
					this.functionTree = addArgumentAt(this.functionTree, path);
					this.announceTree('FUNCTIONS_TREE_ARGUMENT_ADDED', {
						'#NUMBER#': String(getNodeAt(this.functionTree, path)?.args?.length ?? 0),
						'#NAME#': this.treeCallName(path),
					});
					break;

				case TREE_ACTION.edit:
					this.editingTreePath = path;
					break;

				case TREE_ACTION.term:
					this.functionTree = setTermAt(this.functionTree, path, value ?? '');
					break;

				case TREE_ACTION.commit:
				case TREE_ACTION.blur:
					this.finishTreeEditing(path);
					break;

				case TREE_ACTION.pickSource:
					void this.pickSourceForSlot(path, targetNode);
					break;

				// No default: an action the tree does not raise is nothing to guess about.
			}
		},
		/**
		 * What a change of the tree says out loud. Every structural action of the chain is announced
		 * (a group taken off, a rounding undone, a range picked), and the tree is worked with the
		 * same way: the formula is redrawn whole, and the button just pressed is gone with the node
		 * it belonged to - nothing else tells a reader what has happened.
		 */
		announceTree(key: string, replacements: ?Object = null): void
		{
			LiveAnnouncer.announce(
				this.getMessage(`BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_${key}`, replacements),
			);
		},
		// The name of the call standing at the path; an empty string wherever no call stands there.
		treeCallName(path: Array<number>): string
		{
			const node = getNodeAt(this.functionTree, path);

			return node?.kind === FN_NODE.call ? node.name : '';
		},
		/**
		 * Where the focus goes after an argument has been taken out of its call: onto the argument
		 * that took its place, or onto the last one left when the call lost its tail. A call always
		 * keeps an argument, so there is always one to land on (see removesArgument of the node).
		 */
		argumentAfterRemoval(path: Array<number>): Array<number>
		{
			const parentPath = path.slice(0, -1);
			const left = getNodeAt(this.functionTree, parentPath)?.args?.length ?? 0;

			return [...parentPath, Math.min(path[path.length - 1], left - 1)];
		},
		/**
		 * The typing is over: a slot left empty goes back to being an empty one, so the formula does
		 * not carry a term of no characters and the placeholder comes back.
		 */
		finishTreeEditing(path: Array<number>): void
		{
			const node = getNodeAt(this.functionTree, path);

			if (node?.kind === FN_NODE.term && !Type.isStringFilled(node.term.trim()))
			{
				this.functionTree = clearNodeAt(this.functionTree, path);
			}

			this.closeTreeField(path);
		},
		// Closes the field of that slot alone: an action on another slot must not fold the open one.
		closeTreeField(path: Array<number>): void
		{
			if (isSameTreePath(this.editingTreePath, path))
			{
				this.editingTreePath = null;
			}
		},
		/**
		 * The function of a slot, picked in the standard selector bound to the button that was
		 * pressed. Nothing of the window is replaced while the dialog is open - it is a layer of its
		 * own over the field, the way every other list of the product is.
		 */
		async pickFunctionFor(path: Array<number>, kind: string, targetNode: ?HTMLElement): Promise<void>
		{
			const name = await this.pickFunctionName(targetNode, this.functionsOfferedFor(path, kind));

			if (Type.isStringFilled(name) && !this.isDestroyed)
			{
				this.applyPickedTreeFunction(path, kind, name);
			}
		},
		/**
		 * The name of a function, picked in the standard selector bound to the control that was
		 * pressed - the one list of functions the window has, whichever of the two ways of the mode
		 * asked for it.
		 */
		async pickFunctionName(targetNode: ?HTMLElement, items: ?Array<SourceItem> = null): Promise<?string>
		{
			if (!Type.isDomNode(targetNode))
			{
				return null;
			}

			// The catalog is loaded once per window (see created); an open right after it started
			// waits for the same load instead of showing an empty list.
			await this.functionsPromise;

			if (this.isDestroyed || this.hasFunctionsError)
			{
				return null;
			}

			return this.pickFromList({
				targetNode,
				ariaLabel: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_LIST_LABEL'),
				tabTitle: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODE_FUNCTIONS'),
				items: (items ?? this.offeredFunctionItems).map((item: SourceItem) => ({
					id: item.title,
					title: item.title,
					subtitle: item.subtitle,
				})),
			});
		},
		/**
		 * Which functions the list offers for what is about to happen to the slot. Wrapping feeds the
		 * value in hand to the function as an argument, and renaming keeps the arguments the call
		 * already has - so a function the catalog knows as argument-less (`args: false`) has no place
		 * in either list: it would assemble into `true(1)`, which the server parser reads as nothing.
		 * Filling an empty slot is open to every function - the call is built with as many arguments
		 * as the function takes.
		 */
		functionsOfferedFor(path: Array<number>, kind: string): Array<SourceItem>
		{
			const keepsArguments = kind === TREE_ACTION.wrapFunction
				|| (kind === TREE_ACTION.replaceFunction && (getNodeAt(this.functionTree, path)?.args?.length ?? 0) > 0)
			;

			return keepsArguments
				? this.offeredFunctionItems.filter((item: SourceItem) => item.acceptsArguments !== false)
				: this.offeredFunctionItems
			;
		},
		/** What the picked function does to the slot: it fills it, wraps it or replaces its call. */
		applyPickedTreeFunction(path: Array<number>, kind: string, name: string): void
		{
			const takesArguments = this.functionItems
				.find((item: SourceItem) => item.title === name)?.acceptsArguments !== false
			;

			if (kind === TREE_ACTION.wrapFunction)
			{
				this.functionTree = wrapInCallAt(this.functionTree, path, name);
				this.announceTree('FUNCTIONS_TREE_FUNCTION_WRAPPED', { '#NAME#': name });
			}
			else if (kind === TREE_ACTION.replaceFunction)
			{
				this.functionTree = renameCallAt(this.functionTree, path, name);
				this.announceTree('FUNCTIONS_TREE_FUNCTION_REPLACED', { '#NAME#': name });
			}
			else
			{
				this.functionTree = insertCallAt(this.functionTree, path, name, { withArgument: takesArguments });
				this.announceTree('FUNCTIONS_TREE_FUNCTION_INSERTED', { '#NAME#': name });
			}
		},
		/**
		 * The source of a slot, picked in the standard selector. A host that owns a source picker of
		 * its own - the editor, where the same selector opens from every field - gets asked for it;
		 * everyone else picks from the sections the window was given.
		 */
		async pickSourceForSlot(path: Array<number>, targetNode: ?HTMLElement): Promise<void>
		{
			const value = await this.pickSourceValue(targetNode);

			if (Type.isStringFilled(value) && !this.isDestroyed)
			{
				this.functionTree = setTermAt(this.functionTree, path, value);
				this.editingTreePath = null;
				// The row of the slot folds back into its chip, and the button the pick was started
				// from stood in that row: the chip is what takes the focus over.
				this.focusTreeNode(path);
			}
		},
		/** The value of a picked source, whichever picker the window has to offer. */
		async pickSourceValue(targetNode: ?HTMLElement): Promise<?string>
		{
			if (Type.isFunction(this.sourcePicker))
			{
				// The picker of the host answers with a bare value, and the sections are still what
				// names it on the chip - so the collection is started anyway, and not waited for: the
				// pick is the host's to run, and a name that arrives late names the chip all the same.
				// What does wait for the sections is the type of the pick, see pickModifierSource.
				void this.ensureSourcesLoaded();

				try
				{
					// The dialog of the host stands outside the markup of the window as the list of the
					// window does, and the window may be taken down while it is open: the way to close it
					// is held for as long as the pick lasts, see pickFromList and beforeUnmount.
					return await this.sourcePicker(targetNode ?? null, (close: () => void) => {
						this.closeHostPicker = close;
					});
				}
				finally
				{
					this.closeHostPicker = null;
				}
			}

			if (!Type.isDomNode(targetNode))
			{
				return null;
			}

			await this.ensureSourcesLoaded();

			return this.pickFromList({
				targetNode,
				ariaLabel: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_SOURCES_LIST_LABEL'),
				// Named for the case the sections are empty - a window with nothing to offer still
				// shows the dialog, and a tab of its own is what makes an empty list readable.
				tabTitle: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_PICK_SOURCE'),
				sections: this.visibleSourceSections.map((section: Section) => ({
					id: section.id,
					title: section.title,
					items: section.items.map((item: SourceItem) => ({
						id: item.value,
						title: item.title,
						subtitle: item.subtitle,
					})),
				})),
			});
		},
		/**
		 * The footer applies what a human has assembled, on the same latch a host that takes the
		 * value as it is assembled goes by, see the watcher of currentFormula: a press that follows
		 * no edit at all may not change the value of the field. The prefill of a bare reference is
		 * what that costs otherwise - the value would leave the window wrapped into a calc formula
		 * and start being computed instead of substituted. A prefill that assembles back into the
		 * very value of the field changes nothing and goes through as it always has.
		 */
		handleApply(): void
		{
			if (!this.isFormulaTouched && this.currentFormula !== this.initialValue)
			{
				this.$emit('close');

				return;
			}

			if (this.activeMode === EXPRESSION_BUILDER_MODES.calculator && this.canApplyCurrent)
			{
				this.$emit('apply', this.assembledFormula);

				return;
			}

			if (this.activeMode === EXPRESSION_BUILDER_MODES.modification && this.modifierExpression)
			{
				this.$emit('apply', this.modifierExpression);

				return;
			}

			if (this.isTreeFunctions && this.canApplyCurrent)
			{
				this.$emit('apply', this.treeFormula);
			}
		},
		// Closing the window is the third way out of the range-selection mode, next to confirming
		// and cancelling: a host that keeps the body alive must not find it still in that mode.
		handleClose(): void
		{
			this.exitGrouping();
			this.$emit('close');
		},
	},
	template: `
		<div
			class="bizprocdesigner-expression-builder"
			data-testid="bizprocdesigner-expression-builder"
		>
			<div
				class="bizprocdesigner-expression-builder__content"
				data-testid="bizprocdesigner-expression-builder-content"
			>
				<div
					v-if="hasOwnModeSwitch"
					class="bizprocdesigner-expression-builder__modes-section"
					data-testid="bizprocdesigner-expression-builder-modes-section"
				>
					<BxText3Xs
						tag="p"
						transform="uppercase"
						className="bizprocdesigner-expression-builder__section-title"
						:id="MODES_TITLE_ID"
						data-testid="bizprocdesigner-expression-builder-modes-title"
					>
						{{ getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODES_TITLE') }}
					</BxText3Xs>
					<div
						class="bizprocdesigner-expression-builder__modes"
						role="group"
						:aria-labelledby="MODES_TITLE_ID"
						data-testid="bizprocdesigner-expression-builder-modes"
					>
						<Chip
							v-for="mode in modes"
							:key="mode.id"
							:text="mode.title"
							:icon="mode.icon"
							:size="ChipSize.Md"
							:design="modeDesign(mode.id)"
							role="button"
							:aria-pressed="activeMode === mode.id"
							:aria-describedby="activeMode === mode.id ? MODE_HINT_ID : null"
							:data-testid="'bizprocdesigner-expression-builder-mode-' + mode.id"
							@click="selectMode(mode.id)"
							@keydown.space.prevent="selectMode(mode.id)"
						/>
					</div>
					<BxText2Xs
						:id="MODE_HINT_ID"
						tag="p"
						className="bizprocdesigner-expression-builder__hint"
						data-testid="bizprocdesigner-expression-builder-mode-hint"
					>
						{{ currentModeHint }}
					</BxText2Xs>
				</div>
				<div
					class="bizprocdesigner-expression-builder__formula-section"
					role="group"
					:aria-labelledby="FORMULA_TITLE_ID"
					data-testid="bizprocdesigner-expression-builder-formula-section"
				>
					<BxText3Xs
						tag="p"
						transform="uppercase"
						className="bizprocdesigner-expression-builder__section-title"
						:id="FORMULA_TITLE_ID"
						data-testid="bizprocdesigner-expression-builder-formula-title"
					>
						{{ getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FORMULA_SECTION_TITLE') }}
					</BxText3Xs>
					<div
						v-if="isTreeFunctions"
						class="bizprocdesigner-expression-builder__mode-body"
						data-testid="bizprocdesigner-expression-builder-panel-functions-tree"
					>
						<div
							v-if="showsUnexpressedValue"
							class="bizprocdesigner-expression-builder__chips"
							data-testid="bizprocdesigner-expression-builder-value-chain"
						>
							<FormulaChip
								readonly
								:parts="fieldValueParts"
								:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FORMULA_VALUE_PLACEHOLDER')"
								:ariaLabel="formulaValueLabel"
								testId="bizprocdesigner-expression-builder-value-chip"
							/>
						</div>
						<BxText2Xs
							v-if="showsUnexpressedValue"
							tag="p"
							className="bizprocdesigner-expression-builder__hint"
							data-testid="bizprocdesigner-expression-builder-tree-not-expressible"
						>
							{{ getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_NOT_EXPRESSIBLE') }}
						</BxText2Xs>
						<FormulaTree
							:tree="functionTree"
							:editingPath="editingTreePath"
							:editedTerm="editedTreeTerm"
							:noArgumentFunctions="noArgumentFunctions"
							:functionsKnown="functionsLoaded"
							:canGrow="canGrowFunctionTree"
							@action="handleTreeAction"
						/>
						<BxText2Xs
							v-if="functionsErrorText"
							tag="p"
							className="bizprocdesigner-expression-builder__hint"
							data-testid="bizprocdesigner-expression-builder-functions-error"
						>
							{{ functionsErrorText }}
						</BxText2Xs>
						<BxText2Xs
							v-if="treeBlockReason"
							tag="p"
							className="bizprocdesigner-expression-builder__hint"
							:id="TREE_BLOCK_HINT_ID"
							data-testid="bizprocdesigner-expression-builder-tree-block-reason"
						>
							{{ treeBlockReason }}
						</BxText2Xs>
					</div>
					<div
						v-else-if="isInsertFunctions"
						class="bizprocdesigner-expression-builder__chips"
						data-testid="bizprocdesigner-expression-builder-value-chain"
					>
						<FormulaChip
							readonly
							:parts="fieldValueParts"
							:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FORMULA_VALUE_PLACEHOLDER')"
							:ariaLabel="formulaValueLabel"
							testId="bizprocdesigner-expression-builder-value-chip"
						/>
					</div>
					<div
						v-else-if="activeMode === EXPRESSION_BUILDER_MODES.calculator"
						class="bizprocdesigner-expression-builder__mode-body"
						data-testid="bizprocdesigner-expression-builder-panel-calculator"
					>
						<div
							class="bizprocdesigner-expression-builder__chips --calc"
							data-testid="bizprocdesigner-expression-builder-calc-chain"
						>
							<template v-for="operand in operandViews" :key="operand.index">
								<BxTextMd
									v-if="operand.sign && operand.sign.isRound"
									tag="span"
									className="bizprocdesigner-expression-builder__part --separator"
									aria-hidden="true"
								>,</BxTextMd>
								<button
									v-else-if="operand.sign"
									:ref="chainElementRef('sign', operand.sign.index)"
									type="button"
									class="bizprocdesigner-expression-builder__operation-sign"
									:class="{ '--scope': isSignInRoundScope(operand.sign.index) }"
									:aria-label="operand.sign.ariaLabel"
									:data-testid="operand.sign.testId"
									@click="showOperationMenu(operand.sign.index)"
									@mouseenter="showSignScope(operand.sign.index)"
									@mouseleave="hideSignScope"
									@focus="showSignScope(operand.sign.index)"
									@blur="hideSignScope"
								>
									<BxTextMd
										tag="span"
										accent
										className="bizprocdesigner-expression-builder__part --operator"
									>{{ operand.sign.text }}</BxTextMd>
								</button>
								<template v-for="bracket in operand.openBrackets" :key="bracket.key">
									<button
										v-if="bracket.isGroup"
										:ref="chainElementRef('group-open', operand.index)"
										type="button"
										class="bizprocdesigner-expression-builder__group-bracket"
										:aria-label="bracket.ariaLabel"
										:data-group="bracket.ungroupAt"
										:data-testid="bracket.testId"
										@click="ungroupAt(bracket.ungroupAt)"
										@mouseenter="enterGroupBracket($event.currentTarget)"
										@mouseleave="leaveGroupBracket($event.currentTarget)"
										@focus="enterGroupBracket($event.currentTarget)"
										@blur="leaveGroupBracket($event.currentTarget)"
									>
										<BxTextMd
											tag="span"
											accent
											:className="['bizprocdesigner-expression-builder__part', bracket.depthClass]"
										>{{ bracket.text }}</BxTextMd>
									</button>
									<BxTextMd
										v-else
										tag="span"
										:className="['bizprocdesigner-expression-builder__part', bracket.depthClass]"
										aria-hidden="true"
										:data-testid="bracket.testId"
									>{{ bracket.text }}</BxTextMd>
								</template>
								<div
									v-if="editingOperand === operand.index"
									:ref="chainElementRef('row', operand.index)"
									class="bizprocdesigner-expression-builder__operand"
								>
									<BInput
										:ref="chainElementRef('field', operand.index)"
										v-model="editedOperandValue"
										:size="InputSize.Sm"
										:design="InputDesign.Grey"
										:label="operand.label"
										:ariaLabel="operand.label"
										:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OPERAND_PLACEHOLDER')"
										stretched
										:data-testid="operand.testId"
										@keydown.enter.prevent="finishEditingOperand"
										@blur="handleOperandBlur"
									/>
									<button
										v-if="operand.canPickSource"
										type="button"
										class="bizprocdesigner-expression-builder__call-button"
										:aria-label="pickSourceLabel(operand.name)"
										aria-haspopup="dialog"
										:data-testid="operand.pickSourceTestId"
										@click="pickOperandSource(operand.index, $event.currentTarget)"
									>
										<BIcon :name="Outline.MORE_L" :size="20" color="currentColor" aria-hidden="true"/>
									</button>
								</div>
								<FormulaChip
									v-else
									:ref="chainElementRef('chip', operand.index)"
									:parts="operand.chipParts"
									:placeholder="operand.name"
									:highlighted="isOperandInRoundScope(operand.index)"
									:groupable="isOperandGroupable(operand.index)"
									:toggle="isSelectingGroup && !isRoundPrecision(operand.index)"
									:pressed="operand.isSelected"
									:ariaLabel="operand.chipAriaLabel"
									:clearLabel="isSelectingGroup ? '' : operand.removeLabel"
									:testId="operand.chipTestId"
									@click="handleOperandClick(operand.index)"
									@clear="clearOrRemoveOperandAt(operand.index)"
								/>
								<template v-for="bracket in operand.closeBrackets" :key="bracket.key">
									<button
										v-if="bracket.isGroup"
										type="button"
										class="bizprocdesigner-expression-builder__group-bracket"
										:aria-label="bracket.ariaLabel"
										:data-group="bracket.ungroupAt"
										:data-testid="bracket.testId"
										@click="ungroupAt(bracket.ungroupAt)"
										@mouseenter="enterGroupBracket($event.currentTarget)"
										@mouseleave="leaveGroupBracket($event.currentTarget)"
										@focus="enterGroupBracket($event.currentTarget)"
										@blur="leaveGroupBracket($event.currentTarget)"
									>
										<BxTextMd
											tag="span"
											accent
											:className="['bizprocdesigner-expression-builder__part', bracket.depthClass]"
										>{{ bracket.text }}</BxTextMd>
									</button>
									<BxTextMd
										v-else
										tag="span"
										:className="['bizprocdesigner-expression-builder__part', bracket.depthClass]"
										aria-hidden="true"
										:data-testid="bracket.testId"
									>{{ bracket.text }}</BxTextMd>
									<span
										v-if="bracket.roundSignIndex !== null"
										class="bizprocdesigner-expression-builder__round-control"
									>
										<button
											:ref="chainElementRef('round-sign', bracket.roundSignIndex)"
											type="button"
											class="bizprocdesigner-expression-builder__operation-sign"
											:class="{ '--scope': isSignInRoundScope(bracket.roundSignIndex) }"
											:aria-label="signAt(bracket.roundSignIndex)?.ariaLabel"
											:data-testid="signAt(bracket.roundSignIndex)?.testId"
											@click="showOperationMenu(bracket.roundSignIndex)"
											@mouseenter="showSignScope(bracket.roundSignIndex)"
											@mouseleave="hideSignScope"
											@focus="showSignScope(bracket.roundSignIndex)"
											@blur="hideSignScope"
										>
											<BxTextMd
												tag="span"
												accent
												className="bizprocdesigner-expression-builder__part --operator"
											>{{ signAt(bracket.roundSignIndex)?.text }}</BxTextMd>
										</button>
										<button
											type="button"
											class="bizprocdesigner-expression-builder__call-button --round-remove"
											:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_OP_ROUND_REMOVE')"
											:data-testid="'bizprocdesigner-expression-builder-round-remove-' + bracket.roundSignIndex"
											@click="removeRoundAt(bracket.roundSignIndex)"
										>
											<BIcon :name="Outline.CIRCLE_CROSS" :size="20" color="currentColor" aria-hidden="true"/>
										</button>
									</span>
								</template>
							</template>
							<button
								v-if="canAddOperand && !isSelectingGroup"
								type="button"
								class="bizprocdesigner-expression-builder__call-button --add"
								:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_ADD_OPERAND')"
								data-testid="bizprocdesigner-expression-builder-calc-add-operand"
								@click="addOperand"
							>
								<BIcon :name="Outline.CIRCLE_PLUS" :size="20" color="currentColor" aria-hidden="true"/>
							</button>
							<BMenu
								v-if="isOperationMenuShown"
								ref="operationMenu"
								:options="operationMenuOptions"
								@close="closeOperationMenu"
							/>
						</div>
						<div
							class="bizprocdesigner-expression-builder__chain-actions"
							data-testid="bizprocdesigner-expression-builder-calc-actions"
						>
							<UiButton
								v-if="!isSelectingGroup"
								ref="groupStartButton"
								:text="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_START')"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.OUTLINE"
								:disabled="!canStartGrouping"
								:dataset="{ testid: 'bizprocdesigner-expression-builder-group-start' }"
								@click="startGrouping"
							/>
							<template v-else>
								<UiButton
									ref="groupConfirmButton"
									:text="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_CONFIRM')"
									:size="ButtonSize.SMALL"
									:style="AirButtonStyle.FILLED"
									:disabled="!canConfirmGroup"
									:dataset="{ testid: 'bizprocdesigner-expression-builder-group-confirm' }"
									@click="confirmGrouping"
								/>
								<UiButton
									:text="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_GROUP_CANCEL')"
									:size="ButtonSize.SMALL"
									:style="AirButtonStyle.PLAIN_NO_ACCENT"
									:dataset="{ testid: 'bizprocdesigner-expression-builder-group-cancel' }"
									@click="cancelGrouping"
								/>
							</template>
						</div>
						<BxText2Xs
							v-if="groupBlockReason"
							tag="p"
							className="bizprocdesigner-expression-builder__hint"
							:id="GROUP_BLOCK_HINT_ID"
							data-testid="bizprocdesigner-expression-builder-calc-group-block"
						>
							{{ groupBlockReason }}
						</BxText2Xs>
						<BxText2Xs
							v-if="calcBlockReason"
							tag="p"
							className="bizprocdesigner-expression-builder__hint"
							:id="CALC_BLOCK_HINT_ID"
							data-testid="bizprocdesigner-expression-builder-calc-block-reason"
						>
							{{ calcBlockReason }}
						</BxText2Xs>
					</div>
					<div
						v-else
						class="bizprocdesigner-expression-builder__mode-body"
						data-testid="bizprocdesigner-expression-builder-panel-modification"
					>
						<div
							class="bizprocdesigner-expression-builder__chips"
							data-testid="bizprocdesigner-expression-builder-chips"
						>
							<div
								v-if="isEditingModifierSource"
								ref="modifierSourceRow"
								class="bizprocdesigner-expression-builder__operand"
							>
								<BInput
									ref="modifierSourceField"
									v-model="editedModifierSource"
									:size="InputSize.Sm"
									:design="InputDesign.Grey"
									:ariaLabel="sourceChipAriaLabel"
									:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_VALUE_PLACEHOLDER')"
									stretched
									data-testid="bizprocdesigner-expression-builder-source-field"
									@keydown.enter.prevent="finishEditingModifierSource"
									@blur="handleModifierSourceBlur"
								/>
								<button
									type="button"
									class="bizprocdesigner-expression-builder__call-button"
									:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_PICK_SOURCE')"
									aria-haspopup="dialog"
									data-testid="bizprocdesigner-expression-builder-source-pick"
									@click="pickModifierSource($event.currentTarget)"
								>
									<BIcon :name="Outline.MORE_L" :size="20" color="currentColor" aria-hidden="true"/>
								</button>
							</div>
							<FormulaChip
								v-else
								ref="sourceChip"
								:readonly="isModifierSourceFixed"
								:text="modifierSourceLabel"
								:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FORMULA_VALUE_PLACEHOLDER')"
								:kind="FORMULA_PART.source"
								:ariaLabel="sourceChipAriaLabel"
								:clearLabel="hasSelectedSource && !isModifierSourceFixed ? getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_VALUE_CLEAR') : ''"
								testId="bizprocdesigner-expression-builder-source-chip"
								@click="startEditingModifierSource"
								@clear="clearModifierSource"
							/>
							<BxTextMd
								tag="span"
								className="bizprocdesigner-expression-builder__part --separator"
								aria-hidden="true"
							>&gt;</BxTextMd>
							<FormulaChip
								ref="modifierChip"
								:text="modifierChipText"
								:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_MODIFIER_PLACEHOLDER')"
								:kind="FORMULA_PART.modifier"
								:clearLabel="hasSelectedModifier ? getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_MODIFIER_CLEAR') : ''"
								:disabled="!hasModifiers"
								:ariaDescribedby="noModifiersForType ? NO_MODIFIERS_HINT_ID : ''"
								ariaHaspopup="dialog"
								testId="bizprocdesigner-expression-builder-modifier-chip"
								@click="openModifierPicker"
								@clear="clearModifier"
							/>
						</div>
						<div
							v-if="showModifierWarning"
							class="bizprocdesigner-expression-builder__warning"
							data-testid="bizprocdesigner-expression-builder-warning"
						>
							<BxText2Xs tag="p" className="bizprocdesigner-expression-builder__warning-text">
								{{ getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_UNKNOWN_TYPE_WARNING') }}
							</BxText2Xs>
						</div>
						<BxText2Xs
							v-if="noModifiersForType"
							tag="p"
							className="bizprocdesigner-expression-builder__hint"
							:id="NO_MODIFIERS_HINT_ID"
							data-testid="bizprocdesigner-expression-builder-no-modifiers"
						>
							{{ getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_MODIFICATION_NO_MODIFIERS') }}
						</BxText2Xs>
					</div>
					<BxText2Xs
						v-if="sourcesErrorText"
						tag="p"
						className="bizprocdesigner-expression-builder__hint"
						data-testid="bizprocdesigner-expression-builder-sources-error"
					>
						{{ sourcesErrorText }}
					</BxText2Xs>
					<BxText2Xs
						tag="p"
						className="bizprocdesigner-expression-builder__hint"
						:data-testid="currentModeNoteTestId"
					>
						{{ currentModeNote }}
					</BxText2Xs>
				</div>
				<div
					v-if="isInsertFunctions"
					class="bizprocdesigner-expression-builder__mode-body"
					data-testid="bizprocdesigner-expression-builder-panel-functions"
				>
					<UiButton
						ref="insertFunctionButton"
						:text="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_INSERT_BUTTON')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.TINTED"
						:leftIcon="Outline.FUNCTION"
						:disabled="isLoadingFunctions"
						:dataset="{ testid: 'bizprocdesigner-expression-builder-insert-function' }"
						@click="pickFunctionToInsert"
					/>
					<BxText2Xs
						v-if="functionsErrorText"
						tag="p"
						className="bizprocdesigner-expression-builder__hint"
						data-testid="bizprocdesigner-expression-builder-functions-error"
					>
						{{ functionsErrorText }}
					</BxText2Xs>
				</div>
			</div>
			<div
				v-if="!applyOnChange"
				class="bizprocdesigner-expression-builder__footer"
				data-testid="bizprocdesigner-expression-builder-footer"
			>
				<UiButton
					:text="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CANCEL')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:dataset="{ testid: 'bizprocdesigner-expression-builder-cancel' }"
					@click="handleClose"
				/>
				<UiButton
					ref="applyButton"
					:text="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_APPLY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					:disabled="!canApplyCurrent"
					:dataset="{ testid: 'bizprocdesigner-expression-builder-apply' }"
					@click="handleApply"
				/>
			</div>
		</div>
	`,
};
