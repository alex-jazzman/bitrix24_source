import { Event, Loc, Type } from 'main.core';
import { ComboVerdict, formatComboCaption, isModifierToken, normalizeCombo } from 'bizprocdesigner.block-diagram';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { mapActions, mapState } from 'ui.vue3.pinia';

import {
	CANVAS_NAVIGATION_COMBOS,
	getEditorActionCatalog,
	RESERVED_CONFIRM_COMBO,
	useHotkeysStore,
} from '../../../../entities/hotkeys';
import { isBrowserReservedCombo } from '../../../../entities/hotkeys/model/combo-policy';

import './style.css';

// The press belongs to the recording and to nothing else: the canvas, the panel and the browser all
// listen to the same keys, and the capture phase is the only place before all of them.
const CAPTURE_LISTENER_OPTIONS = Object.freeze({ capture: true });

const ESCAPE_TOKEN = 'escape';
const TAB_TOKEN = 'tab';

const MODIFIER_EVENT_FLAGS = Object.freeze({
	ctrl: 'ctrlKey',
	alt: 'altKey',
	shift: 'shiftKey',
	meta: 'metaKey',
});

const COMBO_SEPARATOR = '+';

// Keys that type nothing, so a combination of one of them alone takes no character away from the
// person editing a name on the canvas or a query in the search field. Every other key - a letter, a
// digit, a punctuation mark - is one that types, and needs a modifier to stop being plain input.
const TYPELESS_TOKENS = Object.freeze([
	'escape',
	'tab',
	'enter',
	'backspace',
	'delete',
	'insert',
	'space',
	'arrowleft',
	'arrowright',
	'arrowup',
	'arrowdown',
]);

const FUNCTION_KEY_PATTERN = /^f([1-9]|1[0-2])$/;

// Shift is not one of them: it types a character of its own - an uppercase letter, the symbol above
// the digit - so it takes a key out of plain input no more than the bare key does. The field of the
// search panel draws the same bound (`isCombinationPress`, search-input.js), so what may be assigned
// here is what works there.
const TYPING_STOPPING_MODIFIERS = Object.freeze(['ctrl', 'alt', 'meta']);

/**
 * Whether a combination may be recorded as it is. A key that types a character stays plain input
 * until a modifier that stops the typing is held with it.
 *
 * @param {string} combo canonical combo
 * @returns {boolean}
 */
function isTypeableBareKey(combo)
{
	const tokens = combo.split(COMBO_SEPARATOR);

	if (tokens.some((token) => TYPING_STOPPING_MODIFIERS.includes(token)))
	{
		return false;
	}

	const mainKey = tokens[tokens.length - 1];

	return !TYPELESS_TOKENS.includes(mainKey) && !FUNCTION_KEY_PATTERN.test(mainKey);
}

/**
 * Records one combination for one action.
 *
 * Two lines of defence stand behind the recording, and neither replaces the other: the press is
 * taken away from the page in the capture phase, so no layer under the panel sees it, and the
 * registry is suspended, so a press that leaks all the same resolves to no action. The suspension
 * belongs to the panel, which holds it while any recording is open: moving the recording to another
 * row mounts the new component before the old one is unmounted.
 *
 * A conflict is answered here rather than by the row: the answer is one operation over the draft -
 * the combo is taken from its previous owner and given to the new one - and a row that owns half of
 * it would leave the other half to chance.
 */
// @vue/component
export const HotkeysComboCapture = {
	name: 'HotkeysComboCapture',
	components: {
		Alert,
		TextSm,
		UiButton,
	},
	props: {
		actionId: {
			type: String,
			required: true,
		},
	},
	emits: ['close', 'selected', 'preview'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
		};
	},
	data(): Object
	{
		return {
			conflictCombo: null,
			conflictOccupantId: null,
			noticeText: '',
		};
	},
	computed: {
		...mapState(useHotkeysStore, ['isMac', 'defaultCombos', 'effectiveBindings', 'hasUnsavedChanges']),
		// Only a row a user has changed has something to go back to.
		hasReset(): boolean
		{
			const combo = this.effectiveBindings.get(this.actionId) ?? '';

			return combo !== (this.defaultCombos.get(this.actionId) ?? '');
		},
		conflictOccupant(): ?Object
		{
			if (this.conflictOccupantId === null)
			{
				return null;
			}

			return getEditorActionCatalog(this.isMac)
				.find((editorAction) => editorAction.id === this.conflictOccupantId) ?? null
			;
		},
		conflictText(): string
		{
			if (this.conflictOccupant === null)
			{
				return '';
			}

			return this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_CONFLICT', {
				'#COMBO#': formatComboCaption(this.conflictCombo),
				'#ACTION#': this.loc(this.conflictOccupant.labelKey),
			});
		},
	},
	mounted(): void
	{
		Event.bind(document, 'keydown', this.handleKeyDown, CAPTURE_LISTENER_OPTIONS);
		Event.bind(window, 'beforeunload', this.handleBeforeUnload);
		// Releasing a modifier changes the combination being held as much as pressing one does, and
		// the field of the row shows what is held right now.
		Event.bind(document, 'keyup', this.handleKeyUp, CAPTURE_LISTENER_OPTIONS);
	},
	unmounted(): void
	{
		Event.unbind(document, 'keydown', this.handleKeyDown, CAPTURE_LISTENER_OPTIONS);
		Event.unbind(document, 'keyup', this.handleKeyUp, CAPTURE_LISTENER_OPTIONS);
		Event.unbind(window, 'beforeunload', this.handleBeforeUnload);
	},
	methods: {
		...mapActions(useHotkeysStore, ['resetDraftCombo', 'setDraftCombo', 'validateCombo']),
		handleBeforeUnload(event: BeforeUnloadEvent): void
		{
			if (!this.hasUnsavedChanges)
			{
				return;
			}

			this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_BROWSER_WARNING_ARIA');
			event.preventDefault();
			Object.assign(event, { returnValue: '' });
		},
		loc(phraseCode: string, replacements: ?Object = null): string
		{
			return Loc.getMessage(phraseCode, replacements) ?? '';
		},
		handleKeyDown(event: KeyboardEvent): void
		{
			const token = this.tokenOf(event);
			const target = event.target;
			const button = target instanceof Element ? target.closest('button') : null;
			if (
				(token === 'enter' || token === 'space')
				&& !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey
				&& button !== null && this.$el.contains(button)
			)
			{
				return;
			}

			// Plain Tab and Shift+Tab move focus between the dialog controls.
			if (token === TAB_TOKEN && !event.ctrlKey && !event.altKey && !event.metaKey)
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();

			// Bare Escape cancels recording or the pending conflict.
			if (token === ESCAPE_TOKEN && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey)
			{
				if (this.conflictCombo === null)
				{
					this.$emit('close');
				}
				else
				{
					this.cancelReassign();
				}

				return;
			}

			// The question about the previous owner of the combo is still open: until it is answered,
			// a press would record over the very combination it is about.
			if (this.conflictCombo !== null)
			{
				return;
			}

			// A modifier alone is half a combination: the recording waits for the key it modifies, and
			// the field of the row meanwhile shows what is already held. A new press is also the way
			// out of a refusal - the message about the previous one goes with it.
			if (token === '' || isModifierToken(token))
			{
				this.noticeText = '';
				this.$emit('preview', this.captionOf(this.modifiersOf(event)));

				return;
			}

			const combo = this.comboOf(event, token);

			// The field holds the combination that was judged, not the keys that happen to be down
			// afterwards: a message names a combination, and it has to be the one shown beside it.
			this.$emit('preview', formatComboCaption(combo));

			this.applyCombo(combo);
		},
		/**
		 * What the field of the row shows while a person is choosing: the combination as it stands at
		 * this very moment. A bare modifier is half a combination and is shown as such.
		 */
		handleKeyUp(event: KeyboardEvent): void
		{
			// A press already judged stays in the field: releasing the keys is not an answer to the
			// question the conflict asks, nor does it make a refused combination any less named.
			if (this.conflictCombo !== null || this.noticeText !== '')
			{
				return;
			}

			this.$emit('preview', this.captionOf(this.modifiersOf(event)));
		},
		captionOf(tokens: Array<string>): string
		{
			return tokens.length === 0 ? '' : formatComboCaption(normalizeCombo(tokens, this.isMac));
		},
		modifiersOf(event: KeyboardEvent): Array<string>
		{
			return Object.entries(MODIFIER_EVENT_FLAGS)
				.filter(([, flag]) => event[flag] === true)
				.map(([modifier]) => modifier)
			;
		},
		// The physical code, as the input layer of the canvas reads it: a recorded combination has to
		// answer the same press that will later run the action.
		tokenOf(event: KeyboardEvent): string
		{
			return normalizeCombo([Type.isStringFilled(event.code) ? event.code : event.key], this.isMac);
		},
		comboOf(event: KeyboardEvent, token: string): string
		{
			return normalizeCombo([...this.modifiersOf(event), token], this.isMac);
		},
		applyCombo(combo: string): void
		{
			this.noticeText = '';

			if (isTypeableBareKey(combo))
			{
				this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_NEEDS_MODIFIER', {
					'#COMBO#': formatComboCaption(combo),
				});

				return;
			}

			if (combo === RESERVED_CONFIRM_COMBO)
			{
				this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_SYSTEM_OCCUPIED', {
					'#COMBO#': formatComboCaption(combo),
					'#ACTION#': this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_ACTION_CONFIRM_INPUT'),
				});

				return;
			}

			// Ahead of the browser checks: on Windows Alt+Left/Right would pass them as interceptable and be
			// accepted with a warning about the browser, while what holds them is the navigation of the canvas.
			if (CANVAS_NAVIGATION_COMBOS.includes(combo))
			{
				this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_SYSTEM_OCCUPIED', {
					'#COMBO#': formatComboCaption(combo),
					'#ACTION#': this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_ACTION_NAVIGATE_CANVAS'),
				});

				return;
			}

			const verdict = this.validateCombo(combo, this.actionId);
			if (isBrowserReservedCombo(combo, this.isMac))
			{
				this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_BROWSER_RESERVED', {
					'#COMBO#': formatComboCaption(combo),
				});

				return;
			}

			if (verdict === ComboVerdict.FREE)
			{
				this.setDraftCombo(this.actionId, combo);
				this.$emit('selected', { actionId: this.actionId, combo });
				this.$emit('close');

				return;
			}

			if (verdict === ComboVerdict.RESERVED)
			{
				this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_RESERVED', {
					'#COMBO#': formatComboCaption(combo),
				});

				return;
			}

			this.reportOccupied(combo, this.occupantOf(combo));
		},
		/**
		 * A combination held by an action nobody may rebind is a dead end: the panel says so and keeps
		 * recording, instead of offering a reassignment it would have to refuse.
		 */
		reportOccupied(combo: string, occupant: ?Object): void
		{
			if (occupant?.isReassignable !== true)
			{
				this.noticeText = this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_SYSTEM_OCCUPIED', {
					'#COMBO#': formatComboCaption(combo),
					'#ACTION#': occupant === null ? '' : this.loc(occupant.labelKey),
				});

				return;
			}

			this.conflictCombo = combo;
			this.conflictOccupantId = occupant.id;
		},
		/**
		 * Which action holds a combo is read from the bindings of the store and not from the registry:
		 * a suspended registry answers no press, and the recording runs it suspended on purpose.
		 */
		occupantOf(combo: string): ?Object
		{
			const catalog = getEditorActionCatalog(this.isMac);

			for (const [actionId, boundCombo] of this.effectiveBindings)
			{
				if (boundCombo === combo)
				{
					return catalog.find((editorAction) => editorAction.id === actionId) ?? null;
				}
			}

			return null;
		},
		confirmReassign(): void
		{
			this.setDraftCombo(this.conflictOccupantId, null);
			this.setDraftCombo(this.actionId, this.conflictCombo);
			this.$emit('selected', { actionId: this.actionId, combo: this.conflictCombo });
			this.$emit('close');
		},
		// Keeping the combination where it is returns to the recording: the answer is about one
		// combination, not about the intention to give the action a combination at all. The button
		// is named after that rather than called a cancel - the one above cancels, and it ends the
		// recording instead.
		cancelReassign(): void
		{
			this.conflictCombo = null;
			this.conflictOccupantId = null;
		},
		cancel(): void
		{
			this.$emit('close');
		},
		// Giving the default back is an answer about this combination, like recording a new one, so
		// it ends the recording the same way.
		resetCombo(): void
		{
			this.resetDraftCombo(this.actionId);
			this.$emit('close');
		},
	},
	template: `
		<div class="bizprocdesigner-hotkeys-capture" data-testid="bizprocdesigner-editor-hotkeys-capture">
			<div class="bizprocdesigner-hotkeys-capture__head">
				<TextSm class="bizprocdesigner-hotkeys-capture__hint">
					{{ loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_HINT') }}
				</TextSm>
				<div class="bizprocdesigner-hotkeys-capture__actions">
					<UiButton
						v-if="hasReset"
						:text="loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_ROW_RESET')"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:size="ButtonSize.EXTRA_SMALL"
						:dataset="{ testid: 'bizprocdesigner-editor-hotkeys-row-reset' }"
						@click="resetCombo"
					/>
					<UiButton
						:text="loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_CANCEL')"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:size="ButtonSize.EXTRA_SMALL"
						:dataset="{ testid: 'bizprocdesigner-editor-hotkeys-capture-cancel' }"
						@click="cancel"
					/>
				</div>
			</div>
			<Alert
				v-if="conflictCombo !== null"
				class="bizprocdesigner-hotkeys-capture__message"
				:design="AlertDesign.tintedWarning"
				data-testid="bizprocdesigner-editor-hotkeys-capture-conflict"
			>
				<div class="bizprocdesigner-hotkeys-capture__conflict">
					<span class="bizprocdesigner-hotkeys-capture__conflict-text">{{ conflictText }}</span>
					<UiButton
						:text="loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_REASSIGN')"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:size="ButtonSize.EXTRA_SMALL"
						:dataset="{ testid: 'bizprocdesigner-editor-hotkeys-capture-reassign' }"
						@click="confirmReassign"
					/>
					<UiButton
						:text="loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_CAPTURE_KEEP')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.EXTRA_SMALL"
						:dataset="{ testid: 'bizprocdesigner-editor-hotkeys-capture-conflict-cancel' }"
						@click="cancelReassign"
					/>
				</div>
			</Alert>
			<Alert
				v-else-if="noticeText !== ''"
				class="bizprocdesigner-hotkeys-capture__message"
				:design="AlertDesign.tintedWarning"
				data-testid="bizprocdesigner-editor-hotkeys-capture-notice"
				role="status"
				aria-live="polite"
			>{{ noticeText }}</Alert>
		</div>
	`,
};
