import { Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { AirButtonStyle, ButtonSize } from 'ui.buttons';
import { MessageBox } from 'ui.dialogs.messagebox';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Text2Xs } from 'ui.system.typography.vue';
import { Button as UiButton } from 'ui.vue3.components.button';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { diagramStore as useDiagramStore, VersionDiffMark } from '../../../../entities/blocks';
import { useVersionHistoryStore } from '../../../../entities/blocks/stores/version-history';
import { useCommonNodeSettingsStore } from '../../../../entities/common-node-settings';
import { useNodeSettingsStore } from '../../../../entities/node-settings';
import { announce } from '../../../../shared/a11y';

import './version-view-bar.css';

export const VERSION_VIEW_BAR_LEGEND_COLLAPSED_KEY = 'bizprocdesigner.editor.versionViewBar.legendCollapsed';

const ICON_SIZE = 16;

function loc(phraseCode: string, replacements: ?Object): string
{
	return Loc.getMessage(phraseCode, replacements) ?? '';
}

// Storage may be blocked (private mode); the legend then simply starts expanded.
function readLegendCollapsed(): boolean
{
	try
	{
		return localStorage.getItem(VERSION_VIEW_BAR_LEGEND_COLLAPSED_KEY) === '1';
	}
	catch
	{
		return false;
	}
}

function writeLegendCollapsed(isCollapsed: boolean): void
{
	try
	{
		if (isCollapsed)
		{
			localStorage.setItem(VERSION_VIEW_BAR_LEGEND_COLLAPSED_KEY, '1');
		}
		else
		{
			localStorage.removeItem(VERSION_VIEW_BAR_LEGEND_COLLAPSED_KEY);
		}
	}
	catch
	{
		// storage unavailable: the choice lasts until reload
	}
}

export function showVersionRestoreDialog(versionNumber: ?number, onConfirm: () => void): void
{
	MessageBox.confirm(
		loc('BIZPROCDESIGNER_EDITOR_VERSION_RESTORE_CONFIRM_MESSAGE'),
		loc('BIZPROCDESIGNER_EDITOR_VERSION_RESTORE_CONFIRM_TITLE', { '#NUMBER#': versionNumber ?? '' }),
		(messageBox) => {
			messageBox.close();
			onConfirm();
		},
		loc('BIZPROCDESIGNER_EDITOR_VERSION_RESTORE_CONFIRM_OK'),
		(messageBox) => {
			messageBox.close();
		},
		loc('BIZPROCDESIGNER_EDITOR_VERSION_RESTORE_CONFIRM_CANCEL'),
	);
}

// @vue/component
export const VersionViewBar = {
	name: 'VersionViewBar',
	components: {
		Alert,
		BIcon,
		Text2Xs,
		UiButton,
		VersionDiffMark,
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			ICON_SIZE,
		};
	},
	data(): Object
	{
		return {
			isLegendCollapsed: readLegendCollapsed(),
		};
	},
	computed: {
		...mapState(useDiagramStore, ['isRestoreInProgress', 'isVersionViewTransitionInProgress', 'canRestoreVersion']),
		...mapState(useVersionHistoryStore, [
			'selectedVersion',
			'selectedAuthorName',
			'hasDifferences',
			'isDifferencesLoaded',
			'diffSummary',
		]),
		...mapState(useCommonNodeSettingsStore, { isCommonNodeSettingsOpen: 'isVisible' }),
		...mapState(useNodeSettingsStore, { isComplexNodeSettingsOpen: 'isShown' }),
		// The bar overlaps the header of the node settings panel, so it stays one line high while
		// the panel is open; the stored collapsed choice is left as is.
		isLegendAvailable(): boolean
		{
			return this.hasDifferences && !this.isCommonNodeSettingsOpen && !this.isComplexNodeSettingsOpen;
		},
		versionNumber(): ?number
		{
			return this.selectedVersion?.versionNumber ?? null;
		},
		title(): string
		{
			return loc('BIZPROCDESIGNER_EDITOR_VERSION_VIEW_BAR_TITLE', { '#NUMBER#': this.versionNumber ?? '' });
		},
		meta(): string
		{
			return loc('BIZPROCDESIGNER_EDITOR_VERSION_VIEW_BAR_META', {
				'#DATE#': this.createdAt,
				'#AUTHOR#': this.author,
			});
		},
		createdAt(): string
		{
			const timestamp = this.selectedVersion?.createdTimestamp;
			if (!Type.isNumber(timestamp))
			{
				return loc('BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_NO_DATA');
			}

			return DateTimeFormat.format(
				DateTimeFormat.getFormat('FORMAT_DATETIME'),
				new Date(timestamp * 1000),
			);
		},
		author(): string
		{
			return Type.isStringFilled(this.selectedAuthorName)
				? this.selectedAuthorName
				: loc('BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_NO_DATA')
			;
		},
		legendToggleText(): string
		{
			return this.isLegendCollapsed
				? loc('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LEGEND_EXPAND')
				: loc('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LEGEND_COLLAPSE')
			;
		},
		legendToggleIcon(): string
		{
			return this.isLegendCollapsed ? Outline.CHEVRON_DOWN_S : Outline.CHEVRON_TOP_S;
		},
	},
	watch: {
		isDifferencesLoaded: {
			handler(isDifferencesLoaded: boolean): void
			{
				if (isDifferencesLoaded)
				{
					announce(loc('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_ANNOUNCE', {
						'#NEW#': this.diffSummary.newCount,
						'#CHANGED#': this.diffSummary.changedCount,
					}));
				}
			},
			immediate: true,
		},
	},
	mounted(): void
	{
		// The dialog is destroyed together with the pressed button, so the focus falls back to the
		// menu that opened the history instead of the version being viewed.
		this.$el?.focus?.();
	},
	methods: {
		...mapActions(useDiagramStore, ['exitVersionView', 'restoreVersion']),
		loc,
		handleRestore(): void
		{
			const versionId = this.selectedVersion?.id;
			// Reading a version is open to a session that may not write, and restoring it is not: the store
			// refuses that. The button is unavailable then, and a confirmation before a refusal would
			// promise a restore that is not going to happen.
			if (!Type.isNumber(versionId) || !this.canRestoreVersion)
			{
				return;
			}

			showVersionRestoreDialog(this.versionNumber, () => {
				void this.restoreVersion(versionId);
			});
		},
		handleBack(): void
		{
			void this.exitVersionView();
		},
		toggleLegend(): void
		{
			this.isLegendCollapsed = !this.isLegendCollapsed;
			writeLegendCollapsed(this.isLegendCollapsed);
		},
	},
	template: `
		<Alert
			v-if="selectedVersion"
			tabindex="-1"
			:design="AlertDesign.tinted"
			data-testid="bizprocdesigner-editor-version-view-bar"
		>
			<div class="bizprocdesigner-editor-version-view-bar">
				<span>{{ title }}</span>
				<span>{{ meta }}</span>
				<UiButton
					:text="loc('BIZPROCDESIGNER_EDITOR_VERSION_VIEW_BAR_RESTORE')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:disabled="!canRestoreVersion"
					:dataset="{ testid: 'bizprocdesigner-editor-version-view-bar-restore' }"
					@click="handleRestore"
				/>
				<UiButton
					:text="loc('BIZPROCDESIGNER_EDITOR_VERSION_VIEW_BAR_BACK')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.EXTRA_SMALL"
					:disabled="isRestoreInProgress || isVersionViewTransitionInProgress"
					:dataset="{ testid: 'bizprocdesigner-editor-version-view-bar-back' }"
					@click="handleBack"
				/>
				<button
					v-if="isLegendAvailable"
					type="button"
					class="bizprocdesigner-editor-version-view-bar__legend-toggle"
					:aria-expanded="!isLegendCollapsed"
					data-testid="bizprocdesigner-editor-version-view-bar-legend-toggle"
					@click="toggleLegend"
				>
					<Text2Xs>{{ legendToggleText }}</Text2Xs>
					<BIcon :name="legendToggleIcon" :size="ICON_SIZE"/>
				</button>
			</div>
			<div
				v-if="isLegendAvailable && !isLegendCollapsed"
				class="bizprocdesigner-editor-version-view-bar__legend"
				data-testid="bizprocdesigner-editor-version-view-bar-legend"
			>
				<span class="bizprocdesigner-editor-version-view-bar__legend-item">
					<VersionDiffMark category="new"/>
					<span>{{ loc('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LEGEND_NEW') }}</span>
				</span>
				<span class="bizprocdesigner-editor-version-view-bar__legend-item">
					<VersionDiffMark category="changed"/>
					<span>{{ loc('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LEGEND_CHANGED') }}</span>
				</span>
			</div>
		</Alert>
	`,
};
