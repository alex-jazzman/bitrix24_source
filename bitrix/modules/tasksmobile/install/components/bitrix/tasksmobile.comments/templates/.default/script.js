/* eslint-disable */
(function (main_core, main_core_events, tasks_result) {
	'use strict';

	const namespace = main_core.Reflection.namespace('BX.TasksMobile');
	class Comments {
		static get block() {
			return {
				comments: 'comments',
				stub: 'stub'
			};
		}
		constructor(options) {
			this.userId = options.userId;
			this.taskId = options.taskId;
			this.guid = options.guid;
			this.canReadCommentsOnInit = true;
			this.timeout = 0;
			this.timeoutSec = 2000;
			this.commentsList = null;
			this.unreadComments = new Map();
			this.commentsToRead = new Map();
			this.initCommentsBlock();
			this.initTaskResultManager(options);
			this.sendEvents(options);
			this.bindEvents();
		}
		initCommentsBlock() {
			this.stub = BX('commentsStub');
			this.commentsBlock = BX('task-comments-block');
			const firstComment = BX('post-comments-wrap').querySelector('.post-comment-block');
			this.resolveVisibility(firstComment ? Comments.block.comments : Comments.block.stub);
		}
		resolveVisibility(visibleBlock = Comments.block.stub) {
			const hiddenClass = '--hidden';
			if (visibleBlock === Comments.block.stub) {
				if (main_core.Dom.hasClass(this.stub, hiddenClass)) {
					main_core.Dom.removeClass(this.stub, hiddenClass);
				}
				if (!main_core.Dom.hasClass(this.commentsBlock, hiddenClass)) {
					main_core.Dom.addClass(this.commentsBlock, hiddenClass);
				}
			} else if (visibleBlock === Comments.block.comments) {
				if (main_core.Dom.hasClass(this.commentsBlock, hiddenClass)) {
					main_core.Dom.removeClass(this.commentsBlock, hiddenClass);
				}
				if (!main_core.Dom.hasClass(this.stub, hiddenClass)) {
					main_core.Dom.addClass(this.stub, hiddenClass);
				}
			}
		}
		initTaskResultManager({
			resultComments,
			isClosed
		}) {
			tasks_result.ResultManager.getInstance().initResult({
				context: 'task',
				taskId: this.taskId,
				comments: resultComments,
				isClosed
			});
		}
		sendEvents(options) {
			if (options.logId) {
				const params = {
					log_id: options.logId,
					ts: options.currentTs,
					bPull: false
				};
				BXMobileApp.onCustomEvent('onLogEntryRead', params, true);
			}
		}
		bindEvents() {
			main_core_events.EventEmitter.subscribe('OnUCHasBeenInitialized', event => {
				const [xmlId, list] = event.getData();
				if (xmlId === `TASK_${this.taskId}`) {
					this.commentsList = list;
					this.commentsList.canCheckVisibleComments = true;
					this.unreadComments = new Map(this.commentsList.unreadComments);
				}
			});
			main_core_events.EventEmitter.subscribe('OnUCCommentWasPulled', event => {
				const [id, data] = event.getData();
				if (id[0] === `TASK_${this.taskId}`) {
					const author = data.messageFields.AUTHOR;
					if (Number(author.ID) !== Number(this.userId)) {
						this.unreadComments.set(id[1], new Date());
					}
					this.resolveVisibility(Comments.block.comments);
				}
			});
			main_core_events.EventEmitter.subscribe('OnUCommentWasDeleted', event => {
				const [xmlId, id] = event.getData();
				const commentId = id[1];
				if (xmlId === `TASK_${this.taskId}`) {
					if (this.commentsList.getCommentsCount() <= 0) {
						this.resolveVisibility(Comments.block.stub);
					}
					this.unreadComments.delete(commentId);
				}
			});
			main_core_events.EventEmitter.subscribe('OnUCCommentWasRead', event => {
				const [xmlId, id] = event.getData();
				const commentId = id[1];
				if (xmlId === `TASK_${this.taskId}` && this.unreadComments.has(commentId)) {
					this.commentsToRead.set(commentId, this.unreadComments.get(commentId));
					this.unreadComments.delete(commentId);
					this.sendOnCommentsReadEvent(this.unreadComments.size);
					if (this.timeout <= 0) {
						this.timeout = setTimeout(() => this.readComments(), this.timeoutSec);
					}
				}
			});
			BXMobileApp.addCustomEvent('onPull-tasks', () => {});
			main_core.Event.bind(document, 'visibilitychange', () => this.setCanCheckVisibleComments(!document.hidden));
			main_core.Event.bind(window, 'pagehide', () => this.setCanCheckVisibleComments(false));
			main_core.Event.bind(window, 'pageshow', () => this.setCanCheckVisibleComments(true));
			BX.MobileUI.addLivefeedLongTapHandler(this.commentsBlock, {
				likeNodeClass: 'post-comment-control-item-like'
			});
		}
		setCanCheckVisibleComments(canCheck) {
			if (canCheck && this.canReadCommentsOnInit) {
				this.canReadCommentsOnInit = false;
				this.readComments();
			}
			if (!this.commentsList) {
				return;
			}
			this.commentsList.canCheckVisibleComments = canCheck;
			if (canCheck) {
				const scroll = main_core.GetWindowScrollPos();
				const position = {
					top: scroll.scrollTop,
					bottom: scroll.scrollTop + main_core.GetWindowInnerSize().innerHeight
				};
				this.commentsList.checkVisibleComments(position);
				if (this.canReadCommentsOnInit) {
					this.canReadCommentsOnInit = false;
					this.readComments();
				}
			}
		}
		sendOnCommentsReadEvent(newCommentsCount = 0) {
			const params = {
				newCommentsCount,
				taskId: this.taskId
			};
			BXMobileApp.Events.postToComponent('tasks.task.comments:onCommentsRead', params);
			BXMobileApp.Events.postToComponent('task.view.onCommentsRead', params, 'tasks.list');
		}
		readComments() {
			this.timeout = 0;
			this.commentsToRead.clear();
			void BX.ajax.runAction('tasks.task.view.update', {
				data: {
					taskId: this.taskId,
					parameters: {
						IS_REAL_VIEW: 'Y'
					}
				}
			});
		}
	}
	namespace.Comments = Comments;

})(BX, BX.Event, BX.Tasks);
//# sourceMappingURL=script.js.map
