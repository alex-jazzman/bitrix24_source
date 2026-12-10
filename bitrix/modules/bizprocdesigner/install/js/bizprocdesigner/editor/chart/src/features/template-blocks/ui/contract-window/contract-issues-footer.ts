/**
 * The issues of the draft at the foot of the window «Inputs and outputs of the block».
 *
 * The numbers of errors, warnings and notes are seen at once; the list opens on demand, and a point of the
 * list takes the person to the field or the port it is about. Errors are what the save refuses, warnings
 * are usages the publication would stop on. They are told apart by colour, by icon and by the text the
 * icon stands for, so a person who sees no colour or no icon hears the difference as well.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import './contract-issues-footer.css';

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';
const LIST_ID = 'bizprocdesigner-template-block-contract-issues-list';
const ICON_SIZE = 16;

const SEVERITIES = [
	{ severity: 'error', count: 'ISSUES_ERRORS', label: 'ARIA_ISSUE_ERROR', icon: Outline.CIRCLE_CROSS },
	{ severity: 'warning', count: 'ISSUES_WARNINGS', label: 'ARIA_ISSUE_WARNING', icon: Outline.ALERT },
	{ severity: 'info', count: 'ISSUES_INFO', label: 'ARIA_ISSUE_INFO', icon: Outline.INFO_CIRCLE },
];

/**
 * @typedef {{direction: 'input'|'output', portId: ?string, fieldId: ?string}} ContractIssueTarget
 * @typedef {{severity: 'error'|'warning'|'info', code: string, text: string, target: ContractIssueTarget}}
 *   ContractIssue
 */

/**
 * @param {string} code
 * @returns {string}
 */
function loc(code)
{
	return Loc.getMessage(`${MESSAGE_PREFIX}${code}`) ?? '';
}

/**
 * @param {string} severity
 * @returns {Object}
 */
function severityOf(severity)
{
	return SEVERITIES.find((item) => item.severity === severity) ?? SEVERITIES[SEVERITIES.length - 1];
}

// @vue/component
export const ContractIssuesFooter = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractIssuesFooter',
	components: { BIcon, TextSm },
	props: {
		/** @type {Array<ContractIssue>} */
		issues: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['navigate'],
	setup()
	{
		return { loc, ICON_SIZE, LIST_ID, Outline };
	},
	data: () => ({
		isExpanded: false,
	}),
	computed: {
		counts()
		{
			return SEVERITIES
				.map((item) => ({
					...item,
					value: this.issues.filter((issue) => severityOf(issue.severity) === item).length,
				}))
				.filter((item) => item.value > 0)
				.map((item) => ({
					severity: item.severity,
					icon: item.icon,
					text: Loc.getMessagePlural(`${MESSAGE_PREFIX}${item.count}`, item.value, {
						'#COUNT#': item.value,
					}) ?? '',
				}))
			;
		},
		items()
		{
			return this.issues.map((issue, index) => {
				const severity = severityOf(issue.severity);

				return {
					key: `${index}:${issue.code}:${issue.text}`,
					severity: severity.severity,
					icon: severity.icon,
					label: loc(severity.label),
					text: issue.text,
					target: issue.target,
				};
			});
		},
	},
	watch: {
		issues(issues)
		{
			if (issues.length === 0)
			{
				this.isExpanded = false;
			}
		},
	},
	methods: {
		toggle()
		{
			this.isExpanded = !this.isExpanded;
		},
		/**
		 * @param {ContractIssueTarget} target
		 */
		navigate(target)
		{
			this.$emit('navigate', target);
		},
	},
	template: `
		<div
			class="bizprocdesigner-template-block-contract-issues"
			data-testid="bizprocdesigner-template-block-contract-issues"
		>
			<TextSm
				v-if="items.length === 0"
				class="bizprocdesigner-template-block-contract-issues__none"
				data-testid="bizprocdesigner-template-block-contract-issues-none"
			>{{ loc('ISSUES_NONE') }}</TextSm>
			<template v-else>
				<button
					type="button"
					class="bizprocdesigner-template-block-contract-issues__toggle"
					:aria-expanded="isExpanded ? 'true' : 'false'"
					:aria-controls="isExpanded ? LIST_ID : null"
					data-testid="bizprocdesigner-template-block-contract-issues-toggle"
					@click="toggle"
				>
					<BIcon
						:name="isExpanded ? Outline.CHEVRON_DOWN_S : Outline.CHEVRON_RIGHT_S"
						:size="ICON_SIZE"
						class="bizprocdesigner-template-block-contract-issues__chevron"
						aria-hidden="true"
					/>
					<span class="bizprocdesigner-template-block-contract-issues__hidden">{{ loc('ARIA_ISSUES') }}</span>
					<span
						v-for="count in counts"
						:key="count.severity"
						class="bizprocdesigner-template-block-contract-issues__count"
						:class="'--' + count.severity"
						:data-severity="count.severity"
						data-testid="bizprocdesigner-template-block-contract-issues-count"
					>
						<BIcon
							:name="count.icon"
							:size="ICON_SIZE"
							class="bizprocdesigner-template-block-contract-issues__icon"
							aria-hidden="true"
						/>
						<TextSm>{{ count.text }}</TextSm>
					</span>
				</button>
				<ul
					v-if="isExpanded"
					:id="LIST_ID"
					class="bizprocdesigner-template-block-contract-issues__list"
					data-testid="bizprocdesigner-template-block-contract-issues-list"
				>
					<li v-for="item in items" :key="item.key">
						<button
							type="button"
							class="bizprocdesigner-template-block-contract-issues__item"
							:class="'--' + item.severity"
							:data-severity="item.severity"
							data-testid="bizprocdesigner-template-block-contract-issue"
							@click="navigate(item.target)"
						>
							<span
								role="img"
								class="bizprocdesigner-template-block-contract-issues__icon"
								:aria-label="item.label"
							>
								<BIcon :name="item.icon" :size="ICON_SIZE" aria-hidden="true"/>
							</span>
							<TextSm
								class="bizprocdesigner-template-block-contract-issues__text"
							>{{ item.text }}</TextSm>
						</button>
					</li>
				</ul>
			</template>
		</div>
	`,
});
