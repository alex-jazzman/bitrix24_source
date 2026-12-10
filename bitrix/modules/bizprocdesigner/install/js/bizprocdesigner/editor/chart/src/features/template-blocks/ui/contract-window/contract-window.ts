/**
 * The window «Inputs and outputs of the block»: the shell around the draft of the contract of a block.
 *
 * The window is modal and takes the editor while it is open. It is left only through its own ways out -
 * Escape, the cross and «Cancel» - and all three ask before they drop edits of the draft. The columns
 * are slots, filled by default with the navigation, the pane of the direction and the issues of the
 * footer; the shell owns the draft, the states and the closing. A save that did not go through is told
 * at once, since the person pressed «Save» and the window stays.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Dom, Event, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Dialog } from 'ui.system.dialog';
import { HeadlineMd, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, nextTick, reactive } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { diagramStore } from '../../../../entities/blocks';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { announce, announceError } from '../../../../shared/a11y';
import { captureDialogOpener, findDialogPopup, holdDialogFocus } from '../../../../shared/utils';
import { useContractSession } from '../../composables/use-contract-session.ts';
import { askToDiscardContractDraft } from '../../lib/ask-to-discard-contract.ts';
import { ContractDirectionPane } from './contract-direction-pane.ts';
import { ContractIssuesFooter } from './contract-issues-footer.ts';
import { ContractNav, contractNavKey } from './contract-nav.ts';

import './contract-window.css';

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';

// ui.system.dialog passes the width as both bounds of its popup, so the cap by the viewport is applied
// here: never wider than the viewport less a margin on each side.
const MAX_WIDTH = 1160;
const VIEWPORT_GAP = 32;
const VIEWPORT_MARGIN = VIEWPORT_GAP / 2;
// A resize comes in a burst of events, and the width follows it once it settles.
const RESIZE_SETTLE_DELAY = 150;

const POPUP_SELECTOR = '.popup-window';
const WINDOW_CLASS = 'bizprocdesigner-template-block-contract-window-popup';
const TITLE_ID = 'bizprocdesigner-template-block-contract-window-title';
const OPENER_FALLBACK_SELECTOR = '[data-testid="bizprocdesigner-template-block-contract-tab"]';
const SELECTED_NAV_SELECTOR = '.bizprocdesigner-template-block-contract-nav__item[aria-current="true"]';
const ESCAPE_KEY = 'Escape';
const CLOSE_ICON_SIZE = 24;

/**
 * @param {string} code
 * @param {?Object} replacements
 * @returns {string}
 */
function loc(code, replacements = null)
{
	return Loc.getMessage(`${MESSAGE_PREFIX}${code}`, replacements) ?? '';
}

// @vue/component
export const ContractWindow = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractWindow',
	components: {
		Alert,
		BIcon,
		ContractDirectionPane,
		ContractIssuesFooter,
		ContractNav,
		HeadlineMd,
		TextSm,
		UiButton,
	},
	props: {
		definitionId: {
			type: String,
			required: true,
		},
		selection: {
			type: Object,
			default: () => ({ direction: 'input', portId: null }),
		},
	},
	emits: ['close', 'select'],
	setup(props)
	{
		return {
			session: reactive(useContractSession(() => props.definitionId)),
			diagram: diagramStore(),
			definitions: useTemplateBlocksStore(),
			loc,
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			Outline,
			CLOSE_ICON_SIZE,
			TITLE_ID,
		};
	},
	data: () => ({
		isAsking: false,
		hasSaveError: false,
	}),
	computed: {
		definition()
		{
			return this.definitions.getDefinition(this.definitionId);
		},
		usageCount()
		{
			return this.diagram.blocks.filter((block) => block.activity?.Type === 'NodeSubWorkflowActivity'
				&& block.activity.Properties?.DefinitionId === this.definitionId).length;
		},
		subtitle()
		{
			return Loc.getMessagePlural(`${MESSAGE_PREFIX}SUBTITLE`, this.usageCount, {
				'#COUNT#': this.usageCount,
			}) ?? '';
		},
		canSave()
		{
			return !this.session.isReadonly && !this.session.isStale;
		},
		/** The number of issues of every point of the navigation. */
		issueCounts()
		{
			const counts = new Map();
			for (const { target } of this.session.issues)
			{
				const key = contractNavKey({ direction: target.direction, portId: target.portId ?? null });
				counts.set(key, (counts.get(key) ?? 0) + 1);
				if (target.portId)
				{
					const aggregate = contractNavKey({ direction: target.direction, portId: null });
					counts.set(aggregate, (counts.get(aggregate) ?? 0) + 1);
				}
			}

			return counts;
		},
		slotProps()
		{
			return {
				session: this.session,
				selection: this.selection,
				isReadonly: this.session.isReadonly,
				select: this.select,
			};
		},
	},
	watch: {
		// Undo or a move to a version may take the definition away: the draft has nowhere to go, so the
		// window leaves without a question and says why.
		definition(definition)
		{
			if (!definition && !this.isClosed)
			{
				announce(loc('ARIA_GONE'));
				this.close();
			}
		},
		// The banners come up without a move of the focus: a person who does not see them hears them.
		'session.isStale': function(isStale)
		{
			if (isStale && this.definition)
			{
				announce(loc('STALE'));
			}
		},
		'diagram.isWriteLocked': {
			handler(isWriteLocked)
			{
				if (isWriteLocked)
				{
					announce(loc('READONLY'));
				}
			},
			immediate: true,
		},
	},
	created()
	{
		this.isClosed = false;
		this.dialog = null;
		this.focusHold = null;
		this.keyboardBarrier = null;
		this.resizeTimer = null;
		// Taken before the window is shown: from then on the focus belongs to the window.
		this.returnFocusTo = captureDialogOpener(OPENER_FALLBACK_SELECTOR);
	},
	mounted()
	{
		this.dialog = markRaw(this.createDialog());
		this.dialog.setContent(this.$refs.content);
		this.dialog.show();
		this.dressPopup();
		this.bindKeyboardBarrier();
		this.centerDialog(this.getDialogPopup());
		this.focusHold = holdDialogFocus(this.$refs.content, this.returnFocusTo);
		Event.bind(window, 'resize', this.followViewportWidth);
	},
	unmounted()
	{
		Event.unbind(window, 'resize', this.followViewportWidth);
		clearTimeout(this.resizeTimer);
		this.unbindKeyboardBarrier();
		if (!this.isClosed)
		{
			this.isClosed = true;
			this.dialog?.hide();
		}
		this.focusHold?.release();
	},
	methods: {
		createDialog()
		{
			return new Dialog({
				// The title, the subtitle and the cross are drawn by the window: the header of
				// ui.system.dialog takes a title and nothing beside it.
				hasCloseButton: false,
				hasOverlay: true,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				width: this.getDialogWidth(),
				// A press on the dimmed editor and Escape would drop the draft without a question: the
				// window is left only through requestClose().
				closeByClickOutside: false,
				closeByEsc: false,
				events: {
					onHide: this.handleHide,
				},
			});
		},
		getDialogPopup()
		{
			return findDialogPopup(this.$refs.content ?? null);
		},
		getDialogWidth()
		{
			return Math.min(MAX_WIDTH, window.innerWidth - VIEWPORT_GAP);
		},
		// The popup of ui.system.dialog is a dialog without a name; the title of the window names it.
		dressPopup()
		{
			const container = this.getDialogPopup()?.getPopupContainer();
			if (container)
			{
				Dom.addClass(container, WINDOW_CLASS);
				Dom.attr(container, 'aria-labelledby', TITLE_ID);
			}
		},
		followViewportWidth()
		{
			clearTimeout(this.resizeTimer);
			this.resizeTimer = setTimeout(this.applyDialogWidth, RESIZE_SETTLE_DELAY);
		},
		applyDialogWidth()
		{
			const popup = this.getDialogPopup();
			if (!popup)
			{
				return;
			}

			const width = this.getDialogWidth();
			popup.setMinWidth(width);
			popup.setMaxWidth(width);
			this.centerDialog(popup);
		},
		// The popup centers a window only while it fits, and pins it to the left edge otherwise.
		centerDialog(popup)
		{
			if (!popup)
			{
				return;
			}

			const container = popup.getPopupContainer();
			const left = Math.max(VIEWPORT_MARGIN, (window.innerWidth - container.offsetWidth) / 2);
			const top = Math.max(VIEWPORT_MARGIN, (window.innerHeight - container.offsetHeight) / 2);
			Dom.style(container, {
				left: `${Math.round(left + window.scrollX)}px`,
				top: `${Math.round(top + window.scrollY)}px`,
			});

			// The overlay keeps the width of the former viewport and would scroll the page sideways.
			const overlay = document.getElementById(`popup-window-overlay-${popup.getId()}`);
			if (overlay)
			{
				Dom.style(overlay, { width: '0px', height: '0px' });
				popup.resizeOverlay();
			}
		},
		/**
		 * The canvas listens to the keyboard on the window in the bubbling phase: Delete on a control of
		 * the window would delete the block selected under the overlay. The press is stopped at the
		 * window and at the document, where a press lands when the focus has fallen on the body. Escape
		 * is read here as well, since the dialog itself does not close by it.
		 */
		bindKeyboardBarrier()
		{
			const container = this.$refs.content?.closest(POPUP_SELECTOR);
			if (!container)
			{
				return;
			}

			this.keyboardBarrier = container;
			Event.bind(container, 'keydown', this.handleKeydown);
			Event.bind(document, 'keydown', this.handleKeydown);
		},
		unbindKeyboardBarrier()
		{
			if (!this.keyboardBarrier)
			{
				return;
			}

			Event.unbind(this.keyboardBarrier, 'keydown', this.handleKeydown);
			Event.unbind(document, 'keydown', this.handleKeydown);
			this.keyboardBarrier = null;
		},
		/**
		 * @param {KeyboardEvent} event
		 */
		handleKeydown(event)
		{
			event.stopPropagation();
			if (event.key !== ESCAPE_KEY || event.repeat || event.isComposing || event.defaultPrevented)
			{
				return;
			}

			// Escape inside another window on top - a menu, a picker - belongs to that window.
			const target = event.target;
			const isOwn = this.keyboardBarrier?.contains(target)
				|| target === document.body || target === document.documentElement;
			if (isOwn)
			{
				event.preventDefault();
				void this.requestClose();
			}
		},
		/**
		 * The one way out of the window for Escape, the cross and «Cancel».
		 *
		 * @returns {Promise<void>}
		 */
		async requestClose()
		{
			if (this.isClosed || this.isAsking)
			{
				return;
			}

			const hasEdits = this.session.isDirty || this.session.hasPendingInput();
			if (hasEdits && !await this.askToDiscard())
			{
				return;
			}

			this.close();
		},
		/**
		 * @returns {Promise<boolean>}
		 */
		async askToDiscard()
		{
			this.isAsking = true;
			try
			{
				return await askToDiscardContractDraft();
			}
			finally
			{
				this.isAsking = false;
			}
		},
		async save()
		{
			if (!this.canSave)
			{
				return;
			}

			// What is typed in the declaration of an input is not in the draft yet, and the draft taken anew
			// after the save would close the declaration with it: the save takes it in first or does not go.
			if (!await this.session.completePendingInputs() || !this.canSave)
			{
				return;
			}

			this.hasSaveError = false;
			const result = await this.session.save();
			switch (result)
			{
				case 'saved':
					this.close();
					break;
				case 'server-error':
					this.hasSaveError = true;
					announceError(loc('SAVE_ERROR'));
					break;
				case 'refused':
					announceError(loc('ARIA_SAVE_REFUSED'));
					break;
				default:
					break;
			}
		},
		async reloadStale()
		{
			if (this.isAsking || (this.session.isDirty && !await this.askToDiscard()))
			{
				return;
			}

			this.hasSaveError = false;
			this.session.reload();
			// The button pressed leaves with its banner: the focus goes to the point of the navigation in hand.
			await nextTick();
			if (!this.$refs.content?.contains(document.activeElement))
			{
				this.$refs.content?.querySelector(SELECTED_NAV_SELECTOR)?.focus();
			}
		},
		/**
		 * @param {{direction: 'input'|'output', portId: ?string}} selection
		 * @returns {Promise<boolean>}
		 */
		async select(selection)
		{
			if (this.isAsking)
			{
				return false;
			}

			// Another direction remounts the data section, and with it a declaration of an input being typed.
			const dropsDeclaration = selection.direction !== this.selection.direction && this.session.hasPendingInput();
			if (dropsDeclaration && !await this.askToDiscard())
			{
				return false;
			}

			this.$emit('select', selection);

			return true;
		},
		/**
		 * An issue takes the person to what it is about: its point of the navigation, and the field or the
		 * port in the pane.
		 *
		 * @param {{direction: 'input'|'output', portId: ?string, fieldId: ?string}} target
		 * @returns {Promise<void>}
		 */
		async navigate(target)
		{
			if (!await this.select({ direction: target.direction, portId: target.portId ?? null }))
			{
				return;
			}

			await nextTick();
			await this.$refs.pane?.reveal(target);
		},
		close()
		{
			if (this.isClosed)
			{
				return;
			}

			this.isClosed = true;
			this.unbindKeyboardBarrier();
			this.dialog?.hide();
			this.focusHold?.release();
			this.$emit('close');
		},
		// The popup may be closed past the window, by the manager of the popups: it is a closing all the same.
		handleHide()
		{
			if (!this.isClosed)
			{
				this.close();
			}
		},
	},
	template: `
		<div
			ref="content"
			class="bizprocdesigner-template-block-contract-window"
			data-testid="bizprocdesigner-template-block-contract-window"
		>
			<div class="bizprocdesigner-template-block-contract-window__head">
				<div class="bizprocdesigner-template-block-contract-window__heading">
					<HeadlineMd
						tag="h2"
						:id="TITLE_ID"
						class="bizprocdesigner-template-block-contract-window__title"
					>{{ loc('TITLE') }}</HeadlineMd>
					<TextSm
						class="bizprocdesigner-template-block-contract-window__subtitle"
						data-testid="bizprocdesigner-template-block-contract-window-subtitle"
					>{{ subtitle }}</TextSm>
				</div>
				<button
					type="button"
					class="bizprocdesigner-template-block-contract-window__close"
					:aria-label="loc('ARIA_CLOSE')"
					data-testid="bizprocdesigner-template-block-contract-close"
					@click="requestClose"
				>
					<BIcon :name="Outline.CROSS_L" :size="CLOSE_ICON_SIZE"/>
				</button>
			</div>
			<div class="bizprocdesigner-template-block-contract-window__banners">
				<Alert
					v-if="diagram.isWriteLocked"
					:design="AlertDesign.tinted"
					data-testid="bizprocdesigner-template-block-contract-readonly"
				>{{ loc('READONLY') }}</Alert>
				<Alert
					v-if="session.isSaving"
					:design="AlertDesign.tinted"
					data-testid="bizprocdesigner-template-block-contract-saving"
				>{{ loc('SAVING') }}</Alert>
				<Alert
					v-if="hasSaveError"
					:design="AlertDesign.tintedAlert"
					data-testid="bizprocdesigner-template-block-contract-save-error"
				>{{ loc('SAVE_ERROR') }}</Alert>
				<Alert
					v-if="session.isStale && definition"
					:design="AlertDesign.tintedWarning"
					data-testid="bizprocdesigner-template-block-contract-stale"
				>
					<span class="bizprocdesigner-template-block-contract-window__banner">
						<span>{{ loc('STALE') }}</span>
						<UiButton
							:text="loc('STALE_RELOAD')"
							:style="AirButtonStyle.OUTLINE"
							:size="ButtonSize.SMALL"
							:dataset="{ testid: 'bizprocdesigner-template-block-contract-stale-reload' }"
							@click="reloadStale"
						/>
					</span>
				</Alert>
			</div>
			<div class="bizprocdesigner-template-block-contract-window__body">
				<div class="bizprocdesigner-template-block-contract-window__nav">
					<slot name="nav" v-bind="slotProps">
						<ContractNav
							v-if="session.draft"
							:contract="session.draft"
							:selection="selection"
							:issueCounts="issueCounts"
							@select="select"
						/>
					</slot>
				</div>
				<div class="bizprocdesigner-template-block-contract-window__pane">
					<slot name="pane" v-bind="slotProps">
						<ContractDirectionPane
							v-if="session.draft && definition"
							ref="pane"
							:definitionId="definitionId"
							:session="session"
							:selection="selection"
							@select="select"
						/>
					</slot>
				</div>
			</div>
			<div class="bizprocdesigner-template-block-contract-window__footer">
				<div class="bizprocdesigner-template-block-contract-window__issues">
					<slot name="footer" v-bind="slotProps">
						<ContractIssuesFooter :issues="session.issues" @navigate="navigate"/>
					</slot>
				</div>
				<div class="bizprocdesigner-template-block-contract-window__actions">
					<UiButton
						:text="loc('SAVE')"
						:style="AirButtonStyle.FILLED"
						:disabled="!canSave"
						:loading="session.isSaving"
						:dataset="{ testid: 'bizprocdesigner-template-block-contract-save' }"
						@click="save"
					/>
					<UiButton
						:text="loc('CANCEL')"
						:style="AirButtonStyle.OUTLINE"
						:dataset="{ testid: 'bizprocdesigner-template-block-contract-window-cancel' }"
						@click="requestClose"
					/>
				</div>
			</div>
		</div>
	`,
});
