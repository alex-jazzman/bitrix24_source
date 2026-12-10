import { Type } from 'main.core';
import { LiveAnnouncer, type AriaLivePoliteness } from 'ui.a11y';
import { sendData } from 'ui.analytics';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Center as NotificationCenter, Position as NotificationPosition } from 'ui.notification';
import { HeadlineXs, TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { SubSection } from 'crm.ai.summary-sub-section';

import { SummaryLoader } from './summary-loader';

import {
	launch,
	SummaryApiError,
	SummaryStatus,
	UNKNOWN_ERROR,
	type ClientSummary,
	type SummaryBlock,
	type SummaryState,
	type SummaryStatusValue,
} from '../service/summary-api';

import './summary-tab.css';

/**
 * The form of the event repeats the one the button of a detail header sends, so both clicks land in
 * one funnel. Only the place of the launch is told apart, and its spelling is not written here: the
 * frozen list of `crm.ai.summary-sub-section` is the single spelling of those values.
 */
const ANALYTICS_TOOL = 'ai';
const ANALYTICS_CATEGORY = 'trigger_operations';
const ANALYTICS_EVENT = 'button_click';
const ANALYTICS_SECTION = 'crm';
const ANALYTICS_P1 = 'crm.client-summary';

/**
 * The level of the headings of the blocks. The call window carries no heading of its own, so the
 * level is read off the page the window is opened over: the title of the card is its first level,
 * the sections of the card the second, and the blocks inside the panel of the tab the third.
 */
const BLOCK_HEADING_TAG = 'h3';

/**
 * The buttons are built outside the template - the component of the design system replaces its own
 * node with one of `ui.buttons` - so an attribute written beside the tag would never reach the DOM.
 * The dataset of the button is the way in, and `testid` there is spelled out as `data-testid`.
 */
const LAUNCH_BUTTON_DATASET = { testid: 'crm-ai-call-card-summary-launch-btn' };
const RETRY_BUTTON_DATASET = { testid: 'crm-ai-call-card-summary-retry-btn' };

/**
 * What a state is told to the reader of the screen as. A refusal and a spent limit are the outcomes
 * the operator has to act upon, so they interrupt; the rest wait for a pause.
 */
const ANNOUNCEMENTS: { [status: string]: { phrase: string, politeness: AriaLivePoliteness } } = {
	[SummaryStatus.Running]: { phrase: 'CRM_AI_CALL_CARD_SUMMARY_RUNNING', politeness: 'polite' },
	[SummaryStatus.Ready]: { phrase: 'CRM_AI_CALL_CARD_SUMMARY_READY', politeness: 'polite' },
	[SummaryStatus.Failed]: { phrase: 'CRM_AI_CALL_CARD_SUMMARY_FAILED', politeness: 'assertive' },
	[SummaryStatus.LimitExceeded]: {
		phrase: 'CRM_AI_CALL_CARD_SUMMARY_LIMIT_EXCEEDED',
		politeness: 'assertive',
	},
};

type TabData = {
	status: SummaryStatusValue,
	summary: ClientSummary | null,
	clientTypeId: number,
	clientId: number,
	launching: boolean,
	announceChanges: boolean,
	stateRevision: number,
};

/**
 * The tab itself: the five states of DTO-01 and the button that launches the generation.
 *
 * A click answers with `running` and nothing else (API-02), so the tab goes into waiting as soon as the
 * job is queued and the outcome reaches it later as a signal. A refusal of the launch is told in a
 * balloon and never swallowed - unlike a refusal of the state, which means there is no tab at all.
 *
 * The panel scrolls and holds nothing to focus, so it takes the focus itself. The `tabindex` stays on
 * whether the content overflows or not: the overflow answers to the size of the window and to the zoom
 * of the browser, neither of which a state of the tab is told about, and a scrolling area without a
 * stop for the keyboard is exactly what the attribute is here to prevent.
 */
export const SummaryTab = defineComponent({
	name: 'CrmAiCallCardSummaryTab',
	components: { BIcon, HeadlineXs, SummaryLoader, TextSm, TextXs, UiButton },
	mixins: [locMixin],
	props: {
		callId: {
			type: String,
			required: true,
		},
	},

	/**
	 * Every state the tab has taken, for whoever keeps track of it outside: the integrator answers a
	 * signal by what the tab shows now, and a transition of the tab's own is one of those states too.
	 */
	emits: ['stateChange'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			BLOCK_HEADING_TAG,
			ButtonSize,
			LAUNCH_BUTTON_DATASET,
			Outline,
			RETRY_BUTTON_DATASET,
			SummaryStatus,
		};
	},
	data(): TabData
	{
		return {
			status: SummaryStatus.None,
			summary: null,
			clientTypeId: 0,
			clientId: 0,
			launching: false,
			announceChanges: false,
			stateRevision: 0,
		};
	},
	computed: {
		blocks(): SummaryBlock[]
		{
			return this.summary?.blocks ?? [];
		},
		coverageNote(): string | null
		{
			return this.summary?.coverageNote ?? null;
		},

		/**
		 * A landmark without a name is worse than no landmark: a reader lists it among the others and has
		 * nothing to tell it apart by. So the role is given only together with the name, and a phrase that
		 * did not resolve leaves the panel a plain box - the stop for the keyboard stays either way.
		 */
		regionLabel(): string | null
		{
			const title = this.loc('CRM_AI_CALL_CARD_SUMMARY_TAB_TITLE');

			return Type.isStringFilled(title) ? title : null;
		},
	},
	methods: {
		/**
		 * The one door a state comes in by: the integrator opens the tab with it, the signal of a
		 * finished generation brings the next one, and a transition the tab makes on its own -
		 * the waiting of a click and the refusal of a launch - enters here too.
		 */
		applyState(state: SummaryState): void
		{
			const changed = state.status !== this.status;

			// a signal rebuilds the panel just as a click does, and takes the focused node away with it
			if (changed)
			{
				this.keepFocusInTab();
			}

			this.status = state.status;
			this.summary = state.summary;
			this.clientTypeId = state.clientTypeId;
			this.clientId = state.clientId;

			// the state the tab opens with is shown and not announced: an announcement is about a change
			if (this.announceChanges && changed)
			{
				this.announceStatus(state.status);
			}

			this.announceChanges = true;
			this.stateRevision += 1;

			this.$emit('stateChange', state);
		},

		/**
		 * The body of an inactive tab is hidden with `display: none`, and a live region of the tab's own
		 * would announce nothing from under it. The region of `ui.a11y` lives on the body of the document
		 * instead, so the outcome reaches the operator whichever tab of the window is open.
		 */
		announceStatus(status: SummaryStatusValue): void
		{
			const announcement = ANNOUNCEMENTS[status];
			if (!announcement)
			{
				return;
			}

			const message = this.loc(announcement.phrase);

			if (Type.isStringFilled(message))
			{
				LiveAnnouncer.announce(message, announcement.politeness);
			}
		},

		/**
		 * The clicked button leaves the DOM together with the branch that holds it - or stops answering
		 * while the launch is on the wire - so the focus goes first: one left on a removed or a locked
		 * node falls back to `body` and takes the tab away from a keyboard operator. The focus of
		 * somebody who never had it in the tab is not taken.
		 */
		keepFocusInTab(): void
		{
			const root = this.$refs.root as HTMLElement | undefined;

			if (root && root.contains(document.activeElement))
			{
				root.focus();
			}
		},

		/**
		 * A state of the tab's own, about the client the server last named.
		 */
		ownState(status: SummaryStatusValue, summary: ClientSummary | null): SummaryState
		{
			return {
				status,
				clientTypeId: this.clientTypeId,
				clientId: this.clientId,
				summary,
			};
		},

		/**
		 * The button carries the wait of its own click: it takes a loader and stops answering until the
		 * launch is either queued or refused. A repeated quick click brings no second request, and the
		 * server answers a launch of a running job with the same state (AC-014).
		 *
		 * The tab itself waits for the answer before it shows the waiting: what the operator is told by
		 * the panel is the state the server knows about, and a launch that never reached the queue leaves
		 * the tab as it was - the refusal is told in a balloon over the window instead.
		 */
		async handleLaunch(): Promise<void>
		{
			if (this.launching)
			{
				return;
			}

			// the locked button drops the focus it holds, so the tab takes it before the lock
			this.keepFocusInTab();

			this.launching = true;

			// the generation may finish while the request of the launch is still on the wire, and the
			// signal then brings the outcome first; the answer of the launch says `running` whatever
			// happened, so applied after the signal it would put the tab back into a waiting nothing
			// ends - the job it would be waiting for has finished already and signals once
			const revision = this.stateRevision;

			try
			{
				const state: SummaryState = await launch(this.callId);

				// a click is a change the operator made, and it is told about even before a first state came
				this.announceChanges = true;

				this.sendClickAnalytics('success');
				this.applyOutdatable(state, revision);
			}
			catch (error)
			{
				const code = error instanceof SummaryApiError ? error.code : UNKNOWN_ERROR;

				this.sendClickAnalytics(`error_${code}`);
				this.tellOfTheRefusedLaunch();
			}
			finally
			{
				this.launching = false;
			}
		},

		/**
		 * A refusal of the launch, told over the window and not by the tab: the click changed nothing the
		 * tab shows, and the button comes back unlocked, so the next click is a retry of the same thing.
		 */
		tellOfTheRefusedLaunch(): void
		{
			const text = this.loc('CRM_AI_CALL_CARD_SUMMARY_FAILED');
			if (!Type.isStringFilled(text))
			{
				return;
			}

			NotificationCenter.notify({ content: text, position: NotificationPosition.TOP_RIGHT });

			// the balloon of the notification carries no live region, so the refusal is announced here
			LiveAnnouncer.announce(text, 'assertive');
		},

		/**
		 * A state that was true when it was asked for, applied only while nothing newer has come in.
		 */
		applyOutdatable(state: SummaryState, revision: number): void
		{
			if (this.stateRevision === revision)
			{
				this.applyState(state);
			}
		},

		sendClickAnalytics(status: string): void
		{
			try
			{
				sendData({
					tool: ANALYTICS_TOOL,
					category: ANALYTICS_CATEGORY,
					event: ANALYTICS_EVENT,
					c_section: ANALYTICS_SECTION,
					c_sub_section: SubSection.CallCard,
					p1: ANALYTICS_P1,
					status,
				} as Parameters<typeof sendData>[0]);
			}
			catch (error)
			{
				// analytics is not a part of the scenario: a failure here must not hold the summary back
				console.error('Crm: AI: CallCardSummary: analytics send error:', error);
			}
		},
	},
	template: `
		<div
			class="crm-ai-call-card-summary --ui-context-content-light"
			ref="root"
			tabindex="0"
			:role="regionLabel ? 'region' : null"
			:aria-label="regionLabel"
			data-testid="crm-ai-call-card-summary-tab"
		>
			<div v-if="status === SummaryStatus.None" class="crm-ai-call-card-summary__offer">
				<TextSm>{{ loc('CRM_AI_CALL_CARD_SUMMARY_OFFER') }}</TextSm>
				<UiButton
					:text="loc('CRM_AI_CALL_CARD_SUMMARY_OFFER_BUTTON')"
					:style="AirButtonStyle.FILLED_BITRIX_GPT"
					:size="ButtonSize.MEDIUM"
					:leftIcon="Outline.AI_STARS"
					:loading="launching"
					:dataset="LAUNCH_BUTTON_DATASET"
					@click="handleLaunch"
				/>
			</div>
			<div
				v-else-if="status === SummaryStatus.Running"
				class="crm-ai-call-card-summary__waiting"
				data-testid="crm-ai-call-card-summary-waiting"
			>
				<SummaryLoader/>
				<TextSm>{{ loc('CRM_AI_CALL_CARD_SUMMARY_RUNNING') }}</TextSm>
			</div>
			<div
				v-else-if="status === SummaryStatus.Ready"
				class="crm-ai-call-card-summary__result"
				data-testid="crm-ai-call-card-summary-result"
			>
				<div
					v-for="(block, index) in blocks"
					:key="index"
					class="crm-ai-call-card-summary__block"
					data-testid="crm-ai-call-card-summary-block"
				>
					<HeadlineXs :tag="BLOCK_HEADING_TAG">{{ block.title }}</HeadlineXs>
					<TextSm tag="p" className="crm-ai-call-card-summary__text">{{ block.content }}</TextSm>
				</div>
				<TextXs
					v-if="coverageNote"
					tag="p"
					className="crm-ai-call-card-summary__note"
					data-testid="crm-ai-call-card-summary-note"
				>{{ coverageNote }}</TextXs>
			</div>
			<div
				v-else-if="status === SummaryStatus.LimitExceeded"
				class="crm-ai-call-card-summary__message"
				data-testid="crm-ai-call-card-summary-limit"
			>
				<BIcon :name="Outline.ALERT" :size="24" color="var(--ui-color-accent-main-warning)"/>
				<TextSm align="center">{{ loc('CRM_AI_CALL_CARD_SUMMARY_LIMIT_EXCEEDED') }}</TextSm>
			</div>
			<div v-else class="crm-ai-call-card-summary__message" data-testid="crm-ai-call-card-summary-error">
				<BIcon :name="Outline.ALERT" :size="24" color="var(--ui-color-accent-main-alert)"/>
				<TextSm align="center">{{ loc('CRM_AI_CALL_CARD_SUMMARY_FAILED') }}</TextSm>
				<UiButton
					:text="loc('CRM_AI_CALL_CARD_SUMMARY_RETRY_BUTTON')"
					:style="AirButtonStyle.OUTLINE_BITRIX_GPT"
					:size="ButtonSize.MEDIUM"
					:loading="launching"
					:dataset="RETRY_BUTTON_DATASET"
					@click="handleLaunch"
				/>
			</div>
		</div>
	`,
});
