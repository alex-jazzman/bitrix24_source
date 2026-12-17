import { EventEmitter } from 'main.core.events';
import { Core } from 'im.v2.application.core';
import { Feature, FeatureManager } from 'im.v2.lib.feature';

import { ModeButton } from './components/mode-button';
import { CopilotMcpIntegration } from './components/copilot-mcp-integration';
import { SearchButton } from './components/search-button';
import { RequestTemplateButton } from './components/request-template-button';
import { AgentModeButton } from '../agent-mode-button';

import '../../css/toolbar-buttons.css';

const CATALOG_DISABLED_EVENT = 'AiAssistant.RequestTemplateLibrary:catalogDisabled';

const COMPACT_MODE_BREAKPOINT = 400;

const ButtonKey = {
	mode: 'mode',
	search: 'search',
};

const DEFAULT_EXPANDED = ButtonKey.search;

// @vue/component
export const ToolbarButtons = {
	name: 'ToolbarButtons',
	components: { ModeButton, CopilotMcpIntegration, SearchButton, AgentModeButton, RequestTemplateButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		isLocked: {
			type: Boolean,
			default: false,
		},
	},
	data(): { isCompact: boolean, isRequestTemplateAvailable: boolean }
	{
		return {
			isCompact: false,
			isRequestTemplateAvailable: FeatureManager.isFeatureAvailable(Feature.isAiRequestTemplatesAvailable),
		};
	},
	computed: {
		isTempChat(): boolean
		{
			return this.$store.getters['copilot/chats/isTempChat'](this.dialogId);
		},
		expandedKey(): ?string
		{
			if (!this.isCompact)
			{
				return null;
			}

			if (this.isResearchEnabled)
			{
				return ButtonKey.mode;
			}

			return DEFAULT_EXPANDED;
		},
		isModeExpanded(): boolean
		{
			if (this.isLocked)
			{
				return false;
			}

			return !this.isCompact || this.expandedKey === ButtonKey.mode;
		},
		isSearchExpanded(): boolean
		{
			if (this.isLocked)
			{
				return false;
			}

			return !this.isCompact || this.expandedKey === ButtonKey.search;
		},
		isMcpExpanded(): boolean
		{
			return !this.isCompact && !this.isLocked;
		},
		isRequestTemplateExpanded(): boolean
		{
			return !this.isCompact;
		},
		isSearchAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isCopilotForceSearchAvailable);
		},
		isAgentModeAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isAiAssistantAgentModeAvailable);
		},
		isResearchEnabled(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isBitrixGptResearchAvailable)
				&& this.$store.getters['copilot/chats/isResearchEnabled'](this.dialogId);
		},
	},
	mounted()
	{
		EventEmitter.subscribe(CATALOG_DISABLED_EVENT, this.onCatalogDisabled);
		this.initResizeObserver();
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(CATALOG_DISABLED_EVENT, this.onCatalogDisabled);
		this.getResizeObserver().disconnect();
	},
	methods: {
		onCatalogDisabled(): void
		{
			this.isRequestTemplateAvailable = false;
			Core.setApplicationData({
				featureOptions: {
					...Core.getApplicationData().featureOptions,
					isAiRequestTemplatesAvailable: false,
				},
			});
		},
		initResizeObserver()
		{
			this.resizeObserver = new ResizeObserver(([entry]) => {
				this.onResize(entry.contentRect.width);
			});
			this.resizeObserver.observe(this.$refs.container);
		},
		onResize(width: number)
		{
			this.isCompact = width <= COMPACT_MODE_BREAKPOINT;
		},
		onClearMode()
		{
			if (this.isTempChat)
			{
				return;
			}

			if (this.isResearchEnabled)
			{
				this.$store.dispatch('copilot/chats/toggleResearch', this.dialogId);
			}
		},
		getResizeObserver(): ResizeObserver
		{
			return this.resizeObserver;
		},
	},
	template: `
		<div
			ref="container"
			class="bx-im-copilot-textarea__left-buttons"
			:class="{ '--locked': isLocked }"
			:inert="isLocked || null"
		>
			<ModeButton
				:dialogId="dialogId"
				:isActive="isResearchEnabled"
				:isExpanded="isModeExpanded"
				:isLocked="isLocked"
				@clearMode="onClearMode"
			/>
			<CopilotMcpIntegration
				:dialogId="dialogId"
				:isExpanded="isMcpExpanded"
				:isLocked="isLocked"
			/>
			<SearchButton
				v-if="isSearchAvailable"
				:dialogId="dialogId"
				:isExpanded="isSearchExpanded"
				:isLocked="isLocked"
			/>
			<RequestTemplateButton
				v-if="isRequestTemplateAvailable"
				:dialogId="dialogId"
				:isExpanded="isRequestTemplateExpanded"
			/>
			<AgentModeButton
				v-if="isAgentModeAvailable"
				:dialogId="dialogId"
				:isLocked="isLocked"
			/>
		</div>
	`,
};
