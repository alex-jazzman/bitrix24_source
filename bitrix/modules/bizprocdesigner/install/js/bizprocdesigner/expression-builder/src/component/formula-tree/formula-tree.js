import { Dom, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextMd } from 'ui.system.typography.vue';
import { BInput, InputSize, InputDesign } from 'ui.system.input.vue';

import { useLoc } from '../../lib/use-loc/use-loc';
import { describeOperandParts } from '../../lib/formula-assembler/formula-assembler';
import { canNestAt, FN_NODE, type FnNode } from '../../lib/function-tree/function-tree';
import { FormulaParts, parenDepthClass } from '../formula-parts/formula-parts';

import './formula-tree.css';

// The formula of the Functions mode as it is drawn: one node of the tree per element, and the
// arguments of a call drawn by this very component - which is what makes it recursive.
//
// The tree is drawn and never changed here: every click leaves as one action carrying the path it
// happened at, and the owner of the state applies it to the model (see `function-tree`). A recursive
// component that also owned the state would have as many owners as there are levels of nesting.

export const TREE_ACTION = Object.freeze({
	// Put a function into an empty slot, or wrap the value of a filled one into it.
	insertFunction: 'insert-function',
	wrapFunction: 'wrap-function',
	// Another function in the place of this call, arguments kept.
	replaceFunction: 'replace-function',
	// Take the call off, leaving its first argument in its place.
	unwrap: 'unwrap',
	// Empty the slot, or take the argument out of the call when the call has more than one.
	clear: 'clear',
	removeArgument: 'remove-argument',
	addArgument: 'add-argument',
	// Open the slot for typing, and what typing into it gives.
	edit: 'edit',
	term: 'term',
	commit: 'commit',
	blur: 'blur',
	pickSource: 'pick-source',
});

// The path of the root, kept as one value: a default assembled anew would give the root a path of a
// new identity on every render, and the whole point of the paths below is that they hold still.
const ROOT_PATH = Object.freeze([]);

// Whether the target path runs through this one - the same path included.
const leadsTo = (target: ?Array<number>, path: Array<number>): boolean => {
	return Type.isArray(target)
		&& target.length >= path.length
		&& path.every((step, at) => step === target[at])
	;
};

const isSamePath = (one: ?Array<number>, other: Array<number>): boolean => {
	return Type.isArray(one) && one.length === other.length && leadsTo(one, other);
};

// What a pointer can stand on inside the tree: a call or a chip. The nearest of those tells the
// call under the pointer from the arguments it holds, see handlePointerOver.
const POINTER_OWNER_SELECTOR = [
	'.bizprocdesigner-expression-builder__call',
	'.bizprocdesigner-expression-builder-chip',
].join(', ');

// @vue/component
export const FormulaTreeNode = {
	name: 'ExpressionBuilderFormulaTreeNode',
	components: { BIcon, BInput, FormulaParts, BxTextMd: TextMd },
	inject:
	{
		/**
		 * Where a node puts its own button down, for the owner of the state to find it by the path it
		 * stands at. The tree is recursive and its nodes are out of reach of `$refs` from outside,
		 * while the owner has to move the focus onto a node right after a change that destroyed the
		 * button just pressed - the way the chain does it through its own map of places.
		 */
		registerTreeNode:
		{
			default: null,
		},
	},
	props:
	{
		/** @type FnNode */
		node:
		{
			type: Object,
			required: true,
		},
		/** Where the call holding this node stands; the root of the tree stands under none. */
		parentPath:
		{
			type: Array,
			default: (): Array<number> => ROOT_PATH,
		},
		/** Which argument of that call this node is, or `null` at the root. */
		index:
		{
			type: Number,
			default: null,
		},
		/** The one slot open for typing, if any. */
		editingPath:
		{
			type: Array,
			default: null,
		},
		/** What stands in the open field right now; the owner of the state keeps it. */
		editedTerm:
		{
			type: String,
			default: '',
		},
		/** Names of the functions that take no arguments: their calls offer no argument to add. */
		noArgumentFunctions:
		{
			type: Array,
			default: (): Array<string> => [],
		},
		/**
		 * Whether the catalog behind `noArgumentFunctions` has been read yet. Until it has, the list
		 * is empty for want of an answer, not because every function takes arguments - and a saved
		 * `true()` would get a plus it must never have.
		 */
		functionsKnown:
		{
			type: Boolean,
			default: false,
		},
		/** How many arguments the call around this node has: one of them cannot be taken out. */
		siblingCount:
		{
			type: Number,
			default: 0,
		},
		/**
		 * The name of the call this node is an argument of. An argument is numbered inside its own
		 * call, so the number alone names two crosses of one formula alike - `concat('a', round(1, 2))`
		 * has two first arguments. The buttons standing next to the cross name the function already.
		 */
		parentName:
		{
			type: String,
			default: '',
		},
		/** Whether the tree has room for one more node at all: the ceiling is on the whole of it. */
		canGrow:
		{
			type: Boolean,
			default: true,
		},
	},
	emits: ['action'],
	setup(): Object
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			Outline,
			InputSize,
			InputDesign,
			TREE_ACTION,
		};
	},
	data(): { isHovered: boolean }
	{
		return { isHovered: false };
	},
	computed:
	{
		/**
		 * Where this node stands in the tree: the address every action of it carries. Assembled here
		 * out of the path of the call above and the place in it, instead of being handed down ready:
		 * a path built in the template of the parent is a new array on every render of that parent,
		 * and a child would then be redrawn by the identity of the prop alone - however little of the
		 * tree the change actually touched, see setNodeAt of the model. Computed, so the array holds
		 * its identity for as long as the two it is built from hold theirs.
		 */
		path(): Array<number>
		{
			return this.index === null ? this.parentPath : [...this.parentPath, this.index];
		},
		isCall(): boolean
		{
			return this.node.kind === FN_NODE.call;
		},
		isTerm(): boolean
		{
			return this.node.kind === FN_NODE.term;
		},
		isEditing(): boolean
		{
			return isSamePath(this.editingPath, this.path);
		},
		isArgument(): boolean
		{
			return this.path.length > 0;
		},
		// The value of a slot painted by its parts, the way the chain paints its operands: a
		// reference, a number and a text in quotes each read in their own color.
		termParts(): Array<Object>
		{
			return this.isTerm ? describeOperandParts(this.node.term) : [];
		},
		termText(): string
		{
			return this.isTerm ? this.node.term : '';
		},
		// The parentheses of this call, painted by the level they stand at: a pair is told from the
		// pair around it by color, and the fourth level starts the cycle over.
		parenClass(): string
		{
			return parenDepthClass(this.path.length + 1);
		},
		canNest(): boolean
		{
			return canNestAt(this.path);
		},
		/** Whether the function takes arguments at all, whatever room the tree has left for them. */
		acceptsArguments(): boolean
		{
			return this.isCall
				&& this.functionsKnown
				&& !this.noArgumentFunctions.includes(this.node.name.toLowerCase())
			;
		},
		/**
		 * Whether one more argument may go into this call: the function has to take arguments, and
		 * the tree has to have room for one more node. At the ceiling the button goes, the way the
		 * plus of the chain goes when the chain is full.
		 */
		canAddArgument(): boolean
		{
			return this.acceptsArguments && this.canGrow;
		},
		/**
		 * Whether the call is drawn with its parentheses. They are the place a value goes into, so a
		 * call that takes none is drawn without them: an empty pair reads as a slot waiting to be
		 * filled, and there is nothing to fill it with. What goes into the field is not affected -
		 * the formula always carries the parentheses of a call, see buildCallTreeString.
		 *
		 * A call the catalog knows as argument-less but which was written with arguments anyway keeps
		 * them on screen: what the value holds is shown as it is, whatever the catalog says.
		 */
		showsArguments(): boolean
		{
			return this.acceptsArguments || this.node.args.length > 0;
		},
		/**
		 * Whether the cross of this slot takes the argument out of the call instead of emptying it.
		 * A call keeps at least one argument, and an empty slot that cannot be taken out has nothing
		 * to clear either - hence no cross on it at all.
		 */
		removesArgument(): boolean
		{
			return this.isArgument && this.siblingCount > 1;
		},
		hasClearButton(): boolean
		{
			return this.isTerm || this.removesArgument;
		},
		slotPlaceholder(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FORMULA_VALUE_PLACEHOLDER');
		},
		editLabel(): string
		{
			return this.isTerm
				? this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_CHANGE_VALUE_ARIA',
					{ '#VALUE#': this.termText },
				)
				: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_SET_VALUE_ARIA')
			;
		},
		functionButtonLabel(): string
		{
			return this.isTerm
				? this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_WRAP_FUNCTION_ARIA',
					{ '#VALUE#': this.termText },
				)
				: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_INSERT_FUNCTION_ARIA')
			;
		},
		clearLabel(): string
		{
			return this.removesArgument
				? this.getMessage(
					'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_REMOVE_ARGUMENT_ARIA',
					{
						'#NUMBER#': String(this.path[this.path.length - 1] + 1),
						'#NAME#': this.parentName,
					},
				)
				: this.getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_REMOVE_ARIA')
			;
		},
		replaceLabel(): string
		{
			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_REPLACE_FUNCTION_ARIA',
				{ '#NAME#': this.node.name },
			);
		},
		unwrapLabel(): string
		{
			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_UNWRAP_ARIA',
				{ '#NAME#': this.node.name },
			);
		},
		addArgumentLabel(): string
		{
			return this.getMessage(
				'BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_ADD_ARGUMENT_ARIA',
				{ '#NAME#': this.node.name },
			);
		},
	},
	mounted(): void
	{
		this.focusOwnField();
		this.publishOwnButton();
	},
	updated(): void
	{
		this.publishOwnButton();
	},
	beforeUnmount(): void
	{
		this.registerTreeNode?.(this.path, null);
	},
	watch:
	{
		isEditing(): void
		{
			this.focusOwnField();
		},
	},
	methods:
	{
		/**
		 * Whether the pointer stands on the call itself and not on what it holds. The event travels
		 * up from wherever it started, so the call asks what the pointer is really on: its own name,
		 * a parenthesis, a button of its own - or an argument, which answers for itself and raises a
		 * cross of its own (see __clear in the chip). Without that, a call would stay lit through
		 * every argument inside it and two crosses would stand at once.
		 */
		handlePointerOver(event: MouseEvent): void
		{
			const owner = event.target?.closest?.(POINTER_OWNER_SELECTOR) ?? null;

			if (owner === null)
			{
				return;
			}

			const isOwnName = owner.parentElement === this.$el && Dom.hasClass(owner, '--function');

			this.isHovered = owner === this.$el || isOwnName;
		},
		// The field of a slot takes the focus as it opens: the click that opened it landed on a chip
		// that is gone from the document by now, and the focus would fall back to the body.
		focusOwnField(): void
		{
			if (this.isEditing)
			{
				void this.$nextTick(() => this.$refs.field?.focus?.());
			}
		},
		// The one button of the node the focus belongs to: the name of a call, the value of a slot. A
		// node open in its field publishes none - the field is what holds the focus there.
		publishOwnButton(): void
		{
			this.registerTreeNode?.(this.path, this.$refs.body ?? null);
		},
		emitAction(type: string, extra: Object = {}): void
		{
			this.$emit('action', { type, path: this.path, ...extra });
		},
		// The button that was pressed: the standard selector opens bound to it, so the element goes
		// up with the action rather than being looked up by the owner of the state.
		emitFromButton(type: string, event: MouseEvent): void
		{
			this.emitAction(type, { targetNode: event.currentTarget });
		},
		// The cross of a slot is one button and one gesture - take this part of the formula away -
		// and which of the two operations that is belongs to the shape of the tree, not to the user.
		emitClear(): void
		{
			this.emitAction(this.removesArgument ? TREE_ACTION.removeArgument : TREE_ACTION.clear);
		},
		emitFunctionButton(event: MouseEvent): void
		{
			this.emitFromButton(
				this.isTerm ? TREE_ACTION.wrapFunction : TREE_ACTION.insertFunction,
				event,
			);
		},
		/**
		 * What an argument is told of the term being typed: the term itself only for the branch the
		 * open slot stands in, and an empty string for every other one. The term changes on every
		 * keystroke, and a branch nobody is typing into has no business being redrawn by it.
		 */
		argumentEditedTerm(index: number): string
		{
			return leadsTo(this.editingPath, [...this.path, index]) ? this.editedTerm : '';
		},
		/**
		 * Leaving the field for another control finishes the typing - unless that control belongs to
		 * the row of this very slot: the button that picks a source stands there, and a blur towards
		 * it would fold the row away before its own click is delivered. A blur to nowhere says
		 * nothing about where the click went (a click on non-focusable markup, and any click on a
		 * button in Safari), so the row stays open and the typing ends by Enter or by the next slot.
		 */
		handleBlur({ relatedTarget }: FocusEvent): void
		{
			if (relatedTarget === null || this.$refs.row?.contains(relatedTarget))
			{
				return;
			}

			this.emitAction(TREE_ACTION.blur);
		},
	},
	template: `
		<div
			v-if="isEditing"
			ref="row"
			class="bizprocdesigner-expression-builder__operand"
		>
			<BInput
				ref="field"
				:modelValue="editedTerm"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				:ariaLabel="editLabel"
				:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_FUNCTIONS_TREE_VALUE_PLACEHOLDER')"
				stretched
				data-testid="bizprocdesigner-expression-builder-tree-field"
				@update:modelValue="emitAction(TREE_ACTION.term, { value: $event })"
				@keydown.enter.prevent="emitAction(TREE_ACTION.commit)"
				@blur="handleBlur"
			/>
			<button
				type="button"
				class="bizprocdesigner-expression-builder__call-button"
				:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_EXPRESSION_BUILDER_CALC_PICK_SOURCE')"
				aria-haspopup="dialog"
				data-testid="bizprocdesigner-expression-builder-tree-pick-source"
				@click="emitFromButton(TREE_ACTION.pickSource, $event)"
			>
				<BIcon :name="Outline.MORE_L" :size="20" color="currentColor" aria-hidden="true"/>
			</button>
		</div>
		<span
			v-else-if="isCall"
			class="bizprocdesigner-expression-builder__call"
			:class="{ '--nested': isArgument, '--hovered': isHovered }"
			@mouseover="handlePointerOver"
			@mouseleave="isHovered = false"
		>
			<span class="bizprocdesigner-expression-builder-chip --function">
				<button
					ref="body"
					type="button"
					class="bizprocdesigner-expression-builder-chip__body"
					:aria-label="replaceLabel"
					aria-haspopup="dialog"
					:data-testid="'bizprocdesigner-expression-builder-tree-call-' + (path.join('-') || 'root')"
					@click="emitFromButton(TREE_ACTION.replaceFunction, $event)"
				>
					<BxTextMd tag="span" className="bizprocdesigner-expression-builder-chip__text">
						{{ node.name }}
					</BxTextMd>
				</button>
			</span>
			<template v-if="showsArguments">
				<BxTextMd
					tag="span"
					:className="['bizprocdesigner-expression-builder__part', parenClass]"
					aria-hidden="true"
				>(</BxTextMd>
				<template v-for="(argument, index) in node.args" :key="index">
					<BxTextMd
						v-if="index > 0"
						tag="span"
						className="bizprocdesigner-expression-builder__part --separator"
						aria-hidden="true"
					>,</BxTextMd>
					<ExpressionBuilderFormulaTreeNode
						:node="argument"
						:parentPath="path"
						:index="index"
						:editingPath="editingPath"
						:editedTerm="argumentEditedTerm(index)"
						:noArgumentFunctions="noArgumentFunctions"
						:functionsKnown="functionsKnown"
						:canGrow="canGrow"
						:siblingCount="node.args.length"
						:parentName="node.name"
						@action="$emit('action', $event)"
					/>
				</template>
				<button
					v-if="canAddArgument"
					type="button"
					class="bizprocdesigner-expression-builder__call-button --add"
					:aria-label="addArgumentLabel"
					:data-testid="'bizprocdesigner-expression-builder-tree-add-argument-' + (path.join('-') || 'root')"
					@click="emitAction(TREE_ACTION.addArgument)"
				>
					<BIcon :name="Outline.CIRCLE_PLUS" :size="20" color="currentColor" aria-hidden="true"/>
				</button>
				<BxTextMd
					tag="span"
					:className="['bizprocdesigner-expression-builder__part', parenClass]"
					aria-hidden="true"
				>)</BxTextMd>
			</template>
			<button
				type="button"
				class="bizprocdesigner-expression-builder__call-button"
				:aria-label="unwrapLabel"
				:data-testid="'bizprocdesigner-expression-builder-tree-unwrap-' + (path.join('-') || 'root')"
				@click="emitAction(TREE_ACTION.unwrap)"
			>
				<BIcon :name="Outline.CIRCLE_CROSS" :size="20" color="currentColor" aria-hidden="true"/>
			</button>
		</span>
		<span
			v-else
			class="bizprocdesigner-expression-builder-chip"
			:class="{ '--empty': !isTerm }"
		>
			<button
				v-if="canNest"
				type="button"
				class="bizprocdesigner-expression-builder-chip__wrap"
				:aria-label="functionButtonLabel"
				aria-haspopup="dialog"
				:data-testid="'bizprocdesigner-expression-builder-tree-function-' + (path.join('-') || 'root')"
				@click="emitFunctionButton($event)"
			>
				<BIcon :name="Outline.FUNCTION" :size="16" color="currentColor" aria-hidden="true"/>
			</button>
			<button
				ref="body"
				type="button"
				class="bizprocdesigner-expression-builder-chip__body"
				:aria-label="editLabel"
				:data-testid="'bizprocdesigner-expression-builder-tree-slot-' + (path.join('-') || 'root')"
				@click="emitAction(TREE_ACTION.edit)"
			>
				<BxTextMd tag="span" className="bizprocdesigner-expression-builder-chip__text">
					<FormulaParts v-if="termParts.length" :parts="termParts"/>
					<template v-else>{{ slotPlaceholder }}</template>
				</BxTextMd>
			</button>
			<button
				v-if="hasClearButton"
				type="button"
				class="bizprocdesigner-expression-builder-chip__clear"
				:aria-label="clearLabel"
				:data-testid="'bizprocdesigner-expression-builder-tree-clear-' + (path.join('-') || 'root')"
				@click="emitClear"
			>
				<BIcon :name="Outline.CIRCLE_CROSS" :size="20" color="currentColor" aria-hidden="true"/>
			</button>
		</span>
	`,
};

/**
 * The formula of the Functions mode on the backdrop the window draws every formula on: the root of
 * the tree and nothing else. Kept apart from the node above so the owner of the state has one
 * component to mount and one stream of actions to read, whatever the tree grows into.
 *
 * @vue/component
 */
export const FormulaTree = {
	name: 'ExpressionBuilderFormulaTree',
	components: { ExpressionBuilderFormulaTreeNode: FormulaTreeNode },
	props:
	{
		/** @type FnNode */
		tree:
		{
			type: Object,
			required: true,
		},
		editingPath:
		{
			type: Array,
			default: null,
		},
		editedTerm:
		{
			type: String,
			default: '',
		},
		noArgumentFunctions:
		{
			type: Array,
			default: (): Array<string> => [],
		},
		/**
		 * Whether the catalog behind `noArgumentFunctions` has been read yet. Until it has, the list
		 * is empty for want of an answer, not because every function takes arguments - and a saved
		 * `true()` would get a plus it must never have.
		 */
		functionsKnown:
		{
			type: Boolean,
			default: false,
		},
		canGrow:
		{
			type: Boolean,
			default: true,
		},
	},
	emits: ['action'],
	template: `
		<div
			class="bizprocdesigner-expression-builder__chips --tree"
			data-testid="bizprocdesigner-expression-builder-tree"
		>
			<ExpressionBuilderFormulaTreeNode
				:node="tree"
				:editingPath="editingPath"
				:editedTerm="editedTerm"
				:noArgumentFunctions="noArgumentFunctions"
				:functionsKnown="functionsKnown"
				:canGrow="canGrow"
				@action="$emit('action', $event)"
			/>
		</div>
	`,
};
