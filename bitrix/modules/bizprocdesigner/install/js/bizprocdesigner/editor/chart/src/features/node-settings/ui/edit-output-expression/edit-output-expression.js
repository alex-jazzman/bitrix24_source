import { EventEmitter } from 'main.core.events';
import { BIcon } from 'ui.icon-set.api.vue';
import { Popup } from 'ui.vue3.components.popup';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { EVENT_NAMES, generateNextOutputPortId, useNodeSettingsStore } from '../../../../entities/node-settings';
import { useLoc } from '../../../../shared/composables';
import { PORT_TYPES } from '../../../../shared/constants';
import { type Port } from '../../../../shared/types';
import { parsePortTitle } from '../../../../shared/utils';

import './style.css';

const OUTPUT_LABELS = {
	rule: 'E',
	relation: 'NE',
};

// @vue/component
export const EditOutputExpression = {
	name: 'EditOutputExpression',
	components: { BIcon, Popup },
	props:
	{
		/** @type OutputConstruction */
		construction:
		{
			type: Object,
			required: true,
		},
		/**
		 * @type Port | PortlessRule
		 * Rule of the row this output belongs to. Without it the output works on the single rule the
		 * panel shows: only the all-rules mode has no single one, and there every row names its own.
		 */
		rulePort:
		{
			type: [Object, null],
			default: null,
		},
		/**
		 * True while the rule of the row has been reached (see isSectionLive). The copy of the output
		 * ports and the scroll subscription serve the dropdown alone and wait for that: the name and
		 * the picked output are read straight off the construction.
		 */
		isLive:
		{
			type: Boolean,
			default: true,
		},
	},
	setup(): { getMessage: () => string; }
	{
		const { getMessage } = useLoc();

		return { getMessage };
	},
	data(): { isPopupShown: boolean; pendingPorts: Array<Port>; hiddenPortIds: Array<string>; }
	{
		return {
			isPopupShown: false,
			// Outputs offered by this list alone, not ports of the node yet: the first output suggested to an
			// empty list and the new relation outputs. The save makes ports of the ones a rule points at.
			pendingPorts: [],
			// Ports of the node the user removed from this list; the node keeps them.
			hiddenPortIds: [],
		};
	},
	computed:
	{
		...mapState(useNodeSettingsStore, ['nodeSettings', 'ports', 'currentRule', 'reservedOutputPorts']),
		/**
		 * The outputs of the list, read off the ports of the node as they are now: an output another
		 * construction has just added, or one a connection has just brought to life, is offered at once
		 * and is never offered as a second output with the same caption.
		 */
		allOutputPorts(): Array<Object>
		{
			const nodePorts = (this.ports ?? []).reduce((acc, port) => {
				if (port.type === PORT_TYPES.output || port.type === PORT_TYPES.outputRelation)
				{
					acc.push({
						portId: port.id,
						title: port.title,
						type: port.type,
					});
				}

				return acc;
			}, []);
			// A pending output is gone from the list only once it has become a port itself: the same id and
			// the same kind. A port of another kind under its id is another output.
			const nodePortKeys = new Set(nodePorts.map((port) => `${port.type}:${port.portId}`));
			const pendingPorts = this.pendingPorts.filter((port) => !nodePortKeys.has(`${port.type}:${port.portId}`));

			return [...nodePorts, ...pendingPorts]
				.filter((port) => !this.hiddenPortIds.includes(port.portId))
			;
		},
		/** Rule this output works on: the one of its own row, or the single rule the panel shows. */
		targetRulePort(): Object | null
		{
			return this.rulePort ?? this.currentRule;
		},
		selectedPort:
		{
			get(): string
			{
				const { portId, title } = this.construction.expression;

				return {
					title,
					portId,
				};
			},
			set(output: { portId: string, title: string }): void
			{
				const { portId, title } = output;
				this.changeRuleExpression(this.construction, {
					portId,
					title,
				});
			},
		},
		notSelectedMessage(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_EXPRESSION_ITEM_NOT_SELECTED');
		},
		popupOptions(): Object
		{
			return {
				id: 'edit-output-expression-popup',
				bindElement: this.$refs.nodeSettingsRuleOutputDropdown,
				minHeight: 100,
				maxHeight: 200,
				padding: 0,
				width: 200,
			};
		},
		// The id of an output has one generator. The dropdown keeps its own copy of the ports (portId
		// instead of id), so the generator gets that list plus the output ports of the node: the ones
		// removed from this list stay ports of the node and keep their ids taken. The unsaved outputs
		// of the other lists of the panel hold their ids in the store reserve; the one of the same kind
		// and caption is the output this list offers too, so it is offered under the same id.
		portId(): string
		{
			const nodeOutputPorts = (this.ports ?? []).filter((port: Port) => {
				return port.type === PORT_TYPES.output || port.type === PORT_TYPES.outputRelation;
			});
			const takenPorts = [
				...nodeOutputPorts,
				...this.allOutputPorts.map((port: Port) => ({ ...port, id: port.portId })),
			];
			const reservedPorts = this.reservedOutputPorts ?? [];
			const sharedPort = reservedPorts.find((reserved) => {
				return reserved.type === this.portType
					&& reserved.title === this.portTitle
					&& !takenPorts.some((port: Port) => port.id === reserved.id)
				;
			});
			if (sharedPort)
			{
				return sharedPort.id;
			}

			return generateNextOutputPortId([...takenPorts, ...reservedPorts]);
		},
		// One above the highest caption of the kind, the outputs removed from this list included: they
		// stay outputs of the node, and a caption must not name two of them.
		portTitle(): string
		{
			const label = this.portType === PORT_TYPES.output
				? OUTPUT_LABELS.rule
				: OUTPUT_LABELS.relation;
			const numbers = [...(this.ports ?? []), ...this.pendingPorts]
				.filter((port) => port.type === this.portType)
				.map((port) => parsePortTitle(port.title))
				.filter((parsed) => parsed?.label === label && Number.isFinite(parsed.id))
				.map((parsed) => parsed.id)
			;

			return `${label}${Math.max(0, ...numbers) + 1}`;
		},
		portType(): string
		{
			return this.targetRulePort?.type === PORT_TYPES.input
				? PORT_TYPES.output
				: PORT_TYPES.outputRelation;
		},
		filteredPorts(): Array<Port>
		{
			return this.targetRulePort?.type === PORT_TYPES.input
				? this.allOutputPorts.filter((port) => port.type === PORT_TYPES.output)
				: this.allOutputPorts.filter((port) => port.type === PORT_TYPES.outputRelation);
		},
		/** Id of the caption the read-only action field is named by; the construction keeps it unique. */
		actionCaptionId(): string
		{
			return `editor-chart-node-settings-output-action-caption-${this.construction.id}`;
		},
	},
	watch:
	{
		isLive:
		{
			immediate: true,
			handler(isLive: boolean): void
			{
				if (isLive)
				{
					this.setUpOutputPorts();
				}
			},
		},
	},
	unmounted(): void
	{
		// The subscription exists only once the editor has been set up (see setUpOutputPorts); the
		// immediate isLive watcher may have done that before created() would have run.
		if (this.closePopupOnScroll)
		{
			EventEmitter.unsubscribe(EVENT_NAMES.SCROLL_EVENT, this.closePopupOnScroll);
		}

		// The unsaved outputs of this list leave with it, and so do the ids they held.
		if (this.pendingPorts?.length > 0)
		{
			this.releaseOutputPortIds(this.pendingPorts.map((port) => port.portId));
		}
	},
	methods: {
		...mapActions(useNodeSettingsStore, [
			'changeRuleExpression',
			'addNewRuleOutputPort',
			'dropUnboundDraftOutputPorts',
			'reserveOutputPortId',
			'releaseOutputPortIds',
		]),
		/**
		 * Everything the dropdown needs, paid once the rule is reached: an editor is mounted for every
		 * output of every rule of the overview, so doing this on creation made opening the tab copy the
		 * ports of the node per editor and watch the scroll as many times.
		 */
		setUpOutputPorts(): void
		{
			if (this.closePopupOnScroll)
			{
				return;
			}

			// The dropdown of the outputs hangs outside the scrolled flow, so it closes on a scroll of the
			// panel. A subscription and not a prop: the state of the scroll as a prop re-renders every
			// editor of every rule twice per scroll event.
			this.closePopupOnScroll = () => {
				this.isPopupShown = false;
			};
			EventEmitter.subscribe(EVENT_NAMES.SCROLL_EVENT, this.closePopupOnScroll);
			// An empty list suggests the first output; it becomes a port only once a saved rule points at it.
			if (this.filteredPorts.length === 0)
			{
				this.addPendingPort();
			}
		},
		onDropdownClick(): void
		{
			// The click that reaches the dropdown is the one making the section live, so the ports may
			// be a tick away; asked for directly, the popup opens filled on the very first click.
			this.setUpOutputPorts();
			this.isPopupShown = true;
		},
		selectPort(port: Port): void
		{
			this.selectedPort = port;
			this.isPopupShown = false;
		},
		addPendingPort(): void
		{
			const portId = this.portId;
			const title = this.portTitle;
			const type = this.portType;
			this.pendingPorts.push({ portId, title, type });
			this.reserveOutputPortId(portId, type, title);
		},
		/**
		 * "+": a new output of a rule is a port of the node at once (see addNewRuleOutputPort), so the
		 * other constructions offer it and count past it; the output the list suggested by itself goes
		 * along and is not swallowed by the new one. A new relation output stays in this list until the
		 * save, as before.
		 */
		addNewPort(): void
		{
			if (this.portType === PORT_TYPES.output)
			{
				this.addNewRuleOutputPort(this.pendingPorts.map((port) => ({
					id: port.portId,
					title: port.title,
					type: port.type,
				})));

				return;
			}

			this.addPendingPort();
		},
		deletePort(portId: string): void
		{
			if (portId === this.selectedPort.portId)
			{
				this.selectedPort = {
					portId: null,
					title: null,
				};
			}

			if (this.pendingPorts.some((port) => port.portId === portId))
			{
				this.pendingPorts = this.pendingPorts.filter((port) => port.portId !== portId);
				this.releaseOutputPortIds([portId]);
			}
			// An output added by "+" that nothing leads to any longer goes away with its row; any other
			// output of the node only leaves this list.
			this.dropUnboundDraftOutputPorts([portId]);
			if ((this.ports ?? []).some((port) => port.id === portId))
			{
				this.hiddenPortIds.push(portId);
			}
		},
		async tryToScrollBottom(): void
		{
			await this.$nextTick();
			const dropDownContent = this.$refs.nodeSettingsRuleOutputDropdownContent;
			const { scrollHeight, clientHeight } = dropDownContent;
			if (scrollHeight > clientHeight)
			{
				dropDownContent.scrollTop = scrollHeight - clientHeight;
			}
		},
		onAddButtonClick(): void
		{
			this.addNewPort();
			this.tryToScrollBottom();
		},
	},
	template: `
		<div class="editor-chart-node-settings-edit-output-expression-form">
			<div class="editor-chart-node-settings-edit-output-expression-form__item">
				<!-- The caption of the field is its programmatic name as well: the field is read-only and
				always says the same thing, so a label of its own would repeat the caption word for word -->
				<span
					:id="actionCaptionId"
					class="editor-chart-node-settings-edit-output-expression-form__label"
				>
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_EXPRESSION_NAME') }}
				</span>
				<div class="ui-ctl ui-ctl-textbox">
					<input
						type="text"
						class="ui-ctl-element"
						readonly
						:aria-labelledby="actionCaptionId"
						:value="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_OUTPUT_TITLE')"
					/>
				</div>
			</div>
			<div class="editor-chart-node-settings-edit-output-expression-form__item">
				<span class="editor-chart-node-settings-edit-output-expression-form__label">
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_EXPRESSION_VALUE') }}
				</span>
				<div
					class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown editor-chart-node-settings-edit-output-expression-form__dropdown"
					ref="nodeSettingsRuleOutputDropdown"
					@click="onDropdownClick"
				>
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					<div
						class="ui-ctl-element"
						ref="nodeSettingsRuleOutputDropdownValue"
					>
						{{ selectedPort.title ?? notSelectedMessage }}
					</div>
					<Popup
						v-if="isPopupShown"
						:options="popupOptions"
						@close="isPopupShown = false"
					>
						<div class="editor-chart-node-settings-edit-output-expression-form__dropdown_popup">
							<div
								class="editor-chart-node-settings-edit-output-expression-form__dropdown_popup-content"
								ref="nodeSettingsRuleOutputDropdownContent"
							>
								<div
									v-for="outputPort in filteredPorts"
									class="editor-chart-node-settings-edit-output-expression-form__dropdown_popup-item"
									@click="selectPort(outputPort)"
								>
									<span>{{ outputPort.title }}</span>
									<button
										class="ui-btn ui-btn-xss --style-outline-no-accent ui-btn-no-caps --air"
										@click.stop="deletePort(outputPort.portId)"
									>
										{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_OUTPUT_REMOVE') }}
									</button>
								</div>
							</div>
							<div class="editor-chart-node-settings-edit-output-expression-form__dropdown_popup-footer">
								<div
									class="editor-chart-node-settings-edit-output-expression-form__dropdown_popup-footer-content"
									@click="onAddButtonClick"
								>
									<BIcon
										:size="24"
										name="circle-plus"
										color="#0075ff"
										class="editor-chart-node-settings-edit-output-expression-form__dropdown_popup-footer-icon"
									/>
									<span>{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_OUTPUT_ADD') }}</span>
								</div>
							</div>
						</div>
					</Popup>
				</div>
			</div>
		</div>
	`,
};
