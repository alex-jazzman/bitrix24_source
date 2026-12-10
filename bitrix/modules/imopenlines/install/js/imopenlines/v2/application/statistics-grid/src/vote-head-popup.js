import { Dom, Runtime } from 'main.core';

import { type VoteHeadValue } from './vote-head-cells';

export type VoteHeadPopupParams = {
	sessionId: number,
	bindElement: HTMLElement,
	rating: number,
	comment: string,
};

type VoteHeadApplication = {
	open: (params: VoteHeadPopupParams) => void,
};

const LAZY_EXTENSIONS = ['ui.vue3', 'imopenlines.v2.component.vote-head'];
const APP_NAME = 'OpenLinesStatisticsVoteHead';

/**
 * A single Vue application serving the vote dialog of every grid row. Vue and the dialog itself are
 * loaded on the first click, so a grid nobody votes in does not pay for them.
 */
export class VoteHeadPopup
{
	#onSaved: (sessionId: number, saved: VoteHeadValue) => void;
	#application: ?Promise<VoteHeadApplication> = null;

	constructor(onSaved: (sessionId: number, saved: VoteHeadValue) => void)
	{
		this.#onSaved = onSaved;
	}

	async open(params: VoteHeadPopupParams): Promise<void>
	{
		const application = await this.#getApplication();

		application.open(params);
	}

	#getApplication(): Promise<VoteHeadApplication>
	{
		if (!this.#application)
		{
			this.#application = Runtime
				.loadExtension(LAZY_EXTENSIONS)
				.then((extensions) => this.#createApplication(extensions.BitrixVue, extensions.VoteHeadDialog))
				.catch((error) => {
					// a cached rejection would keep every row unvotable until a page reload
					this.#application = null;

					throw error;
				});
		}

		return this.#application;
	}

	#createApplication(bitrixVue: Object, voteHeadDialog: Object): VoteHeadApplication
	{
		const onSaved = this.#onSaved;
		const container = Dom.create('div');
		Dom.append(container, document.body);

		return bitrixVue.createApp({
			name: APP_NAME,
			components: { VoteHeadDialog: voteHeadDialog },
			data(): Object
			{
				return {
					showPopup: false,
					bindElement: null,
					sessionId: 0,
					rating: 0,
					comment: '',
				};
			},
			methods:
			{
				open(params: VoteHeadPopupParams): void
				{
					// the dialog copies props into its own state on creation, so remount it on every open
					this.showPopup = false;
					void this.$nextTick(() => {
						this.sessionId = params.sessionId;
						this.bindElement = params.bindElement;
						this.rating = params.rating;
						this.comment = params.comment;
						this.showPopup = true;
					});
				},
				onClose(): void
				{
					this.showPopup = false;
				},
				onSaved(saved: VoteHeadValue): void
				{
					this.rating = saved.rating;
					this.comment = saved.comment;
					onSaved(this.sessionId, saved);
				},
			},
			template: `
				<VoteHeadDialog
					v-if="showPopup && sessionId > 0"
					:showPopup="showPopup"
					:bindElement="bindElement"
					:sessionId="sessionId"
					:rating="rating"
					:comment="comment"
					@close="onClose"
					@saved="onSaved"
				/>
			`,
		}).mount(container);
	}
}
