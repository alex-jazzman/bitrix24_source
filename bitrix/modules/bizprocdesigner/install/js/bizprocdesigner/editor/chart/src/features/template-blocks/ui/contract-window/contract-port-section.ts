/**
 * The section of a control port in the window «Inputs and outputs of the block»: its name, the inner nodes
 * it is connected to and its deletion.
 *
 * The connections are read-only tokens: the inner node and, when the node has several ports of the kind,
 * the port. A port connected in a usage is not deleted: the button stays reachable, says it is unavailable
 * and points to the visible reason, which names the usages. The window decides whether a port is blocked
 * and what a deletion does; the section only shows it and asks.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Dom, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextMd, TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';

import { announce } from '../../../../shared/a11y';
import { PORT_TYPES } from '../../../../shared/constants';

import './contract-section.css';

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';
const ID_PREFIX = 'bizprocdesigner-template-block-contract-port-';
const ICON_SIZE = 16;

const KINDS = {
	ControlInputs: {
		endpoints: 'Targets',
		portTypes: [PORT_TYPES.input, PORT_TYPES.inputRelation],
		icon: Outline.LOG_IN,
		connections: 'PORT_TARGETS',
		delete: 'PORT_DELETE_INPUT',
		deleteName: 'ARIA_PORT_DELETE_INPUT',
	},
	ControlOutputs: {
		endpoints: 'Sources',
		portTypes: [PORT_TYPES.output, PORT_TYPES.outputRelation],
		icon: Outline.LOG_OUT,
		connections: 'PORT_SOURCES',
		delete: 'PORT_DELETE_OUTPUT',
		deleteName: 'ARIA_PORT_DELETE_OUTPUT',
	},
};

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
 * An endpoint is `Activity:port`; the name of an activity has no colon, the id of a port may.
 *
 * @param {string} address
 * @returns {{activityName: string, portId: string}}
 */
function parseAddress(address)
{
	const separator = address.indexOf(':');

	return separator < 0
		? { activityName: address, portId: '' }
		: { activityName: address.slice(0, separator), portId: address.slice(separator + 1) };
}

// @vue/component
export const ContractPortSection = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractPortSection',
	components: { BIcon, TextMd, TextSm, UiButton },
	props: {
		portKey: {
			type: String,
			required: true,
			validator: (value) => Object.hasOwn(KINDS, value),
		},
		port: {
			type: Object,
			required: true,
		},
		/** The definition of the block: its inner nodes name the connections. */
		definition: {
			type: Object,
			required: true,
		},
		/** The usages that keep the port, or null when it may be deleted. */
		blocker: {
			type: Object,
			default: null,
		},
		isReadonly: {
			type: Boolean,
			default: false,
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['remove', 'toggle'],
	setup()
	{
		return { loc, AirButtonStyle, ButtonSize, ICON_SIZE, Outline };
	},
	computed: {
		kind()
		{
			return KINDS[this.portKey];
		},
		name()
		{
			return this.port.Title || this.port.Id;
		},
		addresses()
		{
			return this.port[this.kind.endpoints] ?? [];
		},
		tokens()
		{
			return this.addresses.map((address) => {
				const { activityName, portId } = parseAddress(address);
				const block = (this.definition.blocks ?? []).find((item) => {
					return (item.activity?.Name ?? item.id) === activityName;
				});
				const ports = (block?.ports ?? []).filter((item) => this.kind.portTypes.includes(item.type));
				const innerPort = ports.find((item) => item.id === portId);

				return {
					address,
					title: block?.activity?.Properties?.Title || block?.node?.title || activityName,
					port: ports.length > 1 ? (innerPort?.title || portId) : null,
				};
			});
		},
		summary()
		{
			const count = this.addresses.length;

			return Loc.getMessagePlural(`${MESSAGE_PREFIX}PORT_SUMMARY`, count, { '#COUNT#': count }) ?? '';
		},
		isBlocked()
		{
			return this.blocker !== null && (this.blocker.usages ?? []).length > 0;
		},
		blockedText()
		{
			return this.isBlocked ? loc('PORT_DELETE_BLOCKED', { '#USAGES#': this.blocker.usages.join(', ') }) : '';
		},
		idBase()
		{
			return `${ID_PREFIX}${this.portKey}-${this.port.Id}`;
		},
	},
	mounted()
	{
		this.dressDeleteButton();
	},
	updated()
	{
		this.dressDeleteButton();
	},
	methods: {
		/**
		 * The button of the design system takes neither a name nor a description of its own. A blocked
		 * deletion is not disabled: a disabled button leaves the order of Tab, and its reason with it.
		 */
		dressDeleteButton()
		{
			const button = this.$el.querySelector('[data-contract-action]');
			if (!button)
			{
				return;
			}

			Dom.attr(button, {
				'aria-label': loc(this.kind.deleteName, { '#NAME#': this.name }),
				'aria-disabled': this.isBlocked ? 'true' : null,
				'aria-describedby': this.isBlocked ? `${this.idBase}-blocked` : null,
			});
			Dom.toggleClass(button, ButtonState.DISABLED, this.isBlocked && !this.isReadonly);
		},
		requestRemove()
		{
			if (this.isReadonly)
			{
				return;
			}

			if (this.isBlocked)
			{
				announce(this.blockedText);

				return;
			}

			this.$emit('remove', { portKey: this.portKey, portId: this.port.Id });
		},
	},
	template: `
		<div
			class="bizprocdesigner-template-block-contract-section --port"
			:data-testid="'bizprocdesigner-template-block-contract-control-' + port.Id"
		>
			<div class="bizprocdesigner-template-block-contract-section__head">
				<h3 class="bizprocdesigner-template-block-contract-section__heading">
					<button
						type="button"
						class="bizprocdesigner-template-block-contract-section__toggle"
						:aria-expanded="collapsed ? 'false' : 'true'"
						:aria-controls="idBase + '-body'"
						data-testid="bizprocdesigner-template-block-contract-section-toggle"
						@click="$emit('toggle')"
					>
						<BIcon
							:name="collapsed ? Outline.CHEVRON_RIGHT_S : Outline.CHEVRON_DOWN_S"
							:size="ICON_SIZE"
							class="bizprocdesigner-template-block-contract-section__chevron"
							aria-hidden="true"
						/>
						<BIcon
							:name="kind.icon"
							:size="ICON_SIZE"
							class="bizprocdesigner-template-block-contract-section__icon"
							aria-hidden="true"
						/>
						<TextMd
							accent
							wrap="truncate"
							class="bizprocdesigner-template-block-contract-section__title"
							:title="name"
						>{{ name }}</TextMd>
						<TextSm class="bizprocdesigner-template-block-contract-section__summary">{{ summary }}</TextSm>
					</button>
				</h3>
				<UiButton
					:text="loc(kind.delete)"
					:disabled="isReadonly"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.SMALL"
					:dataset="{
						testid: 'bizprocdesigner-template-block-contract-control-delete',
						contractAction: 'delete-' + portKey + '-' + port.Id,
					}"
					@click="requestRemove"
				/>
			</div>
			<TextSm
				v-if="isBlocked"
				tag="p"
				:id="idBase + '-blocked'"
				class="bizprocdesigner-template-block-contract-section__blocked"
				data-testid="bizprocdesigner-template-block-contract-control-blocked"
			>{{ blockedText }}</TextSm>
			<div
				v-show="!collapsed"
				:id="idBase + '-body'"
				class="bizprocdesigner-template-block-contract-section__body"
			>
				<TextSm
					accent
					tag="h4"
					class="bizprocdesigner-template-block-contract-section__subtitle"
				>{{ loc(kind.connections) }}</TextSm>
				<ul
					v-if="tokens.length > 0"
					class="bizprocdesigner-template-block-contract-section__tokens"
					data-testid="bizprocdesigner-template-block-contract-control-tokens"
				>
					<li
						v-for="token in tokens"
						:key="token.address"
						class="bizprocdesigner-template-block-contract-section__token"
					>
						<TextSm wrap="truncate" :title="token.title">{{ token.title }}</TextSm>
						<template v-if="token.port">
							<BIcon :name="Outline.CHEVRON_RIGHT_S" :size="ICON_SIZE" aria-hidden="true"/>
							<TextSm
								class="bizprocdesigner-template-block-contract-section__token-port"
							>{{ token.port }}</TextSm>
						</template>
					</li>
				</ul>
				<TextSm
					v-else
					class="bizprocdesigner-template-block-contract-section__empty"
					data-testid="bizprocdesigner-template-block-contract-control-not-connected"
				>{{ loc('PORT_NOT_CONNECTED') }}</TextSm>
				<slot v-if="!collapsed" name="data" :port="port" :portKey="portKey" :isReadonly="isReadonly"></slot>
			</div>
		</div>
	`,
});
