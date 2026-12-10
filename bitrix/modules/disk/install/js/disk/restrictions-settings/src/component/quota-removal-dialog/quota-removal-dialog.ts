import { Dom, Loc, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { Dialog as DialogShell } from 'ui.system.dialog';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { Avatar } from 'ui.vue3.components.avatar';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import {
	type QuotaRemovalFailure,
	type QuotaRemovalOutcome,
	removeQuotaBatch,
} from '../../feature/remove-quota/remove-quota';
import { returnFocusIfLost } from '../../lib/return-focus/return-focus';
import { formatInteger } from '../../lib/format-number/format-number';

import './quota-removal-dialog.css';

// The face of an employee the limit stayed with, drawn as the row of the list draws it.
const AVATAR_SIZE = 36;

// The class of the way out, as the dialog writes it. The mark beside it is read by the tests, and
// a dialog looking its own button up by that mark would take the keyboard by their leave.
const CLOSE_BUTTON_CLASS = 'disk-restrictions-settings-quota-removal-dialog__close';

// What the attempt did, told the one way while asking again is worth something and the other once
// it is not.
const SUMMARY_PHRASE = 'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_SUMMARY';
const FINAL_SUMMARY_PHRASE = 'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_SUMMARY_FINAL';

/**
 * What a removal that left somebody out did, and the way to ask about them again.
 *
 * The dialog is drawn from the outcome it is given and holds nothing of it: a second attempt is
 * another outcome, with employees and reasons of its own, and it is handed to whoever opened the
 * dialog rather than kept here. What that one does about it - reading the list anew, taking the
 * dialog down once nobody is left - belongs to the section and not to a window over it.
 *
 * The frame is the dialog of the design system and what stands inside it is Vue, joined by the node
 * the markup is teleported into. The buttons at the bottom belong to the markup and not to the
 * footer of the frame: the one that asks again waits while the request travels.
 */
export const QuotaRemovalDialog = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaRemovalDialog',
	components: {
		Avatar,
		Text2Xs,
		TextSm,
		UiButton,
	},
	props: {
		/**
		 * What the last attempt did: the limits it took off and the employees it left them with.
		 * The dialog stands as long as somebody is among the second.
		 */
		outcome: {
			type: Object as PropType<QuotaRemovalOutcome>,
			required: true,
		},
		/**
		 * Whether asking again is still worth anything. A second attempt that took nothing off and
		 * named the same employees for the same reasons is a refusal that does not change: the way
		 * to ask again goes, and the summary stops telling to try one.
		 */
		canRetry: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['update:outcome', 'close'],
	/**
	 * The frame is a window of its own and is kept out of the reactive state: it reads through
	 * private fields of its own, and a proxy over it would break that. The node the markup is
	 * teleported into is here for another reason - it has to exist before the first render, and the
	 * render is what fills it.
	 */
	setup(): {
		AirButtonStyle: typeof AirButtonStyle,
		ButtonSize: typeof ButtonSize,
		closeButtonClass: string,
		content: HTMLElement,
		shell: DialogShell | null,
	}
	{
		return {
			AirButtonStyle,
			ButtonSize,
			closeButtonClass: CLOSE_BUTTON_CLASS,
			content: Dom.create('div', {
				props: { className: 'disk-restrictions-settings-quota-removal-dialog' },
				attrs: { 'data-testid': 'disk-restrictions-quota-removal-dialog' },
			}),
			shell: null,
		};
	},
	data(): { isRetrying: boolean }
	{
		return { isRetrying: false };
	},
	computed: {
		failures(): QuotaRemovalFailure[]
		{
			return this.outcome.failed;
		},
		// Everybody the attempt this dialog is about was asked about: those it worked for and those
		// it did not.
		askedCount(): number
		{
			return this.outcome.removed.length + this.failures.length;
		},
		/**
		 * What the attempt did, in words and in three numbers: the limits that came off, everybody
		 * it was asked about, and the ones it stayed with. An attempt that worked for nobody is the
		 * same sentence with a zero in it - there is nothing else to say about it.
		 */
		summaryText(): string
		{
			const removedCount = this.outcome.removed.length;
			// Words telling to try again over a dialog that has nothing left to try with would send
			// the administrator looking for a button that is not there.
			const phraseCode = this.canRetry ? SUMMARY_PHRASE : FINAL_SUMMARY_PHRASE;

			return Loc.getMessagePlural(
				phraseCode,
				removedCount,
				{
					'#REMOVED#': formatInteger(removedCount),
					'#TOTAL#': formatInteger(this.askedCount),
					'#FAILED#': formatInteger(this.failures.length),
				},
			) ?? '';
		},
	},
	mounted(): void
	{
		const shell = new DialogShell({
			title: phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_TITLE'),
			content: this.content,
			hasOverlay: true,
			closeByClickOutside: false,
		});

		// The cross and Esc take the frame down on their own, and the dialog is a thing of the
		// markup: whoever put it on the screen is the one to learn that it is no longer there.
		shell.subscribe('onHide', (): void => {
			this.$emit('close');
		});

		this.shell = shell;
		shell.show();

		/**
		 * The focus is taken into the dialog by hand. The window of the layout holds it inside only
		 * where the portal has that turned on, and a dialog opened with the focus left on the
		 * button behind the overlay is a dialog the keyboard never reaches.
		 *
		 * It is the way out that gets it: what the dialog is about has already happened, and a
		 * press landing before it was read should ask the server for nothing.
		 */
		this.closeButton()?.focus();
	},
	/**
	 * The frame is taken down with the markup that asked for it, and it is taken down in silence:
	 * being hidden is news only while somebody else does the hiding.
	 */
	beforeUnmount(): void
	{
		this.shell?.unsubscribeAll('onHide');
		this.shell?.hide();
		this.shell = null;
	},
	methods: {
		/**
		 * Asks about the employees the limit stayed with, and hands over what came of it.
		 *
		 * A press landing while the attempt is on its way waits for that one: sent twice, the
		 * second batch would ask about employees the first is taking the limit off right now.
		 */
		async handleRetry(): Promise<void>
		{
			if (this.isRetrying)
			{
				return;
			}

			this.isRetrying = true;
			// The button goes disabled while the batch travels and the browser takes the focus off
			// it. Where the dialog is left standing, the keyboard is put back where it was.
			const pressed = document.activeElement;

			const [message, outcome] = await removeQuotaBatch(this.failures);
			this.isRetrying = false;

			this.$emit('update:outcome', outcome ?? this.refusedOutcome(message ?? ''));

			void this.$nextTick((): void => {
				returnFocusIfLost(pressed);
			});
		},
		/**
		 * A call that did not go through as the outcome it is: nothing came off, and what stood in
		 * the way stood in the way of everybody it was asked about. Told apart from an outcome, it
		 * would need a second place on the screen to be told in - and it says the same thing.
		 */
		refusedOutcome(message: string): QuotaRemovalOutcome
		{
			return {
				removed: [],
				failed: this.failures.map((failure: QuotaRemovalFailure): QuotaRemovalFailure => ({
					...failure,
					message,
				})),
			};
		},
		// The face is a picture of the name beside it and is hidden from the reading: read out it
		// would be the same name said twice.
		avatarOptions(failure: QuotaRemovalFailure): { size: number, userName: string, userpicPath: string }
		{
			return {
				size: AVATAR_SIZE,
				userName: this.nameOf(failure),
				userpicPath: failure.userAvatar ?? '',
			};
		},
		/**
		 * The employee is named the way the server named them (AC-029). An employee the portal no
		 * longer has comes back without a name and is named by the number the row was marked with.
		 */
		nameOf(failure: QuotaRemovalFailure): string
		{
			if (failure.userName !== '')
			{
				return failure.userName;
			}

			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RESULT_UNNAMED', {
				'#ID#': String(failure.userId),
			}) ?? '';
		},
		/**
		 * The way out, as the design system rendered it. A ref on the button would give the wrong
		 * node - the design system renders its own button beside the one the template holds and
		 * takes that one away - so it is looked up by the class the dialog writes on it.
		 */
		closeButton(): HTMLElement | null
		{
			const button = this.content.querySelector(`.${CLOSE_BUTTON_CLASS}`);

			return Type.isElementNode(button) ? button : null;
		},
	},
	template: `
		<Teleport :to="content">
			<TextSm
				tag="div"
				class="disk-restrictions-settings-quota-removal-dialog__summary"
				data-testid="disk-restrictions-quota-removal-dialog-summary"
			>
				{{ summaryText }}
			</TextSm>
			<div
				class="disk-restrictions-settings-quota-removal-dialog__list"
				data-testid="disk-restrictions-quota-removal-dialog-failed-list"
			>
				<div class="disk-restrictions-settings-quota-removal-dialog__scroll">
					<div
						v-for="failure in failures"
						:key="failure.userId"
						class="disk-restrictions-settings-quota-removal-dialog__employee"
						:data-testid="'disk-restrictions-quota-removal-dialog-failed-' + failure.userId"
					>
						<Avatar :options="avatarOptions(failure)" aria-hidden="true"/>
						<div class="disk-restrictions-settings-quota-removal-dialog__identity">
							<TextSm
								wrap="truncate"
								:data-testid="'disk-restrictions-quota-removal-dialog-failed-name-' + failure.userId"
							>
								{{ nameOf(failure) }}
							</TextSm>
							<Text2Xs
								v-if="failure.userPosition !== null"
								class="disk-restrictions-settings-quota-removal-dialog__position"
								wrap="truncate"
							>
								{{ failure.userPosition }}
							</Text2Xs>
							<Text2Xs class="disk-restrictions-settings-quota-removal-dialog__reason">
								{{ failure.message }}
							</Text2Xs>
						</div>
					</div>
				</div>
			</div>
			<div
				class="disk-restrictions-settings-quota-removal-dialog__actions"
				data-testid="disk-restrictions-quota-removal-dialog-actions-box"
			>
				<UiButton
					:class="closeButtonClass"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_CLOSE')"
					:style="AirButtonStyle.OUTLINE_NO_ACCENT"
					:size="ButtonSize.LARGE"
					:dataset="{ testid: 'disk-restrictions-quota-removal-dialog-close-btn' }"
					@click="$emit('close')"
				/>
				<UiButton
					v-if="canRetry"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_RETRY')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.LARGE"
					:loading="isRetrying"
					:dataset="{ testid: 'disk-restrictions-quota-removal-dialog-retry-btn' }"
					@click="handleRetry"
				/>
			</div>
		</Teleport>
	`,
});

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}
