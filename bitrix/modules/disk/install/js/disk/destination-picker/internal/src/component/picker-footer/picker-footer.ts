import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { useSessionStore } from '../../model/session/session';

import './picker-footer.css';

// UiButton replaces its placeholder with a node built by `ui.buttons`, so plain
// attributes never survive the swap; the class carries them through `dataset`.
const CANCEL_DATASET = Object.freeze({ testid: 'disk-move-copy-cancel-btn' });
const SUBMIT_DATASET = Object.freeze({ testid: 'disk-move-copy-submit-btn' });

/**
 * The action row of the popup: refusing and confirming.
 *
 * The confirm control reads `canConfirm` and nothing else - the popup never decides
 * on its own whether a folder fits, it renders the answer of the precheck (ADR,
 * invariant). While the operation is on its way the control stays down as well, so a
 * second click cannot start a second send.
 *
 * Its wording names the operation the person picked: one popup serves both, and a
 * copy offered as a move reads as the wrong action about to happen.
 */
export const PickerFooter = defineComponent({
	name: 'DiskDestinationPickerFooter',
	components: {
		UiButton,
	},
	emits: ['cancel', 'submit'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			CANCEL_DATASET,
			SUBMIT_DATASET,
		};
	},
	computed: {
		submitLabel(): string
		{
			return useSessionStore().operation === 'copy'
				? 'DISK_DESTINATION_PICKER_SUBMIT_COPY'
				: 'DISK_DESTINATION_PICKER_SUBMIT_MOVE'
			;
		},
		submitting(): boolean
		{
			return useSessionStore().submitting;
		},
		submitDisabled(): boolean
		{
			return !useSessionStore().canConfirm || this.submitting;
		},
	},
	template: `
		<div class="disk-destination-picker-footer">
			<div class="disk-destination-picker-footer__actions">
				<div class="disk-destination-picker-footer__submit" data-testid="disk-move-copy-submit-slot">
					<UiButton
						:dataset="SUBMIT_DATASET"
						:text="loc(submitLabel)"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:disabled="submitDisabled"
						wide
						@click="$emit('submit')"
					/>
				</div>
				<UiButton
					:dataset="CANCEL_DATASET"
					:text="loc('DISK_DESTINATION_PICKER_CANCEL')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.LARGE"
					@click="$emit('cancel')"
				/>
			</div>
		</div>
	`,
});
