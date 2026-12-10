/**
 * The pane of a direction in the window «Inputs and outputs of the block»: the data of the block first,
 * then a section per control port of the direction.
 *
 * «All» brings the pane back to its start; a port brings its section to the top and opens it, and the other
 * sections stay as they are. What is folded is the pane's own state, and the sections are keyed by the ID
 * of the port, so an edit inside a section neither draws the pane anew nor takes away the focus and the
 * place the person is at. A deleted port gives the focus to the neighbouring section.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Loc } from 'main.core';
import { defineComponent, nextTick } from 'ui.vue3';

import { diagramStore } from '../../../../entities/blocks/stores/diagram';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { announce } from '../../../../shared/a11y';
import { resolveScrollBehavior, scrollRowIntoScrollArea } from '../../../../shared/utils';
import { removeControlPort } from '../../lib/contract-draft.ts';
import { portRemovalBlocks } from '../../lib/contract-issues.ts';
import { ContractDataSection } from './contract-data-section.ts';
import { ContractPortSection } from './contract-port-section.ts';
import { ContractInputRuleSection } from './contract-input-rule-section.ts';

import './contract-direction-pane.css';

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';
const DATA_SECTION = 'data';
const TOGGLE_SELECTOR = '.bizprocdesigner-template-block-contract-section__toggle';

const DIRECTIONS = {
	input: { data: 'Inputs', portKey: 'ControlInputs', removed: 'ARIA_PORT_REMOVED_INPUT' },
	output: { data: 'Outputs', portKey: 'ControlOutputs', removed: 'ARIA_PORT_REMOVED_OUTPUT' },
};

/**
 * @typedef {{direction: 'input'|'output', portId: ?string}} ContractSelection
 * @typedef {{direction: 'input'|'output', portId: ?string, fieldId: ?string}} ContractIssueTarget
 */

/**
 * The column the pane scrolls in: the pane is as tall as its sections and does not scroll by itself.
 *
 * @param {?HTMLElement} element
 * @returns {?HTMLElement}
 */
function findScrollArea(element)
{
	let node = element?.parentElement ?? null;
	while (node && node !== document.body)
	{
		const { overflowY } = getComputedStyle(node);
		if (overflowY === 'auto' || overflowY === 'scroll')
		{
			return node;
		}
		node = node.parentElement;
	}

	return null;
}

// @vue/component
export const ContractDirectionPane = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractDirectionPane',
	components: { ContractDataSection, ContractPortSection, ContractInputRuleSection },
	props: {
		definitionId: {
			type: String,
			required: true,
		},
		/** The session of the draft (`useContractSession`) as the window holds it. */
		session: {
			type: Object,
			required: true,
		},
		selection: {
			type: Object,
			required: true,
		},
	},
	emits: ['select'],
	setup()
	{
		return { definitions: useTemplateBlocksStore(), diagram: diagramStore() };
	},
	data: () => ({
		collapsed: {},
		blockers: {},
	}),
	computed: {
		direction()
		{
			return this.selection.direction === 'output' ? 'output' : 'input';
		},
		kind()
		{
			return DIRECTIONS[this.direction];
		},
		definition()
		{
			return this.definitions.getDefinition(this.definitionId);
		},
		ports()
		{
			return this.session.draft?.[this.kind.portKey] ?? [];
		},
		portIds()
		{
			return this.ports.map((port) => port.Id);
		},
		/**
		 * What a blocked deletion depends on: the ports of the draft and of the definition, and the
		 * connections of the usages in the graph and in its confirmed copy. An edit of a field changes none of
		 * it, so the typing runs no dry run for the ports.
		 */
		blockersSource()
		{
			const { portKey } = this.kind;
			const usageIds = new Set(this.diagram.blocks
				.filter((block) => block.activity?.Properties?.DefinitionId === this.definitionId)
				.map((block) => block.id));
			const ends = (connections) => (connections ?? [])
				.filter(({ sourceBlockId, targetBlockId }) => usageIds.has(sourceBlockId) || usageIds.has(targetBlockId))
				.map((connection) => [
					connection.sourceBlockId, connection.sourcePortId, connection.targetBlockId, connection.targetPortId,
				].join(':'));

			return JSON.stringify([
				portKey,
				this.session.draft === null,
				this.portIds,
				(this.definition?.contract[portKey] ?? []).map((port) => port.Id),
				[...usageIds],
				ends(this.diagram.connections),
				ends(this.diagram.confirmedEditSnapshot?.connections),
			]);
		},
	},
	watch: {
		selection: {
			handler: 'showSelection',
			deep: true,
		},
		blockersSource: 'collectBlockers',
	},
	created()
	{
		this.portSections = {};
		this.collectBlockers();
	},
	mounted()
	{
		// The window shows its content once it is mounted itself, after the pane.
		void nextTick(this.showSelection);
	},
	methods: {
		/**
		 * @param {string} section
		 * @returns {string}
		 */
		collapseKey(section)
		{
			return `${this.direction}:${section}`;
		},
		/**
		 * @param {string} section
		 * @returns {boolean}
		 */
		isCollapsed(section)
		{
			return Boolean(this.collapsed[this.collapseKey(section)]);
		},
		/**
		 * @param {string} section
		 * @param {boolean} isCollapsed
		 */
		setCollapsed(section, isCollapsed)
		{
			this.collapsed = { ...this.collapsed, [this.collapseKey(section)]: isCollapsed };
		},
		/**
		 * @param {string} section
		 */
		toggle(section)
		{
			this.setCollapsed(section, !this.isCollapsed(section));
		},
		/**
		 * @param {string} portId
		 * @param {?Object} section
		 */
		setPortSection(portId, section)
		{
			if (section)
			{
				this.portSections[portId] = section;
			}
			else
			{
				Reflect.deleteProperty(this.portSections, portId);
			}
		},
		collectBlockers()
		{
			const draft = this.session.draft;
			if (!draft)
			{
				this.blockers = {};

				return;
			}

			// A blocker kept as it was keeps its section as it was: a new object would draw it anew.
			const blockers = portRemovalBlocks(this.definitionId, draft, this.kind.portKey);
			const next = Object.fromEntries(Object.entries(blockers).map(([portId, blocker]) => {
				const previous = this.blockers[portId] ?? null;

				return [portId, JSON.stringify(previous) === JSON.stringify(blocker) ? previous : blocker];
			}));
			const isSame = Object.keys(next).length === Object.keys(this.blockers).length
				&& Object.entries(next).every(([portId, blocker]) => this.blockers[portId] === blocker);
			if (!isSame)
			{
				this.blockers = next;
			}
		},
		/**
		 * @param {string} portId
		 * @returns {?{usages: Array<string>}}
		 */
		blockerOf(portId)
		{
			return this.blockers[portId] ?? null;
		},
		/**
		 * @param {string} portId
		 * @returns {?HTMLElement}
		 */
		findPortSection(portId)
		{
			return this.portSections[portId]?.$el ?? null;
		},
		/**
		 * @returns {?HTMLElement}
		 */
		findDataSection()
		{
			return this.$refs.data?.$el ?? null;
		},
		/**
		 * @param {?HTMLElement} element
		 */
		scrollTo(element)
		{
			const area = findScrollArea(this.$el);
			if (area && element)
			{
				scrollRowIntoScrollArea(element, area);
			}
		},
		async showSelection()
		{
			const portId = this.selection.portId ?? null;
			if (portId === null)
			{
				findScrollArea(this.$el)?.scrollTo({ top: 0, behavior: resolveScrollBehavior() });

				return;
			}

			if (!this.portIds.includes(portId))
			{
				return;
			}

			this.setCollapsed(portId, false);
			await nextTick();
			this.scrollTo(this.findPortSection(portId));
		},
		/**
		 * Brings what an issue is about into view and gives it the focus: the control of the field, or the
		 * heading of its section when the field has left the draft, or the heading of the port.
		 *
		 * @param {ContractIssueTarget} target
		 * @returns {Promise<void>}
		 */
		async reveal(target)
		{
			const portId = target.portId ?? null;
			let section = portId !== null && this.portIds.includes(portId) ? portId : DATA_SECTION;
			this.setCollapsed(section, false);
			await nextTick();

			let sectionElement = section === DATA_SECTION ? this.findDataSection() : this.findPortSection(section);
			let field = target.fieldId
				? sectionElement?.querySelector(`[data-contract-field="${CSS.escape(target.fieldId)}"]`)
				: null
			;
			if (target.fieldId && !field && section !== DATA_SECTION)
			{
				section = DATA_SECTION;
				this.setCollapsed(section, false);
				this.$emit('select', { direction: this.direction, portId: null });
				await nextTick();
				sectionElement = this.findDataSection();
				field = sectionElement?.querySelector(`[data-contract-field="${CSS.escape(target.fieldId)}"]`) ?? null;
			}

			const focusTarget = field ?? sectionElement?.querySelector(TOGGLE_SELECTOR) ?? null;
			focusTarget?.focus({ preventScroll: true });
			this.scrollTo(field?.closest('li') ?? sectionElement);
		},
		/**
		 * The focus goes to the next port, to the previous one when the last port is deleted, and to the data
		 * of the block when no port of the direction is left.
		 *
		 * @param {{portKey: string, portId: string}} request
		 * @returns {Promise<void>}
		 */
		async removePort({ portKey, portId })
		{
			if (this.session.isReadonly || portKey !== this.kind.portKey || this.blockerOf(portId) !== null)
			{
				return;
			}

			const ids = this.portIds;
			const position = ids.indexOf(portId);
			if (position < 0)
			{
				return;
			}

			const neighbour = ids[position + 1] ?? ids[position - 1] ?? null;
			const port = this.ports[position];
			removeControlPort(this.session.draft, portKey, portId);
			announce(Loc.getMessage(`${MESSAGE_PREFIX}${this.kind.removed}`, {
				'#NAME#': port.Title || port.Id,
			}) ?? '');
			if (this.selection.portId === portId)
			{
				this.$emit('select', { direction: this.direction, portId: null });
			}

			await nextTick();
			const section = neighbour === null ? this.findDataSection() : this.findPortSection(neighbour);
			section?.querySelector(TOGGLE_SELECTOR)?.focus();
		},
	},
	template: `
		<div
			class="bizprocdesigner-template-block-contract-pane"
			:data-testid="'bizprocdesigner-template-block-contract-pane-' + direction"
		>
			<ContractDataSection
				:key="kind.data"
				ref="data"
				:direction="kind.data"
				:session="session"
				:collapsed="isCollapsed('data')"
				@toggle="toggle('data')"
			/>
			<template v-if="definition">
				<ContractPortSection
					v-for="port in ports"
					:key="kind.portKey + ':' + port.Id"
					:ref="(section) => setPortSection(port.Id, section)"
					:portKey="kind.portKey"
					:port="port"
					:definition="definition"
					:blocker="blockerOf(port.Id)"
					:isReadonly="session.isReadonly"
					:collapsed="isCollapsed(port.Id)"
					@toggle="toggle(port.Id)"
					@remove="removePort"
				>
					<template v-if="direction === 'input'" #data>
						<ContractInputRuleSection :port="port" :catalog="session.draft.Inputs" :session="session"/>
					</template>
				</ContractPortSection>
			</template>
		</div>
	`,
});
