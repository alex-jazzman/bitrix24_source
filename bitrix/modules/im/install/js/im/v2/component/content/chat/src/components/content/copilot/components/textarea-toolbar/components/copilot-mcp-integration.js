import { Loc, type JsonObject } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { ChipDesign, ChipSize, Chip } from 'ui.system.chip.vue';
import { LiveAnnouncer } from 'ui.a11y';

import { McpSelector } from 'aiassistant.mcp-selector';

import { Analytics } from 'im.v2.lib.analytics';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Notifier } from 'im.v2.lib.notifier';
import { CopilotMcpSelectionError, CopilotMcpSelectionStatus } from 'im.v2.const';
import { McpSelection } from 'im.v2.provider.service.copilot';
import { type ImModelCopilotMcpAuth } from 'im.v2.model';

import { ToolbarHint } from './toolbar-hint';

const COPILOT_ANALYTICS_CONTEXT = 'copilot_chat';

// mirrors IMAGE_STACK_LIMIT of ui.system.chip: the chip trims the stack on its own, the component
// only counts the connections that did not fit into it
const ICON_STACK_LIMIT = 3;

type ChipImage = {
	src: string,
	alt: string,
};

type AnnouncedSelection = {
	dialogId: string,
	status: string,
	authIds: string,
};

// what the save of McpSelection reports back: the status of the set it settled on and, for a
// refusal, which refusal it was
type SaveResult = {
	status: string,
	errorCode: ?string,
	failedAuthId: ?number,
};

// the selector describes a connection of the set while the loaded list holds it; a connection
// outside that list arrives with its id alone
type SelectedEntity = {
	authId?: number,
	mcp: ?{ iconUrl: ?string },
	auth: ?{ id: number, name: string },
};

const AriaLive = {
	polite: 'polite',
	assertive: 'assertive',
};

// @vue/component
export const CopilotMcpIntegration = {
	name: 'CopilotMcpIntegration',
	components: { Chip, ToolbarHint },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		isExpanded: {
			type: Boolean,
			default: true,
		},
		// prototype: the row of the request goes out of reach while the dictation runs
		isLocked: {
			type: Boolean,
			default: false,
		},
	},
	data(): JsonObject
	{
		return {
			isSelectorOpened: false,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		ChipDesign: () => ChipDesign,
		ChipSize: () => ChipSize,
		isAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.aiAssistantMcpSelectorAvailable);
		},
		isRestoreAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isAiAssistantMcpSelectionRestoreAvailable);
		},
		// the rollout flag checks the server and answers yes next to an older build of aiassistant as
		// well, so the selector itself has to say that it understands a set
		isMultiSelectAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.aiAssistantMcpMultiSelectAvailable)
				&& McpSelector.SUPPORTS_MULTIPLE_SELECTION === true;
		},
		storedMcpAuths(): ImModelCopilotMcpAuth[]
		{
			return this.$store.getters['copilot/chats/getMcpAuths'](this.dialogId);
		},
		// without multi select the client shows and sends the first connection of the restored set alone
		displayedMcpAuths(): ImModelCopilotMcpAuth[]
		{
			return this.isMultiSelectAvailable ? this.storedMcpAuths : this.storedMcpAuths.slice(0, 1);
		},
		selectionStatus(): string
		{
			return this.$store.getters['copilot/chats/getMcpSelectionStatus'](this.dialogId);
		},
		selectedCount(): number
		{
			return this.displayedMcpAuths.length;
		},
		hasSelectedMcpAuths(): boolean
		{
			return this.selectedCount > 0;
		},
		areMcpAuthsConfirmedByServer(): boolean
		{
			return this.$store.getters['copilot/chats/areMcpAuthsConfirmed'](this.dialogId);
		},
		awaitsMcpAuthsConfirmation(): boolean
		{
			return this.isRestoreAvailable && !this.areMcpAuthsConfirmedByServer;
		},
		// an unavailable connection drops out of the chip set, while the selector keeps it: a build
		// of aiassistant that does not report availability marks nothing as unavailable
		outgoingMcpAuths(): ImModelCopilotMcpAuth[]
		{
			if (this.awaitsMcpAuthsConfirmation)
			{
				return [];
			}

			return this.displayedMcpAuths.filter((mcpAuth) => mcpAuth.available !== false);
		},
		hasOutgoingMcpAuths(): boolean
		{
			return this.outgoingMcpAuths.length > 0;
		},
		outgoingMcpAuthId(): ?number
		{
			return this.outgoingMcpAuths[0]?.id ?? null;
		},
		// the selector gets the stored set as it is, connections marked unavailable included:
		// otherwise there is no way to remove them, and the first pick would replace the whole set
		selectorAuthIds(): number[]
		{
			if (!this.isRestoreAvailable)
			{
				return [];
			}

			if (this.isMultiSelectAvailable)
			{
				return this.storedMcpAuths.map((mcpAuth) => mcpAuth.id);
			}

			return this.outgoingMcpAuthId === null ? [] : [this.outgoingMcpAuthId];
		},
		// only the first read of the chat leaves the user with nothing to edit; a save of a choice
		// already made keeps the chip as it was
		isRestoring(): boolean
		{
			return this.isRestoreAvailable && this.selectionStatus === CopilotMcpSelectionStatus.restoring;
		},
		// the chat is being read or a choice is being written: either way the server has not answered
		isSelectionInFlight(): boolean
		{
			return [CopilotMcpSelectionStatus.restoring, CopilotMcpSelectionStatus.saving]
				.includes(this.selectionStatus);
		},
		chipDesign(): string
		{
			if (this.isLocked)
			{
				return ChipDesign.OutlineNoAccent;
			}

			if (this.isRestoring)
			{
				return ChipDesign.Disabled;
			}

			if (this.isRestoreAvailable && this.hasFailedSelection)
			{
				return ChipDesign.OutlineAlert;
			}

			if (this.hasPartialSelection)
			{
				return ChipDesign.OutlineWarning;
			}

			return this.hasOutgoingMcpAuths ? ChipDesign.OutlineAccent2 : ChipDesign.Outline;
		},
		hasFailedSelection(): boolean
		{
			return [CopilotMcpSelectionStatus.error, CopilotMcpSelectionStatus.unavailable]
				.includes(this.selectionStatus);
		},
		// a part of the set is unavailable: the chip warns about it but keeps working, so this is
		// neither a refusal nor a reason to change the clear button
		hasPartialSelection(): boolean
		{
			return this.isRestoreAvailable && this.selectionStatus === CopilotMcpSelectionStatus.partial;
		},
		// the set is edited in the selector, so clearing stays with a single choice and with a refusal
		withClear(): boolean
		{
			if (!this.isRestoreAvailable)
			{
				return this.hasSelectedMcpAuths;
			}

			if (this.isRestoring)
			{
				return false;
			}

			if (this.hasFailedSelection)
			{
				return true;
			}

			return this.hasOutgoingMcpAuths && this.selectedCount === 1;
		},
		// the stack is drawn by ui.system.chip itself; until its images prop arrives the chip names
		// the connections instead, and nothing but this check has to change
		isImageStackSupported(): boolean
		{
			return Object.hasOwn(Chip.props, 'images');
		},
		// a connection without an icon has nothing to put into the stack
		stackImages(): ChipImage[]
		{
			if (this.selectedCount < 2)
			{
				return [];
			}

			return this.displayedMcpAuths
				.filter((mcpAuth) => Boolean(mcpAuth.icon))
				.map((mcpAuth) => ({ src: mcpAuth.icon, alt: '' }));
		},
		isStacked(): boolean
		{
			return this.isImageStackSupported && this.stackImages.length > 0;
		},
		overflowCount(): number
		{
			if (!this.isStacked)
			{
				return 0;
			}

			return this.selectedCount - Math.min(this.stackImages.length, ICON_STACK_LIMIT);
		},
		singleMcpAuth(): ?ImModelCopilotMcpAuth
		{
			return this.selectedCount === 1 ? this.displayedMcpAuths[0] : null;
		},
		defaultIcon(): ?string
		{
			if (this.mcpIcon || this.isStacked)
			{
				return null;
			}

			return OutlineIcons.MCP;
		},
		// without the stack the chip wears the icon of the connection it names — the first of the set
		leadMcpAuth(): ?ImModelCopilotMcpAuth
		{
			return this.isStacked ? null : (this.displayedMcpAuths[0] ?? null);
		},
		mcpIcon(): ?ChipImage
		{
			if (!this.leadMcpAuth?.icon)
			{
				return null;
			}

			return {
				src: this.leadMcpAuth.icon,
				alt: '',
			};
		},
		// the restoring set says nothing: the chip is simply inactive until the server answers
		statusLabel(): ?string
		{
			switch (this.selectionStatus)
			{
				case CopilotMcpSelectionStatus.error:
					return this.loc('IM_CONTENT_COPILOT_MCP_STATUS_ERROR');
				case CopilotMcpSelectionStatus.unavailable:
					return this.loc('IM_CONTENT_COPILOT_MCP_STATUS_UNAVAILABLE');
				default:
					return null;
			}
		},
		selectedNames(): string
		{
			return this.displayedMcpAuths.map((mcpAuth) => mcpAuth.name).join(', ');
		},
		selectionLabel(): string
		{
			if (this.isRestoreAvailable && this.statusLabel)
			{
				return this.statusLabel;
			}

			if (this.selectedCount === 0)
			{
				return this.loc('IM_CONTENT_COPILOT_MCP_INTEGRATIONS');
			}

			if (this.selectedCount === 1)
			{
				return this.singleMcpAuth.name;
			}

			// without the stack the chip names the first connection and counts the rest: a list of
			// names fills the whole composer and is trimmed to nothing readable anyway
			if (!this.isStacked)
			{
				return this.loc('IM_CONTENT_COPILOT_MCP_NAME_WITH_MORE_COUNT', {
					'#NAME#': this.displayedMcpAuths[0].name,
					'#COUNT#': String(this.selectedCount - 1),
				});
			}

			if (this.overflowCount === 0)
			{
				return '';
			}

			return this.loc('IM_CONTENT_COPILOT_MCP_MORE_COUNT', { '#COUNT#': String(this.overflowCount) });
		},
		// a status takes the chip over, so the names it covers are only left in the hint
		areNamesMovedToHint(): boolean
		{
			return this.isRestoreAvailable && Boolean(this.statusLabel) && this.hasSelectedMcpAuths;
		},
		partialLabel(): ?string
		{
			return this.hasPartialSelection ? this.loc('IM_CONTENT_COPILOT_MCP_STATUS_PARTIAL') : null;
		},
		// the partial status leaves the chip text alone, unlike the statuses that take the chip over,
		// so it only goes in front of the names in the hint
		hintStatusLabel(): ?string
		{
			if (this.areNamesMovedToHint)
			{
				return this.statusLabel;
			}

			return this.hasSelectedMcpAuths ? this.partialLabel : null;
		},
		chipText(): string
		{
			return this.selectionLabel;
		},
		hintText(): string
		{
			if (this.hintStatusLabel)
			{
				return `${this.hintStatusLabel}: ${this.selectedNames}`;
			}

			return this.hasSelectedMcpAuths ? this.selectedNames : this.selectionLabel;
		},
		// the chip is read out in full even when it shows a stack or a counter instead of the names
		chipAriaLabel(): ?string
		{
			return this.chipText === this.hintText ? null : this.hintText;
		},
		selectedCountText(): string
		{
			return this.locPlural('IM_CONTENT_COPILOT_MCP_SELECTED_COUNT', this.selectedCount);
		},
		announcedText(): string
		{
			return this.statusLabel ?? this.partialLabel ?? this.selectedCountText;
		},
		announcedSelection(): AnnouncedSelection
		{
			return {
				dialogId: this.dialogId,
				status: this.selectionStatus,
				authIds: this.outgoingMcpAuths.map((mcpAuth) => mcpAuth.id).join(','),
			};
		},
		isHintEnabled(): boolean
		{
			if (this.isSelectorOpened)
			{
				return false;
			}

			return this.isStacked || Boolean(this.hintStatusLabel) || !this.isExpanded;
		},
	},
	watch: {
		// the chat and its status are watched together, so the guard does not depend on watcher order:
		// neither a chat switch nor the first status the opened chat settles on follows a user action
		announcedSelection(current: AnnouncedSelection, previous: AnnouncedSelection)
		{
			if (current.dialogId !== previous.dialogId)
			{
				this.awaitsSettledStatus = current.status === CopilotMcpSelectionStatus.restoring;

				return;
			}

			if (this.awaitsSettledStatus)
			{
				this.awaitsSettledStatus = false;

				return;
			}

			this.announceSelection();
		},
	},
	created()
	{
		this.awaitsSettledStatus = this.selectionStatus === CopilotMcpSelectionStatus.restoring;
		this.builtSelectorAuthIds = [];
	},
	beforeUnmount()
	{
		this.selector?.destroy();
	},
	methods: {
		// a connection the selector could not describe is completed from the stored set: the set got
		// into the selector out of it. A connection missing on both sides is left out — an empty name
		// on the chip is worse than a missing connection
		toMcpAuth({ authId, mcp, auth }: SelectedEntity): ?ImModelCopilotMcpAuth
		{
			const id = auth?.id ?? authId ?? null;
			if (id === null)
			{
				return null;
			}

			if (auth)
			{
				return { id, name: auth.name, icon: mcp?.iconUrl ?? null };
			}

			const storedMcpAuth = this.storedMcpAuths.find((mcpAuth) => mcpAuth.id === id);
			if (!storedMcpAuth)
			{
				return null;
			}

			return { id, name: storedMcpAuth.name, icon: storedMcpAuth.icon };
		},
		announceSelection()
		{
			if (!this.isRestoreAvailable)
			{
				return;
			}

			const politeness = this.selectionStatus === CopilotMcpSelectionStatus.error
				? AriaLive.assertive
				: AriaLive.polite;

			LiveAnnouncer.announce(this.announcedText, politeness);
		},
		toggle()
		{
			Analytics.getInstance().copilot.onMcpIntegrationClick(this.dialogId);
			if (this.isSelectorOpened)
			{
				this.selector?.hide();

				return;
			}

			// a selector opened over a set still being restored would edit an empty one
			if (this.isRestoring)
			{
				return;
			}

			if (this.isRestoreAvailable && this.hasFailedSelection)
			{
				this.dismissFailedSelectionLocally();
			}

			this.getSelector().show();
		},
		onMcpAuthChange(mcpAuth: ?ImModelCopilotMcpAuth) {
			if (!mcpAuth)
			{
				this.clear();

				return;
			}

			this.saveMcpAuths([mcpAuth]);
		},
		// the selection of the whole set arrives at once and replaces it as a whole
		onMcpSelectionChange(mcpAuths: ImModelCopilotMcpAuth[])
		{
			this.builtSelectorAuthIds = mcpAuths.map((mcpAuth) => mcpAuth.id);

			if (mcpAuths.length === 0)
			{
				this.clear();

				return;
			}

			this.saveMcpAuths(mcpAuths);
		},
		// the selector takes its selected auth ids only at construction, so it is rebuilt, not reused,
		// once the store moved on. A selection still in flight is not a set the store settled on.
		isSelectorOutdated(): boolean
		{
			if (!this.isRestoreAvailable || this.isSelectionInFlight)
			{
				return false;
			}

			return this.builtSelectorAuthIds.join(',') !== this.selectorAuthIds.join(',');
		},
		getSelector(): McpSelector
		{
			if (this.selector && !this.isSelectorOutdated())
			{
				return this.selector;
			}

			this.selector?.destroy();
			this.selector = null;

			const selectorOptions = {
				context: COPILOT_ANALYTICS_CONTEXT,
				dialogId: this.dialogId,
				targetNode: this.$refs.chip.$el,
				dialogOptions: {
					popupOptions: {
						className: 'mcp-selector-dialog',
					},
				},
				entityOptions: {
					agentMode: false,
				},
				events: {
					onHide: () => {
						this.isSelectorOpened = false;
					},
					onShow: () => {
						this.isSelectorOpened = true;
					},
				},
			};

			// onSelect fires per added connection and serves the hints of the assistant, so the set
			// is taken from onChange alone
			if (this.isMultiSelectAvailable)
			{
				selectorOptions.multiple = true;
				selectorOptions.events.onChange = (event) => {
					const { selection } = event.getData();

					const mcpAuths = selection
						.map((entity) => this.toMcpAuth(entity))
						.filter((mcpAuth) => mcpAuth !== null);

					this.onMcpSelectionChange(mcpAuths);
				};
			}
			else
			{
				selectorOptions.events.onSelect = (event) => {
					const { auth, mcp } = event.getData();
					const selectedMcpAuth = auth ? this.toMcpAuth({ auth, mcp }) : null;

					this.builtSelectorAuthIds = selectedMcpAuth ? [selectedMcpAuth.id] : [];
					this.onMcpAuthChange(selectedMcpAuth);
				};
			}

			if (this.isRestoreAvailable)
			{
				if (this.isMultiSelectAvailable)
				{
					selectorOptions.selectedAuthIds = this.selectorAuthIds;
				}
				else
				{
					selectorOptions.selectedAuthId = this.outgoingMcpAuthId;
				}
			}

			this.builtSelectorAuthIds = this.selectorAuthIds;
			this.selector = this.createSelector(selectorOptions);

			return this.selector;
		},
		createSelector(selectorOptions: JsonObject): McpSelector
		{
			return new McpSelector(selectorOptions);
		},
		getMcpSelectionService(): McpSelection
		{
			if (!this.mcpSelectionService)
			{
				this.mcpSelectionService = new McpSelection();
			}

			return this.mcpSelectionService;
		},
		saveMcpAuths(mcpAuths: ImModelCopilotMcpAuth[])
		{
			if (this.isRestoreAvailable)
			{
				void this.saveSelection(mcpAuths);
			}
			else
			{
				this.$store.dispatch('copilot/chats/setMcpAuths', {
					dialogId: this.dialogId,
					mcpAuths,
					confirmed: true,
				});
			}

			Analytics.getInstance().copilot.onChangeMCP(this.dialogId);
		},
		// the service rolls the set back to the last confirmed one by itself, so the only thing left
		// here is to tell the user which refusal it was
		async saveSelection(mcpAuths: ImModelCopilotMcpAuth[])
		{
			const result = await this.getMcpSelectionService().save({ dialogId: this.dialogId, mcpAuths });

			this.syncSelectorWithConfirmedSet(result);
			this.showSaveRefusal(result, mcpAuths);
		},
		// the open selector holds the set the user edits, so it follows the answer of the server, a
		// refusal included; a superseded save reports a selection still in flight, and the save that
		// overtook it answers for the set instead. A closed selector is rebuilt on the next opening.
		syncSelectorWithConfirmedSet(result: SaveResult)
		{
			if (!this.isMultiSelectAvailable || !this.isSelectorOpened)
			{
				return;
			}

			if ([CopilotMcpSelectionStatus.restoring, CopilotMcpSelectionStatus.saving].includes(result.status))
			{
				return;
			}

			this.builtSelectorAuthIds = this.selectorAuthIds;
			this.selector?.setSelectedAuthIds(this.selectorAuthIds);
		},
		// a refusal the user cannot act on stays the error state of the chip and says nothing more
		showSaveRefusal(result: SaveResult, mcpAuths: ImModelCopilotMcpAuth[])
		{
			const { errorCode, failedAuthId } = result;

			if (errorCode === CopilotMcpSelectionError.authIdsInvalid)
			{
				Notifier.copilot.onMcpLimitExceeded();

				return;
			}

			if (errorCode !== CopilotMcpSelectionError.authNotAvailable)
			{
				return;
			}

			// the store already holds the confirmed set again, so the name is taken from the set the
			// user has just picked
			const failedMcpAuth = mcpAuths.find((mcpAuth) => mcpAuth.id === failedAuthId);
			if (!failedMcpAuth)
			{
				return;
			}

			Notifier.copilot.onMcpAuthUnavailable({ name: failedMcpAuth.name });
		},
		// the way back from the error state must not depend on a call that can fail the same way
		dismissFailedSelectionLocally()
		{
			void this.$store.dispatch('copilot/chats/setMcpSelectionStatus', {
				dialogId: this.dialogId,
				status: CopilotMcpSelectionStatus.ready,
			});
		},
		clear()
		{
			if (this.isRestoreAvailable && this.hasFailedSelection && !this.hasSelectedMcpAuths)
			{
				this.dismissFailedSelectionLocally();

				return;
			}

			const hadSelectedMcpAuths = this.hasSelectedMcpAuths;

			if (this.isRestoreAvailable)
			{
				void this.getMcpSelectionService().clear(this.dialogId);
			}
			else
			{
				this.$store.dispatch('copilot/chats/clearMcpAuths', this.dialogId);
			}

			if (hadSelectedMcpAuths)
			{
				Analytics.getInstance().copilot.onChangeMCP(this.dialogId);
			}
		},
		// the set is cleared here instead of waiting for an event back from the selector: which event
		// it re-emits on clear is its own business, the selector is only told to stay in step
		onChipClearClick()
		{
			if (this.isMultiSelectAvailable)
			{
				this.clear();
				this.selector?.clear();

				return;
			}

			// the selector re-emits the cleared selection through onSelect, which runs clear() itself
			if (this.selector)
			{
				this.selector.clear();

				return;
			}

			this.clear();
		},
		loc(phraseCode: string, replacements: ?{[key: string]: string} = null): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
		// plural forms live on the Loc of main.core: $Bitrix.Loc has no getMessagePlural at all
		locPlural(phraseCode: string, count: number): string
		{
			return Loc.getMessagePlural(phraseCode, count, { '#COUNT#': String(count) });
		},
	},
	template: `
		<ToolbarHint
			v-if="isAvailable"
			:hintEnabled="isHintEnabled"
			:text="hintText"
		>
			<Chip
				ref="chip"
				data-testid="copilot-mcp-chip"
				:text="chipText"
				:aria-label="chipAriaLabel"
				:trimmable="true"
				:rounded="true"
				:size="ChipSize.Sm"
				:icon="defaultIcon"
				:image="mcpIcon"
				:images="isStacked ? stackImages : []"
				:design="chipDesign"
				:withClear="withClear"
				:collapsed="!isExpanded"
				@click="toggle"
				@clear="onChipClearClick"
			/>
		</ToolbarHint>
	`,
};
