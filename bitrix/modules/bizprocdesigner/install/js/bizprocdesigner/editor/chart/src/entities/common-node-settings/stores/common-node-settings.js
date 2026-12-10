import { defineStore } from 'ui.vue3.pinia';

import { NODE_SETTINGS_TABS } from '../../../shared/constants';
import { type Block } from '../../../shared/types';

import {
	captureNodeIdentity,
	createPanelSessionState,
	panelSessionActions,
} from '../../../shared/utils/node-save-context.ts';

type SettingsState = {
	block: Block;
	selectedTabId: string;
	shouldShowWithTransition: boolean;
};

type ShowSettingsOptions = {
	withTransition?: boolean;
	definitionId?: ?string;
	sourceNodeIdentity?: Object;
};

export const useCommonNodeSettingsStore = defineStore('bizprocdesigner-common-node-settings-store', {
	state: (): SettingsState => ({
		...createPanelSessionState(),
		block: null,
		blockDefinitionId: undefined,
		isSaving: false,
		selectedTabId: NODE_SETTINGS_TABS.basic,
		shouldShowWithTransition: false,
	}),
	getters:
	{
		isVisible: (state) => {
			return state.block !== null;
		},
	},
	actions:
	{
		...panelSessionActions,
		isCurrentBlock(blockId: string): boolean
		{
			return this.block?.id === blockId;
		},
		// The flag describes this one show: an agent-driven show turns it on, the panel drops it as
		// soon as the fade has played (finishShowTransition), and a show that passes no options
		// turns it off anyway.
		showSettings(block: Block, options: ShowSettingsOptions): void
		{
			this.invalidatePanelSession();
			this.block = block;
			this.blockDefinitionId = options?.definitionId ?? null;
			this.sourceNodeIdentity = options?.sourceNodeIdentity
				?? captureNodeIdentity(this.blockDefinitionId, block.id, block);
			this.selectedTabId = NODE_SETTINGS_TABS.basic;
			this.shouldShowWithTransition = options?.withTransition === true;
		},
		/**
		 * Drops the transition flag once the panel has played the fade it was asked for. Left
		 * standing it would fade in every later render of the content of the same node — a repeated
		 * renderControls() raises and drops isLoading, and the user asked for no animation there.
		 */
		finishShowTransition(): void
		{
			this.shouldShowWithTransition = false;
		},
		hideSettings(): void
		{
			this.invalidatePanelSession();
			this.block = null;
			this.blockDefinitionId = undefined;
			this.selectedTabId = NODE_SETTINGS_TABS.basic;
			this.shouldShowWithTransition = false;
		},
		setRuleForm(form: HTMLElement): void
		{
			this.ruleForm = form;
		},
		setRuleSaving(isSaving: boolean): void
		{
			this.isRuleSaving = isSaving;
		},
	},
});
