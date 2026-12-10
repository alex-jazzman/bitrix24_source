/**
 * The navigation of the window «Inputs and outputs of the block»: the inputs and the outputs of the block,
 * each with «All» and a point per control port.
 *
 * The chosen point is the current one for assistive technology and takes the first focus of the window.
 * The number of issues of a point is seen beside it and is a part of its accessible name, so a point with
 * issues is told from the others by ear as well. A long name is cut on screen and kept whole in the title.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import './contract-nav.css';

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';
const TEST_ID_PREFIX = 'bizprocdesigner-template-block-contract-nav-';
const ICON_SIZE = 16;

const GROUPS = [
	{
		direction: 'input',
		portKey: 'ControlInputs',
		title: 'NAV_INPUTS',
		all: 'NAV_ALL_INPUTS',
		icon: Outline.LOG_IN,
	},
	{
		direction: 'output',
		portKey: 'ControlOutputs',
		title: 'NAV_OUTPUTS',
		all: 'NAV_ALL_OUTPUTS',
		icon: Outline.LOG_OUT,
	},
];

/**
 * @typedef {{direction: 'input'|'output', portId: ?string}} ContractSelection
 */

/**
 * The key of a point of the navigation in the map of the numbers of issues.
 *
 * @param {ContractSelection} selection
 * @returns {string}
 */
export function contractNavKey(selection)
{
	return selection.portId === null ? selection.direction : `${selection.direction}:${selection.portId}`;
}

/**
 * @param {string} code
 * @returns {string}
 */
function loc(code)
{
	return Loc.getMessage(`${MESSAGE_PREFIX}${code}`) ?? '';
}

// @vue/component
export const ContractNav = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractNav',
	components: { BIcon, TextSm, TextXs },
	props: {
		contract: {
			type: Object,
			required: true,
		},
		selection: {
			type: Object,
			required: true,
		},
		issueCounts: {
			type: Map,
			default: () => new Map(),
		},
	},
	emits: ['select'],
	setup()
	{
		return { loc, ICON_SIZE };
	},
	computed: {
		groups()
		{
			return GROUPS.map((group) => ({
				direction: group.direction,
				title: loc(group.title),
				headingId: `${TEST_ID_PREFIX}${group.direction}-heading`,
				items: [
					this.createItem(
						{ direction: group.direction, portId: null },
						loc(group.all),
						Outline.BULLETED_LIST,
						`all-${group.direction}`,
					),
					...(this.contract[group.portKey] ?? []).map((port) => this.createItem(
						{ direction: group.direction, portId: port.Id },
						port.Title || port.Id,
						group.icon,
						`${group.direction}-${port.Id}`,
					)),
				],
			}));
		},
	},
	methods: {
		/**
		 * @param {ContractSelection} selection
		 * @param {string} name
		 * @param {string} icon
		 * @param {string} testId
		 */
		createItem(selection, name, icon, testId)
		{
			const key = contractNavKey(selection);
			const count = this.issueCounts.get(key) ?? 0;
			const isSelected = this.selection.direction === selection.direction
				&& (this.selection.portId ?? null) === selection.portId;

			return {
				key,
				selection,
				name,
				icon,
				count,
				isSelected,
				testId: `${TEST_ID_PREFIX}${testId}`,
				ariaLabel: count > 0
					? Loc.getMessagePlural(`${MESSAGE_PREFIX}ARIA_NAV_ISSUES`, count, {
						'#NAME#': name,
						'#COUNT#': count,
					})
					: null,
			};
		},
	},
	template: `
		<nav
			class="bizprocdesigner-template-block-contract-nav"
			:aria-label="loc('ARIA_NAV')"
		>
			<div
				v-for="group in groups"
				:key="group.direction"
				class="bizprocdesigner-template-block-contract-nav__group"
			>
				<TextXs
					tag="h3"
					:id="group.headingId"
					accent
					class="bizprocdesigner-template-block-contract-nav__heading"
				>{{ group.title }}</TextXs>
				<ul
					class="bizprocdesigner-template-block-contract-nav__list"
					:aria-labelledby="group.headingId"
				>
					<li v-for="item in group.items" :key="item.key">
						<button
							type="button"
							class="bizprocdesigner-template-block-contract-nav__item"
							:class="{ '--selected': item.isSelected }"
							:aria-current="item.isSelected ? 'true' : null"
							:aria-label="item.ariaLabel"
							:data-autofocus="item.isSelected ? '' : null"
							:data-testid="item.testId"
							@click="$emit('select', item.selection)"
						>
							<BIcon
								:name="item.icon"
								:size="ICON_SIZE"
								class="bizprocdesigner-template-block-contract-nav__icon"
								aria-hidden="true"
							/>
							<TextSm
								wrap="truncate"
								class="bizprocdesigner-template-block-contract-nav__name"
								:title="item.name"
							>{{ item.name }}</TextSm>
							<span
								v-if="item.count > 0"
								class="bizprocdesigner-template-block-contract-nav__count"
								aria-hidden="true"
							>{{ item.count }}</span>
						</button>
					</li>
				</ul>
			</div>
		</nav>
	`,
});
