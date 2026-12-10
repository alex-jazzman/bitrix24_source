/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
(function (exports, main_core, ui_vue3_components_popup, ui_iconSet_api_vue, ui_iconSet_main, ui_iconSet_animated, ui_vue3) {
	'use strict';

	class VoteResultService {
		#signedAttachId;
		#limit;
		constructor(signedAttachId, limit = 10) {
			this.#signedAttachId = signedAttachId;
			this.#limit = limit;
		}
		async loadAnswer(answerId, page = 1) {
			const data = {
				signedAttachId: this.#signedAttachId,
				answerId
			};
			const navigation = {
				size: this.#limit,
				page
			};
			const response = await BX.ajax.runAction('vote.AttachedVote.getAnswerVoted', {
				data,
				navigation
			});
			return response?.data?.items ?? [];
		}
		async loadOwnAnswers(afterId = 0) {
			const data = {
				signedAttachId: this.#signedAttachId,
				afterId
			};
			const response = await BX.ajax.runAction('vote.AttachedVote.getOwnAnswers', {
				data
			});
			return {
				items: response?.data?.items ?? [],
				hasMore: response?.data?.hasMore === true,
				nextAfterId: response?.data?.nextAfterId ?? null
			};
		}
	}

	const VotedUsersList = {
		name: 'VotedUsersList',
		components: {
			Popup: ui_vue3_components_popup.Popup,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			count: {
				type: Number,
				required: true
			},
			votedUsers: {
				/** @type BackendVotedUser[] */
				type: Array,
				required: true
			},
			signedAttachId: {
				type: String,
				required: true
			},
			answerId: {
				type: Number,
				required: true
			},
			maxVisibleAvatarsCount: {
				type: Number,
				required: false,
				default: 3
			},
			pageSize: {
				type: Number,
				required: true
			},
			showUsers: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {
				users: this.votedUsers,
				page: 1,
				loading: false,
				isShowPopup: false
			};
		},
		computed: {
			summaryText() {
				return main_core.Loc.getMessagePlural('VOTE_JS_ATTACHED_RESULT_ANSWER_VOTED_COUNT', this.count, {
					'#COUNT#': this.count
				});
			},
			visibleVotedUsers() {
				return this.votedUsers.slice(0, this.maxVisibleAvatarsCount);
			},
			popupOptions() {
				return {
					bindElement: this.$refs.showPopupBtn,
					borderRadius: '18px',
					autoHide: true
				};
			}
		},
		methods: {
			async popupScrollHandler(event) {
				if (this.loading) {
					return;
				}
				if (this.count <= this.users.length) {
					return;
				}
				if (event.target.scrollHeight - event.target.scrollTop > event.target.clientHeight) {
					return;
				}
				this.loading = true;
				const nextPage = this.page + 1;
				const service = new VoteResultService(this.signedAttachId, this.pageSize);
				try {
					const nextPageUsers = await service.loadAnswer(this.answerId, nextPage);
					this.page = nextPage;
					this.users = [...this.users, ...nextPageUsers];
				} catch (error) {
					console.error(error);
				} finally {
					this.loading = false;
				}
			},
			getUserImage(user) {
				return `background-image: url('${encodeURI(user.IMAGE)}')`;
			}
		},
		template: `
		<div class="vote-result__users">
			<div class="vote-result__avatars" v-if="showUsers">
				<span class="vote-result__avatar" v-for="user in visibleVotedUsers" :key="user.INDEX" >
					<i v-if="user.IMAGE" :style="getUserImage(user)" :title="user.NAME" class="vote-result__avatar-img"/>
				</span>
			</div>
			<div @click="isShowPopup = true" ref="showPopupBtn" class="vote-result__users-more" :class = "{ '--disable': !showUsers }">
				{{ summaryText }}
			</div>
			<Popup v-if="isShowPopup" :options="popupOptions" @close="isShowPopup = false">
				<div class="vote-result__users-popup" @scroll="this.popupScrollHandler($event)">
					<div v-for="(user, index) in users" :key="index" class="vote-result__users-popup-item">
						<img v-if="user.IMAGE" class="vote-result__users-popup-avatar" :src="user.IMAGE" alt=""/>
						<BIcon v-else
							 class="vote-result__users-popup-avatar"
							 :name="'person'"
							 :size="26"
						/>
						<div class="vote-result__users-popup-name">{{ user.NAME }}</div>
					</div>
					<BIcon v-if="loading" :name="'loader-wait'" :size="20" />
				</div>
			</Popup>
		</div>
	`
	};

	const SCROLL_END_TOLERANCE = 1;

	// @vue/component
	const VoteOwnAnswersList = ui_vue3.defineComponent({
		name: 'VoteOwnAnswersList',
		components: {
			Popup: ui_vue3_components_popup.Popup,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			signedAttachId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				items: [],
				afterId: 0,
				hasMore: true,
				isFirstPageLoaded: false,
				loading: false,
				errorText: '',
				isShowPopup: false
			};
		},
		computed: {
			showButtonText() {
				return main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_SHOW') ?? '';
			},
			listLabel() {
				return main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_LIST_ARIA') ?? '';
			},
			retryButtonText() {
				return main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_RETRY') ?? '';
			},
			loadingStatusText() {
				if (!this.loading) {
					return '';
				}
				return main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_LOADING_ARIA') ?? '';
			},
			popupOptions() {
				return {
					bindElement: this.$refs.showPopupBtn,
					borderRadius: '18px',
					autoHide: true,
					focusTrap: true,
					ariaLabel: this.listLabel
				};
			}
		},
		methods: {
			handleOpen() {
				this.isShowPopup = true;
				if (!this.isFirstPageLoaded) {
					void this.loadNextPage();
				}
			},
			handleScroll(event) {
				if (this.loading || !this.hasMore) {
					return;
				}
				const target = event.target;
				if (target.scrollHeight - target.scrollTop - target.clientHeight > SCROLL_END_TOLERANCE) {
					return;
				}
				void this.loadNextPage();
			},
			handleRetry() {
				// The retry button disappears with the error, so focus stays in the list instead of falling to body.
				this.$refs.scrollArea?.focus();
				void this.loadNextPage();
			},
			async loadNextPage() {
				if (this.loading) {
					return;
				}
				this.loading = true;
				this.errorText = '';
				const service = new VoteResultService(this.signedAttachId);
				try {
					const page = await service.loadOwnAnswers(this.afterId);
					this.items = [...this.items, ...page.items];
					this.hasMore = page.hasMore;
					this.afterId = page.nextAfterId ?? this.afterId;
					this.isFirstPageLoaded = true;
				} catch (error) {
					this.errorText = this.getErrorText(error);
				} finally {
					this.loading = false;
				}
			},
			getErrorText(error) {
				return error?.errors?.[0]?.message || main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_OWN_ANSWERS_ERROR') || '';
			}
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
	`
	});

	const ANONYMOUS_VOTE = 2;
	const OWN_ANSWER_FIELD_TYPE = 4;

	// @vue/component
	const VoteResultDisplay = {
		name: 'VoteResultDisplay',
		components: {
			VotedUsersList,
			VoteOwnAnswersList
		},
		props: {
			loadedData: {
				/** @type {BackendResultAll} */
				type: Object,
				required: true
			},
			votedPageSize: {
				type: Number,
				required: true
			}
		},
		computed: {
			currentVote() {
				const {
					VOTE_ID,
					isVoted,
					signedAttachId,
					downloadUrl,
					canRevote,
					isFinished
				} = this.loadedData.attach;
				return {
					id: VOTE_ID,
					isAnonymousVote: this.isAnonymousVote,
					isVoted,
					signedAttachId,
					downloadUrl,
					canRevoke: canRevote,
					isFinished
				};
			},
			questions() {
				const questionsData = this.loadedData.attach?.QUESTIONS;
				const calculatedPercentages = this.calculatePercentages(questionsData);
				const allowOwnAnswer = this.loadedData.attach?.allowOwnAnswer === true;
				const questions = {};
				Object.keys(questionsData).forEach(questionId => {
					const question = questionsData[questionId];
					const answers = {};
					const isMultiple = question.FIELD_TYPE === '1';
					Object.keys(question.ANSWERS).forEach((answerId, index) => {
						const answer = question.ANSWERS[answerId];
						answers[answerId] = {
							id: Number(answer.ID),
							percent: isMultiple ? Math.round(answer.PERCENT) : calculatedPercentages[questionId][index],
							text: answer.MESSAGE,
							counter: Number(answer.COUNTER),
							isOwn: allowOwnAnswer && Number(answer.FIELD_TYPE) === OWN_ANSWER_FIELD_TYPE
						};
					});
					questions[questionId] = {
						id: Number(question.ID),
						counter: Number(question.COUNTER),
						text: question.QUESTION,
						answers
					};
				});
				return questions;
			},
			currentUserVotes() {
				const currentUserVotes = {};
				const userAnswerMap = this.loadedData.attach?.userAnswerMap;
				Object.entries(userAnswerMap).forEach(([questionId, answers]) => {
					currentUserVotes[questionId] = Object.keys(answers).map(answerId => Number(answerId));
				});
				return currentUserVotes;
			},
			isAnonymousVote() {
				return this.loadedData.attach?.ANONYMITY === ANONYMOUS_VOTE;
			},
			voteTypeText() {
				return this.isAnonymousVote ? main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_ANONYMOUS') : main_core.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_PUBLIC');
			},
			isFinishedVote() {
				return this.currentVote.isFinished;
			},
			canRevoke() {
				if (this.currentVote.isFinished) {
					return this.currentVote.isFinished;
				}
				return this.currentVote.canRevoke;
			}
		},
		methods: {
			hasCurrentUserVote(questionId, answerId) {
				return this.currentUserVotes[questionId] && this.currentUserVotes[questionId].includes(answerId);
			},
			getSummaryText(count) {
				return main_core.Loc.getMessagePlural('VOTE_JS_ATTACHED_RESULT_QUESTION_VOTED_COUNT', count, {
					'#COUNT#': count
				});
			},
			getVotedUsers(answerId) {
				return this.loadedData.voted?.[answerId] ?? [];
			},
			hasVotes(counter) {
				return counter > 0;
			},
			getSelectedClass(questionId, answerId) {
				return this.hasCurrentUserVote(questionId, answerId) ? '--selected' : '';
			},
			calculatePercentages(questions) {
				const percentages = {};
				Object.values(questions).forEach(question => {
					const answers = question.ANSWERS;
					const answerVotes = Object.values(answers).map(answer => Number(answer.COUNTER));
					const totalVotes = answerVotes.reduce((sum, count) => sum + count, 0);
					if (totalVotes === 0) {
						percentages[question.ID] = answerVotes.map(() => 0);
						return;
					}
					const calculatedPercents = answerVotes.map(vote => vote / totalVotes * 100);
					const roundedPercents = calculatedPercents.map(percent => Math.floor(percent));
					const remainder = 100 - roundedPercents.reduce((sum, p) => sum + p, 0);
					const fractionalParts = calculatedPercents.map((percent, index) => ({
						index,
						fraction: percent % 1
					})).sort((a, b) => b.fraction - a.fraction);
					for (let i = 0; i < remainder; i++) {
						roundedPercents[fractionalParts[i].index] += 1;
					}
					percentages[question.ID] = roundedPercents;
				});
				return percentages;
			}
		},
		template: `
		<div class="vote-result__wrapper">
			<div class="vote-result__info">
				<span>{{ voteTypeText }}</span>
				<span v-if="!canRevoke">{{ $Bitrix.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_REVOKE_IS_NOT_AVAILABLE') }} </span>
				<span v-if="isFinishedVote">{{ $Bitrix.Loc.getMessage('VOTE_JS_ATTACHED_RESULT_VOTE_IS_FINISHED') }}</span>
			</div>
			<div v-for="question in questions" :key="question.id">
				<div class="vote-result__title">{{ question.text }}</div>
				<div class="vote-result__summary">{{ getSummaryText(question.counter) }}</div>
				<div class="vote-result__answers">
					<div class="vote-result__answer" v-for="answer in question.answers" :key="answer.id">
						<div class="vote-result__answer-inner" :class="getSelectedClass(question.id, answer.id)">
							<div class="vote-result__answer-text">{{ answer.text }}</div>
							<div class="vote-result__answer-percent">
								<span>{{ answer.percent }}</span>
								%
							</div>
							<div class="vote-result__answer-fill"
								:style="{ width: answer.percent + '%' }"
							></div>
						</div>
						<VotedUsersList
							v-if="hasVotes(answer.counter)"
							:count="answer.counter"
							:votedUsers="getVotedUsers(answer.id)"
							:signedAttachId="currentVote.signedAttachId"
							:answerId="answer.id"
							:pageSize="votedPageSize"
							:showUsers="!isAnonymousVote"
						/>
						<VoteOwnAnswersList
							v-if="answer.isOwn && hasVotes(answer.counter)"
							:signedAttachId="currentVote.signedAttachId"
						/>
					</div>
				</div>
			</div>
		</div>
	`
	};

	class VoteAttachedResult {
		#application;
		#votedPageSize;
		constructor(options) {
			this.#votedPageSize = options.votedPageSize || 10;
		}
		createApplicationWithResult(backendResult) {
			return ui_vue3.BitrixVue.createApp({
				name: 'VoteAttachedResultRoot',
				components: {
					VoteResultDisplay
				},
				props: {
					loaded: {
						type: Object,
						required: true
					},
					votedPageSize: {
						type: Number,
						required: true
					}
				},
				template: '<VoteResultDisplay :loadedData="loaded" :votedPageSize="votedPageSize"/>'
			}, {
				loaded: backendResult,
				votedPageSize: this.#votedPageSize
			});
		}
		renderTo(backendResult, container) {
			this.#application = this.createApplicationWithResult(backendResult);
			this.#application.mount(container);
		}
	}

	exports.VoteAttachedResult = VoteAttachedResult;

})(this.BX.Vote.Component = this.BX.Vote.Component || {}, BX, BX.UI.Vue3.Components, BX.UI.IconSet, window, window, BX.Vue3);
//# sourceMappingURL=attached-result.bundle.js.map
