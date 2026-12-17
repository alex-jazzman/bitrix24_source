/* eslint-disable */
this.BX = this.BX || {};
(function (exports, market_listItem, market_categories, market_installStore, ui_vue3_pinia, main_core_events, market_marketLinks, ui_vue3, main_core, market_applicationLimitStatus, ui_ears) {
	'use strict';

	function createGroupState() {
		return {
			apps: [],
			pages: 0,
			cur_page: 1,
			apps_count: 0,
			loading: false,
			error: false
		};
	}
	function createGroupsState() {
		return {
			main: createGroupState(),
			immune: createGroupState(),
			generation: 0,
			grouped: false
		};
	}
	function replaceGroup(state, page) {
		Object.assign(state, page, {
			apps: [...page.apps],
			loading: false,
			error: false
		});
	}

	class InstalledGroupsService {
		#getParams;
		constructor(getParams) {
			this.#getParams = getParams;
		}
		async load(filter, order, page, group) {
			const params = this.#getParams();
			const response = await main_core.ajax.runComponentAction(params.COMPONENT_NAME, 'filterApps', {
				mode: 'class',
				signedParameters: [],
				data: {
					params,
					filter,
					order,
					page,
					...(group ? {
						group
					} : {})
				}
			});
			return response.data;
		}
	}

	class InstalledGroups {
		#state;
		#service;
		#filter = {};
		#order = {};
		#disposed = false;
		constructor(state, getParams, service) {
			this.#state = state;
			this.#service = service ?? new InstalledGroupsService(getParams);
		}
		applyInitial(result, filter, order) {
			this.#filter = filter ? {
				...filter
			} : this.#filter;
			this.#order = order ? {
				...order
			} : this.#order;
			this.#state.generation++;
			this.#state.grouped = Boolean(result.groups?.main && result.groups?.immune);
			for (const group of ['main', 'immune']) {
				const page = this.#state.grouped ? result.groups?.[group] : null;
				replaceGroup(this.#state[group], page ?? createGroupState());
			}
			return this.#state.grouped;
		}
		async reset(filter, order) {
			const generation = ++this.#state.generation;
			const previousFilter = this.#filter;
			const previousOrder = this.#order;
			this.#filter = {
				...filter
			};
			this.#order = {
				...order
			};
			for (const group of ['main', 'immune']) {
				this.#state[group].loading = true;
				this.#state[group].error = false;
			}
			try {
				const result = await this.#service.load(this.#filter, this.#order, 1);
				if (!this.#isCurrent(generation)) {
					return null;
				}
				this.applyInitial(result);
				return result;
			} catch {
				if (this.#isCurrent(generation)) {
					this.#filter = previousFilter;
					this.#order = previousOrder;
					this.#state.main.error = true;
					this.#state.immune.error = true;
				}
				return null;
			} finally {
				if (this.#isCurrent(generation)) {
					this.#state.main.loading = false;
					this.#state.immune.loading = false;
				}
			}
		}
		async loadNext(group) {
			const state = this.#state[group];
			if (this.#disposed || !this.#state.grouped || state.loading || state.cur_page >= state.pages) {
				return false;
			}
			const generation = this.#state.generation;
			state.loading = true;
			try {
				const result = await this.#service.load(this.#filter, this.#order, state.cur_page + 1, group);
				if (!this.#isCurrent(generation)) {
					return false;
				}
				const page = result.groups?.[group];
				if (!page) {
					throw new Error('Missing installed group page');
				}
				replaceGroup(state, {
					...page,
					apps: [...state.apps, ...page.apps]
				});
				return true;
			} catch {
				if (this.#isCurrent(generation)) {
					state.error = true;
				}
				return false;
			} finally {
				if (this.#isCurrent(generation)) {
					state.loading = false;
				}
			}
		}
		destroy() {
			this.#disposed = true;
			this.#state.generation++;
		}
		#isCurrent(generation) {
			return !this.#disposed && generation === this.#state.generation;
		}
	}

	const ListApps = {
		components: {
			ListItem: market_listItem.ListItem,
			Categories: market_categories.Categories
		},
		props: ['params', 'result'],
		data() {
			return {
				installedGroups: createGroupsState(),
				selectedTag: '',
				selectedOrder: {},
				loader: false,
				bottomLoader: false,
				nextPageLoadWait: false,
				options: {
					filter: {
						empty: ''
					},
					order: {
						empty: ''
					},
					page: 1,
					analytics: {}
				},
				MarketLinks: market_marketLinks.MarketLinks
			};
		},
		computed: {
			mainUri: function () {
				return this.$root.mainUri.length > 0 ? this.$root.mainUri : this.MarketLinks.mainLink();
			},
			isCollection: function () {
				return this.params.IS_COLLECTION === 'Y';
			},
			isCategory: function () {
				return this.params.IS_CATEGORY === 'Y';
			},
			isFavorites: function () {
				return this.params.IS_FAVORITES === 'Y';
			},
			isInstalledList: function () {
				return this.params.IS_INSTALLED === 'Y';
			},
			applicationLimitStatus() {
				if (!this.isInstalledList) {
					return null;
				}
				return market_applicationLimitStatus.getApplicationLimitStatus(this.result.APPLICATION_LIMIT_STATUS);
			},
			applicationLimitCopy() {
				if (!this.applicationLimitStatus) {
					return null;
				}
				const prefix = `MARKET_LIST_APPS_JS_LIMIT_${this.applicationLimitStatus.state.toUpperCase()}`;
				return {
					badge: this.getApplicationLimitMessage(`${prefix}_BADGE`),
					title: this.getApplicationLimitMessage(`${prefix}_TITLE`),
					description: this.getApplicationLimitMessage(`${prefix}_DESCRIPTION`)
				};
			},
			applicationLimitBuyTarget() {
				if (!this.applicationLimitStatus) {
					return null;
				}
				const actions = this.result.VIBE_PLUS_APPLICATION_LIMIT?.actions;
				if (!Array.isArray(actions)) {
					return null;
				}
				const target = actions.find(action => action?.type === 'buy')?.target;
				if (!BX.type.isString(target) || target.trim() === '') {
					return null;
				}
				try {
					const url = new URL(target, window.location.origin);
					if (url.protocol === 'https:' || url.protocol === 'http:' && url.origin === window.location.origin) {
						return url.href;
					}
				} catch {
					return null;
				}
				return null;
			},
			isGroupedInstalled() {
				return this.isInstalledList && this.installedGroups.grouped;
			},
			existApps: function () {
				if (this.isGroupedInstalled) {
					return this.installedGroups.main.apps.length > 0 || this.installedGroups.immune.apps.length > 0;
				}
				return !!(this.result.APPS && BX.type.isArray(this.result.APPS) && this.result.APPS.length);
			},
			needSortMenu: function () {
				return this.result.SHOW_SORT_MENU === 'Y';
			},
			showCategories: function () {
				return !this.existApps && (this.isFavorites || this.isInstalledList);
			},
			showNextPageButton: function () {
				if (this.isGroupedInstalled) {
					return false;
				}
				if (this.result.CUR_PAGE && this.result.PAGES) {
					if (this.result.CUR_PAGE < this.result.PAGES) {
						return true;
					}
				}
				return false;
			},
			prevCategory: function () {
				if (this.isCategory) {
					for (let category of this.$root.result.CATEGORIES.ITEMS) {
						if (category.SUB_ITEMS) {
							for (let subCategory of category.SUB_ITEMS) {
								if (subCategory.CODE === this.params.CATEGORY) {
									return {
										'code': category.CODE,
										'name': category.NAME
									};
								}
							}
						}
					}
				}
				return '';
			},
			showPrevCategory: function () {
				return typeof this.prevCategory === 'object';
			},
			namePrevCategory: function () {
				if (this.prevCategory && this.prevCategory.hasOwnProperty('name')) {
					return this.prevCategory.name;
				}
				return '';
			},
			codePrevCategory: function () {
				if (this.prevCategory && this.prevCategory.hasOwnProperty('code')) {
					return this.prevCategory.code;
				}
				return '';
			},
			currentAppsCount: function () {
				if (this.isFavorites) {
					return this.$root.favNumbers;
				}
				return this.$root.result.CURRENT_APPS_CNT;
			},
			...ui_vue3_pinia.mapState(market_installStore.marketInstallState, ['installStep'])
		},
		watch: {
			'$root.showSkeleton': {
				flush: 'post',
				handler(showSkeleton) {
					if (!showSkeleton) {
						this.initGroupObservers();
					}
				}
			},
			result: {
				flush: 'sync',
				handler() {
					this.applyInstalledGroups();
				}
			},
			'installedGroups.main.loading': {
				handler(loading) {
					this.toggleGroupLoader('main', loading);
				}
			},
			'installedGroups.immune.loading': {
				handler(loading) {
					this.toggleGroupLoader('immune', loading);
				}
			}
		},
		created() {
			this.groupsFeature = ui_vue3.markRaw(new InstalledGroups(this.installedGroups, () => this.getInstalledGroupsParams()));
			this.groupObservers = {};
			this.groupLoaders = {};
			this.listRequestGeneration = 0;
			this.groupsDisposed = false;
			this.applyInstalledGroups();
		},
		beforeUnmount() {
			this.groupsDisposed = true;
			this.listRequestGeneration++;
			this.groupsFeature.destroy();
			this.disconnectGroupObservers();
			this.$Bitrix.eventEmitter.unsubscribe?.('market:loadContentFinish', this.loadContentFinish);
		},
		mounted: function () {
			this.setCurrentSort();
			this.setSelectedTag();
			this.bindNextPageEvent();
			this.bindPopupEvent();
			this.initBottomLoader();
			this.initTagEars();
			this.checkUrlParams();
			ui_vue3.nextTick(() => this.initGroupObservers());
			if (!this.$refs.marketCatalogCategories) {
				setTimeout(() => {
					this.initTagEars();
				}, 300);
			}
			this.$Bitrix.eventEmitter.subscribe('market:loadContentFinish', this.loadContentFinish);
		},
		methods: {
			...ui_vue3_pinia.mapActions(market_installStore.marketInstallState, ['resetInstallStep', 'stopOpenAppAfterInstall', 'isInstallPopupEvent']),
			getInstalledGroupsParams() {
				const params = {
					...this.params,
					REQUEST: {
						...this.params.REQUEST
					}
				};
				delete params.vibe_plus_limit;
				delete params.REQUEST.vibe_plus_limit;
				delete params.REQUEST.updates;
				if (this.isInstalledList && (this.result.VIBE_PLUS_LIMIT_MODE === true || this.result.VIBE_PLUS_LIMIT_MODE === 'Y')) {
					params.REQUEST.vibe_plus_limit = 'Y';
				}
				return params;
			},
			applyInstalledGroups() {
				if (!this.groupsFeature || this.groupsResult === this.result) {
					return;
				}
				this.groupsResult = this.result;
				this.listRequestGeneration++;
				this.loader = false;
				this.nextPageLoadWait = false;
				this.vibePlusLimitMode = this.isInstalledList && (this.result.VIBE_PLUS_LIMIT_MODE === true || this.result.VIBE_PLUS_LIMIT_MODE === 'Y' || this.params.REQUEST?.vibe_plus_limit === 'Y' || this.params.vibe_plus_limit === 'Y');
				this.setCurrentSort();
				this.setSelectedTag();
				this.groupsFeature.applyInitial(this.isInstalledList ? this.result : {}, this.getFilter(), this.options.order);
				this.disconnectGroupObservers();
				ui_vue3.nextTick(() => this.initGroupObservers());
			},
			disconnectGroupObservers() {
				for (const observer of Object.values(this.groupObservers)) {
					observer.disconnect();
				}
				for (const loader of Object.values(this.groupLoaders)) {
					loader.destroy();
				}
				this.groupObservers = {};
				this.groupLoaders = {};
			},
			initGroupObservers(group) {
				if (this.groupsDisposed || !this.isGroupedInstalled) {
					return;
				}
				for (const name of group ? [group] : ['main', 'immune']) {
					this.groupObservers[name]?.disconnect();
					this.groupLoaders[name]?.destroy();
					delete this.groupObservers[name];
					delete this.groupLoaders[name];
					const target = this.$refs[`${name}GroupSentinel`];
					if (!target) {
						continue;
					}
					this.groupLoaders[name] = new BX.Loader({
						target,
						size: 100
					});
					this.toggleGroupLoader(name, this.installedGroups[name].loading);
					const generation = this.installedGroups.generation;
					const observer = new IntersectionObserver(entries => {
						if (!this.groupsDisposed && generation === this.installedGroups.generation && this.groupObservers[name] === observer && entries.some(entry => entry.isIntersecting)) {
							this.loadNextGroup(name);
						}
					}, {
						rootMargin: '0px 0px 300px 0px'
					});
					this.groupObservers[name] = observer;
					observer.observe(target);
				}
			},
			toggleGroupLoader(group, loading) {
				this.groupLoaders?.[group]?.[loading ? 'show' : 'hide']();
			},
			async loadNextGroup(group, event) {
				const retryButton = event?.currentTarget;
				const applied = await this.groupsFeature.loadNext(group);
				if (applied) {
					ui_vue3.nextTick(() => {
						this.initGroupObservers(group);
						if (retryButton && !retryButton.isConnected && document.activeElement === document.body) {
							this.$refs[`${group}GroupGrid`]?.focus({
								preventScroll: true
							});
						}
					});
				}
			},
			async resetInstalledGroups(favoriteIndex) {
				this.disconnectGroupObservers();
				const generation = this.listRequestGeneration;
				const response = await this.groupsFeature.reset(this.options.filter, this.options.order);
				if (this.groupsDisposed || generation !== this.listRequestGeneration) {
					return;
				}
				this.loadItemsFinish(favoriteIndex);
				if (response) {
					if (this.isGroupedInstalled) {
						const {
							main,
							immune
						} = this.installedGroups;
						this.$root.result.CURRENT_APPS_CNT = main.apps_count + immune.apps_count;
					} else if (Array.isArray(response.apps)) {
						this.result.APPS = response.apps;
						this.result.CUR_PAGE = response.cur_page;
						this.result.PAGES = response.pages;
						this.$root.result.CURRENT_APPS_CNT = response.apps_count;
					}
					if (this.needSortMenu) {
						this.result.SORT_INFO.CURRENT = this.selectedOrder;
					}
				}
				ui_vue3.nextTick(() => this.initGroupObservers());
			},
			getApplicationLimitMessage(key) {
				const status = this.applicationLimitStatus;
				const message = this.$Bitrix.Loc.getMessage(key) ?? '';
				if (!status) {
					return '';
				}
				const values = {
					'#COUNT#': this.formatApplicationLimitNumber(status.count),
					'#LIMIT#': this.formatApplicationLimitNumber(status.limit),
					'#EXCESS#': this.formatApplicationLimitNumber(status.count - status.limit)
				};
				return message.replaceAll(/#(?:COUNT|LIMIT|EXCESS)#/g, placeholder => values[placeholder]);
			},
			formatApplicationLimitNumber(value) {
				return value > 99 ? '99+' : String(value);
			},
			isSelectedTag: function (tag) {
				return tag === this.selectedTag;
			},
			setCurrentSort: function () {
				if (this.needSortMenu) {
					this.options.order = this.result.SORT_INFO.CURRENT.VALUE;
					this.selectedOrder = this.result.SORT_INFO.CURRENT;
				}
			},
			checkUrlParams: function () {
				const urlParams = new URLSearchParams(window.location.search);
				const tag = urlParams.get('tag');
				if (Array.isArray(this.filters) && this.result.FILTER_TAGS.some(x => x.name === tag)) {
					this.result.SELECTED_TAG = tag;
					this.filterTag(tag);
				}
			},
			setSelectedTag: function () {
				if (this.result.hasOwnProperty('SELECTED_TAG') && this.result.SELECTED_TAG.length > 0) {
					this.selectedTag = this.result.SELECTED_TAG;
				} else {
					this.selectedTag = '';
				}
			},
			bindNextPageEvent: function () {
				BX.bind(document, 'scroll', event => {
					if (this.needLoadNextPage(event.currentTarget)) {
						this.nextPage();
					}
				});
			},
			bindPopupEvent: function () {
				main_core_events.EventEmitter.subscribe('BX.Main.Popup:onClose', this.onClosePopup);
			},
			onClosePopup: function (event) {
				if (!this.isInstallPopupEvent(event) || this.installStep !== 2 && this.installStep !== 3) {
					return;
				}
				this.stopOpenAppAfterInstall();
				this.$root.updatePage(this.MarketLinks.installedLink(), 'list');
				this.resetInstallStep();
			},
			initBottomLoader: function () {
				if (!this.$refs.marketCatalogBottomLoader) {
					return;
				}
				this.bottomLoader = new BX.Loader({
					target: this.$refs.marketCatalogBottomLoader,
					size: 100
				});
			},
			initTagEars: function () {
				if (!this.$refs.marketCatalogCategories) {
					return;
				}
				new ui_ears.Ears({
					container: this.$refs.marketCatalogCategories,
					smallSize: true,
					noScrollbar: true
				}).init();
				this.setVisibleTags();
			},
			setVisibleTags: function () {
				if (!this.$refs.marketCatalogCategories) {
					return;
				}
				const tags = this.$refs.marketCatalogCategories.querySelectorAll('.market-catalog__categories-item');
				for (let item of tags) {
					if (!this.isVisible(item)) {
						item.dataset.visible = 'N';
					}
				}
			},
			isCurrentSort: function (item) {
				return JSON.stringify(item) === JSON.stringify(this.options.order);
			},
			filterTag: function (tag, event) {
				if (this.loader) {
					return;
				}
				this.selectedTag = this.isSelectedTag(tag) ? '' : tag;
				this.options.filter = this.getFilter();
				if (!this.isGroupedInstalled) {
					this.params.REQUEST = this.vibePlusLimitMode ? {
						vibe_plus_limit: 'Y'
					} : [];
				}
				this.options.page = 1;
				this.setTagAnalyticsLabel(event?.currentTarget);
				this.showLoader();
				this.loadItems();
				this.cleanTagAnalyticsLabel();
			},
			setTagAnalyticsLabel: function (target) {
				if (!target || !target.dataset || !target.dataset.visible) {
					return;
				}
				this.options.analytics.isFilterTag = 'Y';
				this.options.analytics.tagIsVisible = target.dataset.visible;
			},
			cleanTagAnalyticsLabel: function () {
				delete this.options.analytics.isFilterTag;
				delete this.options.analytics.tagIsVisible;
			},
			nextPage: function () {
				if (this.isGroupedInstalled || this.nextPageLoadWait) {
					return;
				}
				this.nextPageLoadWait = true;
				this.options.filter = this.getFilter();
				this.options.page = parseInt(this.result.CUR_PAGE, 10) + 1;
				if (this.bottomLoader) {
					this.bottomLoader.show();
				}
				this.loadItems(true);
			},
			loadItems: function (append, favoriteIndex) {
				if (!append) {
					this.listRequestGeneration++;
				}
				if (this.isGroupedInstalled) {
					this.resetInstalledGroups(favoriteIndex);
					return;
				}
				const generation = this.listRequestGeneration;
				append = append || false;
				BX.ajax.runComponentAction(this.params.COMPONENT_NAME, 'filterApps', {
					mode: 'class',
					signedParameters: [],
					data: {
						params: this.params,
						filter: this.options.filter,
						order: this.options.order,
						page: this.options.page
					},
					analyticsLabel: {
						params: this.params,
						filter: this.options.filter,
						order: this.options.order,
						page: this.options.page,
						analyticsOptions: this.options.analytics
					}
				}).then(response => {
					if (this.groupsDisposed || generation !== this.listRequestGeneration) {
						return;
					}
					this.loadItemsFinish(favoriteIndex);
					if (response.data && BX.type.isArray(response.data.apps)) {
						if (append) {
							this.result.APPS = this.result.APPS.concat(response.data.apps);
						} else {
							this.result.APPS = response.data.apps;
						}
						this.result.CUR_PAGE = response.data.cur_page;
						this.result.PAGES = response.data.pages;
						if (this.needSortMenu) {
							this.result.SORT_INFO.CURRENT = this.selectedOrder;
						}
						if (response.data.apps_count || response.data.apps_count === 0) {
							this.$root.result.CURRENT_APPS_CNT = response.data.apps_count;
						}
					}
				}, response => {
					if (this.groupsDisposed || generation !== this.listRequestGeneration) {
						return;
					}
					this.loadItemsFinish(favoriteIndex);
				});
			},
			orderBy: function (menuItem) {
				if (this.loader) {
					return;
				}
				if (this.isCurrentSort(menuItem.VALUE)) {
					return;
				}
				this.options.filter = this.getFilter();
				this.options.order = menuItem.VALUE;
				this.selectedOrder = menuItem;
				this.options.page = 1;
				this.showLoader();
				this.loadItems();
			},
			getFilter: function () {
				let filter = {
					tag: this.selectedTag
				};
				if (this.result.CATEGORY_TAGS === 'Y') {
					filter = {
						categoryTag: this.selectedTag
					};
				}
				return filter;
			},
			showLoader: function () {
				this.loader = true;
			},
			loadItemsFinish: function (favoriteIndex) {
				this.loader = false;
				this.nextPageLoadWait = false;
				if (this.bottomLoader) {
					this.bottomLoader.hide();
				}
				this.$Bitrix.eventEmitter.emit('market:rmFavorite', {
					favoriteIndex: favoriteIndex
				});
				ui_vue3.nextTick(() => {
					this.initBottomLoader();
				});
				if (favoriteIndex) {
					window.scrollTo({
						top: this.$refs.marketCatalogTitleBlock.getBoundingClientRect().top,
						behavior: 'smooth'
					});
				}
			},
			loadContentFinish: function () {
				this.applyInstalledGroups();
				setTimeout(() => {
					this.setCurrentSort();
					this.setSelectedTag();
					this.initTagEars();
					this.initBottomLoader();
				}, 300);
			},
			needLoadNextPage: function (document) {
				if (!document || !document.scrollingElement || !document.scrollingElement.scrollHeight || !this.showNextPageButton || this.nextPageLoadWait) {
					return false;
				}
				const doc = document.scrollingElement;
				return doc.scrollTop >= doc.scrollHeight - doc.offsetHeight * 2;
			},
			isVisible: function (target) {
				const targetPosition = {
					top: window.pageYOffset + target.getBoundingClientRect().top,
					left: window.pageXOffset + target.getBoundingClientRect().left,
					right: window.pageXOffset + target.getBoundingClientRect().right,
					bottom: window.pageYOffset + target.getBoundingClientRect().bottom
				};
				const windowPosition = {
					top: window.pageYOffset,
					left: window.pageXOffset,
					right: window.pageXOffset + document.documentElement.clientWidth,
					bottom: window.pageYOffset + document.documentElement.clientHeight
				};
				return targetPosition.bottom > windowPosition.top && targetPosition.top < windowPosition.bottom && targetPosition.right > windowPosition.left && targetPosition.left < windowPosition.right;
			},
			openCatalog() {
				BX.MarketToolbar.catalogClick();
			}
		},
		template: `
		<img class="market-skeleton-img"
			 :src="$root.getSkeletonPath"
			 v-if="$root.showSkeleton"
		>
		<div class="market-catalog" id="market-catalog-container-id"
			 v-else
		>
			<div class="market-catalog__nav">
				<div class="market-catalog__breadcrumbs">
					<div class="market-catalog__breadcrumbs_item" v-if="!$root.hideBreadcrumbs">
						<a class="market-catalog__breadcrumbs_link"
							 data-slider-ignore-autobinding="true"
							 :href="mainUri"
							 data-load-content="main"
							 @click.prevent="$root.emitLoadContent"
						>
							{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_LINK_MAIN') }}
						</a>
					</div>
					<template v-if="showPrevCategory">
						<div class="market-catalog__breadcrumbs_item">
							<span class="market-catalog__breadcrumbs_point">&#183;</span>
						</div>
						<div class="market-catalog__breadcrumbs_item">
							<a class="market-catalog__breadcrumbs_link"
								 :href="MarketLinks.categoryLink(codePrevCategory)"
								 data-slider-ignore-autobinding="true"
								 data-load-content="list"
								 @click.prevent="$root.emitLoadContent"
							>
								{{ namePrevCategory }}
							</a>
						</div>
					</template>
				</div>
		
				<div class="market-catalog__title-block"
					 ref="marketCatalogTitleBlock"
					 v-if="$root.showTitle"
				>
					<div class="market-catalog__title">
						<div class="market-catalog__title_name">{{ $root.result.TITLE }}</div>
						<span
							v-if="applicationLimitCopy"
							class="market-catalog__application-limit-badge"
							:aria-label="applicationLimitCopy.badge"
						>
							{{ applicationLimitCopy.badge }}
						</span>
						<div class="market-catalog__title_counter"
							 v-if="currentAppsCount > 0"
						>{{ currentAppsCount }}</div>
					</div>
				</div>
				
				<div class="market-catalog__categories" ref="marketCatalogCategories">
					<template v-if="result.FILTER_TAGS">
						<span class="market-catalog__categories-item"
								data-visible="Y"
								v-for="tag in result.FILTER_TAGS"
								:class="[{'--checked': isSelectedTag(tag.value)}]"
								@click="filterTag(tag.value, $event)"
						>
							{{ tag.name }}
						</span>
					</template>
					<template v-else-if="result.FILTER_CATEGORIES">
						<span class="market-catalog__categories-item"
								v-for="tag in result.FILTER_CATEGORIES"
								:class="[{'--checked': isSelectedTag(tag.value)}]"
								:data-href="MarketLinks.categoryLink(tag.value)"
								data-load-content="list"
								@click.prevent="$root.emitLoadContent"
						>
							{{ tag.name }}
						</span>
					</template>
				</div>
			</div>
		
			<div class="market-catalog__content">
				<div class="market-catalog__sorting" v-if="needSortMenu">
					<div class="market-catalog__sorting-name">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_SORT') }}</div>
					<span :class="['market-catalog__sorting-link', {'--active': isCurrentSort(sortItem.VALUE)}]"
							v-for="sortItem in result.SORT_INFO.LIST"
							@click="orderBy(sortItem)"
					>
							{{ sortItem.NAME }}
						</span>
				</div>
				<section
					v-if="applicationLimitCopy"
					class="market-catalog__application-limit-notice"
					role="status"
					aria-live="polite"
				>
					<div class="market-catalog__application-limit-text">
						<h2 class="market-catalog__application-limit-title">{{ applicationLimitCopy.title }}</h2>
						<p class="market-catalog__application-limit-description">{{ applicationLimitCopy.description }}</p>
						<a
							v-if="applicationLimitBuyTarget"
							class="ui-btn --air --style-filled market-catalog__application-limit-buy"
							:href="applicationLimitBuyTarget"
							>{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_LIMIT_BUY') }}</a>
					</div>
					<img
						class="market-catalog__application-limit-mascot"
						src="/bitrix/js/market/vibe-plus-application-limit-popup/images/limit-mascot.webp"
						srcset="/bitrix/js/market/vibe-plus-application-limit-popup/images/limit-mascot.webp 1x, /bitrix/js/market/vibe-plus-application-limit-popup/images/limit-mascot@2x.webp 2x"
						alt=""
						aria-hidden="true"
					>
				</section>
		
				<div class="market-catalog__elements" v-if="!existApps && !loader">
					<div class="market-catalog__elements_no-updates" v-if="isCollection || isCategory">
						<div class="market-catalog__elements_no-updates-icon">
							<img src="/bitrix/js/market/images/no-apps.svg" alt="">
						</div>
						<div class="market-catalog__elements_no-updates-title">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_NO_APPS_MATCHING_YOUR_REQUEST_TITLE') }}</div>
						<div class="market-catalog__elements_no-updates-description">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_NO_APPS_MATCHING_YOUR_REQUEST_DESCRIPTION') }}</div>
						<div class="market-catalog__elements_no-updates-button">
							<button class="ui-btn --air --style-outline-accent-2" @click="openCatalog">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_NO_APPS_MATCHING_YOUR_REQUEST_CATALOG_BUTTON') }}</button>
						</div>
					</div>
					<div class="market-catalog__elements_no-updates" v-if="isFavorites">
						<div class="market-catalog__elements_no-updates-icon">
							<img src="/bitrix/js/market/images/no-favorites.svg" alt="">
						</div>
						<div class="market-catalog__elements_no-updates-title">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_THERE_IS_NOTHING_IN_FAVORETES') }}</div>
						<div class="market-catalog__elements_no-updates-description">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_MARK_THE_APPS_YOU_LIKE') }}</div>
						<div class="market-catalog__elements_no-updates-description">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_SEARCH_APPS_ON_CATEGORIES') }}</div>
					</div>
					<div class="market-catalog__elements_no-updates" v-if="isInstalledList && !this.selectedTag">
						<div class="market-catalog__elements_no-updates-icon">
							<img src="/bitrix/js/market/images/no-installed.svg" alt="">
						</div>
						<div class="market-catalog__elements_no-updates-title">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_NO_APPS_INSTALLED') }}</div>
						<div class="market-catalog__elements_no-updates-description">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_CHOOSE_FROM_MANY_APP_CATEGORIES') }}</div>
					</div>
					<div class="market-catalog__elements_no-updates" v-if="isInstalledList && this.selectedTag">
						<div class="market-catalog__elements_no-updates-icon">
							<img src="/bitrix/js/market/images/no-updates.svg" alt="">
						</div>
						<div class="market-catalog__elements_no-updates-title">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_NO_UPDATES') }}</div>
						<div class="market-catalog__elements_no-updates-description">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_THERE_ARE_NO_APPS_THAT_NEED_UPDATING') }}</div>
					</div>
				</div>
				<img class="market-search-skeleton-img"
					 src="/bitrix/images/market/slider/items.svg"
					 v-if="loader"
				>
				<template v-else>
					<template v-if="isGroupedInstalled">
						<div class="market-catalog__elements" data-testid="market-installed-main" ref="mainGroupGrid" tabindex="-1">
							<ListItem
								v-for="(appItem, index) in installedGroups.main.apps"
								:key="appItem.CODE"
								:item="appItem" :params="params" :index="index"
							/>
						</div>
						<div v-if="installedGroups.main.cur_page < installedGroups.main.pages"
							ref="mainGroupSentinel" class="market-catalog__elements_loader"
							data-testid="market-installed-main-sentinel" aria-hidden="true"
						></div>
						<button
							v-if="installedGroups.main.error && installedGroups.main.cur_page < installedGroups.main.pages"
							type="button" class="ui-btn --air --style-outline-accent-2"
							:aria-disabled="installedGroups.main.loading"
							:aria-busy="installedGroups.main.loading"
							data-testid="market-installed-main-retry"
							@click="loadNextGroup('main', $event)"
						>{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_RETRY_LOADING') }}</button>
						<section v-if="installedGroups.immune.apps_count > 0" data-testid="market-installed-immune">
							<h2 class="market-catalog__immune-title">{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_IMMUNE_GROUP_TITLE') }}</h2>
							<div class="market-catalog__elements" ref="immuneGroupGrid" tabindex="-1">
								<ListItem
									v-for="(appItem, index) in installedGroups.immune.apps"
									:key="appItem.CODE"
									:item="appItem" :params="params" :index="index"
								/>
							</div>
							<div v-if="installedGroups.immune.cur_page < installedGroups.immune.pages"
								ref="immuneGroupSentinel" class="market-catalog__elements_loader"
								data-testid="market-installed-immune-sentinel" aria-hidden="true"
							></div>
							<button
								v-if="installedGroups.immune.error && installedGroups.immune.cur_page < installedGroups.immune.pages"
								type="button" class="ui-btn --air --style-outline-accent-2"
								:aria-disabled="installedGroups.immune.loading"
							:aria-busy="installedGroups.immune.loading"
								data-testid="market-installed-immune-retry"
								@click="loadNextGroup('immune', $event)"
							>{{ $Bitrix.Loc.getMessage('MARKET_LIST_APPS_JS_RETRY_LOADING') }}</button>
						</section>
					</template>
					<div class="market-catalog__elements" v-else-if="existApps">
						<ListItem
							v-for="(appItem, index) in result.APPS"
							:item="appItem"
							:params="params"
							:index="index"
						/>
					</div>
					<div v-if="!isGroupedInstalled" ref="marketCatalogBottomLoader"
						:class="{'market-catalog__elements_loader': showNextPageButton}"
					></div>
					<Categories
						v-if="showCategories"
						:categories="$root.categories"
					/>
				</template>
			</div>
		</div>
	`
	};

	exports.ListApps = ListApps;

})(this.BX.Market = this.BX.Market || {}, BX.Market, BX.Market, BX.Market, BX.Vue3.Pinia, BX.Event, BX.Market, BX.Vue3, BX, BX.Market, BX.UI);
