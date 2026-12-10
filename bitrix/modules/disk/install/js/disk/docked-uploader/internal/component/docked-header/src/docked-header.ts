import { defineComponent } from 'ui.vue3';
import { mapActions } from 'ui.vue3.pinia';
import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineSm } from 'ui.system.typography.vue';

import { useQueueStore } from 'disk.docked-uploader.internal.model';
import { setButtonAriaLabel } from 'disk.docked-uploader.internal.lib.aria-label';

/**
 * Expanded-panel header: title, collapse and close. Both belong to the WIDGET, not to a
 * queue (AC-075): closing is always available and its confirmation is decided above.
 * Cancelling is per queue only - the cross on each queue strip (AC-088). Close sits in its
 * own slot so the destructive action is not adjacent to collapse.
 *
 * The whole row is the grab area - the widget container listens for pointerdown on the row
 * (lib/drag, wired in the application layer) and the row shows the grab cursor, so the
 * header carries no drag state of its own and its buttons keep their own click.
 */
export const DockedHeader = defineComponent({
	name: 'DiskDockedUploaderHeader',
	components: { UiButton, HeadlineSm },
	emits: ['close'],
	setup()
	{
		return { Outline, AirButtonStyle, ButtonSize };
	},
	mounted(): void
	{
		setButtonAriaLabel(this.$refs.collapseBtn, Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_COLLAPSE') ?? '');
		setButtonAriaLabel(this.$refs.closeBtn, Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_CLOSE') ?? '');
	},
	methods: {
		...mapActions(useQueueStore, ['setCollapsed']),
		collapse(): void
		{
			this.setCollapsed(true);
		},
	},
	template: `
		<div class="disk-docked-uploader-header-row" data-testid="disk-docked-uploader-header-row">
			<span class="disk-docked-uploader-header-row__title" data-testid="disk-docked-uploader-title">
				<HeadlineSm>{{ loc('DISK_DOCKED_UPLOADER_TITLE') }}</HeadlineSm>
			</span>
			<UiButton
				ref="collapseBtn"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:size="ButtonSize.SMALL"
				:leftIcon="Outline.MINIMIZE"
				:dataset="{ testid: 'disk-docked-uploader-collapse-btn' }"
				collapsed
				@click="collapse"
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
	`,
});
