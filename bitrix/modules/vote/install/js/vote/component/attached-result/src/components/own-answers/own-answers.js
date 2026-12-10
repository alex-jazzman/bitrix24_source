import { Loc } from 'main.core';
import type { PopupOptions } from 'main.popup';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.main';
import 'ui.icon-set.animated';
import { defineComponent } from 'ui.vue3';
import { Popup } from 'ui.vue3.components.popup';

import { VoteResultService } from '../../classes/service';
import type { OwnAnswerItem, OwnAnswersPage } from '../../classes/service';

import './style.css';

type OwnAnswersListData = {
	items: OwnAnswerItem[],
	afterId: number,
	hasMore: boolean,
	isFirstPageLoaded: boolean,
	loading: boolean,
	errorText: string,
	isShowPopup: boolean,
};

type ActionError = {
	errors?: Array<{ message?: string }>,
};

const SCROLL_END_TOLERANCE = 1;

// @vue/component
export const VoteOwnAnswersList = defineComponent({
	name: 'VoteOwnAnswersList',
	components: { Popup, BIcon },
	props: {
		signedAttachId: {
			type: String,
			required: true,
		},
	},
	data(): OwnAnswersListData
	{
		return {
			items: [],
			afterId: 0,
			hasMore: true,
			isFirstPageLoaded: false,
			loading: false,
			errorText: '',
			isShowPopup: false,
		};
	},
	computed: {
		showButtonText(): string
		{
			return Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_SHOW') ?? '';
		},
		listLabel(): string
		{
			return Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_LIST_ARIA') ?? '';
		},
		retryButtonText(): string
		{
			return Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_RETRY') ?? '';
		},
		loadingStatusText(): string
		{
			if (!this.loading)
			{
				return '';
			}

			return Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_LOADING_ARIA') ?? '';
		},
		popupOptions(): PopupOptions
		{
			return {
				bindElement: this.$refs.showPopupBtn,
				borderRadius: '18px',
				autoHide: true,
				focusTrap: true,
				ariaLabel: this.listLabel,
			};
		},
	},
	methods: {
		handleOpen(): void
		{
			this.isShowPopup = true;
			if (!this.isFirstPageLoaded)
			{
				void this.loadNextPage();
			}
		},
		handleScroll(event: Event): void
		{
			if (this.loading || !this.hasMore)
			{
				return;
			}

			const target: HTMLElement = event.target;
			if (target.scrollHeight - target.scrollTop - target.clientHeight > SCROLL_END_TOLERANCE)
			{
				return;
			}

			void this.loadNextPage();
		},
		handleRetry(): void
		{
			// The retry button disappears with the error, so focus stays in the list instead of falling to body.
			this.$refs.scrollArea?.focus();
			void this.loadNextPage();
		},
		async loadNextPage(): Promise<void>
		{
			if (this.loading)
			{
				return;
			}

			this.loading = true;
			this.errorText = '';
			const service = new VoteResultService(this.signedAttachId);
			try
			{
				const page: OwnAnswersPage = await service.loadOwnAnswers(this.afterId);
				this.items = [...this.items, ...page.items];
				this.hasMore = page.hasMore;
				this.afterId = page.nextAfterId ?? this.afterId;
				this.isFirstPageLoaded = true;
			}
			catch (error)
			{
				this.errorText = this.getErrorText(error);
			}
			finally
			{
				this.loading = false;
			}
		},
		getErrorText(error: ActionError): string
		{
			return error?.errors?.[0]?.message
				|| Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_ERROR')
				|| ''
			;
		},
	},
	template: `
		<div class="vote-result-own-answers">
			<button
				type="button"
				ref="showPopupBtn"
				class="vote-result-own-answers__button"
				aria-haspopup="dialog"
				:aria-expanded="isShowPopup ? 'true' : 'false'"
				@click="handleOpen"
			>
				{{ showButtonText }}
			</button>
			<Popup v-if="isShowPopup" :options="popupOptions" @close="isShowPopup = false">
				<div
					ref="scrollArea"
					class="vote-result-own-answers__popup"
					tabindex="0"
					data-autofocus
					@scroll="handleScroll"
				>
					<ul
						class="vote-result-own-answers__list"
						:aria-label="listLabel"
						:aria-busy="loading ? 'true' : 'false'"
					>
						<li v-for="item in items" :key="item.id" class="vote-result-own-answers__item">
							<div v-if="item.user" class="vote-result-own-answers__author">
								<img
									v-if="item.user.IMAGE"
									class="vote-result-own-answers__avatar"
									:src="item.user.IMAGE"
									alt=""
								/>
								<BIcon v-else class="vote-result-own-answers__avatar" :name="'person'" :size="20"/>
								<span class="vote-result-own-answers__name">{{ item.user.NAME }}</span>
							</div>
							<div class="vote-result-own-answers__text">{{ item.text }}</div>
						</li>
					</ul>
					<template v-if="errorText">
						<div class="vote-result-own-answers__error" role="alert">{{ errorText }}</div>
						<button
							type="button"
							class="vote-result-own-answers__button vote-result-own-answers__retry"
							@click="handleRetry"
						>
							{{ retryButtonText }}
						</button>
					</template>
					<BIcon v-if="loading" class="vote-result-own-answers__loader" :name="'loader-wait'" :size="20"/>
				</div>
			</Popup>
			<div class="vote-result-own-answers__status" role="status">{{ loadingStatusText }}</div>
		</div>
	`,
});
