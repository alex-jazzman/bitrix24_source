/**
 * The section of the data of the block in the window «Inputs and outputs of the block»: the inputs or the
 * outputs of the contract, which are the same for every control port of the direction.
 *
 * A field is a row - its name, type, «Up» and «Delete» - and opens into a card with
 * all it has, the technical ID among them. Rows are keyed by the ID of the field, so an edit moves the rows
 * of the list instead of drawing them anew, and the control in hand keeps the focus: the person editing by
 * keyboard does not start over from the top of the window after every change. A deleted field gives the
 * focus to its neighbour, and an added or deleted field is announced.
 *
 * The rules of an edit belong to `lib/contract-draft.ts`; the section only calls them on the draft of the
 * session it is given.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Dom, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextMd, TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent, nextTick } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';

import { DataTypeLabelMap } from '../../../../entities/node-data-inspector';
import { announce } from '../../../../shared/a11y';
import { InputDeclaration } from '../../declare-input.ts';
import {
	canChangeType,
	moveField,
	removeField,
	setFieldType,
} from '../../lib/contract-draft.ts';

import './contract-section.css';

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';
const CONTRACT_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_';
const TEST_ID_PREFIX = 'bizprocdesigner-template-block-contract-';
const ID_PREFIX = 'bizprocdesigner-template-block-contract-section-';
const DECLARED_TYPES = ['string', 'int', 'bool'];
const ICON_SIZE = 16;
const ADD_INPUT_SELECTOR = '[data-testid="bizprocdesigner-template-block-contract-add-input"]';
const NAME_LABEL = 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_SAVE_DIALOG_NAME_LABEL';

const DIRECTIONS = {
	Inputs: {
		title: 'INPUTS_TITLE',
		shared: 'INPUTS_SHARED',
		empty: 'EMPTY_INPUTS',
		rowTestId: 'input-',
	},
	Outputs: {
		title: 'OUTPUTS_TITLE',
		shared: 'OUTPUTS_SHARED',
		empty: 'EMPTY_OUTPUTS',
		rowTestId: 'output-',
	},
};

// The actions of a row are buttons of the design system, which take no name of their own.
const ROW_ACTIONS = [
	['move-up', 'ARIA_MOVE_UP'],
	['delete', 'ARIA_DELETE'],
];

/**
 * @param {string} code
 * @param {?Object} replacements
 * @returns {string}
 */
function loc(code, replacements = null)
{
	return Loc.getMessage(`${MESSAGE_PREFIX}${code}`, replacements) ?? '';
}

/**
 * The phrases of the former form, kept for the same labels.
 *
 * @param {string} code
 * @param {?Object} replacements
 * @returns {string}
 */
function contractLoc(code, replacements = null)
{
	return Loc.getMessage(`${CONTRACT_PREFIX}${code}`, replacements) ?? '';
}

/**
 * @param {?HTMLElement} element
 */
function focusElement(element)
{
	element?.focus();
}

/**
 * @param {string} key
 * @returns {string}
 */
function message(key)
{
	return Loc.getMessage(key) ?? '';
}

// @vue/component
export const ContractDataSection = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractDataSection',
	components: { BIcon, InputDeclaration, TextMd, TextSm, TextXs, UiButton },
	props: {
		direction: {
			type: String,
			required: true,
			validator: (value) => Object.hasOwn(DIRECTIONS, value),
		},
		/** The session of the draft (`useContractSession`) as the window holds it. */
		session: {
			type: Object,
			required: true,
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['toggle'],
	setup()
	{
		return {
			loc,
			contractLoc,
			message,
			AirButtonStyle,
			ButtonSize,
			DataTypeLabelMap,
			DECLARED_TYPES,
			ICON_SIZE,
			NAME_LABEL,
			Outline,
		};
	},
	data: () => ({
		expanded: {},
		declarationOpen: false,
		declarationGeneration: 0,
	}),
	computed: {
		isInputs()
		{
			return this.direction === 'Inputs';
		},
		texts()
		{
			return DIRECTIONS[this.direction];
		},
		fields()
		{
			return this.session.draft?.[this.direction] ?? {};
		},
		fieldIds()
		{
			return Object.keys(this.fields);
		},
		isReadonly()
		{
			return this.session.isReadonly;
		},
		titleId()
		{
			return `${ID_PREFIX}${this.direction}-title`;
		},
		bodyId()
		{
			return `${ID_PREFIX}${this.direction}-body`;
		},
		summary()
		{
			const count = this.fieldIds.length;

			return Loc.getMessagePlural(`${MESSAGE_PREFIX}DATA_SUMMARY`, count, { '#COUNT#': count }) ?? '';
		},
		declarationDescriptor()
		{
			return { Type: 'string', Multiple: false, Required: false };
		},
		/**
		 * The data sets of the buttons of every row, made once per list of fields: a literal in the template
		 * would be a new object on every key, and every button of every row would be drawn anew.
		 */
		rowDatasets()
		{
			return Object.fromEntries(this.fieldIds.map((id) => [id, {
				moveUp: { testid: `${TEST_ID_PREFIX}move-up`, contractAction: this.actionId('move-up', id) },
				remove: { testid: `${TEST_ID_PREFIX}delete`, contractAction: this.actionId('delete', id) },
			}]));
		},
	},
	watch: {
		// A draft taken anew - another definition, a reload, a save - drops the reservations asked for the
		// former one, and the declaration open for it with them.
		'session.draft': function(draft, previous)
		{
			if (draft !== previous && this.declarationOpen)
			{
				void this.closeDeclaration();
			}
		},
	},
	created()
	{
		this.namedState = null;
		this.releasePendingInput = this.session.holdPendingInput?.(this.hasPendingDeclaration, this.completeDeclaration)
			?? null;
	},
	mounted()
	{
		this.nameActions();
	},
	updated()
	{
		this.nameActions();
	},
	beforeUnmount()
	{
		this.releasePendingInput?.();
		this.declarationGeneration++;
		if (this.declarationOpen)
		{
			this.session.cancelDeclaration();
		}
	},
	methods: {
		/**
		 * @param {string} id
		 * @returns {string}
		 */
		fieldName(id)
		{
			return this.fields[id]?.Name || id;
		},
		/**
		 * @param {string} id
		 * @returns {string}
		 */
		rowTestId(id)
		{
			return `${TEST_ID_PREFIX}${this.texts.rowTestId}${id}`;
		},
		/**
		 * @param {string} id
		 * @returns {string}
		 */
		cardId(id)
		{
			return `${ID_PREFIX}${this.direction}-${id}-card`;
		},
		/**
		 * @param {string} action
		 * @param {string} id
		 * @returns {string}
		 */
		actionId(action, id)
		{
			return `${action}-${this.direction}-${id}`;
		},
		/**
		 * @param {string} action
		 * @param {string} id
		 * @returns {?HTMLElement}
		 */
		findAction(action, id)
		{
			return this.$el.querySelector(`[data-contract-action="${CSS.escape(this.actionId(action, id))}"]`);
		},
		/**
		 * @param {string} id
		 * @returns {?HTMLElement}
		 */
		findFieldControl(id)
		{
			return this.$el.querySelector(`[data-contract-field="${CSS.escape(id)}"]`);
		},
		/**
		 * Names the buttons of the rows and holds «Up» of the first row. Run after every drawing, it walks
		 * the rows only when what it writes has changed: the names, the order, the opened cards.
		 */
		nameActions()
		{
			const state = JSON.stringify([
				this.fieldIds.map((id) => [id, this.fieldName(id), Boolean(this.expanded[id])]),
				this.isReadonly,
			]);
			if (state === this.namedState)
			{
				return;
			}

			this.namedState = state;
			for (const [index, id] of this.fieldIds.entries())
			{
				for (const [action, key] of ROW_ACTIONS)
				{
					const button = this.findAction(action, id);
					if (button)
					{
						Dom.attr(button, 'aria-label', contractLoc(key, { '#NAME#': this.fieldName(id) }));
					}
				}

				// The first row has nowhere to go up. The button keeps its place in the order of Tab: it
				// holds the focus when its row has just been moved to the top.
				const moveUp = this.findAction('move-up', id);
				if (moveUp)
				{
					const isFirst = index === 0;
					Dom.attr(moveUp, 'aria-disabled', isFirst ? 'true' : null);
					Dom.toggleClass(moveUp, ButtonState.DISABLED, isFirst && !this.isReadonly);
				}
			}
		},
		/**
		 * @param {Object} field
		 * @returns {string}
		 */
		typeLabel(field)
		{
			return DataTypeLabelMap[field.Type] || field.Type || '';
		},
		/**
		 * @param {Object} field
		 * @returns {Array<{type: string, label: string, disabled: boolean}>}
		 */
		typeOptions(field)
		{
			return Object.entries(DataTypeLabelMap).map(([type, label]) => ({
				type,
				label,
				disabled: !canChangeType(field, type),
			}));
		},
		/**
		 * @param {string} id
		 */
		toggleField(id)
		{
			this.expanded = { ...this.expanded, [id]: !this.expanded[id] };
		},
		/**
		 * Runs an edit that may move the node of the control in hand - a keyed row moved by the list is
		 * taken out of the document and put back - and gives the focus back to the same control.
		 *
		 * @param {() => void} edit
		 * @returns {Promise<void>}
		 */
		async keepFocus(edit)
		{
			const active = document.activeElement;
			edit();
			await nextTick();
			if (active instanceof HTMLElement && active.isConnected && document.activeElement !== active)
			{
				focusElement(active);
			}
		},
		/**
		 * @param {string} id
		 * @param {string} type
		 */
		setType(id, type)
		{
			if (!this.isReadonly && canChangeType(this.fields[id], type))
			{
				void this.keepFocus(() => setFieldType(this.fields[id], type));
			}
		},
		/**
		 * @param {string} id
		 */
		moveUp(id)
		{
			if (this.isReadonly || this.fieldIds.indexOf(id) <= 0)
			{
				return;
			}

			void this.keepFocus(() => {
				if (moveField(this.session.draft, this.direction, id, -1))
				{
					announce(loc('ARIA_MOVED', {
						'#NAME#': this.fieldName(id),
						'#POSITION#': this.fieldIds.indexOf(id) + 1,
						'#COUNT#': this.fieldIds.length,
					}));
				}
			});
		},
		/**
		 * The focus goes to the next row, to the previous one when the last row is deleted, and to the
		 * heading of the section when no row is left.
		 *
		 * @param {string} id
		 * @returns {Promise<void>}
		 */
		async remove(id)
		{
			if (this.isReadonly)
			{
				return;
			}

			const ids = this.fieldIds;
			const position = ids.indexOf(id);
			const neighbour = ids[position + 1] ?? ids[position - 1] ?? null;
			const name = this.fieldName(id);
			removeField(this.session.draft, this.direction, id);
			const expanded = { ...this.expanded };
			Reflect.deleteProperty(expanded, id);
			this.expanded = expanded;
			announce(loc('ARIA_REMOVED', { '#NAME#': name }));

			await nextTick();
			focusElement(neighbour === null ? this.$refs.toggle : this.findFieldControl(neighbour));
		},
		async openDeclaration()
		{
			if (this.isReadonly)
			{
				return;
			}

			this.declarationGeneration++;
			this.declarationOpen = true;
			await nextTick();
			focusElement(this.$refs.declaration?.$el.querySelector('input'));
		},
		/**
		 * @returns {boolean}
		 */
		hasPendingDeclaration()
		{
			return this.declarationOpen && Boolean(this.$refs.declaration?.hasInput);
		},
		/**
		 * The declaration a save finds typed is confirmed the way its own button confirms it. A declaration
		 * that does not go through stays with what was typed, and the focus goes to it.
		 *
		 * @returns {Promise<boolean>}
		 */
		async completeDeclaration()
		{
			const declaration = this.$refs.declaration;
			if (!declaration || await declaration.submit())
			{
				return true;
			}

			focusElement(declaration.$el.querySelector('input'));

			return false;
		},
		/**
		 * Escape in the declaration closes the declaration, not the window around it.
		 *
		 * @param {KeyboardEvent} event
		 */
		handleDeclarationKeydown(event)
		{
			if (event.key !== 'Escape' || event.repeat || event.isComposing || event.defaultPrevented)
			{
				return;
			}

			event.preventDefault();
			void this.closeDeclaration();
		},
		/**
		 * A reservation asked by the declaration and not answered yet is dropped with it: the section is
		 * editable again at once instead of waiting for the server.
		 *
		 * @returns {Promise<void>}
		 */
		async closeDeclaration()
		{
			const wasOpen = this.declarationOpen;
			this.declarationGeneration++;
			this.declarationOpen = false;

			if (wasOpen)
			{
				this.session.cancelDeclaration();
				await nextTick();
				focusElement(this.$el.querySelector(ADD_INPUT_SELECTOR));
			}
		},
		/**
		 * The declaration of an input: its ID is reserved on the server, and the input joins the draft only
		 * while the declaration that asked for it is still open.
		 *
		 * @param {Object} descriptor
		 * @param {() => boolean} isDeclarationActive
		 * @returns {Promise<boolean>}
		 */
		async confirmInput(descriptor, isDeclarationActive, portIds)
		{
			if (this.isReadonly || !this.declarationOpen)
			{
				return false;
			}

			const generation = this.declarationGeneration;
			const isActive = () => this.declarationOpen && this.declarationGeneration === generation
				&& isDeclarationActive();
			const idsBefore = new Set(Object.keys(this.session.draft?.Inputs ?? {}));
			const isAdded = await this.session.declareInput(descriptor, isActive, { portIds });
			if (!isAdded)
			{
				return false;
			}

			const id = Object.keys(this.session.draft.Inputs).find((key) => !idsBefore.has(key));
			if (id)
			{
				this.expanded = { ...this.expanded, [id]: true };
			}
			announce(loc('ARIA_ADDED', { '#NAME#': descriptor.Name || id }));

			return true;
		},
	},
	template: `
		<div
			class="bizprocdesigner-template-block-contract-section"
			:data-testid="'bizprocdesigner-template-block-contract-section-' + direction"
		>
			<h3 class="bizprocdesigner-template-block-contract-section__head">
				<button
					ref="toggle"
					type="button"
					class="bizprocdesigner-template-block-contract-section__toggle"
					:aria-expanded="collapsed ? 'false' : 'true'"
					:aria-controls="bodyId"
					data-testid="bizprocdesigner-template-block-contract-section-toggle"
					@click="$emit('toggle')"
				>
					<BIcon
						:name="collapsed ? Outline.CHEVRON_RIGHT_S : Outline.CHEVRON_DOWN_S"
						:size="ICON_SIZE"
						class="bizprocdesigner-template-block-contract-section__chevron"
						aria-hidden="true"
					/>
					<TextMd
						accent
						:id="titleId"
						class="bizprocdesigner-template-block-contract-section__title"
					>{{ loc(texts.title) }}</TextMd>
					<TextXs
						class="bizprocdesigner-template-block-contract-section__badge"
					>{{ loc(texts.shared) }}</TextXs>
					<TextSm class="bizprocdesigner-template-block-contract-section__summary">{{ summary }}</TextSm>
				</button>
			</h3>
			<div
				v-show="!collapsed"
				:id="bodyId"
				class="bizprocdesigner-template-block-contract-section__body"
			>
				<div v-if="isInputs || $slots.actions" class="bizprocdesigner-template-block-contract-section__actions">
					<UiButton
						v-if="isInputs"
						:text="message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_ADD_INPUT')"
						:disabled="isReadonly"
						:style="AirButtonStyle.OUTLINE"
						:size="ButtonSize.SMALL"
						:dataset="{ testid: 'bizprocdesigner-template-block-contract-add-input' }"
						@click="openDeclaration"
					/>
					<slot name="actions" :direction="direction" :session="session" :isReadonly="isReadonly"></slot>
				</div>
				<InputDeclaration
					v-if="isInputs && declarationOpen"
					ref="declaration"
					:key="declarationGeneration"
					:descriptor="declarationDescriptor"
					:allowedTypes="DECLARED_TYPES"
					:ports="session.draft.ControlInputs ?? []"
					:confirm="confirmInput"
					@close="closeDeclaration"
					@keydown="handleDeclarationKeydown"
				/>
				<TextSm
					v-if="fieldIds.length === 0"
					class="bizprocdesigner-template-block-contract-section__empty"
				>{{ loc(texts.empty) }}</TextSm>
				<ul v-else class="bizprocdesigner-template-block-contract-section__rows" :aria-labelledby="titleId">
					<li
						v-for="(field, id) in fields"
						:key="id"
						class="bizprocdesigner-template-block-contract-section__row"
						:class="{ '--expanded': expanded[id] }"
						:data-testid="rowTestId(id)"
					>
						<div class="bizprocdesigner-template-block-contract-section__line">
							<button
								type="button"
								class="bizprocdesigner-template-block-contract-section__edit"
								:aria-expanded="expanded[id] ? 'true' : 'false'"
								:aria-controls="expanded[id] ? cardId(id) : null"
								:aria-label="loc('ARIA_FIELD_EDIT', { '#NAME#': fieldName(id) })"
								:data-contract-field="id"
								@click="toggleField(id)"
							>
								<BIcon
									:name="expanded[id] ? Outline.CHEVRON_DOWN_S : Outline.CHEVRON_RIGHT_S"
									:size="ICON_SIZE"
									class="bizprocdesigner-template-block-contract-section__chevron"
									aria-hidden="true"
								/>
								<TextSm
									wrap="truncate"
									class="bizprocdesigner-template-block-contract-section__name"
									:title="fieldName(id)"
								>{{ fieldName(id) }}</TextSm>
							</button>
							<TextXs
								class="bizprocdesigner-template-block-contract-section__type"
							>{{ typeLabel(field) }}</TextXs>
							<div class="bizprocdesigner-template-block-contract-section__row-actions">
								<UiButton
									:text="contractLoc('MOVE_UP')"
									:disabled="isReadonly"
									:style="AirButtonStyle.PLAIN"
									:size="ButtonSize.SMALL"
									:dataset="rowDatasets[id].moveUp"
									@click="moveUp(id)"
								/>
								<UiButton
									:text="contractLoc('DELETE')"
									:disabled="isReadonly"
									:style="AirButtonStyle.PLAIN"
									:size="ButtonSize.SMALL"
									:dataset="rowDatasets[id].remove"
									@click="remove(id)"
								/>
							</div>
						</div>
						<div
							v-if="expanded[id]"
							:id="cardId(id)"
							class="bizprocdesigner-template-block-contract-section__card"
						>
							<label class="bizprocdesigner-template-block-contract-section__field --metadata">
								<TextSm>{{ message(NAME_LABEL) }}</TextSm>
								<span class="ui-ctl ui-ctl-textbox ui-ctl-sm ui-ctl-w100">
									<input
										v-model="field.Name"
										class="ui-ctl-element"
										:disabled="isReadonly"
										:aria-label="loc('ARIA_FIELD_NAME', { '#NAME#': fieldName(id) })"
										data-testid="bizprocdesigner-template-block-contract-name"
									/>
								</span>
							</label>
							<label class="bizprocdesigner-template-block-contract-section__field --metadata">
								<TextSm>{{ contractLoc('TYPE') }}</TextSm>
								<span class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-sm ui-ctl-w100">
									<select
										:value="field.Type"
										class="ui-ctl-element"
										:disabled="isReadonly"
										:aria-label="loc('ARIA_FIELD_TYPE', { '#NAME#': fieldName(id) })"
										data-testid="bizprocdesigner-template-block-contract-type"
										@change="setType(id, $event.target.value)"
									>
										<option
											v-for="option in typeOptions(field)"
											:key="option.type"
											:value="option.type"
											:disabled="option.disabled"
										>{{ option.label }}</option>
									</select>
								</span>
							</label>
							<label class="bizprocdesigner-template-block-contract-section__field --metadata --wide">
								<TextSm>{{ contractLoc('DESCRIPTION') }}</TextSm>
								<span class="ui-ctl ui-ctl-textbox ui-ctl-sm ui-ctl-w100">
									<input
										v-model="field.Description"
										class="ui-ctl-element"
										:disabled="isReadonly"
										:aria-label="loc('ARIA_FIELD_DESCRIPTION', { '#NAME#': fieldName(id) })"
										data-testid="bizprocdesigner-template-block-contract-description"
									/>
								</span>
							</label>
							<TextXs
								class="bizprocdesigner-template-block-contract-section__id --wide"
								data-testid="bizprocdesigner-template-block-contract-field-id"
							>{{ loc('FIELD_ID', { '#ID#': id }) }}</TextXs>
						</div>
					</li>
				</ul>
			</div>
		</div>
	`,
});
