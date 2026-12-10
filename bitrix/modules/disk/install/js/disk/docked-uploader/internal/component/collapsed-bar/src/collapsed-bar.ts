import { defineComponent, type PropType } from 'ui.vue3';
import { mapActions } from 'ui.vue3.pinia';
import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineSm } from 'ui.system.typography.vue';

import { useQueueStore } from 'disk.docked-uploader.internal.model';
import { setButtonAriaLabel } from 'disk.docked-uploader.internal.lib.aria-label';
import { OverallProgress, type OverallView } from 'disk.docked-uploader.internal.component.overall-progress';

import './collapsed-bar.css';

// A quota stop names the disk itself rather than raising a generic warning: the bar has
// no room for wording, so the glyph is what tells the user where the stop came from.
// For the same reason a failure that leaves the rest of the queue running (`failed_active`)
// carries the signal glyph of a plain failure: the neutral upload one would hide it until
// the queue drained (AC-024).
const STATUS_ICON: Record<string, string> = {
	completed: Outline.CIRCLE_CHECK,
	cancelled: Outline.CIRCLE_CROSS,
	quota: Outline.STORAGE,
	// A storage out of space keeps the warning glyph (SC-008): the storage one stands for the
	// tariff stop alone.
	no_space: Outline.ALERT_ACCENT,
	failed: Outline.ALERT_ACCENT,
	failed_active: Outline.ALERT_ACCENT,
	incomplete: Outline.ALERT_ACCENT,
	incomplete_active: Outline.ALERT_ACCENT,
};

const STATUS_ICON_COLOR: Record<string, string> = {
	completed: 'var(--ui-color-accent-main-primary)',
	cancelled: 'var(--ui-color-base-4)',
	quota: 'var(--ui-color-accent-main-alert)',
	no_space: 'var(--ui-color-accent-main-alert)',
	failed: 'var(--ui-color-accent-main-alert)',
	failed_active: 'var(--ui-color-accent-main-alert)',
	incomplete: 'var(--ui-color-accent-main-alert)',
	incomplete_active: 'var(--ui-color-accent-main-alert)',
};

/**
 * Collapsed bar: title + aggregate progress, no queue list. A status icon reflects
 * the overall state; clicking the expand button re-opens the panel.
 *
 * Close addresses the WIDGET, so the bar needs no queue of its own (AC-075): it is always
 * available whatever hides behind the bar. Per-queue actions, cancel included, live on the
 * strips of the expanded panel.
 *
 * The header row of the bar is the same grab area as the one of the expanded header, down
 * to the handle markup: the widget moves in either state (lib/drag).
 */
export const CollapsedBar = defineComponent({
	name: 'DiskDockedUploaderCollapsedBar',
	components: { BIcon, UiButton, HeadlineSm, OverallProgress },
	props: {
		overall: {
			type: Object as PropType<OverallView>,
			required: true,
		},
	},
	emits: ['close'],
	setup()
	{
		return { Outline, AirButtonStyle, ButtonSize };
	},
	computed: {
		statusIcon(): string
		{
			return STATUS_ICON[this.overall.status] ?? Outline.UPLOAD;
		},
		statusIconColor(): string
		{
			return STATUS_ICON_COLOR[this.overall.status] ?? 'var(--ui-color-accent-main-primary)';
		},
	},
	mounted(): void
	{
		setButtonAriaLabel(this.$refs.expandBtn, Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_EXPAND') ?? '');
		setButtonAriaLabel(this.$refs.closeBtn, Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_CLOSE') ?? '');
	},
	methods: {
		...mapActions(useQueueStore, ['setCollapsed']),
		expand(): void
		{
			this.setCollapsed(false);
		},
	},
	template: `
		<div class="disk-docked-uploader-collapsed" data-testid="disk-docked-uploader-collapsed">
			<div class="disk-docked-uploader-header-row" data-testid="disk-docked-uploader-header-row">
				<div class="disk-docked-uploader-collapsed__title-wrap" data-testid="disk-docked-uploader-title-wrap">
					<BIcon :name="statusIcon" :size="24" :color="statusIconColor" data-testid="disk-docked-uploader-status-icon"/>
					<span data-testid="disk-docked-uploader-title">
						<HeadlineSm>{{ loc('DISK_DOCKED_UPLOADER_TITLE') }}</HeadlineSm>
					</span>
				</div>
				<UiButton
					ref="expandBtn"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:size="ButtonSize.SMALL"
					:leftIcon="Outline.MAXIMIZE"
					:dataset="{ testid: 'disk-docked-uploader-expand-btn' }"
					collapsed
					@click="expand"
				/>
				<span class="disk-docked-uploader-close-action">
					<UiButton
						ref="closeBtn"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:size="ButtonSize.SMALL"
						:leftIcon="Outline.CROSS_M"
						:dataset="{ testid: 'disk-docked-uploader-close-btn' }"
						collapsed
						@click="$emit('close')"
					/>
				</span>
			</div>
			<OverallProgress :overall="overall"/>
		</div>
	`,
});
