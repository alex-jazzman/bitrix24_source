/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, mobile_ajax, ui_analytics, mobile_utils) {
	'use strict';

	class BalloonNotifier {
		constructor() {
			this.initialized = false;
			this.classes = {
				show: 'lenta-notifier-shown'
			};
			this.nodeIdList = {
				notifier: 'lenta_notifier',
				notifierCounter: 'lenta_notifier_cnt',
				notifierCounterTitle: 'lenta_notifier_cnt_title',
				refreshNeeded: 'lenta_notifier_2',
				refreshError: 'lenta_refresh_error',
				nextPageError: 'lenta_nextpage_error'
			};
			this.init();
			main_core_events.EventEmitter.subscribe('onFrameDataProcessed', () => {
				this.init();
			});
		}
		init() {
			const notifierNode = this.getNotifierNode();
			if (!notifierNode || this.initialized) {
				return;
			}
			this.initialized = true;
			this.initEvents();
		}
		initEvents() {
			const notifierNode = this.getNotifierNode();
			notifierNode.addEventListener('click', () => {
				PageInstance.refresh(true);
				return false;
			});
			const refreshNeededNode = this.getRefreshNeededNode();
			if (refreshNeededNode) {
				refreshNeededNode.addEventListener('click', () => {
					app.exec('pullDownLoadingStart');
					PageInstance.refresh(true);
					return false;
				});
			}
			const refreshErrorNode = this.getRefreshErrorNode();
			if (refreshErrorNode) {
				refreshErrorNode.addEventListener('click', () => {
					PageInstance.requestError('refresh', false);
				});
			}
			const nextPageErrorNode = this.getNextPageErrorNode();
			if (nextPageErrorNode) {
				nextPageErrorNode.addEventListener('click', () => {
					PageInstance.requestError('nextPage', false);
				});
			}
		}
		getNotifierNode() {
			return document.getElementById(this.nodeIdList.notifier);
		}
		getNotifierCounterNode() {
			return document.getElementById(this.nodeIdList.notifierCounter);
		}
		getNotifierCounterTitleNode() {
			return document.getElementById(this.nodeIdList.notifierCounterTitle);
		}
		getRefreshNeededNode() {
			return document.getElementById(this.nodeIdList.refreshNeeded);
		}
		getRefreshErrorNode() {
			return document.getElementById(this.nodeIdList.refreshError);
		}
		getNextPageErrorNode() {
			return document.getElementById(this.nodeIdList.nextPageError);
		}
		showRefreshNeededNotifier() {
			const refreshNeededBlock = this.getRefreshNeededNode();
			if (refreshNeededBlock) {
				refreshNeededBlock.classList.add(this.classes.show);
			}
		}
		hideRefreshNeededNotifier() {
			const refreshNeededNode = this.getRefreshNeededNode();
			if (refreshNeededNode) {
				refreshNeededNode.classList.remove(this.classes.show);
			}
		}
		showNotifier(params) {
			let cnt = parseInt(params.counterValue);
			const cnt_cent = cnt % 100,
				reminder = cnt % 10;
			let suffix = '';
			if (cnt_cent >= 10 && cnt_cent < 15) {
				suffix = 3;
			} else if (reminder == 0) {
				suffix = 3;
			} else if (reminder == 1) {
				suffix = 1;
			} else if (reminder == 2 || reminder == 3 || reminder == 4) {
				suffix = 2;
			} else {
				suffix = 3;
			}
			if (Instance.getRefreshNeeded()) {
				this.getNotifierCounterNode().innerHTML = cnt ? cnt + '+' : '';
				this.hideRefreshNeededNotifier();
			} else {
				this.getNotifierCounterNode().innerHTML = cnt || '';
			}
			this.getNotifierCounterTitleNode().innerHTML = main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_COUNTER_TITLE_' + suffix);
			this.getNotifierNode().classList.add(this.classes.show);
		}
		hideNotifier() {
			const notifierNode = this.getNotifierNode();
			if (notifierNode) {
				notifierNode.classList.remove(this.classes.show);
			}
		}
	}

	class NextPageLoader {
		constructor() {
			this.initialized = false;
			this.init();
			main_core_events.EventEmitter.subscribe('onFrameDataProcessed', () => {
				this.init();
			});
		}
		init() {
			const buttonNode = this.getButtonNode();
			if (!buttonNode || this.initialized) {
				return;
			}
			this.initialized = true;
			this.initEvents();
		}
		initEvents() {
			const buttonNode = this.getButtonNode();
			buttonNode.addEventListener('click', e => {
				PageInstance.refresh(true);
				return false;
			});
		}
		getButtonNode() {
			return document.getElementById('next_page_refresh_needed_button');
		}
		startWaiter() {
			const button = this.getButtonNode();
			if (button) {
				button.classList.add('--loading');
			}
		}
		stopWaiter() {
			const button = this.getButtonNode();
			if (button) {
				button.classList.remove('--loading');
			}
		}
	}

	class NotificationBar {
		constructor() {
			this.repo = [];
			this.color = {
				background: {
					error: '#affb0000',
					info: '#3a3735'
				},
				text: {
					error: '#ffffff',
					info: '#ffffff'
				}
			};
		}
		hideAll() {
			this.repo = this.repo.filter(notifyBar => {
				return notifyBar;
			});
			this.repo.forEach(notifyBar => {
				notifyBar.hide();
			});
		}
		showError(params) {
			const bar = new BXMobileApp.UI.NotificationBar({
				message: params.text ? params.text : '',
				color: this.color.background.error,
				textColor: this.color.text.error,
				useLoader: params.useLoader ? !!params.useLoader : false,
				groupId: params.groupId ? params.groupId : '',
				align: params.textAlign ? params.textAlign : 'center',
				autoHideTimeout: params.autoHideTimeout ? params.autoHideTimeout : 30000,
				hideOnTap: params.hideOnTap ? !!params.hideOnTap : true,
				onTap: params.onTap ? params.onTap : () => {}
			}, params.id ? params.id : parseInt(Math.random() * 100000));
			this.repo.push(bar);
			bar.show();
		}
		showInfo(params) {
			const bar = new BXMobileApp.UI.NotificationBar({
				message: params.text ? params.text : '',
				color: this.color.background.info,
				textColor: this.color.text.info,
				useLoader: params.useLoader ? !!params.useLoader : false,
				groupId: params.groupId ? params.groupId : '',
				maxLines: params.maxLines ? params.maxLines : false,
				align: params.textAlign ? params.textAlign : 'center',
				isGlobal: params.isGlobal ? !!params.isGlobal : true,
				useCloseButton: params.useCloseButton ? !!params.useCloseButton : true,
				autoHideTimeout: params.autoHideTimeout ? params.autoHideTimeout : 1000,
				hideOnTap: params.hideOnTap ? !!params.hideOnTap : true
			}, params.id ? params.id : parseInt(Math.random() * 100000));
			this.repo.push(bar);
			bar.show();
		}
	}

	class Database {
		constructor(params) {
			this.tableName = null;
			this.keyName = null;
			this.setTableName(main_core.Type.isPlainObject(params) && main_core.Type.isStringFilled(params.tableName) ? params.tableName : 'livefeed');
			this.setKeyName(main_core.Type.isPlainObject(params) && main_core.Type.isStringFilled(params.keyName) ? params.keyName : 'postUnsent');
			this.init();
		}
		init() {
			BXMobileApp.addCustomEvent('Livefeed.Database::clear', this.onClear.bind(this));
		}
		setTableName(value) {
			this.tableName = value;
		}
		getTableName() {
			return this.tableName;
		}
		setKeyName(value) {
			this.keyName = value;
		}
		getKeyName() {
			return this.keyName;
		}
		onClear(params) {
			this.delete(params.groupId);
		}
		delete(groupId) {
			if (parseInt(groupId) <= 0) {
				groupId = false;
			}
			app.exec('setStorageValue', {
				storageId: this.getTableName(),
				key: this.getKeyName() + (groupId ? '_' + groupId : ''),
				value: {},
				callback: res => {}
			});
		}
		save(data, groupId) {
			if (parseInt(groupId) <= 0) {
				groupId = false;
			}
			for (let x in data) {
				if (!data.hasOwnProperty(x)) {
					continue;
				}
				if (x === 'sessid') {
					delete data[x];
					break;
				}
			}
			app.exec('setStorageValue', {
				storageId: this.getTableName(),
				key: this.getKeyName() + (groupId ? '_' + groupId : ''),
				value: data,
				callback: res => {}
			});
		}
		load(callback, groupId) {
			if (parseInt(groupId) <= 0) {
				groupId = false;
			}
			app.exec('getStorageValue', {
				storageId: this.getTableName(),
				key: this.getKeyName() + (groupId ? '_' + groupId : ''),
				callback: value => {
					value = main_core.Type.isPlainObject(value) ? value : main_core.Type.isStringFilled(value) ? JSON.parse(value) : {};
					if (main_core.Type.isPlainObject(value) && Object.keys(value).length > 0) {
						callback.onLoad(value);
					} else {
						callback.onEmpty();
					}
				}
			});
		}
	}

	class PublicationQueue extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.repo = {};
			this.nodeId = {
				container: 'post-balloon-container'
			};
			this.class = {
				balloonHidden: 'post-balloon-hidden',
				balloonFixed: 'post-balloon-box-fixed',
				balloonPublished: 'post-balloon-done',
				balloonShow: 'post-balloon-show',
				balloonHide: 'post-balloon-hide'
			};
			this.timeout = {
				show: 750
			};
			this.init();
		}
		init() {
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterSetItem', this.afterSetItem.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostAdd', this.afterPostAdd.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostAddError', this.afterPostAddError.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostUpdate', this.afterPostUpdate.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostUpdateError', this.afterPostUpdateError.bind(this));
			this.setEventNamespace('BX.Mobile.Livefeed');
			this.subscribe('onFeedReady', this.onFeedLoaded.bind(this));
			this.subscribe('onPostInserted', this.onPostInserted.bind(this));
			main_core.Event.bind(document, 'scroll', this.onScroll.bind(this));
		}
		onScroll() {
			const containerNode = document.getElementById(this.nodeId.container);
			if (!main_core.Type.isDomNode(containerNode)) {
				return;
			}
			if (window.pageYOffset > 0) {
				containerNode.classList.add(this.class.balloonFixed);
			} else {
				containerNode.classList.remove(this.class.balloonFixed);
			}
		}
		onFeedLoaded() {
			app.exec('getStorageValue', {
				storageId: 'livefeed',
				key: 'publicationQueue',
				callback: queue => {
					queue = main_core.Type.isPlainObject(queue) ? queue : main_core.Type.isStringFilled(queue) ? JSON.parse(queue) : {};
					if (!main_core.Type.isPlainObject(queue)) {
						return;
					}
					for (let key in queue) {
						if (!queue.hasOwnProperty(key)) {
							continue;
						}
						this.addToTray(key, {});
					}
					this.drawList();
				}
			});
		}
		onPostInserted(event) {
			this.removeFromTray(event.data.key);
		}
		addToTray(key, params) {
			this.repo[key] = params;
			this.repo[key].node = this.drawItem();
			this.repo[key].node.classList.add(this.class.balloonShow);
		}
		removeFromTray(key, params) {
			this.hideItem(key);
			setTimeout(() => {
				if (this.repo[key]) {
					delete this.repo[key];
				}
			}, 3000);
		}
		addSuccess(key, warningText) {
			if (this.repo[key] && this.repo[key].node) {
				this.repo[key].node.classList.remove(this.class.balloonHidden);
				this.repo[key].node.classList.remove(this.class.balloonShow);
				this.repo[key].node.classList.add(this.class.balloonPublished);
				this.repo[key].node.lastElementChild.innerHTML = main_core.Type.isStringFilled(warningText) ? warningText : main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_PUBLICATION_QUEUE_SUCCESS_TITLE');
			}
			setTimeout(() => {
				this.removeFromTray(key);
			}, 5000);
		}
		drawItem() {
			const title = main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_PUBLICATION_QUEUE_ITEM_TITLE');
			return main_core.Tag.render`
				<div class="post-balloon-hidden post-balloon post-balloon-active"><span class="post-balloon-icon"></span><span class="post-balloon-text">${title}</span></div>
			`;
		}
		hideItem(key, params) {
			if (this.repo[key]) {
				this.repo[key].node.classList.add(this.class.balloonHide);
			}
		}
		drawList() {
			const containerNode = document.getElementById(this.nodeId.container);
			if (!main_core.Type.isDomNode(containerNode)) {
				return;
			}
			main_core.Dom.clean(containerNode);
			for (let key in this.repo) {
				if (!this.repo.hasOwnProperty(key) || !main_core.Type.isDomNode(this.repo[key].node)) {
					continue;
				}
				main_core.Dom.append(this.repo[key].node, containerNode);
			}
		}
		afterSetItem(params) {
			const key = params.key ? params.key : '',
				pageId = params.pageId ? params.pageId : '',
				contentType = params.contentType ? params.contentType : '';
			if (pageId != Instance.getPageId() || !key || !main_core.Type.isStringFilled(contentType)) {
				return;
			}
			if (contentType == 'post') {
				this.addToTray(key, {
					key: key
				});
				setTimeout(() => {
					this.drawList();
				}, this.timeout.show);
			}
		}
		afterPostAdd(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			this.addSuccess(params.key ? params.key : '', params.warningText);
			this.drawList();
		}
		afterPostUpdate(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			this.addSuccess(params.key ? params.key : '');
			this.drawList();
		}
		afterPostAddError(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			const key = params.key ? params.key : '';
			this.removeFromTray(key, {
				key: key
			});
			this.drawList();
		}
		afterPostUpdateError(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			const key = params.key ? params.key : '';
			this.removeFromTray(key, {
				key: key
			});
			this.drawList();
		}
	}

	class Post {
		static moveBottom() {
			window.scrollTo(0, document.body.scrollHeight);
		}
		static moveTop() {
			window.scrollTo(0, 0);
		}
		constructor(data) {
			this.logId = 0;
			this.entryType = '';
			this.useFollow = false;
			this.useTasks = false;
			this.perm = '';
			this.destinations = {};
			this.postId = 0;
			this.url = '';
			this.entityXmlId = '';
			this.readOnly = false;
			this.contentTypeId = '';
			this.contentId = 0;
			this.showFull = false;
			this.taskId = 0;
			this.taskData = null;
			this.calendarEventId = 0;
			this.init(data);
		}
		init(data) {
			const {
				entryType,
				useFollow,
				useTasks,
				perm,
				destinations,
				postId,
				url,
				entityXmlId,
				readOnly,
				contentTypeId,
				contentId,
				showFull,
				taskId,
				taskData,
				calendarEventId
			} = data;
			let {
				logId
			} = data;
			logId = parseInt(logId, 10);
			if (logId <= 0) {
				return;
			}
			this.logId = logId;
			this.postId = parseInt(postId, 10);
			this.contentId = parseInt(contentId, 10);
			this.taskId = parseInt(taskId, 10);
			this.calendarEventId = parseInt(calendarEventId, 10);
			this.useFollow = Boolean(useFollow);
			this.useTasks = Boolean(useTasks);
			this.readOnly = Boolean(readOnly);
			this.showFull = Boolean(showFull);
			if (main_core.Type.isStringFilled(entryType)) {
				this.entryType = entryType;
			}
			if (main_core.Type.isStringFilled(perm)) {
				this.perm = perm;
			}
			if (main_core.Type.isStringFilled(url)) {
				this.url = url;
			}
			if (main_core.Type.isStringFilled(entityXmlId)) {
				this.entityXmlId = entityXmlId;
			}
			if (main_core.Type.isStringFilled(contentTypeId)) {
				this.contentTypeId = contentTypeId;
			}
			if (main_core.Type.isStringFilled(taskData)) {
				try {
					this.taskData = JSON.parse(taskData);
				} catch {
					this.taskData = null;
				}
			}
			if (main_core.Type.isPlainObject(destinations)) {
				this.destinations = destinations;
			}
		}
		setFavorites(data) {
			if (this.logId <= 0) {
				return;
			}
			const {
				event
			} = data;
			let {
				node
			} = data;

			// for old versions without post menu in the feed
			if (!main_core.Type.isDomNode(node)) {
				node = document.getElementById(`log_entry_favorites_${this.logId}`);
			}
			if (main_core.Type.isDomNode(node)) {
				const oldValue = node.getAttribute('data-favorites') === 'Y' ? 'Y' : 'N';
				const newValue = oldValue === 'Y' ? 'N' : 'Y';

				// for old versions without post menu in the feed
				if (node.classList.contains('lenta-item-fav')) {
					if (oldValue === 'Y') {
						node.classList.remove('lenta-item-fav-active');
					} else {
						node.classList.add('lenta-item-fav-active');
					}
				}
				node.setAttribute('data-favorites', newValue);
				mobile_ajax.Ajax.runAction('socialnetwork.api.livefeed.changeFavorites', {
					data: {
						logId: this.logId,
						value: newValue
					},
					analyticsLabel: {
						b24statAction: newValue === 'Y' ? 'addFavorites' : 'removeFavorites',
						b24statContext: 'mobile'
					}
				}).then(response => {
					if (response.data.success) {
						if (newValue === 'Y') {
							FollowManagerInstance.setFollow({
								logId: this.logId,
								bOnlyOn: true,
								bRunEvent: true,
								bAjax: false
							});
						}

						// eslint-disable-next-line no-undef
						BXMobileApp.onCustomEvent('onLogEntryFavorites', {
							log_id: this.logId,
							page_id: main_core.Loc.getMessage('MSLPageId')
						}, true);
					} else {
						node.setAttribute('data-favorites', oldValue);
					}
				}, () => {
					node.setAttribute('data-favorites', oldValue);
				});
			}
			if (event instanceof Event) {
				event.preventDefault();
				event.stopPropagation();
			}
		}
		setPinned(data) {
			if (this.logId <= 0) {
				return;
			}
			const {
				menuNode,
				context
			} = data;
			if (main_core.Type.isDomNode(menuNode)) {
				const oldValue = menuNode.getAttribute('data-pinned') === 'Y' ? 'Y' : 'N';
				const newValue = oldValue === 'Y' ? 'N' : 'Y';
				menuNode.setAttribute('data-pinned', newValue);

				// eslint-disable-next-line no-undef
				BXMobileApp.onCustomEvent('Livefeed::showLoader', {}, true, true);
				const action = newValue === 'Y' ? 'socialnetwork.api.livefeed.logentry.pin' : 'socialnetwork.api.livefeed.logentry.unpin';
				mobile_ajax.Ajax.runAction(action, {
					data: {
						params: {
							logId: this.logId
						}
					},
					analyticsLabel: {
						b24statAction: newValue === 'Y' ? 'pinLivefeedEntry' : 'unpinLivefeedEntry',
						b24statContext: 'mobile'
					}
				}).then(response => {
					// eslint-disable-next-line no-undef
					BXMobileApp.onCustomEvent('Livefeed::hideLoader', {}, true, true);
					if (response.data.success) {
						// eslint-disable-next-line no-undef
						BXMobileApp.onCustomEvent('Livefeed.PinnedPanel::change', {
							logId: this.logId,
							value: newValue,
							postNode: menuNode.closest('.lenta-item'),
							pinActionContext: context
						}, true, true);
						// eslint-disable-next-line no-undef
						BXMobileApp.onCustomEvent('Livefeed.PostDetail::pinChanged', {
							logId: this.logId,
							value: newValue
						}, true, true);
					} else {
						menuNode.setAttribute('data-pinned', oldValue);
					}
				}, () => {
					// eslint-disable-next-line no-undef
					BXMobileApp.onCustomEvent('Livefeed::hideLoader', {}, true, true);
					menuNode.setAttribute('data-pinned', oldValue);
				});
			}
		}
		openDetail(params) {
			const {
				pathToEmptyPage,
				pathToCalendarEvent,
				pathToTasksRouter,
				event,
				focusComments,
				showFull
			} = params;
			if (!main_core.Type.isStringFilled(pathToEmptyPage)) {
				return;
			}
			if (this.taskId > 0 && BXMobileAppContext.getApiVersion() >= 31 && this.taskData) {
				// eslint-disable-next-line no-undef
				BXMobileApp.Events.postToComponent('taskbackground::task::open', [{
					id: this.taskId,
					taskId: this.taskId,
					title: 'TASK',
					taskInfo: {
						title: this.taskData.title,
						creatorIcon: this.taskData.creatorIcon,
						responsibleIcon: this.taskData.responsibleIcon
					}
				}, {
					taskId: this.taskId,
					getTaskInfo: true
				}]);
			} else {
				let path = pathToEmptyPage;
				if (this.calendarEventId > 0 && !focusComments && pathToCalendarEvent.length > 0) {
					path = pathToCalendarEvent.replace('#EVENT_ID#', this.calendarEventId);
				} else if (this.taskId > 0 && this.taskData && pathToTasksRouter.length > 0)
					// API version <= 31
					{
						path = `${pathToTasksRouter.replace('__ROUTE_PAGE__', 'view').replace('#USER_ID#', main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_CURRENT_USER_ID'))}&TASK_ID=${this.taskId}`;
					}

				// eslint-disable-next-line no-undef
				__MSLOpenLogEntryNew({
					path,
					log_id: this.logId,
					entry_type: this.entryType,
					use_follow: this.useFollow ? 'Y' : 'N',
					use_tasks: this.useTasks ? 'Y' : 'N',
					post_perm: this.perm,
					destinations: this.destinations,
					post_id: this.postId,
					post_url: this.url,
					entity_xml_id: this.entityXmlId,
					focus_comments: focusComments,
					focus_form: false,
					show_full: this.showFull || showFull,
					read_only: this.readOnly ? 'Y' : 'N',
					post_content_type_id: this.contentTypeId,
					post_content_id: this.contentId
				}, event);
			}
		}
		initDetailPin() {
			const menuNode = document.getElementById(`log-entry-menu-${this.logId}`);
			if (!menuNode) {
				return;
			}
			const postNode = menuNode.closest('.post-wrap');
			if (!postNode) {
				return;
			}
			const pinnedValue = menuNode.getAttribute('data-pinned');
			if (pinnedValue === 'Y') {
				postNode.classList.add('lenta-item-pin-active');
			} else {
				postNode.classList.remove('lenta-item-pin-active');
			}
		}
		expandText() {
			// eslint-disable-next-line no-undef
			oMSL.expandText(this.logId);
		}
	}

	class BlogPost {
		static delete(params) {
			const context = main_core.Type.isStringFilled(params.context) ? params.context : 'list';
			const postId = !main_core.Type.isUndefined(params.postId) ? parseInt(params.postId) : 0;
			if (postId <= 0) {
				return false;
			}
			app.confirm({
				title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DELETE_CONFIRM_TITLE'),
				text: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DELETE_CONFIRM_DESCRIPTION'),
				buttons: [main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DELETE_CONFIRM_BUTTON_OK'), main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DELETE_CONFIRM_BUTTON_CANCEL')],
				callback: btnNum => {
					if (parseInt(btnNum) !== 1) {
						return false;
					}
					app.showPopupLoader({
						text: ''
					});
					const actionUrl = main_core.Uri.addParam(`${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/ajax.php`, {
						b24statAction: 'deleteBlogPost',
						b24statContext: 'mobile'
					});
					mobile_ajax.Ajax.wrap({
						type: 'json',
						method: 'POST',
						url: actionUrl,
						data: {
							action: 'delete_post',
							mobile_action: 'delete_post',
							sessid: main_core.Loc.getMessage('bitrix_sessid'),
							site: main_core.Loc.getMessage('SITE_ID'),
							lang: main_core.Loc.getMessage('LANGUAGE_ID'),
							post_id: postId
						},
						processData: true,
						callback: response => {
							app.hidePopupLoader();
							if (!main_core.Type.isStringFilled(response.SUCCESS) || response.SUCCESS !== 'Y') {
								return;
							}
							BXMobileApp.onCustomEvent('onBlogPostDelete', {
								post_id: postId
							}, true, true);
							if (context === 'detail') {
								app.closeController({
									drop: true
								});
							}
						},
						callback_failure: () => {
							app.hidePopupLoader();
						}
					});
					return false;
				}
			});
		}
		static edit(params) {
			const postId = !main_core.Type.isUndefined(params.postId) ? parseInt(params.postId) : 0;
			if (postId <= 0) {
				return;
			}
			const pinnedContext = !main_core.Type.isUndefined(params.pinnedContext) ? !!params.pinnedContext : false;
			if (Application.getApiVersion() >= Instance.getApiVersion('layoutPostForm')) {
				PostFormManagerInstance.show({
					pageId: Instance.getPageId(),
					postId: postId
				});
			} else {
				this.getData({
					postId: postId,
					callback: postData => {
						PostFormOldManagerInstance.formParams = {};
						if (!main_core.Type.isUndefined(postData.PostPerm) && postData.PostPerm >= 'W') {
							const selectedDestinations = {
								a_users: [],
								b_groups: []
							};
							PostFormOldManagerInstance.setExtraDataArray({
								postId: postId,
								postAuthorId: postData.post_user_id,
								logId: postData.log_id,
								pinnedContext: pinnedContext
							});
							if (!main_core.Type.isUndefined(postData.PostDetailText)) {
								PostFormOldManagerInstance.setParams({
									messageText: postData.PostDetailText
								});
							}
							if (main_core.Type.isPlainObject(postData.PostDestination)) {
								for (const [key, value] of Object.entries(postData.PostDestination)) {
									if (main_core.Type.isStringFilled(postData.PostDestination[key].STYLE) && postData.PostDestination[key].STYLE === 'all-users') {
										PostFormOldManagerInstance.addDestination(selectedDestinations, {
											type: 'UA'
										});
									} else if (main_core.Type.isStringFilled(postData.PostDestination[key].TYPE) && ['U', 'SG'].includes(postData.PostDestination[key].TYPE)) {
										PostFormOldManagerInstance.addDestination(selectedDestinations, {
											type: postData.PostDestination[key].TYPE,
											id: postData.PostDestination[key].ID,
											name: main_core.Text.decode(postData.PostDestination[key].TITLE)
										});
									}
								}
							}
							if (!main_core.Type.isUndefined(postData.PostDestinationHidden)) {
								PostFormOldManagerInstance.setExtraData({
									hiddenRecipients: postData.PostDestinationHidden
								});
							}
							PostFormOldManagerInstance.setParams({
								selectedRecipients: selectedDestinations
							});
							if (!main_core.Type.isUndefined(postData.PostFiles)) {
								PostFormOldManagerInstance.setParams({
									messageFiles: postData.PostFiles
								});
							}
							if (!main_core.Type.isUndefined(postData.PostUFCode)) {
								PostFormOldManagerInstance.setExtraData({
									messageUFCode: postData.PostUFCode
								});
							}
							app.exec('showPostForm', PostFormOldManagerInstance.show());
						}
					}
				});
			}
		}
		static getData(params) {
			const postId = !main_core.Type.isUndefined(params.postId) ? parseInt(params.postId) : 0;
			if (postId <= 0) {
				return;
			}
			const callbackFunction = main_core.Type.isFunction(params.callback) ? params.callback : null;
			if (main_core.Type.isNull(callbackFunction)) {
				return;
			}
			const result = {};
			if (postId > 0) {
				app.showPopupLoader();
				mobile_ajax.Ajax.wrap({
					type: 'json',
					method: 'POST',
					url: `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/ajax.php`,
					processData: true,
					data: {
						action: 'get_blog_post_data',
						mobile_action: 'get_blog_post_data',
						sessid: main_core.Loc.getMessage('bitrix_sessid'),
						site: main_core.Loc.getMessage('SITE_ID'),
						lang: main_core.Loc.getMessage('LANGUAGE_ID'),
						post_id: postId,
						nt: main_core.Loc.getMessage('MSLNameTemplate'),
						sl: main_core.Loc.getMessage('MSLShowLogin')
					},
					callback: data => {
						app.hidePopupLoader();
						result.id = postId;
						if (!main_core.Type.isUndefined(data.log_id) && parseInt(data.log_id) > 0) {
							result.log_id = data.log_id;
						}
						if (!main_core.Type.isUndefined(data.post_user_id) && parseInt(data.post_user_id) > 0) {
							result.post_user_id = data.post_user_id;
						}
						if (!main_core.Type.isUndefined(data.PostPerm)) {
							result.PostPerm = data.PostPerm;
						}
						if (!main_core.Type.isUndefined(data.PostDestination)) {
							result.PostDestination = data.PostDestination;
						}
						if (!main_core.Type.isUndefined(data.PostDestinationHidden)) {
							result.PostDestinationHidden = data.PostDestinationHidden;
						}
						if (!main_core.Type.isUndefined(data.PostDetailText)) {
							result.PostDetailText = data.PostDetailText;
						}
						if (main_core.Type.isUndefined(data.PostFiles)) {
							result.PostFiles = data.PostFiles;
						}
						if (!main_core.Type.isUndefined(data.PostBackgroundCode)) {
							result.PostBackgroundCode = data.PostBackgroundCode;
						}
						if (!main_core.Type.isUndefined(data.PostUFCode)) {
							result.PostUFCode = data.PostUFCode;
						}
						callbackFunction(result);
					},
					callback_failure: () => {
						app.hidePopupLoader();
					}
				});
			}
		}
	}

	class PostMenu {
		init(data) {
			this.iconUrlFolderPath = '/bitrix/templates/mobile_app/images/lenta/menu/';
			this.sectionCode = 'defaultSection';
			this.logId = parseInt(data.logId, 10);
			this.postId = parseInt(data.postId, 10);
			this.postPerms = main_core.Type.isStringFilled(data.postPerms) ? data.postPerms : 'R';
			this.pageId = data.pageId;
			this.contentTypeId = main_core.Type.isStringFilled(data.contentTypeId) ? data.contentTypeId : null;
			this.contentId = main_core.Type.isInteger(data.contentId) ? data.contentId : 0;
			this.useShare = Boolean(data.useShare) && this.postId > 0;
			this.useFavorites = Boolean(data.useFavorites) && this.logId > 0;
			this.useFollow = Boolean(data.useFollow) && this.logId > 0;
			this.usePinned = Boolean(data.usePinned) && this.logId > 0;
			this.useTasks = main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_USE_TASKS') === 'Y';
			this.useRefreshComments = Boolean(data.useRefreshComments);
			this.favoritesValue = Boolean(data.favoritesValue);
			this.followValue = Boolean(data.followValue);
			this.pinnedValue = Boolean(data.pinnedValue);
			this.target = main_core.Type.isDomNode(data.target) ? data.target : null;
			this.context = main_core.Type.isStringFilled(data.context) ? data.context : 'list';
		}
		getMenuItems() {
			const result = [];
			if (this.usePinned) {
				result.push({
					id: 'pinned',
					title: main_core.Loc.getMessage(`MOBILE_EXT_LIVEFEED_POST_MENU_PINNED_${this.pinnedValue ? 'Y' : 'N'}`),
					iconUrl: this.iconUrlFolderPath + (this.pinnedValue ? 'unpin.png' : 'pin.png'),
					sectionCode: this.sectionCode,
					action: () => {
						const postInstance = new Post({
							logId: this.logId
						});
						return postInstance.setPinned({
							menuNode: this.target,
							context: this.context
						});
					}
				});
			}
			if (this.useShare) {
				var selectedDestinations = {
					a_users: [],
					b_groups: []
				};
				if (selectedDestinations.a_users.length > 0 || selectedDestinations.b_groups.length > 0) {
					result.push({
						id: 'sharePost',
						title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_SHARE'),
						iconName: 'add',
						iconUrl: `${this.iconUrlFolderPath}n_plus.png`,
						sectionCode: this.sectionCode,
						action: () => {
							app.openTable({
								callback: () => {
									oMSL.shareBlogPost();
								},
								url: `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/index.php?mobile_action=${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_CURRENT_EXTRANET_SITE') === 'Y' ? 'get_group_list' : 'get_usergroup_list'}&feature=blog`,
								markmode: true,
								multiple: true,
								return_full_mode: true,
								user_all: true,
								showtitle: true,
								modal: true,
								selected: selectedDestinations,
								alphabet_index: true,
								okname: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SHARE_TABLE_BUTTON_OK'),
								cancelname: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SHARE_TABLE_BUTTON_CANCEL'),
								outsection: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DEST_TO_ALL_DENIED') !== 'Y'
							});
						},
						arrowFlag: false
					});
				}
			}
			if (this.postId > 0 && this.postPerms === 'W') {
				result.push({
					id: 'edit',
					title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_EDIT'),
					iconUrl: `${this.iconUrlFolderPath}edit.png`,
					sectionCode: this.sectionCode,
					action: () => {
						BlogPost.edit({
							feedId: window.LiveFeedID,
							postId: this.postId,
							pinnedContext: Boolean(this.pinnedValue)
						});
					},
					arrowFlag: false,
					feature: 'edit'
				}, {
					id: 'delete',
					title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_DELETE'),
					iconUrl: `${this.iconUrlFolderPath}delete.png`,
					sectionCode: this.sectionCode,
					action: () => {
						BlogPost.delete({
							postId: this.postId,
							context: this.context
						});
					},
					arrowFlag: false
				});
			}
			if (this.useFavorites) {
				result.push({
					id: 'favorites',
					title: main_core.Loc.getMessage(`MOBILE_EXT_LIVEFEED_POST_MENU_FAVORITES_${this.favoritesValue ? 'Y' : 'N'}`),
					iconUrl: this.favoritesValue ? `${this.iconUrlFolderPath}unfavorite.png` : `${this.iconUrlFolderPath}favorite.png`,
					sectionCode: this.sectionCode,
					action: () => {
						const postInstance = new Post({
							logId: this.logId
						});
						return postInstance.setFavorites({
							node: this.target
						});
					},
					arrowFlag: false,
					feature: 'favorites'
				});
			}
			if (this.useFollow) {
				result.push({
					id: 'follow',
					title: main_core.Loc.getMessage(`MOBILE_EXT_LIVEFEED_POST_MENU_FOLLOW_${this.followValue ? 'Y' : 'N'}`),
					iconUrl: this.followValue ? `${this.iconUrlFolderPath}watch.png` : `${this.iconUrlFolderPath}unwatch.png`,
					sectionCode: this.sectionCode,
					action: () => {
						FollowManagerInstance.setFollow({
							logId: this.logId,
							menuNode: this.target,
							pageId: this.pageId,
							bOnlyOn: false,
							bAjax: true,
							bRunEvent: true
						});
					},
					arrowFlag: false
				});
			}
			if (this.useRefreshComments) {
				result.push({
					id: 'refreshPostComments',
					title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_REFRESH_COMMENTS'),
					iconUrl: `${this.iconUrlFolderPath}n_refresh.png`,
					action: () => {
						if (oMSL.bDetailEmptyPage) {
							// get comments on refresh from detail page menu
							CommentsInstance.getComments({
								ts: oMSL.iDetailTs,
								bPullDown: true,
								obFocus: {
									form: false
								}
							});
						} else {
							document.location.reload(true);
						}
					},
					arrowFlag: false
				});
			}
			if (main_core.Type.isStringFilled(this.contentTypeId) && this.contentId > 0) {
				result.push({
					id: 'getPostLink',
					title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_GET_LINK'),
					iconUrl: `${this.iconUrlFolderPath}link.png`,
					sectionCode: this.sectionCode,
					action: () => {
						oMSL.copyPostLink({
							contentTypeId: this.contentTypeId,
							contentId: this.contentId
						});
					},
					arrowFlag: false
				});
				if (this.useTasks && this.logId > 0) {
					result.push({
						id: 'createTask',
						title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_CREATE_TASK'),
						iconUrl: `${this.iconUrlFolderPath}task.png`,
						sectionCode: this.sectionCode,
						action: () => {
							oMSL.createTask({
								entityType: this.contentTypeId,
								entityId: this.contentId,
								logId: this.logId
							});
							ui_analytics.sendData({
								tool: 'tasks',
								category: 'task_operations',
								event: 'task_create',
								type: 'task',
								c_section: 'feed',
								c_element: 'create_button'
							});
							return false;
						},
						arrowFlag: false
					});
				}
			}
			return result;
		}
	}

	class PageMenu {
		constructor() {
			this.type = 'list';
			this.listPageMenuItems = [];
			this.detailPageMenuItems = [];
		}
		init(data) {
			this.type = data.type === 'detail' ? 'detail' : 'list';
			const menuItems = this.getPageMenuItems();
			const title = this.type === 'detail' ? main_core.Type.isStringFilled(main_core.Loc.getMessage('MSLLogEntryTitle')) ? main_core.Loc.getMessage('MSLLogEntryTitle') : '' : main_core.Type.isStringFilled(main_core.Loc.getMessage('MSLLogTitle')) ? main_core.Loc.getMessage('MSLLogTitle') : '';
			if (menuItems.length > 0) {
				if (BXMobileAppContext.getApiVersion() >= Instance.getApiVersion('pageMenu')) {
					this.initPagePopupMenu();
				} else {
					app.menuCreate({
						items: menuItems
					});
					BXMobileApp.UI.Page.TopBar.title.setCallback(() => {
						app.menuShow();
					});
				}
			} else if (BXMobileAppContext.getApiVersion() < Instance.getApiVersion('pageMenu')) {
				BXMobileApp.UI.Page.TopBar.title.setCallback("");
			}
			BXMobileApp.UI.Page.TopBar.title.setText(title);
			BXMobileApp.UI.Page.TopBar.title.show();
		}
		initPagePopupMenu() {
			if (BXMobileAppContext.getApiVersion() < Instance.getApiVersion('pageMenu')) {
				return;
			}
			const buttons = [];
			if (!oMSL.logId) {
				buttons.push({
					type: 'search',
					callback: function () {
						app.exec("showSearchBar");
					}
				});
			}
			var menuItems = this.getPageMenuItems(this.type);
			if (BX.type.isArray(menuItems) && menuItems.length > 0) {
				buttons.push({
					type: 'more',
					callback: () => {
						this.showPageMenu(this.type);
					}
				});
			}
			app.exec('setRightButtons', {
				items: buttons
			});
		}
		showPageMenu() {
			if (this.type === 'detail') {
				this.detailPageMenuItems = this.buildDetailPageMenu(oMSL.menuData);
			}
			const menuItems = this.getPageMenuItems();
			if (menuItems.length <= 0) {
				return;
			}
			const popupMenuItems = [];
			const popupMenuActions = {};
			menuItems.forEach(menuItem => {
				popupMenuItems.push({
					id: menuItem.id,
					title: menuItem.name,
					iconUrl: main_core.Type.isStringFilled(menuItem.image) ? menuItem.image : '',
					iconName: main_core.Type.isStringFilled(menuItem.iconName) ? menuItem.iconName : '',
					sectionCode: 'defaultSection'
				});
				popupMenuActions[menuItem.id] = menuItem.action;
			});
			app.exec('setPopupMenuData', {
				items: popupMenuItems,
				sections: [{
					id: 'defaultSection'
				}],
				callback: event => {
					if (event.eventName === 'onDataSet') {
						app.exec('showPopupMenu');
					} else if (event.eventName === 'onItemSelected' && main_core.Type.isPlainObject(event.item) && main_core.Type.isStringFilled(event.item.id) && main_core.Type.isFunction(popupMenuActions[event.item.id])) {
						popupMenuActions[event.item.id]();
					}
				}
			});
		}
		getPageMenuItems() {
			return this.type === 'detail' ? this.detailPageMenuItems : this.listPageMenuItems;
		}
		buildDetailPageMenu(data) {
			var menuNode = null;
			if (BXMobileAppContext.getApiVersion() >= Instance.getApiVersion('pageMenu')) {
				menuNode = document.getElementById(`log-entry-menu-${Instance.getLogId()}`);
			}
			PostMenuInstance.init({
				logId: Instance.getLogId(),
				postId: parseInt(data.post_id),
				postPerms: data.post_perm,
				useShare: data.entry_type === 'blog',
				useFavorites: menuNode && menuNode.getAttribute('data-use-favorites') === 'Y',
				useFollow: data.read_only !== 'Y',
				usePinned: Instance.getLogId() > 0,
				useRefreshComments: true,
				favoritesValue: menuNode && menuNode.getAttribute('data-favorites') === 'Y',
				followValue: FollowManagerInstance.getFollowValue(),
				pinnedValue: menuNode && menuNode.getAttribute('data-pinned') === 'Y',
				contentTypeId: data.post_content_type_id,
				contentId: parseInt(data.post_content_id),
				target: menuNode,
				context: 'detail'
			});
			return PostMenuInstance.getMenuItems().map(item => {
				item.name = item.title;
				item.image = item.iconUrl;
				delete item.title;
				delete item.iconUrl;
				return item;
			});
		}
	}

	class PostFormManager {
		constructor() {}
		show(params) {
			let postData = {
				type: params.type ? params.type : 'post',
				groupId: params.groupId ? parseInt(params.groupId) : 0,
				postId: params.postId ? parseInt(params.postId) : 0,
				pageId: main_core.Type.isStringFilled(params.pageId) ? params.pageId : ''
			};
			this.getDatabaseData(postData).then(postData => {
				return this.getWorkgroupData(postData);
			}).then(postData => {
				return this.getPostData(postData);
			}).then(postData => {
				return this.processPostData(postData);
			}).then(postData => {
				app.exec("openComponent", {
					name: "JSStackComponent",
					componentCode: "livefeed.postform",
					scriptPath: BX.message('MOBILE_EXT_LIVEFEED_COMPONENT_URL'),
					params: {
						'SERVER_NAME': BX.message('MOBILE_EXT_LIVEFEED_SERVER_NAME'),
						'DESTINATION_LIST': Instance.getOption('destinationList', {}),
						'DESTINATION_TO_ALL_DENY': Instance.getOption('destinationToAllDeny', false),
						'DESTINATION_TO_ALL_DEFAULT': Instance.getOption('destinationToAllDefault', true),
						'MODULE_DISK_INSTALLED': BX.message('MOBILE_EXT_LIVEFEED_DISK_INSTALLED') == 'Y' ? 'Y' : 'N',
						'MODULE_WEBDAV_INSTALLED': BX.message('MOBILE_EXT_LIVEFEED_WEBDAV_INSTALLED') == 'Y' ? 'Y' : 'N',
						'MODULE_VOTE_INSTALLED': BX.message('MOBILE_EXT_LIVEFEED_VOTE_INSTALLED') == 'Y' ? 'Y' : 'N',
						'USE_IMPORTANT': BX.message('MOBILE_EXT_LIVEFEED_USE_IMPORTANT') === 'N' ? 'N' : 'Y',
						'FILE_ATTACH_PATH': BX.message('MOBILE_EXT_LIVEFEED_FILE_ATTACH_PATH'),
						'BACKGROUND_IMAGES_DATA': Instance.getOption('backgroundImagesData', {}),
						'BACKGROUND_COMMON': Instance.getOption('backgroundCommon', {}),
						'MEDALS_LIST': Instance.getOption('medalsList', {}),
						'IMPORTANT_DATA': Instance.getOption('importantData', {}),
						'USER_FOLDER_FOR_SAVED_FILES': BX.message('MOBILE_EXT_UTILS_USER_FOLDER_FOR_SAVED_FILES'),
						'MAX_UPLOAD_CHUNK_SIZE': BX.message('MOBILE_EXT_UTILS_MAX_UPLOAD_CHUNK_SIZE'),
						'POST_FILE_UF_CODE': BX.message('MOBILE_EXT_LIVEFEED_POST_FILE_UF_CODE'),
						'POST_FORM_DATA': Instance.getOption('postFormData', {}),
						'POST_DATA': postData,
						'DEVICE_WIDTH': BX.message('MOBILE_EXT_LIVEFEED_DEVICE_WIDTH'),
						'DEVICE_HEIGHT': BX.message('MOBILE_EXT_LIVEFEED_DEVICE_HEIGHT'),
						'DEVICE_RATIO': BX.message('MOBILE_EXT_LIVEFEED_DEVICE_RATIO')
					},
					rootWidget: {
						name: "layout",
						settings: {
							objectName: "postFormLayoutWidget",
							modal: true
						}
					}
				}, false);
			});
		}
		getDatabaseData(postData) {
			const promise = new Promise((resolve, reject) => {
				const postId = parseInt(postData.postId);
				if (postId > 0) {
					resolve(postData);
					return;
				}
				DatabaseUnsentPostInstance.load({
					onLoad: data => {
						if (data.contentType !== postData.type) {
							resolve(postData);
							return;
						}
						postData.groupId = 0;
						if (!main_core.Type.isPlainObject(postData.post)) {
							postData.post = {};
						}
						if (main_core.Type.isStringFilled(data.POST_TITLE)) {
							postData.post.PostTitle = data.POST_TITLE;
						}
						if (main_core.Type.isStringFilled(data.POST_MESSAGE)) {
							postData.post.PostDetailText = data.POST_MESSAGE;
						}
						if (main_core.Type.isArrayFilled(data.DEST) && main_core.Type.isPlainObject(data.DEST_DATA)) {
							postData.post.PostDestination = [];
							const patterns = [{
								pattern: /^SG(\d+)$/i,
								style: 'sonetgroups'
							}, {
								pattern: /^U(\d+|A)$/i,
								style: 'users'
							}, {
								pattern: /^DR(\d+)$/i,
								style: 'department'
							}];
							data.DEST.forEach(item => {
								let id = null;
								let style = null;
								for (let i = 0; i < patterns.length; i++) {
									const matches = item.match(patterns[i].pattern);
									if (matches) {
										id = matches[1];
										style = item === 'UA' ? 'all-users' : patterns[i].style;
										break;
									}
								}
								if (!main_core.Type.isNull(id)) {
									postData.post.PostDestination.push({
										STYLE: style,
										ID: id,
										TITLE: main_core.Type.isPlainObject(data.DEST_DATA[item]) && main_core.Type.isStringFilled(data.DEST_DATA[item].title) ? data.DEST_DATA[item].title : ''
									});
								}
							});
						}
						if (main_core.Type.isStringFilled(data.BACKGROUND_CODE)) {
							postData.post.PostBackgroundCode = data.BACKGROUND_CODE;
						}
						if (data.IMPORTANT === 'Y') {
							postData.post.PostImportantData = {
								value: 'Y'
							};
							if (main_core.Type.isStringFilled(data.IMPORTANT_DATE_END)) {
								postData.post.PostImportantData.endDate = Date.parse(data.IMPORTANT_DATE_END) / 1000;
							}
						}
						if (main_core.Type.isStringFilled(data.GRATITUDE_MEDAL)) {
							postData.post.PostGratitudeData = {
								gratitude: data.GRATITUDE_MEDAL,
								employees: []
							};
							if (Array.isArray(data.GRATITUDE_EMPLOYEES) && main_core.Type.isPlainObject(data.GRATITUDE_EMPLOYEES_DATA)) {
								data.GRATITUDE_EMPLOYEES.forEach(userId => {
									const userData = data.GRATITUDE_EMPLOYEES_DATA[userId];
									if (!main_core.Type.isPlainObject(userData)) {
										return;
									}
									postData.post.PostGratitudeData.employees.push({
										id: userData.id,
										imageUrl: main_core.Type.isStringFilled(userData.imageUrl) ? userData.imageUrl : '',
										title: main_core.Type.isStringFilled(userData.title) ? userData.title : '',
										subtitle: main_core.Type.isStringFilled(userData.subtitle) ? userData.subtitle : ''
									});
								});
							}
						}
						const voteId = 'n0';
						const dataKey = 'UF_BLOG_POST_VOTE_' + voteId + '_DATA';
						if (data.UF_BLOG_POST_VOTE === voteId && main_core.Type.isPlainObject(data[dataKey]) && Array.isArray(data[dataKey].QUESTIONS)) {
							postData.post.PostVoteData = {
								questions: data[dataKey].QUESTIONS.map(question => {
									const result = {
										value: question.QUESTION,
										allowMultiSelect: question.FIELD_TYPE == 1 ? 'Y' : 'N',
										answers: []
									};
									if (Array.isArray(question.ANSWERS)) {
										result.answers = question.ANSWERS.map(answer => {
											return {
												value: answer.MESSAGE
											};
										});
									}
									return result;
								})
							};
						}
						resolve(postData);
					},
					onEmpty: () => {
						resolve(postData);
					}
				}, postData.groupId);
			});
			promise.catch(error => {
				console.error(error);
			});
			return promise;
		}
		getWorkgroupData(postData) {
			const groupId = parseInt(postData.groupId);
			const promise = new Promise((resolve, reject) => {
				if (groupId <= 0) {
					resolve(postData);
					return;
				}
				let promiseData = {
					resolve: resolve,
					reject: reject
				};
				const currentDateTime = new Date();
				const returnEventName = 'Livefeed::returnWorkgroupData_' + currentDateTime.getTime();
				BXMobileApp.addCustomEvent(returnEventName, function (result) {
					if (result.success) {
						this.resolve(Object.assign(postData, {
							group: {
								ID: parseInt(result.groupData.ID),
								NAME: result.groupData.NAME
								//							DESCRIPTION: result.groupData.DESCRIPTION
							}
						}));
					} else {
						this.reject();
					}
				}.bind(promiseData));
				BXMobileApp.onCustomEvent('Livefeed::getWorkgroupData', {
					groupId: groupId,
					returnEventName: returnEventName
				}, true);
			});
			promise.catch(error => {
				console.error(error);
			});
			return promise;
		}
		getPostData(postData) {
			const postId = parseInt(postData.postId);
			const promise = new Promise((resolve, reject) => {
				if (postId <= 0) {
					resolve(postData);
					return;
				}
				let promiseData = {
					resolve: resolve,
					reject: reject
				};
				const currentDateTime = new Date();
				const returnEventName = 'Livefeed::returnPostFullData_' + currentDateTime.getTime();
				BXMobileApp.addCustomEvent(returnEventName, function (result) {
					if (result.success) {
						this.resolve(Object.assign(postData, {
							post: result.postData
						}));
					} else {
						this.reject();
					}
				}.bind(promiseData));
				BXMobileApp.onCustomEvent('Livefeed::getPostFullData', {
					postId: postId,
					returnEventName: returnEventName
				}, true);
			});
			promise.catch(error => {
				console.error(error);
			});
			return promise;
		}
		processPostData(postData) {
			parseInt(postData.postId);
			const promise = new Promise((resolve, reject) => {
				if (main_core.Type.isPlainObject(postData.post)) {
					if (main_core.Type.isArray(postData.post.PostDestination)) {
						postData.recipients = {};
						postData.post.PostDestination.forEach(item => {
							let key = null;
							let code = null;
							switch (item.STYLE) {
								case 'users':
									key = 'users';
									code = item.ID;
									break;
								case 'all-users':
									key = 'users';
									code = 'A';
									break;
								case 'sonetgroups':
									key = 'groups';
									code = item.ID;
									break;
								case 'department':
									key = 'departments';
									code = item.ID;
									break;
							}
							if (key) {
								if (!main_core.Type.isArray(postData.recipients[key])) {
									postData.recipients[key] = [];
								}
								postData.recipients[key].push({
									id: code,
									title: item.TITLE,
									shortTitle: main_core.Type.isStringFilled(item.SHORT_TITLE) ? item.SHORT_TITLE : item.TITLE,
									avatar: main_core.Type.isStringFilled(item.AVATAR) ? item.AVATAR : ''
								});
							}
						});
					}
					if (main_core.Type.isArray(postData.post.PostDestinationHidden)) {
						postData.hiddenRecipients = [];
						postData.post.PostDestinationHidden.forEach(item => {
							postData.hiddenRecipients.push(item.TYPE + item.ID);
						});
					}
				} else if (main_core.Type.isPlainObject(postData.group)) {
					postData.recipients = {
						groups: [{
							id: postData.group.ID,
							title: postData.group.NAME
						}]
					};
				}
				resolve(postData);
			});
			promise.catch(error => {
				console.error(error);
			});
			return promise;
		}
	}

	class PostFormOldManager {
		constructor() {
			this.postFormParams = {};
			this.postFormExtraData = {};
		}
		setExtraDataArray(extraData) {
			let ob = null;
			for (const [key, value] of Object.entries(extraData)) {
				if (extraData.hasOwnProperty(key)) {
					ob = {};
					ob[key] = value;
					this.setExtraData(ob);
				}
			}
		}
		setExtraData(params) {
			if (!main_core.Type.isPlainObject(params)) {
				return;
			}
			for (const [key, value] of Object.entries(params)) {
				if (key == 'hiddenRecipients' || key == 'logId' || key == 'postId' || key == 'postAuthorId' || key == 'messageUFCode' || key == 'commentId' || key == 'commentType' || key == 'nodeId' || key == 'pinnedContext') {
					this.postFormExtraData[key] = value;
				}
			}
		}
		getExtraData() {
			return this.postFormExtraData;
		}
		setParams(params) {
			if (!main_core.Type.isPlainObject(params)) {
				return;
			}
			for (const [key, value] of Object.entries(params)) {
				if (['selectedRecipients', 'messageText', 'messageFiles'].indexOf(key) !== -1) {
					this.postFormParams[key] = value;
				}
			}
		}
		addDestination(selectedDestinations, params) {
			if (!main_core.Type.isPlainObject(params) || !main_core.Type.isStringFilled(params.type)) {
				return;
			}
			let searchRes = null;
			if (params.type === 'UA') {
				searchRes = selectedDestinations.a_users.some(this.findDestinationCallBack, {
					value: 0
				});
				if (!searchRes) {
					selectedDestinations.a_users.push({
						id: 0,
						name: main_core.Loc.getMessage('MSLPostDestUA'),
						bubble_background_color: '#A7F264',
						bubble_text_color: '#54901E'
					});
				}
			} else if (params.type === 'U') {
				searchRes = selectedDestinations.a_users.some(this.findDestinationCallBack, {
					value: params.id
				});
				if (!searchRes) {
					selectedDestinations.a_users.push({
						id: params.id,
						name: params.name,
						bubble_background_color: '#BCEDFC',
						bubble_text_color: '#1F6AB5'
					});
				}
			} else if (params.type === 'SG') {
				searchRes = selectedDestinations.b_groups.some(this.findDestinationCallBack, {
					value: params.id
				});
				if (!searchRes) {
					selectedDestinations.b_groups.push({
						id: params.id,
						name: params.name,
						bubble_background_color: '#FFD5D5',
						bubble_text_color: '#B54827'
					});
				}
			}
		}
		findDestinationCallBack(element, index, array) {
			return element.id == this.value;
		}
		show(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			const entityType = main_core.Type.isStringFilled(params.entityType) ? params.entityType : 'post';
			const extraData = this.getExtraData();
			const postFormParams = {
				attachButton: this.getAttachButton(),
				mentionButton: this.getMentionButton(),
				attachFileSettings: this.getAttachFileSettings(),
				extraData: extraData ? extraData : {},
				smileButton: {},
				supportLocalFilesInText: entityType === 'post',
				okButton: {
					callback: data => {
						if (!main_core.Type.isStringFilled(data.text)) {
							return;
						}
						const postData = this.buildRequestStub({
							type: entityType,
							extraData: data.extraData,
							text: this.parseMentions(data.text),
							pinnedContext: main_core.Type.isStringFilled(data.extraData.pinnedContext) && data.extraData.pinnedContext === 'YES'
						});
						const ufCode = data.extraData.messageUFCode;
						this.buildFiles(postData, data.attachedFiles, {
							ufCode: ufCode
						}).then(() => {
							if (entityType !== 'post') {
								return;
							}
							this.buildDestinations(postData, data.selectedRecipients, main_core.Type.isPlainObject(data.extraData) && !main_core.Type.isUndefined(data.extraData.hiddenRecipients) ? data.extraData.hiddenRecipients : [], {});
							if (!postData.postVirtualId) {
								return;
							}
							postData.ufCode = ufCode;
							postData.contentType = 'post';
							oMSL.initPostForm({
								groupId: params.groupId ? params.groupId : null
							});
							BXMobileApp.onCustomEvent('Livefeed.PublicationQueue::setItem', {
								key: postData.postVirtualId,
								pinnedContext: !!postData.pinnedContext,
								item: postData,
								pageId: Instance.getPageId(),
								groupId: params.groupId ? params.groupId : null
							}, true);
						}, () => {});
					},
					name: main_core.Loc.getMessage('MSLPostFormSend')
				},
				cancelButton: {
					callback: () => {
						oMSL.initPostForm({
							groupId: params.groupId ? params.groupId : null
						});
					},
					name: main_core.Loc.getMessage('MSLPostFormCancel')
				}
			};
			if (!main_core.Type.isUndefined(this.postFormParams.messageText)) {
				postFormParams.message = {
					text: this.postFormParams.messageText
				};
			}
			if (!main_core.Type.isUndefined(this.postFormParams.messageFiles)) {
				postFormParams.attachedFiles = this.postFormParams.messageFiles;
			}
			if (entityType === 'post') {
				postFormParams.recipients = {
					dataSource: this.getRecipientsDataSource()
				};
				if (!main_core.Type.isUndefined(this.postFormParams.selectedRecipients)) {
					postFormParams.recipients.selectedRecipients = this.postFormParams.selectedRecipients;
				}
				if (!main_core.Type.isUndefined(this.postFormParams.backgroundCode)) {
					postFormParams.backgroundCode = this.postFormParams.backgroundCode;
				}
			}
			return postFormParams;
		}
		getAttachButton() {
			const attachButtonItems = [];
			if (main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DISK_INSTALLED') === 'Y' || main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_WEBDAV_INSTALLED') === 'Y') {
				const diskAttachParams = {
					id: 'disk',
					name: main_core.Loc.getMessage('MSLPostFormDisk'),
					dataSource: {
						multiple: 'NO',
						url: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DISK_INSTALLED') === 'Y' ? `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/?mobile_action=disk_folder_list&type=user&path=%2F&entityId=${main_core.Loc.getMessage('USER_ID')}` : `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/webdav/user/${main_core.Loc.getMessage('USER_ID')}/`
					}
				};
				const tableSettings = {
					searchField: 'YES',
					showtitle: 'YES',
					modal: 'YES',
					name: main_core.Loc.getMessage('MSLPostFormDiskTitle')
				};

				//FIXME temporary workaround
				if (window.platform === 'ios') {
					diskAttachParams.dataSource.table_settings = tableSettings;
				} else {
					diskAttachParams.dataSource.TABLE_SETTINGS = tableSettings;
				}
				attachButtonItems.push(diskAttachParams);
			}
			attachButtonItems.push({
				id: 'mediateka',
				name: main_core.Loc.getMessage('MSLPostFormPhotoGallery')
			});
			attachButtonItems.push({
				id: 'camera',
				name: main_core.Loc.getMessage('MSLPostFormPhotoCamera')
			});
			return {
				items: attachButtonItems
			};
		}
		getMentionButton() {
			return {
				dataSource: {
					return_full_mode: 'YES',
					outsection: 'NO',
					okname: main_core.Loc.getMessage('MSLPostFormTableOk'),
					cancelname: main_core.Loc.getMessage('MSLPostFormTableCancel'),
					multiple: 'NO',
					alphabet_index: 'YES',
					url: `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/index.php?mobile_action=get_user_list&use_name_format=Y`
				}
			};
		}
		getAttachFileSettings() {
			return {
				resize: [40, 1, 1, 1000, 1000, 0, 2, false, true, false, null, 0],
				saveToPhotoAlbum: true
			};
		}
		buildRequestStub(params) {
			let request = null;
			if (params.type === 'post') {
				request = {
					ACTION: 'ADD_POST',
					AJAX_CALL: 'Y',
					PUBLISH_STATUS: 'P',
					is_sent: 'Y',
					apply: 'Y',
					sessid: main_core.Loc.getMessage('bitrix_sessid'),
					POST_MESSAGE: params.text,
					decode: 'Y',
					SPERM: {},
					SPERM_NAME: {},
					MOBILE: 'Y',
					PARSE_PREVIEW: 'Y'
				};
				if (!main_core.Type.isUndefined(params.extraData.postId) && parseInt(params.extraData.postId) > 0) {
					request.post_id = parseInt(params.extraData.postId);
					request.post_user_id = parseInt(params.extraData.postAuthorId);
					request.pinnedContext = !!params.pinnedContext;
					request.ACTION = 'EDIT_POST';
					if (!main_core.Type.isUndefined(params.extraData.logId) && parseInt(params.extraData.logId) > 0) {
						request.log_id = parseInt(params.extraData.logId);
					}
				}
			} else if (params.type === 'comment' && !main_core.Type.isUndefined(params.extraData.commentId) && parseInt(params.extraData.commentId) > 0 && main_core.Type.isStringFilled(params.extraData.commentType)) {
				request = {
					action: 'EDIT_COMMENT',
					text: this.parseMentions(params.text),
					commentId: parseInt(params.extraData.commentId),
					nodeId: params.extraData.nodeId,
					sessid: main_core.Loc.getMessage('bitrix_sessid')
				};
				if (params.extraData.commentType === 'blog') {
					request.comment_post_id = null;
				}
			}
			return request;
		}
		parseMentions(text) {
			let parsedText = text;
			if (typeof oMSL.arMention != 'undefined') {
				for (const [key, value] of Object.entries(oMSL.arMention)) {
					parsedText = parsedText.replace(new RegExp(key, 'g'), value);
				}
				oMSL.arMention = {};
				oMSL.commentTextCurrent = '';
			}
			return parsedText;
		}
		buildFiles(postData, attachedFiles, params) {
			const promise = new Promise((resolve, reject) => {
				const ufCode = params.ufCode;
				postData.postVirtualId = parseInt(Math.random() * 100000);
				postData.tasksList = [];
				if (main_core.Type.isArray(attachedFiles) && attachedFiles.length > 0) {
					let readedFileCount = 0;
					const fileTotal = attachedFiles.length;
					const fileCountIncrement = () => {
						readedFileCount++;
						if (readedFileCount >= fileTotal) {
							this.postProgressingFiles(postData, attachedFiles, params);
							resolve();
						}
					};
					const uploadTasks = [];
					attachedFiles.forEach(fileData => {
						const isFileFromBitrix24Disk = !main_core.Type.isUndefined(fileData.VALUE) // Android
						|| !main_core.Type.isUndefined(fileData.id) && parseInt(fileData.id) > 0 // disk object
						|| main_core.Type.isPlainObject(fileData.dataAttributes) && !main_core.Type.isUndefined(fileData.dataAttributes.VALUE) // iOS and modern Android too
						|| main_core.Type.isStringFilled(fileData.ufCode) && fileData.ufCode === ufCode;
						const isNewFileOnDevice = main_core.Type.isUndefined(fileData.url) || !main_core.Type.isNumber(fileData.id);
						if (main_core.Type.isStringFilled(fileData.url) && isNewFileOnDevice && !isFileFromBitrix24Disk) {
							const taskId = `postTask_${parseInt(Math.random() * 100000)}`;
							const mimeType = mobile_utils.MobileUtils.getFileMimeType(fileData.type);
							uploadTasks.push({
								taskId: taskId,
								type: fileData.type,
								mimeType: mimeType,
								folderId: parseInt(main_core.Loc.getMessage('MOBILE_EXT_UTILS_USER_FOLDER_FOR_SAVED_FILES')),
								//							chunk: parseInt(Loc.getMessage('MOBILE_EXT_UTILS_MAX_UPLOAD_CHUNK_SIZE')),
								params: {
									postVirtualId: postData.postVirtualId,
									pinnedContext: !!postData.pinnedContext
								},
								name: mobile_utils.MobileUtils.getUploadFilename(fileData.name, fileData.type),
								url: fileData.url,
								previewUrl: fileData.previewUrl ? fileData.previewUrl : null,
								resize: mobile_utils.MobileUtils.getResizeOptions(fileData.type)
							});
							postData.tasksList.push(taskId);
						} else {
							if (isFileFromBitrix24Disk) {
								if (main_core.Type.isUndefined(postData[ufCode])) {
									postData[ufCode] = [];
								}
								if (!main_core.Type.isUndefined(fileData.VALUE)) {
									postData[ufCode].push(fileData.VALUE);
								} else if (parseInt(fileData.id) > 0) {
									postData[ufCode].push(parseInt(fileData.id));
								} else {
									postData[ufCode].push(fileData.dataAttributes.VALUE);
								}
							}
							fileCountIncrement();
						}
					});
					if (uploadTasks.length > 0) {
						BXMobileApp.onCustomEvent('onFileUploadTaskReceived', {
							files: uploadTasks
						}, true);
					}
					resolve();
				} else {
					this.postProgressingFiles(postData, attachedFiles, params);
					resolve();
				}
			});
			promise.catch(error => {
				console.error(error);
			});
			return promise;
		}
		buildDestinations(postData, selectedRecipients, hiddenRecipients, params) {
			postData['DEST'] = [];
			if (main_core.Type.isPlainObject(selectedRecipients.a_users)) {
				for (const [key, userData] of Object.entries(selectedRecipients.a_users)) {
					const prefix = 'U';
					if (main_core.Type.isUndefined(postData.SPERM[prefix])) {
						postData.SPERM[prefix] = [];
					}
					if (main_core.Type.isUndefined(postData.SPERM_NAME[prefix])) {
						postData.SPERM_NAME[prefix] = [];
					}
					const id = !main_core.Type.isUndefined(userData.ID) ? userData.ID : userData.id;
					const name = !main_core.Type.isUndefined(userData.NAME) ? userData.NAME : userData.name;
					const value = parseInt(id) === 0 ? 'UA' : `U${id}`;
					postData.SPERM[prefix].push(value);
					postData.DEST.push(value);
					postData.SPERM_NAME[prefix].push(name);
				}
			}
			if (main_core.Type.isPlainObject(selectedRecipients.b_groups)) {
				for (const [key, groupData] of Object.entries(selectedRecipients.b_groups)) {
					const prefix = 'SG';
					if (main_core.Type.isUndefined(postData.SPERM[prefix])) {
						postData.SPERM[prefix] = [];
					}
					if (main_core.Type.isUndefined(postData.SPERM_NAME[prefix])) {
						postData.SPERM_NAME[prefix] = [];
					}
					const id = !main_core.Type.isUndefined(groupData.ID) ? groupData.ID : groupData.id;
					const name = !main_core.Type.isUndefined(groupData.NAME) ? groupData.NAME : groupData.name;
					const value = `SG${id}`;
					postData.SPERM[prefix].push(value);
					postData.DEST.push(value);
					postData.SPERM_NAME[prefix].push(name);
				}
			}
			for (const key in hiddenRecipients) {
				if (!hiddenRecipients.hasOwnProperty(key)) {
					continue;
				}
				const prefix = hiddenRecipients[key].TYPE;
				if (main_core.Type.isUndefined(postData.SPERM[prefix])) {
					postData.SPERM[prefix] = [];
				}
				const value = `${hiddenRecipients[key].TYPE}${hiddenRecipients[key].ID}`;
				postData.SPERM[prefix].push(value);
				postData.DEST.push(value);
			}
		}
		getRecipientsDataSource() {
			return {
				return_full_mode: 'YES',
				outsection: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_DEST_TO_ALL_DENIED') !== 'Y' ? 'YES' : 'NO',
				okname: main_core.Loc.getMessage('MSLPostFormTableOk'),
				cancelname: main_core.Loc.getMessage('MSLPostFormTableCancel'),
				multiple: 'YES',
				alphabet_index: 'YES',
				showtitle: 'YES',
				user_all: 'YES',
				url: `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/index.php?mobile_action=${main_core.Loc.getmessage('MOBILE_EXT_LIVEFEED_CURRENT_EXTRANET_SITE') === 'Y' ? 'get_group_list' : 'get_usergroup_list'}&feature=blog`
			};
		}
		postProgressingFiles(postData, attachedFiles, params) {
			const ufCode = params.ufCode;
			if (main_core.Type.isUndefined(postData[ufCode])) {
				postData[ufCode] = [];
			}
			if (main_core.Type.isUndefined(attachedFiles)) {
				attachedFiles = [];
			}
			for (const keyOld in this.postFormParams.messageFiles) /* existing */
			{
				if (!this.postFormParams.messageFiles.hasOwnProperty(keyOld)) {
					continue;
				}
				for (const keyNew in attachedFiles) {
					if (!attachedFiles.hasOwnProperty(keyNew)) {
						continue;
					}
					if (this.postFormParams.messageFiles[keyOld].id == attachedFiles[keyNew].id || this.postFormParams.messageFiles[keyOld].id == attachedFiles[keyNew].ID) {
						postData[ufCode].push(this.postFormParams.messageFiles[keyOld].id);
						break;
					}
				}
			}
			if (postData[ufCode].length <= 0) {
				postData[ufCode].push('empty');
			}
		}
	}

	class PinnedPanel {
		constructor() {
			this.panelInitialized = false;
			this.class = {
				panel: 'lenta-pinned-panel',
				panelCollapsed: 'lenta-pinned-panel-collapsed',
				panelActive: 'lenta-pinned-panel-active',
				collapsedPanel: 'lenta-pinned-collapsed-posts',
				collapsedPanelPostsValue: 'lenta-pinned-collapsed-count-posts',
				collapsedPanelComments: 'lenta-pinned-collapsed-posts-comments',
				collapsedPanelCommentsShown: 'lenta-pinned-collapsed-posts-comments-active',
				collapsedPanelCommentsValue: 'lenta-pinned-collapsed-count-comments',
				collapsedPanelCommentsValueNew: 'post-item-inform-right-new-value',
				collapsedPanelExpandButton: 'lenta-pinned-collapsed-posts-btn',
				post: 'lenta-item',
				postItemPinned: 'lenta-item-pinned',
				postItemPinActive: 'lenta-item-pin-active',
				postItemPinnedBlock: 'post-item-pinned-block',
				postItemPinnedTitle: 'post-item-pinned-title',
				postItemPinnedTextBox: 'post-item-pinned-text-box',
				postItemPinnedDesc: 'post-item-pinned-desc',
				cancelPanel: 'post-pinned-cancel-panel',
				cancelPanelButton: 'post-pinned-cancel-panel-btn'
			};
			this.init();
			main_core_events.EventEmitter.subscribe('onFrameDataProcessed', () => {
				this.init();
			});
		}
		init() {
			const panel = document.querySelector(`.${this.class.panel}`);
			if (!panel || this.panelInitialized) {
				return;
			}
			this.panelInitialized = true;
			this.adjustCollapsedPostsPanel();
			const collapsedPanel = document.querySelector(`.${this.class.collapsedPanel}`);
			if (collapsedPanel) {
				collapsedPanel.addEventListener('touchend', e => {
					this.expandCollapsedPostsPanel();
					e.stopPropagation();
					return e.preventDefault();
				});
			}
		}
		resetFlags() {
			this.panelInitialized = false;
		}
		getPinnedPanelNode() {
			return document.querySelector('[data-livefeed-pinned-panel]');
		}
		recalcPanel({
			type
		}) {
			if (this.getPostsCount() > 0) {
				this.getPinnedPanelNode().classList.add(`${this.class.panelActive}`);
			} else {
				this.getPinnedPanelNode().classList.remove(`${this.class.panelActive}`);
			}
			this.recalcCollapsedPostsPanel({
				type
			});
		}
		recalcCollapsedPostsPanel({
			type
		}) {
			if (this.getPostsCount() >= main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_COLLAPSED_PINNED_PANEL_ITEMS_LIMIT')) {
				if (type === 'insert' || this.getPinnedPanelNode().classList.contains(`${this.class.panelCollapsed}`)) {
					this.getPinnedPanelNode().classList.add(`${this.class.panelCollapsed}`);
				}
			} else {
				this.getPinnedPanelNode().classList.remove(`${this.class.panelCollapsed}`);
			}
			this.adjustCollapsedPostsPanel();
		}
		expandCollapsedPostsPanel() {
			this.getPinnedPanelNode().classList.remove(`${this.class.panelCollapsed}`);
		}
		getPostsCount() {
			return Array.from(this.getPinnedPanelNode().getElementsByClassName(`${this.class.post}`)).length;
		}
		adjustCollapsedPostsPanel() {
			const postsCounter = this.getPostsCount();
			const postsCounterNode = this.getPinnedPanelNode().querySelector(`.${this.class.collapsedPanelPostsValue}`);
			if (postsCounterNode) {
				postsCounterNode.innerHTML = parseInt(postsCounter);
			}
			const commentsCounterNode = this.getPinnedPanelNode().querySelector(`.${this.class.collapsedPanelComments}`);
			const commentsCounterValueNode = this.getPinnedPanelNode().querySelector(`.${this.class.collapsedPanelCommentsValue}`);
			if (commentsCounterNode && commentsCounterValueNode) {
				const newCommentCounter = Array.from(this.getPinnedPanelNode().querySelectorAll(`.${this.class.collapsedPanelCommentsValueNew}`)).reduce((acc, node) => {
					return acc + parseInt(node.innerHTML);
				}, 0);
				commentsCounterValueNode.innerHTML = '+' + newCommentCounter;
				if (newCommentCounter > 0) {
					commentsCounterNode.classList.add(`${this.class.collapsedPanelCommentsShown}`);
				} else {
					commentsCounterNode.classList.remove(`${this.class.collapsedPanelCommentsShown}`);
				}
			}
		}
		getPinnedData(params) {
			const logId = params.logId ? parseInt(params.logId) : 0;
			if (logId <= 0) {
				return Promise.reject();
			}
			return new Promise((resolve, reject) => {
				mobile_ajax.Ajax.runAction('socialnetwork.api.livefeed.logentry.getPinData', {
					data: {
						params: {
							logId: logId
						}
					},
					headers: [{
						name: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_AJAX_ENTITY_HEADER_NAME'),
						value: params.entityValue || ''
					}, {
						name: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_AJAX_TOKEN_HEADER_NAME'),
						value: params.tokenValue || ''
					}]
				}).then(response => {
					if (response.status === 'success') {
						resolve(response.data);
					} else {
						reject(response.errors);
					}
				}, response => {
					reject();
				});
			});
		}
		insertEntry({
			logId,
			postNode,
			pinnedContent
		}) {
			const pinnedPanelNode = this.getPinnedPanelNode();
			if (!main_core.Type.isDomNode(postNode) || !main_core.Type.isDomNode(pinnedPanelNode)) {
				return;
			}
			const postItemPinnedBlock = postNode.querySelector(`.${this.class.postItemPinnedBlock}`);
			if (!main_core.Type.isDomNode(postItemPinnedBlock)) {
				return;
			}
			postNode.classList.add(this.class.postItemPinned);
			postNode.classList.add(this.class.postItemPinActive);
			postItemPinnedBlock.innerHTML = `${main_core.Type.isStringFilled(pinnedContent.TITLE) ? `<div class="${this.class.postItemPinnedTitle}">${pinnedContent.TITLE}</div>` : ''}<div class="${this.class.postItemPinnedTextBox}"><div class="${this.class.postItemPinnedDesc}">${pinnedContent.DESCRIPTION}</div></div>`;
			const cancelPinnedPanel = main_core.Tag.render`<div class="${this.class.cancelPanel}" data-livefeed-id="${logId}">
			<div class="post-pinned-cancel-panel-content">
				<div class="post-pinned-cancel-panel-label">${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_PINNED_CANCEL_TITLE')}</div>
					<div class="post-pinned-cancel-panel-text">${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_PINNED_CANCEL_DESCRIPTION')}</div>
				</div>
			<div class="ui-btn ui-btn-light-border ui-btn-round ui-btn-sm ${this.class.cancelPanelButton}">${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_PINNED_CANCEL_BUTTON')}</div>
		</div>`;
			const cancelButton = cancelPinnedPanel.querySelector(`.${this.class.cancelPanelButton}`);
			cancelButton.addEventListener('touchend', event => {
				const cancelPanel = event.currentTarget.closest(`.${this.class.cancelPanel}`);
				if (!cancelPanel) {
					return;
				}
				const logId = parseInt(cancelPanel.getAttribute('data-livefeed-id'));
				if (logId <= 0) {
					return;
				}
				const postNode = document.querySelector(`.${this.class.post}[data-livefeed-id="${logId}"]`);
				if (!postNode) {
					return;
				}
				const menuNode = postNode.querySelector('[data-menu-type="post"]');
				if (!menuNode) {
					return;
				}
				const postInstance = new Post({
					logId
				});
				return postInstance.setPinned({
					menuNode: menuNode,
					context: 'list'
				});
			});
			postNode.parentNode.insertBefore(cancelPinnedPanel, postNode);
			main_core.Dom.prepend(postNode, pinnedPanelNode);
			this.recalcPanel({
				type: 'insert'
			});
			PageInstance.onScroll();
		}
		extractEntry({
			logId,
			postNode,
			containerNode
		}) {
			const pinnedPanelNode = this.getPinnedPanelNode();
			if (!main_core.Type.isDomNode(postNode) || !main_core.Type.isDomNode(containerNode) || !main_core.Type.isDomNode(pinnedPanelNode) || postNode.parentNode !== pinnedPanelNode || parseInt(logId) <= 0) {
				return;
			}
			postNode.classList.remove(this.class.postItemPinned);
			postNode.classList.remove(this.class.postItemPinActive);
			const cancelPanel = document.querySelector(`.${this.class.cancelPanel}[data-livefeed-id="${parseInt(logId)}"]`);
			if (cancelPanel) {
				cancelPanel.parentNode.insertBefore(postNode, cancelPanel);
				main_core.Dom.remove(cancelPanel);
			} else {
				main_core.Dom.prepend(postNode, containerNode);
			}
			this.recalcPanel({
				type: 'extract'
			});
		}
	}

	class Rating extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.init();
		}
		init() {
			this.setEventNamespace('BX.Mobile.Livefeed');
			this.subscribe('onFeedInit', this.onFeedInit.bind(this));
		}
		onFeedInit() {
			if (!window.BXRL) {
				return;
			}
			Object.keys(window.BXRL).forEach(key => {
				if (key !== 'manager' && key !== 'render') {
					delete window.BXRL[key];
				}
			});
		}
	}

	class ImportantManager {
		constructor() {}
		setPostRead(node) {
			if (!main_core.Type.isDomNode(node) || node.hasAttribute('done')) {
				return false;
			}
			const postId = parseInt(node.getAttribute('bx-data-post-id'));
			if (postId <= 0) {
				return false;
			}
			this.renderRead({
				node: node,
				value: true
			});
			mobile_ajax.Ajax.runAction('socialnetwork.api.livefeed.blogpost.important.vote', {
				data: {
					params: {
						POST_ID: postId
					}
				}
			}).then(response => {
				if (!main_core.Type.isStringFilled(response.data.success) || response.data.success !== 'Y') {
					this.renderRead({
						node: node,
						value: false
					});
				} else {
					BXMobileApp.onCustomEvent('onLogEntryImpPostRead', {
						postId: postId
					}, true);
				}
			}, response => {
				this.renderRead({
					node: node,
					value: false
				});
			});
			return true;
		}
		renderRead(params) {
			if (!main_core.Type.isObject(params) || !main_core.Type.isDomNode(params.node)) {
				return;
			}
			const node = params.node;
			const value = !!params.value;
			if (value) {
				node.checked = true;
				node.setAttribute('done', 'Y');
				main_core.Event.unbindAll(node);
			} else {
				node.checked = false;
				delete node.checked;
				node.removeAttribute('done');
			}
			const container = node.closest('.post-item-important');
			if (!container) {
				return;
			}
			const listNode = container.querySelector('.post-item-important-list');
			if (!listNode) {
				return;
			}
			listNode.classList.add('post-item-important-list-read');
		}
	}

	class SearchBar extends main_core_events.EventEmitter {
		constructor() {
			super();
			this.findTextMode = false;
			this.ftMinTokenSize = 3;
			this.hideByRefresh = false;
		}
		init(params) {
			if (BXMobileAppContext.getApiVersion() < Instance.getApiVersion('pageMenu')) {
				return;
			}
			if (main_core.Type.isPlainObject(params) && parseInt(params.ftMinTokenSize) > 0) {
				this.ftMinTokenSize = parseInt(params.ftMinTokenSize);
			}
			this.subscribe('onSearchBarCancelButtonClicked', this.searchBarEventCallback.bind(this));
			this.subscribe('onSearchBarSearchButtonClicked', this.searchBarEventCallback.bind(this));
			main_core_events.EventEmitter.subscribe('BX.MobileLivefeed.SearchBar::setHideByRefresh', this.setHideByRefresh.bind(this));
			main_core_events.EventEmitter.subscribe('BX.MobileLivefeed.SearchBar::unsetHideByRefresh', this.unsetHideByRefresh.bind(this));
			BXMobileApp.UI.Page.params.set({
				useSearchBar: true
			});
			app.exec('setParamsSearchBar', {
				params: {
					callback: event => {
						if (event.eventName === 'onSearchButtonClicked' && main_core.Type.isPlainObject(event.data) && main_core.Type.isStringFilled(event.data.text)) {
							if (event.data.text.length >= this.ftMinTokenSize) {
								this.findTextMode = true;
							}
							this.emit('onSearchBarSearchButtonClicked', new main_core_events.BaseEvent({
								data: {
									text: event.data.text
								}
							}));
						} else if (['onCancelButtonClicked', 'onSearchHide'].includes(event.eventName)) {
							this.emit('onSearchBarCancelButtonClicked', new main_core_events.BaseEvent({
								data: {}
							}));
						}
					}
				}
			});
		}
		searchBarEventCallback(event) {
			const eventData = event.getData();
			const text = main_core.Type.isPlainObject(eventData) && main_core.Type.isStringFilled(eventData.text) ? eventData.text : '';
			if (text.length >= this.ftMinTokenSize) {
				app.exec('showSearchBarProgress');
				this.emitRefreshEvent(text);
			} else {
				if (this.findTextMode) {
					if (!this.hideByRefresh) {
						main_core_events.EventEmitter.emit('BX.MobileLF:onSearchBarRefreshAbort');
					}
					if (BX.frameCache) {
						app.exec('hideSearchBarProgress');
						BX.frameCache.readCacheWithID('framecache-block-feed', params => {
							const container = document.getElementById('bxdynamic_feed_refresh');
							if (!main_core.Type.isArray(params.items) || !container) {
								this.emitRefreshEvent();
								return;
							}
							const block = params.items.find(item => {
								return main_core.Type.isStringFilled(item.ID) && item.ID === 'framecache-block-feed';
							});
							if (main_core.Type.isUndefined(block)) {
								return;
							}
							main_core.Runtime.html(container, block.CONTENT).then(() => {
								BX.processHTML(block.CONTENT, true);
							});
							Post.moveTop();
							setTimeout(() => {
								BitrixMobile.LazyLoad.showImages();
							}, 1000);
						});
					} else {
						this.emitRefreshEvent();
					}
				}
				this.findTextMode = false;
			}
		}
		setHideByRefresh() {
			this.hideByRefresh = true;
		}
		unsetHideByRefresh() {
			this.hideByRefresh = false;
		}
		emitRefreshEvent(text) {
			if (PageInstance.refreshXhr) {
				return;
			}
			text = text || '';
			const event = new main_core_events.BaseEvent({
				compatData: [{
					text: text
				}]
			});
			main_core_events.EventEmitter.emit('BX.MobileLF:onSearchBarRefreshStart', event);
		}
	}

	class PageScroll {
		constructor() {
			this.canCheckScrollButton = true;
			this.showScrollButtonTimeout = null;
			this.showScrollButtonBottom = false;
			this.showScrollButtonTop = false;
			this.class = {
				scrollButton: 'post-comment-block-scroll',
				scrollButtonTop: 'post-comment-block-scroll-top',
				scrollButtonBottom: 'post-comment-block-scroll-bottom',
				scrollButtonTopActive: 'post-comment-block-scroll-top-active',
				scrollButtonBottomActive: 'post-comment-block-scroll-bottom-active'
			};
			this.init();
		}
		init() {
			if (window.platform === 'ios') {
				return;
			}
			document.addEventListener('scroll', this.onScrollDetail.bind(this));
		}
		onScrollDetail() {
			if (!this.canCheckScrollButton) {
				return;
			}
			clearTimeout(this.showScrollButtonTimeout);
			this.showScrollButtonTimeout = setTimeout(() => {
				Instance.setLastActivityDate();
				this.checkScrollButton();
			}, 200);
		}
		checkScrollButton() {
			const scrollTop = window.scrollY; // document.body.scrollTop
			const maxScroll = document.documentElement.scrollHeight - window.innerHeight - 100; // (this.keyboardShown ? 500 : 300)

			this.showScrollButtonBottom = !(document.documentElement.scrollHeight - window.innerHeight <= 0 // short page
			|| scrollTop >= maxScroll // too much low
			&& (scrollTop > 0 // refresh patch
			|| maxScroll > 0));
			this.showScrollButtonTop = scrollTop > 200;
			this.showHideScrollButton();
		}
		showHideScrollButton() {
			const postScrollButtonBottom = document.querySelector(`.${this.class.scrollButtonBottom}`);
			const postScrollButtonTop = document.querySelector(`.${this.class.scrollButtonTop}`);
			if (postScrollButtonBottom) {
				if (this.showScrollButtonBottom) {
					if (!postScrollButtonBottom.classList.contains(`${this.class.scrollButtonBottomActive}`)) {
						postScrollButtonBottom.classList.add(`${this.class.scrollButtonBottomActive}`);
					}
				} else {
					if (postScrollButtonBottom.classList.contains(`${this.class.scrollButtonBottomActive}`)) {
						postScrollButtonBottom.classList.remove(`${this.class.scrollButtonBottomActive}`);
					}
				}
			}
			if (postScrollButtonTop) {
				if (this.showScrollButtonTop) {
					if (!postScrollButtonTop.classList.contains(`${this.class.scrollButtonTopActive}`)) {
						postScrollButtonTop.classList.add(`${this.class.scrollButtonTopActive}`);
					}
				} else {
					if (postScrollButtonTop.classList.contains(`${this.class.scrollButtonTopActive}`)) {
						postScrollButtonTop.classList.remove(`${this.class.scrollButtonTopActive}`);
					}
				}
			}
		}
		scrollTo(type) {
			if (type !== 'top') {
				type = 'bottom';
			}
			this.canCheckScrollButton = false;
			this.showScrollButtonBottom = false;
			this.showScrollButtonTop = false;
			this.showHideScrollButton();
			const startValue = window.scrollY; // document.body.scrollTop
			const finishValue = type == 'bottom' ? document.documentElement.scrollHeight : 0;
			BitrixAnimation.animate({
				duration: 500,
				start: {
					scroll: startValue
				},
				finish: {
					scroll: finishValue
				},
				transition: BitrixAnimation.makeEaseOut(BitrixAnimation.transitions.quart),
				step: function (state) {
					window.scrollTo(0, state.scroll);
				},
				complete: () => {
					this.canCheckScrollButton = true;
					this.checkScrollButton();
				}
			});
		}
	}

	class FollowManager {
		constructor() {
			this.defaultValue = true;
			this.value = true;
			this.class = {
				postItemFollow: 'post-item-follow',
				postItemFollowActive: 'post-item-follow-active'
			};
		}
		init() {}
		setFollow(params) {
			const logId = !main_core.Type.isUndefined(params.logId) ? parseInt(params.logId) : 0;
			const pageId = !main_core.Type.isUndefined(params.pageId) ? params.pageId : false;
			const runEvent = !main_core.Type.isUndefined(params.bRunEvent) ? params.bRunEvent : true;
			const useAjax = !main_core.Type.isUndefined(params.bAjax) ? params.bAjax : false;
			let turnOnOnly = typeof params.bOnlyOn != 'undefined' ? params.bOnlyOn : false;
			if (turnOnOnly == 'NO') {
				turnOnOnly = false;
			}
			let menuNode = null;
			if (main_core.Type.isDomNode(params.menuNode)) {
				menuNode = params.menuNode;
			} else if (main_core.Type.isStringFilled(params.menuNode)) {
				menuNode = document.getElementById(params.menuNode);
			}
			if (!menuNode) {
				menuNode = document.getElementById(`log-entry-menu-${logId}`);
			}
			let followBlock = document.getElementById(`log_entry_follow_${logId}`);
			if (!followBlock) {
				followBlock = document.getElementById(`log_entry_follow`);
			}
			let followWrap = document.getElementById(`post_item_top_wrap_${logId}`);
			if (!followWrap) {
				followWrap = document.getElementById(`post_item_top_wrap`);
			}
			let oldValue = null;
			if (menuNode) {
				oldValue = menuNode.getAttribute('data-follow') === 'Y' ? 'Y' : 'N';
			} else if (followBlock) {
				oldValue = followBlock.getAttribute('data-follow') == 'Y' ? 'Y' : 'N';
			} else {
				return false;
			}
			const newValue = oldValue === 'Y' ? 'N' : 'Y';
			if ((!main_core.Type.isStringFilled(Instance.getOption('detailPageId')) || Instance.getOption('detailPageId') !== pageId) && (!turnOnOnly || oldValue === 'N')) {
				this.drawFollow({
					value: oldValue !== 'Y',
					followBlock: followBlock,
					followWrap: followWrap,
					menuNode: menuNode,
					runEvent: runEvent,
					turnOnOnly: turnOnOnly,
					logId: logId
				});
			}
			if (useAjax) {
				mobile_ajax.Ajax.runAction('socialnetwork.api.livefeed.changeFollow', {
					data: {
						logId: logId,
						value: newValue
					},
					analyticsLabel: {
						b24statAction: newValue === 'Y' ? 'setFollow' : 'setUnfollow'
					}
				}).then(response => {
					if (response.data.success) {
						return;
					}
					this.drawFollow({
						value: oldValue === 'Y',
						followBlock: followBlock,
						followWrap: followWrap,
						menuNode: menuNode,
						runEvent: true,
						turnOnOnly: turnOnOnly,
						logId: logId
					});
				}, response => {
					this.drawFollow({
						value: oldValue === 'Y',
						followBlock: followBlock,
						followWrap: followWrap,
						menuNode: menuNode,
						runEvent: false
					});
				});
			}
			return false;
		}
		drawFollow(params) {
			const value = main_core.Type.isBoolean(params.value) ? params.value : null;
			if (main_core.Type.isNull(value)) {
				return;
			}
			const followBlock = main_core.Type.isDomNode(params.followBlock) ? params.followBlock : null;
			if (followBlock) {
				followBlock.classList.remove(value ? this.class.postItemFollow : this.class.postItemFollowActive);
				followBlock.classList.add(value ? this.class.postItemFollowActive : this.class.postItemFollow);
				followBlock.setAttribute('data-follow', value ? 'Y' : 'N');
			}
			const followWrap = main_core.Type.isDomNode(params.followWrap) ? params.followWrap : null;
			if (followWrap && !this.getFollowDefaultValue()) {
				if (value) {
					followWrap.classList.add(this.class.postItemFollow);
				} else {
					followWrap.classList.remove(this.class.postItemFollow);
				}
			}
			const menuNode = main_core.Type.isDomNode(params.menuNode) ? params.menuNode : null;
			if (menuNode) {
				menuNode.setAttribute('data-follow', value ? 'Y' : 'N');
			}
			const detailPageId = Instance.getOption('detailPageId');
			if (main_core.Type.isStringFilled(detailPageId)) {
				this.setFollowValue(value);
				this.setFollowMenuItemName();
			}
			const runEvent = main_core.Type.isBoolean(params.runEvent) ? params.runEvent : false;
			const logId = !main_core.Type.isUndefined(params.logId) ? parseInt(params.logId) : 0;
			const turnOnOnly = main_core.Type.isBoolean(params.turnOnOnly) ? params.turnOnOnly : false;
			if (runEvent && logId > 0) {
				BXMobileApp.onCustomEvent('onLogEntryFollow', {
					logId: logId,
					pageId: main_core.Type.isStringFilled(detailPageId) ? detailPageId : '',
					bOnlyOn: turnOnOnly ? 'Y' : 'N'
				}, true);
			}
		}
		setFollowDefault(params) {
			if (main_core.Type.isUndefined(params.value)) {
				return;
			}
			const value = !!params.value;
			if (!main_core.Type.isStringFilled(Instance.getOption('detailPageId'))) {
				this.setFollowDefaultValue(value);
				this.setDefaultFollowMenuItemName();
			}
			var postData = {
				sessid: BX.bitrix_sessid(),
				site: main_core.Loc.getMessage('SITE_ID'),
				lang: main_core.Loc.getMessage('LANGUAGE_ID'),
				value: value ? 'Y' : 'N',
				action: 'change_follow_default',
				mobile_action: 'change_follow_default'
			};
			oMSL.changeListMode(postData, () => {
				oMSL.pullDownAndRefresh();
			}, response => {
				this.setFollowDefaultValue(response.value !== 'Y');
				this.setDefaultFollowMenuItemName();
			});
		}
		setFollowValue(value) {
			this.value = !!value;
		}
		getFollowValue() {
			return this.value;
		}
		setFollowDefaultValue(value) {
			this.defaultValue = !!value;
		}
		getFollowDefaultValue() {
			return this.defaultValue;
		}
		setFollowMenuItemName() {
			const menuItemIndex = PageMenuInstance.detailPageMenuItems.findIndex(item => {
				return main_core.Type.isStringFilled(item.feature) && item.feature === 'follow';
			});
			if (menuItemIndex < 0) {
				return;
			}
			const menuItem = PageMenuInstance.detailPageMenuItems[menuItemIndex];
			menuItem.name = this.getFollowValue() ? main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_FOLLOW_Y') : main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_POST_MENU_FOLLOW_N');
			PageMenuInstance.detailPageMenuItems[menuItemIndex] = menuItem;
			PageMenuInstance.init({
				type: 'detail'
			});
		}
		setDefaultFollowMenuItemName() {
			const menuItemIndex = PageMenuInstance.listPageMenuItems.findIndex(item => {
				return main_core.Type.isStringFilled(item.feature) && item.feature === 'follow';
			});
			if (menuItemIndex < 0) {
				return;
			}
			const menuItem = PageMenuInstance.listPageMenuItems[menuItemIndex];
			menuItem.name = this.getFollowDefaultValue() ? main_core.Loc.getMessage('MSLMenuItemFollowDefaultY') : main_core.Loc.getMessage('MSLMenuItemFollowDefaultN');
			PageMenuInstance.listPageMenuItems[menuItemIndex] = menuItem;
			PageMenuInstance.init({
				type: 'list'
			});
		}
	}

	class Comments {
		constructor() {
			this.emptyCommentsXhr = null;
			this.repoLog = {};
			this.mid = {};
			this.init();
		}
		init() {
			main_core_events.EventEmitter.subscribe('OnUCommentWasDeleted', this.deleteHandler.bind(this));
			main_core_events.EventEmitter.subscribe('OnUCommentWasHidden', this.deleteHandler.bind(this));
			main_core_events.EventEmitter.subscribe('OnUCRecordHasDrawn', this.drawHandler.bind(this));
			main_core_events.EventEmitter.subscribe('OnUCFormSubmit', this.submitHandler.bind(this));
		}
		deleteHandler(event) {
			const [ENTITY_XML_ID, id] = event.getData();
			const logId = Instance.getLogId();
			if (this.mid[id.join('-')] !== 'hidden') {
				this.mid[id.join('-')] = 'hidden';
				if (this.repoLog[logId]) {
					this.repoLog[logId]['POST_NUM_COMMENTS']--;
					BXMobileApp.onCustomEvent('onLogEntryCommentsNumRefresh', {
						log_id: logId,
						num: this.repoLog[logId]['POST_NUM_COMMENTS']
					}, true);
				}
			}
		}
		drawHandler(event) {
			const [ENTITY_XML_ID, id] = event.getData();
			const logId = Instance.getLogId();
			this.mid[ENTITY_XML_ID] = this.mid[ENTITY_XML_ID] || {};
			if (this.mid[id.join('-')] !== 'drawn') {
				this.mid[id.join('-')] = 'drawn';
				let node = false;
				if (this.repoLog[logId] && (node = document.getElementById(`record-${id.join('-')}-cover`)) && node && node.parentNode == document.getElementById(`record-${ENTITY_XML_ID}-new`)) {
					this.repoLog[logId]['POST_NUM_COMMENTS']++;
					BXMobileApp.onCustomEvent('onLogEntryCommentsNumRefresh', {
						log_id: logId,
						num: this.repoLog[logId]['POST_NUM_COMMENTS']
					}, true);
				}
			}
		}
		submitHandler(event) {
			const [entity_xml_id, id, obj, post_data] = event.getData();
			if (post_data && post_data.mobile_action && post_data.mobile_action === 'add_comment' && id > 0) {
				post_data.mobile_action = post_data.action = 'edit_comment';
				post_data.edit_id = id;
			}
		}
		setRepoItem(id, data) {
			this.repoLog[id] = data;
		}
		getList(params) {
			const timestampValue = params.ts;
			const pullDown = !!params.bPullDown;
			const pullDownTop = main_core.Type.isUndefined(params.bPullDownTop) || params.bPullDownTop;
			const moveBottom = main_core.Type.isUndefined(params.obFocus.form) || params.obFocus.form === 'NO' ? 'NO' : 'YES';
			const moveTop = main_core.Type.isUndefined(params.obFocus.comments) || params.obFocus.comments === 'NO' ? 'NO' : 'YES';
			const logId = oMSL.logId;
			const container = document.getElementById('post-comments-wrap');
			if (!pullDown) {
				if (pullDownTop) {
					BXMobileApp.UI.Page.Refresh.start();
				}
				main_core.Dom.clean(container);
				container.appendChild(main_core.Tag.render`<span id="post-comment-last-after"></span>`);
			}
			this.showEmptyListWaiter({
				container: container,
				enable: true
			});
			main_core_events.EventEmitter.emit('BX.MobileLF:onCommentsGet');
			BXMobileApp.UI.Page.TextPanel.hide();
			this.emptyCommentsXhr = mobile_ajax.Ajax.wrap({
				type: 'json',
				method: 'POST',
				url: `${main_core.Loc.getMessage('MSLPathToLogEntry').replace("#log_id#", logId)}&empty_get_comments=Y${!main_core.Type.isNil(timestampValue) ? `&LAST_LOG_TS=${timestampValue}` : ''}`,
				data: {},
				processData: true,
				callback: response => {
					const formWrap = document.getElementById('post-comments-form-wrap');
					if (pullDown) {
						app.exec('pullDownLoadingStop');
					} else if (pullDownTop) {
						BXMobileApp.UI.Page.Refresh.stop();
					}
					this.showEmptyListWaiter({
						container: container,
						enable: false
					});
					if (main_core.Type.isStringFilled(response.POST_PERM)) {
						oMSL.menuData.post_perm = response.POST_PERM;
						PageMenuInstance.detailPageMenuItems = PageMenuInstance.buildDetailPageMenu(oMSL.menuData);
						PageMenuInstance.init({
							type: 'detail'
						});
					}
					if (main_core.Type.isStringFilled(response.TEXT)) {
						if (pullDown) {
							main_core.Dom.clean(container);
							if (!main_core.Type.isUndefined(response.POST_NUM_COMMENTS)) {
								BXMobileApp.onCustomEvent('onLogEntryCommentsNumRefresh', {
									log_id: logId,
									num: parseInt(response.POST_NUM_COMMENTS)
								}, true);
							}
						}
						this.setRepoItem(logId, {
							POST_NUM_COMMENTS: response.POST_NUM_COMMENTS
						});
						const contentData = BX.processHTML(response.TEXT, true);
						main_core.Runtime.html(container, contentData.HTML).then(() => {
							setTimeout(() => {
								BitrixMobile.LazyLoad.showImages();
							}, 1000);
						});
						container.appendChild(main_core.Tag.render`<span id="post-comment-last-after"></span>`);
						let cnt = 0;
						const func = () => {
							cnt++;
							if (cnt < 100) {
								if (container.childNodes.length > 0) {
									BX.ajax.processScripts(contentData.SCRIPT);
								} else {
									BX.defer(func, this)();
								}
							}
						};
						BX.defer(func, this)();
						const event = new main_core_events.BaseEvent({
							compatData: [{
								mobile: true,
								ajaxUrl: `${main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_DIR')}mobile/ajax.php`,
								commentsContainerId: 'post-comments-wrap',
								commentsClassName: 'post-comment-wrap'
							}]
						});
						main_core_events.EventEmitter.emit('BX.UserContentView.onInitCall', event);
						main_core_events.EventEmitter.emit('BX.UserContentView.onClearCall', event);
						if (!pullDown)
							// redraw form
							{
								if (formWrap) {
									formWrap.innerHTML = '';
								}
								__MSLDetailPullDownInit(true);
								if (moveBottom === 'YES') {
									this.setFocusOnComments('form');
								} else if (moveTop == 'YES') {
									this.setFocusOnComments('list');
								}
							}
						Instance.setLastActivityDate();
						PageScrollInstance.checkScrollButton();
						const logIdContainer = document.getElementById('post_log_id');
						if (!main_core.Type.isUndefined(response.TS) && logIdContainer) {
							logIdContainer.setAttribute('data-ts', response.TS);
						}
					} else {
						if (!pullDown) {
							this.showEmptyListWaiter({
								container: container,
								enable: false
							});
						}
						app.alert({
							title: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_ALERT_ERROR_TITLE'),
							text: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_ALERT_ERROR_POST_NOT_FOUND_TEXT'),
							button: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_ALERT_ERROR_BUTTON'),
							callback: () => {
								BXMobileApp.onCustomEvent('Livefeed::onLogEntryDetailNotFound', {
									logId: logId
								}, true);
								BXMPage.close();
							}
						});
					}
				},
				callback_failure: () => {
					if (pullDown) {
						app.exec('pullDownLoadingStop');
					} else {
						BXMobileApp.UI.Page.Refresh.stop();
					}
					this.showEmptyListWaiter({
						container: container,
						enable: false
					});
					this.showEmptyListFailed({
						container,
						timestampValue,
						pullDown,
						moveBottom
					});
				}
			});
		}
		showEmptyListWaiter(params) {
			const container = params.container;
			const enable = !!params.enable;
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			const waiterNode = container.querySelector('.post-comments-load-btn-wrap');
			if (waiterNode) {
				main_core.Dom.clean(waiterNode);
				main_core.Dom.remove(waiterNode);
			}
			if (!enable) {
				return;
			}
			container.appendChild(main_core.Tag.render`<div class="post-comments-load-btn-wrap"><div class="post-comments-loader"></div><div class="post-comments-load-text">${main_core.Loc.getMessage('MSLDetailCommentsLoading')}</div></div>`);
		}
		showEmptyListFailed(params) {
			const {
				container,
				timestampValue,
				pullDown,
				moveBottom,
				data
			} = params;
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			const errorMessage = main_core.Type.isObject(data) && main_core.Type.isStringFilled(data.ERROR_MESSAGE) ? data.ERROR_MESSAGE : main_core.Loc.getMessage('MSLDetailCommentsFailed');
			container.appendChild(main_core.Tag.render`<div class="post-comments-load-btn-wrap"><div class="post-comments-load-text">${errorMessage}</div><a class="post-comments-load-btn">${main_core.Loc.getMessage('MSLDetailCommentsReload')}</a></div>`);
			const button = container.querySelector('.post-comments-load-btn');
			if (!button) {
				return;
			}
			button.addEventListener('click', event => {
				if (main_core.Type.isDomNode(event.target.parent)) {
					main_core.Dom.clean(event.target.parent);
					main_core.Dom.remove(event.target.parent);
				}

				// repeat get comments request (after error shown)
				this.getList({
					ts: timestampValue,
					bPullDown: pullDown,
					obFocus: {
						form: false
					}
				});
			});
			button.addEventListener('touchstart', event => {
				event.target.classList.add('post-comments-load-btn-active');
			});
			button.addEventListener('touchend', event => {
				event.target.classList.remove('post-comments-load-btn-active');
			});
		}
		abortXhr() {
			if (this.emptyCommentsXhr) {
				this.emptyCommentsXhr.abort();
			}
		}
		setFocusOnComments(type) {
			type = type === 'list' ? 'list' : 'form';
			if (type === 'form') {
				this.setFocusOnCommentForm();
				Post.moveBottom();
			} else if (type === 'list') {
				const container = document.getElementById('post-comments-wrap');
				if (!container) {
					return false;
				}
				const firstNewComment = container.querySelector('.post-comment-block-new');
				if (firstNewComment) {
					window.scrollTo(0, firstNewComment.offsetTop);
				} else {
					var firstComment = BX.findChild(container, {
						className: 'post-comment-block'
					}, true);
					window.scrollTo(0, firstComment ? firstComment.offsetTop : 0);
				}
			}
			return false;
		}
		setFocusOnCommentForm() {
			BXMobileApp.UI.Page.TextPanel.focus();
			return false;
		}
		onLogEntryCommentAdd(logId, value)
		// for the feed
		{
			let newValue;
			const valuePassed = !main_core.Type.isUndefined(value);
			value = !main_core.Type.isUndefined(value) ? parseInt(value) : 0;
			const container = document.getElementById(`informer_comments_${logId}`);
			const containerNew = document.getElementById(`informer_comments_new_${logId}`);
			if (container && !containerNew)
				// detail page
				{
					if (value > 0) {
						newValue = value;
					} else if (!valuePassed) {
						newValue = (container.innerHTML.length > 0 ? parseInt(container.innerHTML) : 0) + 1;
					}
					if (parseInt(newValue) > 0) {
						container.innerHTML = newValue;
						container.style.display = 'inline-block';
						if (document.getElementById(`informer_comments_text2_${logId}`)) {
							document.getElementById(`informer_comments_text2_${logId}`).style.display = 'inline-block';
						}
						if (document.getElementById(`informer_comments_text_${logId}`)) {
							document.getElementById(`informer_comments_text_${logId}`).style.display = 'none';
						}
					}
				}
			const containerAll = document.getElementById('comcntleave-all');
			if (containerAll)
				// more comments
				{
					if (value > 0) {
						newValue = value;
					} else if (!valuePassed) {
						newValue = (containerAll.innerHTML.length > 0 ? parseInt(containerAll.innerHTML) : 0) + 1;
					}
					containerAll.innerHTML = newValue;
				}
		}
	}

	class Page {
		constructor() {
			this.isBusyGettingNextPage = false;
			this.isBusyRefreshing = false;
			this.pageNumber = 1;
			this.nextPageXhr = null;
			this.refreshXhr = null;
			this.nextUrl = '';
			this.requestErrorTimeout = {
				refresh: null,
				nextPage: null
			};
			this.class = {
				notifier: 'lenta-notifier-waiter',
				notifierActive: 'lenta-notifier-shown'
			};
			this.onScroll = this.onScroll.bind(this);
			this.refreshErrorScroll = this.refreshErrorScroll.bind(this);
			this.nextPageErrorScroll = this.nextPageErrorScroll.bind(this);
			this.init();
		}
		init() {
			this.setPageNumber(1);
		}
		initScroll(enable, process_waiter) {
			enable = !!enable;
			process_waiter = !!process_waiter;
			if (enable) {
				document.removeEventListener('scroll', this.onScroll);
				document.addEventListener('scroll', this.onScroll);
			} else {
				document.removeEventListener('scroll', this.onScroll);
			}
			if (process_waiter && document.getElementById('next_post_more')) {
				document.getElementById('next_post_more').style.display = enable ? 'block' : 'none';
			}
		}
		onScroll() {
			const deviceMaxScroll = Instance.getMaxScroll();
			if (!((window.pageYOffset >= deviceMaxScroll || document.documentElement.scrollHeight <= window.innerHeight // when small workarea
			) && (window.pageYOffset > 0 // refresh patch
			|| deviceMaxScroll > 0) && !this.isBusyRefreshing && !this.isBusyGettingNextPage)) {
				return;
			}
			if (Instance.getOption('refreshFrameCacheNeeded', false) === true) {
				return;
			}
			document.removeEventListener('scroll', this.onScroll);
			this.isBusyGettingNextPage = true;
			this.nextPageXhr = mobile_ajax.Ajax.wrap({
				type: 'json',
				method: 'POST',
				url: this.getNextPageUrl(),
				data: {},
				callback: data => {
					this.nextPageXhr = null;
					if (main_core.Type.isPlainObject(data) && main_core.Type.isPlainObject(data.PROPS) && main_core.Type.isStringFilled(data.PROPS.CONTENT)) {
						if (main_core.Type.isUndefined(data.LAST_TS) || parseInt(data.LAST_TS) <= 0 || parseInt(main_core.Loc.getMessage('MSLFirstPageLastTS')) <= 0 || parseInt(data.LAST_TS) < parseInt(main_core.Loc.getMessage('MSLFirstPageLastTS')) || parseInt(data.LAST_TS) === parseInt(main_core.Loc.getMessage('MSLFirstPageLastTS')) && (parseInt(data.LAST_ID) <= 0 || parseInt(main_core.Loc.getMessage('MSLFirstPageLastId')) <= 0 || parseInt(data.LAST_ID) !== parseInt(main_core.Loc.getMessage('MSLFirstPageLastId')))) {
							this.processAjaxBlock(data.PROPS, {
								type: 'next',
								callback: () => {
									Instance.recalcMaxScroll();
									oMSL.registerBlocksToCheck();
									setTimeout(oMSL.checkNodesHeight.bind(oMSL), 100);
									main_core_events.EventEmitter.emit('BX.UserContentView.onRegisterViewAreaListCall', new main_core_events.BaseEvent({
										compatData: [{
											containerId: 'lenta_wrapper',
											className: 'post-item-contentview',
											fullContentClassName: 'post-item-full-content'
										}]
									}));
								}
							});
							let pageNumber = this.getPageNumber();
							if (parseInt(main_core.Loc.getMessage('MSLPageNavNum')) > 0 && pageNumber > 0) {
								this.setPageNumber(pageNumber + 1);
								let nextUrl = main_core.Uri.removeParam(this.getNextPageUrl(), ['PAGEN_' + main_core.Loc.getMessage('MSLPageNavNum')]);
								nextUrl = main_core.Uri.addParam(nextUrl, {
									[`PAGEN_${parseInt(main_core.Loc.getMessage('MSLPageNavNum'))}`]: this.getPageNumber() + 1
								});
								this.setNextPageUrl(nextUrl);
							}
							document.addEventListener('scroll', this.onScroll);
						}
					} else {
						this.requestError('nextPage', true);
					}
					this.isBusyGettingNextPage = false;
				},
				callback_failure: () => {
					this.requestError('nextPage', true);
					this.nextPageXhr = null;
					this.isBusyGettingNextPage = false;
				}
			});
		}
		refresh(bScroll, params) {
			bScroll = !!bScroll;
			if (this.isBusyGettingNextPage && !main_core.Type.isNull(this.nextPageXhr)) {
				this.nextPageXhr.abort();
			}
			const notifier = document.getElementById('lenta_notifier');
			if (notifier) {
				notifier.classList.add(this.class.notifier);
			}
			Instance.setRefreshNeeded(false);
			Instance.setRefreshStarted(true);
			BalloonNotifierInstance.hideRefreshNeededNotifier();
			NextPageLoaderInstance.startWaiter();
			NotificationBarInstance.hideAll();
			this.isBusyRefreshing = true;
			let reloadUrl = main_core.Uri.removeParam(document.location.href, ['RELOAD', 'RELOAD_JSON', 'FIND']);
			reloadUrl = main_core.Uri.addParam(reloadUrl, {
				RELOAD: 'Y',
				RELOAD_JSON: 'Y'
			});
			if (main_core.Type.isPlainObject(params) && main_core.Type.isStringFilled(params.find)) {
				reloadUrl = main_core.Uri.addParam(reloadUrl, {
					FIND: params.find
				});
			}
			const headers = [{
				name: 'BX-ACTION-TYPE',
				value: 'get_dynamic'
			}, {
				name: 'BX-REF',
				value: document.referrer
			}, {
				name: 'BX-CACHE-MODE',
				value: 'APPCACHE'
			}, {
				name: 'BX-APPCACHE-PARAMS',
				value: JSON.stringify(window.appCacheVars)
			}, {
				name: 'BX-APPCACHE-URL',
				value: !main_core.Type.isUndefined(BX.frameCache) && main_core.Type.isPlainObject(BX.frameCache.vars) && main_core.Type.isStringFilled(BX.frameCache.vars.PAGE_URL) ? BX.frameCache.vars.PAGE_URL : oMSL.curUrl
			}];
			this.refreshXhr = mobile_ajax.Ajax.wrap({
				type: 'json',
				method: 'POST',
				url: reloadUrl,
				data: {},
				headers: headers,
				callback: data => {
					this.refreshXhr = null;
					this.setPageNumber(1);
					Instance.setRefreshStarted(false);
					Instance.setRefreshNeeded(false);
					NextPageLoaderInstance.stopWaiter();
					if (document.getElementById('lenta_notifier')) {
						document.getElementById('lenta_notifier').classList.remove(this.class.notifier);
					}
					app.exec('pullDownLoadingStop');
					app.exec('hideSearchBarProgress');
					if (main_core.Type.isPlainObject(data) && main_core.Type.isPlainObject(data.PROPS) && main_core.Type.isStringFilled(data.PROPS.CONTENT)) {
						this.setRefreshFrameCacheNeeded(false);
						BitrixMobile.LazyLoad.clearImages();
						app.hidePopupLoader();
						BalloonNotifierInstance.hideNotifier();
						BalloonNotifierInstance.hideRefreshNeededNotifier();
						if (!main_core.Type.isUndefined(data.COUNTER_TO_CLEAR)) {
							BXMobileApp.onCustomEvent('onClearLFCounter', [data.COUNTER_TO_CLEAR], true);
							BXMobileApp.Events.postToComponent('onClearLiveFeedCounter', {
								counterCode: data.COUNTER_TO_CLEAR,
								serverTime: data.COUNTER_SERVER_TIME,
								serverTimeUnix: data.COUNTER_SERVER_TIME_UNIX
							}, 'communication');
						}
						this.processAjaxBlock(data.PROPS, {
							type: 'refresh',
							callback: () => {
								PinnedPanelInstance.resetFlags();
								PinnedPanelInstance.init();
								if (!main_core.Type.isUndefined(BX.frameCache) && document.getElementById('bxdynamic_feed_refresh') && (main_core.Type.isUndefined(data.REWRITE_FRAMECACHE) || data.REWRITE_FRAMECACHE !== 'N')) {
									const serverTimestamp = !main_core.Type.isUndefined(data.TS) && parseInt(data.TS) > 0 ? parseInt(data.TS) : 0;
									if (serverTimestamp > 0) {
										Instance.setOptions({
											frameCacheTs: serverTimestamp
										});
									}
									Instance.updateFrameCache({
										timestamp: serverTimestamp
									});
								}
								oMSL.registerBlocksToCheck();

								//Android hack.
								//The processing of javascript and insertion of html works not so fast as expected
								setTimeout(() => {
									BitrixMobile.LazyLoad.showImages(); // when refresh
								}, 1000);
								BalloonNotifierInstance.initEvents();
							}
						});
						if (bScroll) {
							BitrixAnimation.animate({
								duration: 1000,
								start: {
									scroll: window.pageYOffset
								},
								finish: {
									scroll: 0
								},
								transition: BitrixAnimation.makeEaseOut(BitrixAnimation.transitions.quart),
								step: state => {
									window.scrollTo(0, state.scroll);
								},
								complete: () => {}
							});
						}
						if (window.applicationCache && data.isManifestUpdated == '1' && !oMSL.appCacheDebug && (window.applicationCache.status == window.applicationCache.IDLE || window.applicationCache.status == window.applicationCache.UPDATEREADY))
							//the manifest has been changed
							{
								window.applicationCache.update();
							}
					} else {
						this.requestError('refresh', true);
					}
					this.isBusyRefreshing = false;
				},
				callback_failure: () => {
					this.refreshXhr = null;
					Instance.setRefreshStarted(false);
					Instance.setRefreshNeeded(false);
					NextPageLoaderInstance.stopWaiter();
					if (document.getElementById('lenta_notifier')) {
						document.getElementById('lenta_notifier').classList.remove(this.class.notifier);
					}
					app.exec('pullDownLoadingStop');
					app.exec('hideSearchBarProgress');
					this.requestError('refresh', true);
					this.isBusyRefreshing = false;
				}
			});
		}
		processAjaxBlock(block, params) {
			if (!main_core.Type.isPlainObject(params) || !main_core.Type.isStringFilled(params.type) || ['refresh', 'next'].indexOf(params.type) < 0) {
				return;
			}
			let htmlWasInserted = false;
			let scriptsLoaded = false;
			processCSS(insertHTML);
			processExternalJS(processInlineJS);
			function processCSS(callback) {
				if (main_core.Type.isArray(block.CSS) && block.CSS.length > 0) {
					BX.load(block.CSS, callback);
				} else {
					callback();
				}
			}
			function insertHTML() {
				if (params.type === 'refresh') {
					document.getElementById('lenta_wrapper_global').innerHTML = block.CONTENT;
				} else
					// next
					{
						document.getElementById('lenta_wrapper').insertBefore(main_core.Dom.create('div', {
							html: block.CONTENT
						}), document.getElementById('next_post_more'));
					}
				htmlWasInserted = true;
				if (scriptsLoaded) {
					processInlineJS();
				}
			}
			function processExternalJS(callback) {
				if (main_core.Type.isArray(block.JS) && block.JS.length > 0) {
					BX.load(block.JS, callback); // to initialize
				} else {
					callback();
				}
			}
			function processInlineJS() {
				scriptsLoaded = true;
				if (htmlWasInserted) {
					main_core.ajax.processRequestData(block.CONTENT, {
						scriptsRunFirst: false,
						dataType: 'HTML',
						onsuccess: () => {
							if (main_core.Type.isFunction(params.callback)) {
								params.callback();
							}
						}
					});
				}
			}
		}
		requestError(type, show) {
			if (!['refresh', 'nextPage'].includes(type)) {
				type = 'refresh';
			}
			show = !!show;
			const errorBlock = document.getElementById(`lenta_${type.toLowerCase()}_error`);
			if (this.requestErrorTimeout[type]) {
				clearTimeout(this.requestErrorTimeout[type]);
			}
			if (errorBlock) {
				if (show) {
					errorBlock.classList.add(this.class.notifierActive);
					if (type === 'refresh') {
						document.addEventListener('scroll', this.refreshErrorScroll);
					}
				} else {
					if (type === 'refresh') {
						document.removeEventListener('scroll', this.refreshErrorScroll);
					}
					errorBlock.classList.remove(this.class.notifierActive);
				}
			} else {
				this.requestErrorTimeout[type] = setTimeout(() => {
					this.requestError(type, show);
				}, 500);
			}
			if (type === 'nextPage') {
				this.initScroll(!show, true);
			}
		}
		refreshErrorScroll() {
			this.requestError('refresh', false);
		}
		nextPageErrorScroll() {
			this.requestError('nextPage', false);
		}
		setPageNumber(value) {
			this.pageNumber = parseInt(value);
		}
		getPageNumber() {
			return this.pageNumber;
		}
		setNextPageUrl(value) {
			this.nextUrl = value;
		}
		getNextPageUrl() {
			return this.nextUrl;
		}
		setRefreshFrameCacheNeeded(status) {
			Instance.setOptions({
				refreshFrameCacheNeeded: !!status
			});
			const refreshNeededNode = document.getElementById('next_page_refresh_needed');
			const nextPageCurtainNode = document.getElementById('next_post_more');
			if (refreshNeededNode && nextPageCurtainNode) {
				refreshNeededNode.style.display = !!status ? 'block' : 'none';
				nextPageCurtainNode.style.display = !!status ? 'none' : 'block';
			}
			main_core_events.EventEmitter.emit('BX.UserContentView.onSetPreventNextPage', new main_core_events.BaseEvent({
				compatData: [!!status]
			}));
		}
	}

	function isRootFeedForNativeFab(params) {
		return params.canAddPost === true && params.nativePostFabEnabled === true && Number(params.logID) <= 0 && Number(params.groupID) === 0 && params.bEmptyPage === false && params.bAjaxCall === false && params.bFiltered === false;
	}
	class Feed {
		constructor() {
			this.pageId = null;
			this.logId = false;
			this.refreshNeeded = false;
			this.refreshStarted = false;
			this.options = {};
			this.nodeId = {
				feedContainer: 'lenta_wrapper'
			};
			this.class = {
				listWrapper: 'lenta-list-wrap',
				postWrapper: 'post-wrap',
				pinnedPanel: 'lenta-pinned-panel',
				pin: 'lenta-item-pin',
				postNewContainerTransformNew: 'lenta-item-new-cont',
				postNewContainerTransform: 'lenta-item-transform-cont',
				postLazyLoadCheck: 'lenta-item-lazyload-check',
				listPost: 'lenta-item',
				detailPost: 'post-wrap',
				postItemTopWrap: 'post-item-top-wrap',
				postItemTop: 'post-item-top',
				postItemPostBlock: 'post-item-post-block',
				postItemPostContentView: 'post-item-contentview',
				postItemDescriptionBlock: 'post-item-description',
				postItemAttachedFileWrap: 'post-item-attached-disk-file-wrap',
				postItemInformWrap: 'post-item-inform-wrap',
				postItemInformWrapTree: 'post-item-inform-wrap-tree',
				postItemInformComments: 'post-item-inform-comments',
				postItemInformMore: 'post-item-more',
				postItemMore: 'post-more-block',
				postItemPinnedBlock: 'post-item-pinned-block',
				postItemPinActive: 'lenta-item-pin-active',
				postItemGratitudeUsersSmallContainer: 'lenta-block-grat-users-small-cont',
				postItemGratitudeUsersSmallHidden: 'lenta-block-grat-users-small-hidden',
				postItemImportantUserList: 'post-item-important-list',
				addPostButton: 'feed-add-post-button'
			};
			this.newPostContainer = null;
			this.maxScroll = 0;
			this.lastActivityDate = 0;
			this.availableGroupList = {};
			this.isPullDownEnabled = false;
			this.isPullDownLocked = false;
			this.isFrameDataReceived = false;
			this.nativePostFabRequestId = null;
			this.nativePostFabAccepted = false;
			this.init();
		}
		init() {
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostAdd', this.afterPostAdd.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostAddError', this.afterPostAddError.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostUpdate', this.afterPostUpdate.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PublicationQueue::afterPostUpdateError', this.afterPostUpdateError.bind(this));
			BXMobileApp.addCustomEvent('Livefeed::showLoader', this.showLoader.bind(this));
			BXMobileApp.addCustomEvent('Livefeed::hideLoader', this.hideLoader.bind(this));
			BXMobileApp.addCustomEvent('Livefeed::scrollTop', this.scrollTop.bind(this));
			BXMobileApp.addCustomEvent('Livefeed::onLogEntryDetailNotFound', this.removePost.bind(this)); // from detail page
			BXMobileApp.addCustomEvent('Livefeed.PinnedPanel::change', this.onPinnedPanelChange.bind(this));
			BXMobileApp.addCustomEvent('Livefeed.PostDetail::pinChanged', this.onPostPinChanged.bind(this));
			BXMobileApp.addCustomEvent('stream.tabs::postFabReady', this.onNativePostFabReady.bind(this));
			BXMobileApp.addCustomEvent('stream.tabs::postFabAck', this.onNativePostFabAck.bind(this));
			BXMobileApp.addCustomEvent('stream.tabs::postFabTap', this.onNativePostFabTap.bind(this));
			main_core_events.EventEmitter.subscribe('BX.LazyLoad:ImageLoaded', this.onLazyLoadImageLoaded.bind(this));
			main_core_events.EventEmitter.subscribe('MobileBizProc:onRenderLogMessages', this.onMobileBizProcRenderLogMessages.bind(this));
			main_core_events.EventEmitter.subscribe('MobilePlayer:onError', this.onMobilePlayerError);
			document.addEventListener('DOMContentLoaded', () => {
				document.addEventListener('click', this.handleClick.bind(this));
			});
		}
		requestNativePostFab(params) {
			const eligible = isRootFeedForNativeFab(params) && typeof BXMobileAppContext !== 'undefined' && BXMobileAppContext.getApiVersion() >= 41;
			if (!eligible || typeof BXMobileApp.onCustomEvent !== 'function') {
				this.setNativePostFabAccepted(false);
				if (this.nativePostFabRequestId && typeof BXMobileApp.onCustomEvent === 'function') {
					try {
						BXMobileApp.onCustomEvent('stream.tabs:postFabRequest', {
							requestId: this.nativePostFabRequestId,
							rootList: false,
							canAddPost: false
						}, true);
					} catch (error) {
						// This page no longer owns a native post button.
					}
				}
				this.nativePostFabRequestId = null;
				return;
			}
			this.setNativePostFabAccepted(false);
			this.nativePostFabRequestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
			this.sendNativePostFabRequest();
		}
		sendNativePostFabRequest() {
			if (this.nativePostFabRequestId && typeof BXMobileApp.onCustomEvent === 'function') {
				try {
					BXMobileApp.onCustomEvent('stream.tabs:postFabRequest', {
						requestId: this.nativePostFabRequestId,
						rootList: true,
						canAddPost: true,
						nativePostFabEnabled: true
					}, true);
				} catch (error) {
					this.setNativePostFabAccepted(false);
					this.nativePostFabRequestId = null;
				}
			}
		}
		setNativePostFabAccepted(accepted) {
			this.nativePostFabAccepted = accepted;
		}
		onNativePostFabReady() {
			if (!this.nativePostFabRequestId) {
				return;
			}
			this.setNativePostFabAccepted(false);
			this.sendNativePostFabRequest();
		}
		onNativePostFabAck({
			requestId,
			accepted
		} = {}) {
			if (this.nativePostFabRequestId && requestId === this.nativePostFabRequestId) {
				this.setNativePostFabAccepted(accepted === true);
			}
		}
		onNativePostFabTap({
			requestId
		} = {}) {
			if (this.nativePostFabRequestId && requestId === this.nativePostFabRequestId) {
				this.openCreatePost();
			}
		}
		openCreatePost() {
			if (BXMobileAppContext.getApiVersion() >= this.getApiVersion('layoutPostForm')) {
				const formManager = new PostFormManager();
				formManager.show({
					pageId: this.getPageId(),
					groupId: this.getOption('groupId', 0)
				});
			} else {
				app.exec('showPostForm', PostFormOldManagerInstance.show());
			}
		}
		initListOnce(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			if (!main_core.Type.isUndefined(params.arAvailableGroup)) {
				this.availableGroupList = params.arAvailableGroup;
			}
			main_core_events.EventEmitter.subscribe('onFrameDataReceivedBefore', BitrixMobile.LazyLoad.clearImages);
			main_core_events.EventEmitter.subscribe('BX.LazyLoad:ImageLoaded', () => {
				this.recalcMaxScroll();
			});
			main_core_events.EventEmitter.subscribe('onFrameDataReceived', () => {
				this.isPullDownEnabled = false;
				this.isPullDownLocked = false;
				this.isFrameDataReceived = true;
				app.exec('pullDownLoadingStop');
				BitrixMobile.LazyLoad.showImages(true);
			});
			main_core_events.EventEmitter.subscribe('onFrameDataProcessed', event => {
				const [blocks, bFromCache] = event.getCompatData();
				if (!main_core.Type.isUndefined(blocks) && !main_core.Type.isUndefined(blocks[0]) && !main_core.Type.isUndefined(bFromCache) && !!bFromCache) {
					if (!main_core.Type.isUndefined(blocks[0].PROPS) && !main_core.Type.isUndefined(blocks[0].PROPS.TS) && parseInt(blocks[0].PROPS.TS) > 0) {
						this.setOptions({
							frameCacheTs: parseInt(blocks[0].PROPS.TS)
						});
					}
				}
				BitrixMobile.LazyLoad.showImages(true);
				if (!!bFromCache) {
					PageInstance.setRefreshFrameCacheNeeded(true);
				}
			});
			main_core_events.EventEmitter.subscribe('onCacheDataRequestStart', () => {
				setTimeout(() => {
					if (!this.isFrameDataReceived) {
						this.isPullDownLocked = true;
						app.exec('pullDownLoadingStart');
					}
				}, 1000);
			});
			main_core_events.EventEmitter.subscribe('onFrameDataReceivedError', () => {
				app.BasicAuth({
					success: () => {
						BX.frameCache.update(true);
					},
					failture: () => {
						this.isPullDownLocked = false;
						app.exec('pullDownLoadingStop');
						PageInstance.requestError('refresh', true);
					}
				});
			});
			main_core_events.EventEmitter.subscribe('onFrameDataRequestFail', event => {
				const [response] = event.getCompatData();
				if (!main_core.Type.isUndefined(response) && main_core.Type.isStringFilled(response.reason) && response.reason === 'bad_eval') {
					this.isPullDownLocked = false;
					app.exec('pullDownLoadingStop');
					PageInstance.requestError('refresh', true);
				} else {
					app.BasicAuth({
						success: () => {
							BX.frameCache.update(true);
						},
						failture: () => {
							this.isPullDownLocked = false;
							app.exec('pullDownLoadingStop');
							PageInstance.requestError('refresh', true);
						}
					});
				}
			});
			main_core_events.EventEmitter.subscribe('onCacheInvokeAfter', event => {
				const [storageBlocks, resultSet] = event.getCompatData();
				if (resultSet.items.length <= 0) {
					BX.frameCache.update(true, true);
				}
			});
			BXMobileApp.addCustomEvent('onAfterEdit', params => {
				this.afterEdit({
					responseData: params.postResponseData,
					logId: params.postData.data.log_id
				});
			});
			main_core_events.EventEmitter.subscribe('onPullDownDisable', () => {
				BXMobileApp.UI.Page.Refresh.setEnabled(false);
			});
			main_core_events.EventEmitter.subscribe('onPullDownEnable', () => {
				BXMobileApp.UI.Page.Refresh.setEnabled(true);
			});
			BXMobileApp.UI.Page.Refresh.setParams({
				callback: () => {
					if (!this.isPullDownLocked) {
						PageInstance.refresh(true);
					}
				},
				backgroundColor: '#E7E9EB'
			});
			BXMobileApp.UI.Page.Refresh.setEnabled(true);
		}
		setPageId(value) {
			this.pageId = value;
		}
		getPageId() {
			return this.pageId;
		}
		setLogId(value) {
			this.logId = parseInt(value);
		}
		getLogId() {
			return parseInt(this.logId);
		}
		setOptions(optionsList) {
			for (let key in optionsList) {
				if (!optionsList.hasOwnProperty(key)) {
					continue;
				}
				this.options[key] = optionsList[key];
			}
		}
		getOption(key, defaultValue) {
			if (main_core.Type.isUndefined(defaultValue)) {
				defaultValue = null;
			}
			if (!main_core.Type.isStringFilled(key)) {
				return null;
			}
			return !main_core.Type.isUndefined(this.options[key]) ? this.options[key] : defaultValue;
		}
		setRefreshNeeded(value) {
			this.refreshNeeded = value;
		}
		getRefreshNeeded() {
			return this.refreshNeeded;
		}
		setRefreshStarted(value) {
			this.refreshStarted = value;
		}
		getRefreshStarted() {
			return this.refreshStarted;
		}
		setNewPostContainer(value) {
			this.newPostContainer = value;
		}
		getNewPostContainer() {
			return this.newPostContainer;
		}
		setMaxScroll(value) {
			this.maxScroll = value;
		}
		getMaxScroll() {
			return this.maxScroll;
		}
		afterPostAdd(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			const postId = typeof params.postId === 'undefined' ? 0 : parseInt(params.postId, 10);
			typeof params.context === 'undefined' ? '' : params.context;
			const pageId = typeof params.pageId === 'undefined' ? '' : params.pageId;
			const groupId = typeof params.groupId === 'undefined' ? null : params.groupId;
			if (pageId !== this.pageId) {
				return;
			}
			DatabaseUnsentPostInstance.delete(groupId);
			if (postId <= 0 || main_core.Type.isStringFilled(params.warningText)) {
				return;
			}
			this.getEntryContent({
				entityType: 'BLOG_POST',
				entityId: postId,
				queueKey: params.key,
				action: 'add'
			});
		}
		afterPostUpdate(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			typeof params.context != 'undefined' ? params.context : '';
			typeof params.pageId != 'undefined' ? params.pageId : '';
			const postId = typeof params.postId != 'undefined' ? parseInt(params.postId) : 0;
			const pinned = typeof params.pinned != 'undefined' && !!params.pinned;
			this.getEntryContent({
				entityType: 'BLOG_POST',
				entityId: postId,
				queueKey: params.key,
				action: 'update',
				pinned
			});
		}
		afterPostAddError(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			main_core.Type.isStringFilled(params.context) ? params.context : '';
			const groupId = params.groupId ? params.groupId : '';
			const selectedDestinations = {
				a_users: [],
				b_groups: []
			};
			oMSL.buildSelectedDestinations(params.postData, selectedDestinations);
			PostFormOldManagerInstance.setParams({
				selectedRecipients: selectedDestinations
			});
			PostFormOldManagerInstance.setParams({
				messageText: params.postData.POST_MESSAGE
			});
			DatabaseUnsentPostInstance.save(params.postData, groupId);
			params.callback = () => {
				if (BXMobileAppContext.getApiVersion() >= this.getApiVersion('layoutPostForm')) {
					PostFormManagerInstance.show({
						pageId: this.getPageId(),
						postId: 0
					});
				} else {
					app.exec('showPostForm', PostFormOldManagerInstance.show());
				}
			};
			this.showPostError(params);
		}
		afterPostUpdateError(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			main_core.Type.isStringFilled(params.context) ? params.context : '';
			params.callback = () => {
				BlogPost.edit({
					postId: parseInt(params.postId)
				});
			};
			this.showPostError(params);
		}
		showPostError(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			params.callback = main_core.Type.isFunction(params.callback) ? params.callback : () => {};
			const errorText = main_core.Type.isStringFilled(params.errorText) ? params.errorText : false;
			NotificationBarInstance.showError({
				text: errorText ? errorText : main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_PUBLICATION_ERROR'),
				onTap: notificationParams => {
					params.callback(notificationParams);
				}
			});
		}
		showLoader(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			if (params.pageId && this.pageId !== null && params.pageId != this.pageId) {
				return;
			}
			app.showPopupLoader({
				text: main_core.Type.isStringFilled(params.text) ? params.text : ''
			});
		}
		hideLoader() {
			app.hidePopupLoader();
		}
		scrollTop(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			if (params.pageId && this.pageId !== null && params.pageId != this.pageId) {
				return;
			}
			window.scrollTo(0, 0);
		}
		getEntryContent(params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			const logId = params.logId ? parseInt(params.logId) : 0;
			if (logId <= 0 && !(main_core.Type.isStringFilled(params.entityType) && parseInt(params.entityId) > 0)) {
				return;
			}
			mobile_ajax.Ajax.runComponentAction('bitrix:mobile.socialnetwork.log.ex', 'getEntryContent', {
				mode: 'class',
				signedParameters: this.getOption('signedParameters', {}),
				data: {
					params: {
						logId: parseInt(params.logId) > 0 ? parseInt(params.logId) : 0,
						pinned: !!params.pinned ? 'Y' : 'N',
						entityType: main_core.Type.isStringFilled(params.entityType) ? params.entityType : '',
						entityId: parseInt(params.entityId) > 0 ? parseInt(params.entityId) : 0,
						siteTemplateId: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_SITE_TEMPLATE_ID')
					}
				}
			}).then(response => {
				if (logId <= 0) {
					mobile_ajax.Ajax.runComponentAction('bitrix:mobile.socialnetwork.log.ex', 'getEntryLogId', {
						mode: 'class',
						data: {
							params: {
								entityType: main_core.Type.isStringFilled(params.entityType) ? params.entityType : '',
								entityId: parseInt(params.entityId) > 0 ? parseInt(params.entityId) : 0
							}
						}
					}).then(responseLogId => {
						if (responseLogId.data.logId) {
							this.insertPost({
								logId: responseLogId.data.logId,
								content: response.data.html,
								postId: params.postId,
								queueKey: params.queueKey,
								action: params.action,
								serverTimestamp: parseInt(response.data.componentResult.serverTimestamp)
							});
						}
					});
				} else {
					this.insertPost({
						logId: logId,
						content: response.data.html,
						postId: params.postId,
						queueKey: params.queueKey,
						action: params.action,
						serverTimestamp: parseInt(response.data.componentResult.serverTimestamp)
					});
				}
			});
		}
		processDetailBlock(postContainer, contentWrapper, selector) {
			if (!postContainer || !contentWrapper) {
				return Promise.reject();
			}
			const content = contentWrapper.querySelector(selector);
			const container = postContainer.querySelector(selector);
			if (container && content) {
				return main_core.Runtime.html(container, content.innerHTML);
			}
			return Promise.reject();
		}
		insertPost(params) {
			const containerNode = document.getElementById(this.nodeId.feedContainer);
			const content = params.content;
			const logId = params.logId;
			const queueKey = params.queueKey;
			const action = params.action;
			if (!main_core.Type.isDomNode(containerNode) || !main_core.Type.isStringFilled(content)) {
				return;
			}
			const serverTimestamp = typeof params.serverTimestamp != 'undefined' && parseInt(params.serverTimestamp) > 0 ? parseInt(params.serverTimestamp) : 0;
			if (action === 'update') {
				let postContainer = document.getElementById('lenta_item_' + logId);
				if (!postContainer) {
					postContainer = document.getElementById('lenta_item');
				}
				if (!postContainer) {
					return;
				}
				const matches = this.pageId.match(/^detail_(\d+)/i);
				if (matches && logId != matches[1]) {
					return;
				}
				const contentWrapper = postContainer.appendChild(document.createElement('div'));
				contentWrapper.style.display = 'none';
				main_core.Runtime.html(contentWrapper, content);
				if (postContainer.id === 'lenta_item')
					// empty detail
					{
						this.processDetailBlock(postContainer, contentWrapper, `.${this.class.postItemTop}`);
						this.processDetailBlock(postContainer, contentWrapper, `.${this.class.postItemPostBlock}`).then(() => {
							const pageBlockNode = postContainer.querySelector(`.${this.class.postItemPostBlock}`);
							const resultBlockNode = contentWrapper.querySelector(`.${this.class.postItemPostBlock}`);
							if (pageBlockNode || resultBlockNode) {
								const pageClassList = this.filterPostBlockClassList(pageBlockNode.classList);
								const resultClassList = this.filterPostBlockClassList(resultBlockNode.classList);
								pageClassList.forEach(className => {
									pageBlockNode.classList.remove(className);
								});
								resultClassList.forEach(className => {
									pageBlockNode.classList.add(className);
								});
							}
							BitrixMobile.LazyLoad.showImages();
						});
						this.processDetailBlock(postContainer, contentWrapper, `.${this.class.postItemAttachedFileWrap}`).then(() => {
							BitrixMobile.LazyLoad.showImages();
						});
						this.processDetailBlock(postContainer, contentWrapper, `.${this.class.postItemInformWrap}`);
						this.processDetailBlock(postContainer, contentWrapper, `.${this.class.postItemInformWrapTree}`);
					} else {
					postContainer = postContainer.querySelector(`div.${this.class.postItemTopWrap}`);
					const contentPostItemTopWrap = contentWrapper.querySelector(`div.${this.class.postItemTopWrap}`);
					main_core.Runtime.html(postContainer, contentPostItemTopWrap.innerHTML).then(() => {
						oMSL.checkNodesHeight();
						BitrixMobile.LazyLoad.showImages();
						if (document.getElementById('framecache-block-feed')) {
							setTimeout(() => {
								this.updateFrameCache({
									timestamp: serverTimestamp
								});
							}, 750);
						}
					});
				}
				contentWrapper.remove();
			} else if (action === 'add') {
				this.setNewPostContainer(main_core.Tag.render`<div class="${this.class.postNewContainerTransformNew} ${this.class.postLazyLoadCheck}" ontransitionend="${this.handleInsertPostTransitionEnd.bind(this)}"></div>`);
				main_core.Dom.prepend(this.getNewPostContainer(), containerNode);
				mobile_utils.Utils.htmlWithInlineJS(this.getNewPostContainer(), content).then(() => {
					const postNode = this.getNewPostContainer().querySelector(`div.${this.class.listPost}`);
					main_core.Dom.style(this.getNewPostContainer(), 'height', `${postNode.scrollHeight + 12 /*margin-bottom*/}px`);
					if (serverTimestamp > 0) {
						this.setOptions({
							frameCacheTs: serverTimestamp
						});
					}
					oMSL.registerBlocksToCheck();
					setTimeout(() => {
						oMSL.checkNodesHeight();
					}, 100);
					setTimeout(() => {
						this.updateFrameCache({
							timestamp: serverTimestamp
						});
					}, 750);
				});
			}
			PublicationQueueInstance.emit('onPostInserted', new main_core_events.BaseEvent({
				data: {
					key: queueKey
				}
			}));
		}
		removePost(params) {
			const logId = parseInt(params.logId);
			if (logId <= 0) {
				return;
			}
			const itemNode = document.getElementById('lenta_item_' + logId);
			if (!itemNode) {
				return;
			}
			itemNode.remove();
		}
		filterPostBlockClassList(classList) {
			const result = [];
			Array.from(classList).forEach(className => {
				if (className === 'info-block-background' || className === 'info-block-background-with-title' || className === 'info-block-gratitude' || className === 'info-block-important' || className === 'ui-livefeed-background' || className.match(/info-block-gratitude-(.+)/i) || className.match(/ui-livefeed-background-(.+)/i)) {
					result.push(className);
				}
			});
			return result;
		}
		handleInsertPostTransitionEnd(event) {
			if (event.propertyName === 'height') {
				this.getNewPostContainer().classList.remove(this.class.postNewContainerTransformNew);
				this.getNewPostContainer().classList.remove(this.class.postNewContainerTransform);
				main_core.Dom.style(this.getNewPostContainer(), 'height', null);
				this.recalcMaxScroll();
				BitrixMobile.LazyLoad.showImages();
			}
		}
		onLazyLoadImageLoaded(event) {
			this.recalcMaxScroll();
			const [imageNode] = event.getData();
			if (imageNode) {
				const postCheckNode = imageNode.closest(`.${this.class.postLazyLoadCheck}`);
				if (postCheckNode) {
					const postNode = postCheckNode.querySelector(`div.${this.class.listPost}`);
					if (postNode) {
						postCheckNode.classList.add(this.class.postNewContainerTransform);
						main_core.Dom.style(postCheckNode, 'height', `${postNode.scrollHeight}px`);
						setTimeout(() => {
							postCheckNode.classList.remove(this.class.postNewContainerTransform);
							main_core.Dom.style(postCheckNode, 'height', null);
						}, 500);
					}
				}
			}
		}
		recalcMaxScroll() {
			this.setMaxScroll(document.documentElement.scrollHeight - 2 * window.innerHeight);
		}
		onMobileBizProcRenderLogMessages() {
			this.recalcMaxScroll();
		}
		onPinnedPanelChange(params) {
			const logId = params.logId ? parseInt(params.logId) : 0;
			const value = ['Y', 'N'].indexOf(params.value) !== -1 ? params.value : null;
			if (!logId || !value || !PinnedPanelInstance.getPinnedPanelNode()) {
				return;
			}
			let postNode = main_core.Type.isDomNode(params.postNode) ? params.postNode : null;
			if (!main_core.Type.isDomNode(params.postNode))
				// from detail in list
				{
					postNode = document.getElementById(`lenta_item_${logId}`);
				}
			if (!main_core.Type.isDomNode(postNode)) {
				return;
			}
			if (value === 'N') {
				PinnedPanelInstance.extractEntry({
					logId: logId,
					postNode: postNode,
					containerNode: document.getElementById(this.nodeId.feedContainer)
				});
			} else if (value === 'Y' && main_core.Type.isDomNode(params.postNode)) {
				app.showPopupLoader({
					text: ""
				});
				if (this.getOption('refreshFrameCacheNeeded', false) === true) {
					return;
				}
				const entityValue = postNode.getAttribute('data-security-entity-pin');
				const tokenValue = postNode.getAttribute('data-security-token-pin');
				PinnedPanelInstance.getPinnedData({
					logId: logId,
					entityValue: entityValue,
					tokenValue: tokenValue
				}).then(pinnedData => {
					app.hidePopupLoader();
					PinnedPanelInstance.insertEntry({
						logId: logId,
						postNode: params.postNode,
						pinnedContent: pinnedData
					});
				}, response => {
					app.hidePopupLoader();
				});
			}
		}
		onPostPinChanged(params) {
			const logId = params.logId ? parseInt(params.logId) : 0;
			const value = ['Y', 'N'].indexOf(params.value) !== -1 ? params.value : null;
			if (!logId || !value) {
				return;
			}
			const menuNode = document.getElementById('log-entry-menu-' + logId);
			if (!menuNode) {
				return;
			}
			let postNode = menuNode.closest(`.${this.class.detailPost}`);
			if (!postNode) {
				postNode = menuNode.closest(`.${this.class.listPost}`);
			}
			if (!postNode) {
				return;
			}
			if (value === 'Y') {
				postNode.classList.add(this.class.postItemPinActive);
			} else {
				postNode.classList.remove(this.class.postItemPinActive);
			}
		}
		handleClick(e) {
			if (e.target.classList.contains(this.class.pin)) {
				let post = null;
				let menuNode = null;
				let context = 'list';
				let postNode = e.target.closest(`.${this.class.listPost}`);
				if (postNode)
					// list
					{
						menuNode = postNode.querySelector('[data-menu-type="post"]');
						post = this.getPostFromNode(postNode);
					} else
					// detail
					{
						context = 'detail';
						postNode = e.target.closest(`.${this.class.detailPost}`);
						if (postNode) {
							menuNode = postNode.querySelector('[data-menu-type="post"]');
							if (menuNode) {
								post = this.getPostFromLogId(menuNode.getAttribute('data-log-id'));
							}
						}
					}
				if (post && menuNode) {
					return post.setPinned({
						menuNode,
						context
					});
				}
				e.stopPropagation();
				return e.preventDefault();
			} else if (e.target.classList.contains(this.class.addPostButton)) {
				this.openCreatePost();
			} else if (e.target.classList.contains(`.${PageScrollInstance.class.scrollButton}`) || e.target.closest(`.${PageScrollInstance.class.scrollButton}`)) {
				if (e.target.classList.contains(`.${PageScrollInstance.class.scrollButtonTop}`) || e.target.closest(`.${PageScrollInstance.class.scrollButtonTop}`)) {
					PageScrollInstance.scrollTo('top');
				} else if (e.target.classList.contains(`.${PageScrollInstance.class.scrollButtonBottom}`) || e.target.closest(`.${PageScrollInstance.class.scrollButtonBottom}`)) {
					PageScrollInstance.scrollTo('bottom');
				}
			} else if ((e.target.closest(`.${this.class.listWrapper}`) || e.target.closest(`.${this.class.pinnedPanel}`)) && !(e.target.tagName.toLowerCase() === 'a' && main_core.Type.isStringFilled(e.target.getAttribute('target')) && e.target.getAttribute('target').toLowerCase() === '_blank')) {
				const detailFromPinned = !!(e.target.classList.contains(this.class.postItemPinnedBlock) || e.target.closest(`.${this.class.postItemPinnedBlock}`));
				const detailFromNormal = !!(!detailFromPinned && (e.target.classList.contains(this.class.postItemPostContentView) || e.target.closest(`.${this.class.postItemPostContentView}`) || e.target.classList.contains(this.class.postItemDescriptionBlock) // tasks
				|| e.target.closest(`.${this.class.postItemDescriptionBlock}`)));
				const detailToComments = !!(!detailFromPinned && !detailFromNormal && (e.target.classList.contains(this.class.postItemInformComments) || e.target.closest(`.${this.class.postItemInformComments}`)));
				const detailToExpanded = !!(!detailFromPinned && !detailFromNormal && !detailToComments && (e.target.classList.contains(this.class.postItemInformMore) || e.target.closest(`.${this.class.postItemInformMore}`)));
				if (detailFromPinned || detailFromNormal || detailToComments || detailToExpanded) {
					const postNode = e.target.closest(`.${this.class.listPost}`);
					if (postNode) {
						const post = this.getPostFromNode(postNode);
						if (post) {
							post.openDetail({
								pathToEmptyPage: this.getOption('pathToEmptyPage', ''),
								pathToCalendarEvent: this.getOption('pathToCalendarEvent', ''),
								pathToTasksRouter: this.getOption('pathToTasksRouter', ''),
								event: e,
								focusComments: detailToComments,
								showFull: detailToExpanded
							});
						}
					}
					e.stopPropagation();
					return e.preventDefault();
				}
			} else if (e.target.closest(`.${this.class.postWrapper}`)) {
				const expand = !!(e.target.classList.contains(this.class.postItemInformMore) || e.target.closest(`.${this.class.postItemInformMore}`) || e.target.classList.contains(this.class.postItemMore) || e.target.closest(`.${this.class.postItemMore}`));
				let postItemGratitudeUsersSmallContainer = null;
				if (e.target.classList.contains(this.class.postItemGratitudeUsersSmallContainer)) {
					postItemGratitudeUsersSmallContainer = e.target;
				} else {
					postItemGratitudeUsersSmallContainer = e.target.closest(`.${this.class.postItemGratitudeUsersSmallContainer}`);
				}
				if (expand || main_core.Type.isDomNode(postItemGratitudeUsersSmallContainer)) {
					if (main_core.Type.isDomNode(postItemGratitudeUsersSmallContainer)) {
						postItemGratitudeUsersSmallContainer.style.display = 'none';
						const postItemGratitudeUsersSmallHidden = postItemGratitudeUsersSmallContainer.parentNode.querySelector(`.${this.class.postItemGratitudeUsersSmallHidden}`);
						if (postItemGratitudeUsersSmallHidden) {
							postItemGratitudeUsersSmallHidden.style.display = 'block';
						}
					}
					const logId = this.getOption('logId', 0);
					const post = new Post({
						logId: logId
					});
					post.expandText();
					e.stopPropagation();
					return e.preventDefault();
				}
				let importantUserListNode = null;
				if (e.target.classList.contains(this.class.postItemImportantUserList)) {
					importantUserListNode = e.target;
				} else {
					importantUserListNode = e.target.closest(`.${this.class.postItemImportantUserList}`);
				}
				if (importantUserListNode) {
					const inputNode = importantUserListNode.parentNode.querySelector('input');
					let postId = 0;
					if (main_core.Type.isDomNode(inputNode)) {
						postId = parseInt(inputNode.getAttribute('bx-data-post-id'));
					}
					if (postId > 0) {
						app.exec("openComponent", {
							name: "JSStackComponent",
							componentCode: "livefeed.important.list",
							scriptPath: "/mobileapp/jn/livefeed.important.list/?version=1.0.0",
							params: {
								POST_ID: postId,
								SETTINGS: this.getOption('importantData', {})
							},
							rootWidget: {
								name: 'list',
								settings: {
									objectName: "livefeedImportantListWidget",
									title: BX.message('MOBILE_EXT_LIVEFEED_USERS_LIST_TITLE'),
									modal: false,
									backdrop: {
										mediumPositionPercent: 75
									}
								}
							}
						}, false);
					}
				}
			}
		}
		getPostFromNode(node) {
			if (!main_core.Type.isDomNode(node)) {
				return;
			}
			const logId = parseInt(node.getAttribute('data-livefeed-id'));
			if (logId <= 0) {
				return;
			}
			return new Post({
				logId: logId,
				entryType: node.getAttribute('data-livefeed-post-entry-type'),
				useFollow: node.getAttribute('data-livefeed-post-use-follow') === 'Y',
				useTasks: node.getAttribute('data-livefeed-post-use-tasks') === 'Y',
				perm: node.getAttribute('data-livefeed-post-perm'),
				destinations: node.getAttribute('data-livefeed-post-destinations'),
				postId: parseInt(node.getAttribute('data-livefeed-post-id')),
				url: node.getAttribute('data-livefeed-post-url'),
				entityXmlId: node.getAttribute('data-livefeed-post-entity-xml-id'),
				readOnly: node.getAttribute('data-livefeed-post-read-only') === 'Y',
				contentTypeId: node.getAttribute('data-livefeed-post-content-type-id'),
				contentId: node.getAttribute('data-livefeed-post-content-id'),
				showFull: node.getAttribute('data-livefeed-post-show-full') === 'Y',
				taskId: parseInt(node.getAttribute('data-livefeed-task-id')),
				taskData: node.getAttribute('data-livefeed-task-data'),
				calendarEventId: parseInt(node.getAttribute('data-livefeed-calendar-event-id'))
			});
		}
		getPostFromLogId(logId) {
			let result = null;
			logId = parseInt(logId);
			if (logId <= 0) {
				return result;
			}
			result = new Post({
				logId
			});
			return result;
		}
		updateFrameCache(params) {
			let contentNode = document.getElementById('framecache-block-feed');
			if (!main_core.Type.isDomNode(contentNode)) {
				contentNode = document.getElementById('bxdynamic_feed_refresh');
			}
			if (!main_core.Type.isDomNode(contentNode)) {
				return;
			}
			const props = {
				USE_BROWSER_STORAGE: true,
				AUTO_UPDATE: true,
				USE_ANIMATION: false
			};
			const timestamp = typeof params.timestamp != 'undefined' ? parseInt(params.timestamp) : 0;
			if (timestamp > 0) {
				props.TS = timestamp;
			}
			BX.frameCache.writeCacheWithID('framecache-block-feed', contentNode.innerHTML, parseInt(Math.random() * 100000), JSON.stringify(props));
		}
		onMobilePlayerError(event) {
			const [player, src] = event.getData();
			if (!main_core.Type.isDomNode(player)) {
				return;
			}
			if (!main_core.Type.isStringFilled(src)) {
				return;
			}
			const container = player.parentNode;
			if (container) {
				if (container.querySelector('.disk-mobile-player-error-container')) {
					return;
				}
			} else {
				if (player.querySelector('.disk-mobile-player-error-container')) {
					return;
				}
			}
			const sources = player.getElementsByTagName('source');
			let sourcesLeft = sources.length;
			Array.from(sources).forEach(source => {
				if (main_core.Type.isStringFilled(source.src) && source.src === src) {
					main_core.Dom.remove(source);
					sourcesLeft--;
				}
			});
			if (sourcesLeft > 0) {
				return;
			}
			const errorContainer = main_core.Dom.create('div', {
				props: {
					className: 'disk-mobile-player-error-container'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'disk-mobile-player-error-icon'
					},
					html: ''
				}), main_core.Dom.create('div', {
					props: {
						className: 'disk-mobile-player-error-message'
					},
					html: main_core.Loc.getMessage('MOBILE_EXT_LIVEFEED_PLAYER_ERROR_MESSAGE')
				})]
			});
			const downloadLink = errorContainer.querySelector('.disk-mobile-player-download');
			if (downloadLink) {
				main_core.Dom.adjust(downloadLink, {
					events: {
						click: () => {
							app.openDocument({
								url: src
							});
						}
					}
				});
			}
			if (container) {
				player.style.display = 'none';
				container.appendChild(errorContainer);
			} else {
				main_core.Dom.adjust(player, {
					children: [errorContainer]
				});
			}
		}
		getApiVersion(feature) {
			let result = 0;
			switch (feature) {
				case 'layoutPostForm':
					result = 37;
					break;
				case 'pageMenu':
					result = 34;
					break;
				case 'tabs':
					result = 41;
					break;
			}
			return result;
		}
		sendErrorEval(script) {
			BX.evalGlobal('try { ' + script + ' } catch (e) { this.sendError(e.message, e.name, e.number); }');
		}
		sendError(message, url, linenumber) {
			mobile_ajax.Ajax.runAction('socialnetwork.api.livefeed.mobileLogError', {
				data: {
					message: message,
					url: url,
					lineNumber: linenumber
				}
			}).then(response => {}, response => {});
		}
		setLastActivityDate() {
			this.lastActivityDate = Math.round(new Date().getTime() / 1000);
		}
		getLastActivityDate() {
			return this.lastActivityDate;
		}
		afterEdit({
			responseData,
			logId
		}) {
			logId = !main_core.Type.isUndefined(logId) ? parseInt(logId) : 0;
			const newPostNode = main_core.Tag.render`<div>${responseData.text}</div>`;
			const container = document.getElementById('blog-post-first-after');
			if (container) {
				container.parentNode.insertBefore(newPostNode, container.nextSibling);
			}
			const detailTextNode = newPostNode.querySelector(`.post-item-post-block`);
			const topNode = newPostNode.querySelector(`.post-item-top`);
			const filesNode = newPostNode.querySelector(`.post-item-attached-file-wrap`);
			if (logId > 0 && detailTextNode && topNode) {
				const postData = {
					detailText: detailTextNode.innerHTML,
					topText: topNode.innerHTML,
					logID: logId
				};
				if (filesNode) {
					postData.filesBlockText = filesNode.innerHTML;
				}
				BXMobileApp.onCustomEvent('onEditedPostInserted', postData, true, true);
			}
			BitrixMobile.LazyLoad.showImages();
		}
	}
	const Instance = new Feed();
	const BalloonNotifierInstance = new BalloonNotifier();
	const NextPageLoaderInstance = new NextPageLoader();
	const NotificationBarInstance = new NotificationBar();
	const DatabaseUnsentPostInstance = new Database();
	const PublicationQueueInstance = new PublicationQueue();
	const PostMenuInstance = new PostMenu();
	const PageMenuInstance = new PageMenu();
	const PostFormManagerInstance = new PostFormManager();
	const PostFormOldManagerInstance = new PostFormOldManager();
	const PinnedPanelInstance = new PinnedPanel();
	const RatingInstance = new Rating();
	const ImportantManagerInstance = new ImportantManager();
	const SearchBarInstance = new SearchBar();
	const PageScrollInstance = new PageScroll();
	const FollowManagerInstance = new FollowManager();
	const CommentsInstance = new Comments();
	const PageInstance = new Page();

	exports.BalloonNotifierInstance = BalloonNotifierInstance;
	exports.BlogPost = BlogPost;
	exports.CommentsInstance = CommentsInstance;
	exports.DatabaseUnsentPostInstance = DatabaseUnsentPostInstance;
	exports.FollowManagerInstance = FollowManagerInstance;
	exports.ImportantManagerInstance = ImportantManagerInstance;
	exports.Instance = Instance;
	exports.NextPageLoaderInstance = NextPageLoaderInstance;
	exports.NotificationBarInstance = NotificationBarInstance;
	exports.PageInstance = PageInstance;
	exports.PageMenuInstance = PageMenuInstance;
	exports.PageScrollInstance = PageScrollInstance;
	exports.PinnedPanelInstance = PinnedPanelInstance;
	exports.Post = Post;
	exports.PostFormManagerInstance = PostFormManagerInstance;
	exports.PostFormOldManagerInstance = PostFormOldManagerInstance;
	exports.PostMenuInstance = PostMenuInstance;
	exports.PublicationQueueInstance = PublicationQueueInstance;
	exports.RatingInstance = RatingInstance;
	exports.SearchBarInstance = SearchBarInstance;
	exports.isRootFeedForNativeFab = isRootFeedForNativeFab;

})(this.BX.MobileLivefeed = this.BX.MobileLivefeed || {}, BX, BX.Event, BX.Mobile, BX.UI.Analytics, BX);
//# sourceMappingURL=livefeed.bundle.js.map
