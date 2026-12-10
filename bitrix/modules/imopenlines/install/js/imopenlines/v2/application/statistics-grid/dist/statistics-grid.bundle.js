/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const VOTE_CELL_ID_PREFIX = 'ol-vote-head-';
	const COMMENT_CELL_ID_PREFIX = 'ol-comment-head-';
	const NEW_LINE_PATTERN = /\r\n|\r|\n/g;
	const getCell = (idPrefix, sessionId) => {
		return document.getElementById(`${idPrefix}${sessionId}`);
	};

	/**
	 * Head vote and comment cells of a statistics grid row. Rebuilds them exactly as the component
	 * renders them on the server, so a live update is indistinguishable from a page reload.
	 */
	class VoteHeadCells {
		static read(sessionId) {
			return {
				rating: main_core.Text.toNumber(getCell(VOTE_CELL_ID_PREFIX, sessionId)?.dataset.rating),
				comment: getCell(COMMENT_CELL_ID_PREFIX, sessionId)?.dataset.comment ?? ''
			};
		}
		static renderVote(sessionId, rating) {
			const cell = getCell(VOTE_CELL_ID_PREFIX, sessionId);
			if (!cell) {
				return;
			}
			const ratingClass = rating > 0 ? ` ol-stat-rating-head-${rating}` : '';
			main_core.Dom.adjust(cell, {
				attrs: {
					title: rating > 0 ? `${rating}/5` : ''
				},
				dataset: {
					rating: String(rating)
				},
				html: `<span class="ol-stat-rating-head"><span class="ol-stat-rating-head-wrap${ratingClass}"></span></span>`
			});
		}
		static renderComment(sessionId, comment) {
			const cell = getCell(COMMENT_CELL_ID_PREFIX, sessionId);
			if (!cell) {
				return;
			}
			const content = comment === '' ? {
				text: cell.dataset.emptyText ?? ''
			} : {
				html: main_core.Text.encode(comment).replaceAll(NEW_LINE_PATTERN, '<br />')
			};
			main_core.Dom.adjust(cell, {
				dataset: {
					comment
				},
				...content
			});
		}
	}

	const LAZY_EXTENSIONS = ['ui.vue3', 'imopenlines.v2.component.vote-head'];
	const APP_NAME = 'OpenLinesStatisticsVoteHead';

	/**
	 * A single Vue application serving the vote dialog of every grid row. Vue and the dialog itself are
	 * loaded on the first click, so a grid nobody votes in does not pay for them.
	 */
	class VoteHeadPopup {
		#onSaved;
		#application = null;
		constructor(onSaved) {
			this.#onSaved = onSaved;
		}
		async open(params) {
			const application = await this.#getApplication();
			application.open(params);
		}
		#getApplication() {
			if (!this.#application) {
				this.#application = main_core.Runtime.loadExtension(LAZY_EXTENSIONS).then(extensions => this.#createApplication(extensions.BitrixVue, extensions.VoteHeadDialog)).catch(error => {
					// a cached rejection would keep every row unvotable until a page reload
					this.#application = null;
					throw error;
				});
			}
			return this.#application;
		}
		#createApplication(bitrixVue, voteHeadDialog) {
			const onSaved = this.#onSaved;
			const container = main_core.Dom.create('div');
			main_core.Dom.append(container, document.body);
			return bitrixVue.createApp({
				name: APP_NAME,
				components: {
					VoteHeadDialog: voteHeadDialog
				},
				data() {
					return {
						showPopup: false,
						bindElement: null,
						sessionId: 0,
						rating: 0,
						comment: ''
					};
				},
				methods: {
					open(params) {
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
					onClose() {
						this.showPopup = false;
					},
					onSaved(saved) {
						this.rating = saved.rating;
						this.comment = saved.comment;
						onSaved(this.sessionId, saved);
					}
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
			`
			}).mount(container);
		}
	}

	const EDITABLE_CELL_SELECTOR = '.ol-stat-vote-head--editable, .ol-stat-comment-head--editable';
	const PULL_TAG = 'IMOL_STATISTICS';
	const PULL_EVENT = 'onPullEvent-imopenlines';
	const VOTE_HEAD_COMMAND = 'voteHead';
	class StatisticsGridApplication {
		#popup;
		constructor() {
			this.#popup = new VoteHeadPopup(this.#onVoteSaved.bind(this));
		}
		start() {
			// main.ui.grid rebuilds its rows on every reload, so the listener has to outlive them
			main_core.Event.bind(document.body, 'click', this.#onCellClick.bind(this));
			BX.PULL.extendWatch(PULL_TAG);
			main_core_events.EventEmitter.subscribe(PULL_EVENT, this.#onPullEvent.bind(this));
		}
		#onCellClick(event) {
			if (!main_core.Type.isElementNode(event.target)) {
				return;
			}
			const cell = event.target.closest(EDITABLE_CELL_SELECTOR);
			const sessionId = main_core.Text.toNumber(cell?.dataset.sessionId);
			if (sessionId <= 0) {
				return;
			}
			this.#popup.open({
				sessionId,
				bindElement: cell,
				...VoteHeadCells.read(sessionId)
			}).catch(error => {
				console.error('imopenlines: vote head dialog is unavailable', error);
			});
		}
		#onVoteSaved(sessionId, saved) {
			VoteHeadCells.renderVote(sessionId, saved.rating);
			VoteHeadCells.renderComment(sessionId, saved.comment);
		}
		#onPullEvent(event) {
			const [command, params] = event.getData();
			if (command !== VOTE_HEAD_COMMAND) {
				return;
			}
			this.#applyPullUpdate(params);
		}
		#applyPullUpdate(params) {
			const sessionId = main_core.Text.toNumber(params.sessionId);
			if (!main_core.Type.isUndefined(params.voteValue)) {
				VoteHeadCells.renderVote(sessionId, main_core.Text.toNumber(params.voteValue));
			}
			if (!main_core.Type.isUndefined(params.commentValue)) {
				// the event carries the comment already html-encoded, empty (or null from older servers) once cleared
				VoteHeadCells.renderComment(sessionId, main_core.Text.decode(params.commentValue ?? ''));
			}
		}
	}

	exports.StatisticsGridApplication = StatisticsGridApplication;

})(this.BX.OpenLines.v2.Application = this.BX.OpenLines.v2.Application || {}, BX, BX.Event);
//# sourceMappingURL=statistics-grid.bundle.js.map
