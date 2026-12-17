/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, crm_integration_ui_bannerDispatcher, crm_tourManager, ui_tour) {
	'use strict';

	class State {
		#ahaSeenByGroup = new Map();
		#tourStarted = false;
		#grids = new Map();
		configure(gridId, config) {
			const {
				ahaSeen,
				tourStarted,
				...gridConfig
			} = config;
			if (ahaSeen && gridConfig.ahaGroupKey) {
				this.#ahaSeenByGroup.set(gridConfig.ahaGroupKey, true);
			}
			this.#tourStarted = this.#tourStarted || tourStarted;
			this.#grids.set(gridId, gridConfig);
		}
		getConfig(gridId) {
			const config = this.#grids.get(gridId);
			if (!config) {
				return null;
			}
			return {
				...config,
				ahaSeen: config.ahaGroupKey !== null && this.hasSeenAha(config.ahaGroupKey),
				tourStarted: this.#tourStarted
			};
		}
		disposeGrid(gridId) {
			this.#grids.delete(gridId);
		}
		markAhaSeen(ahaGroupKey) {
			this.#ahaSeenByGroup.set(ahaGroupKey, true);
		}
		markTourStarted() {
			this.#tourStarted = true;
		}
		hasSeenAha(ahaGroupKey) {
			return ahaGroupKey !== null && this.#ahaSeenByGroup.get(ahaGroupKey) === true;
		}
		hasStartedTour() {
			return this.#tourStarted;
		}
	}

	const AhaOptionNames = {
		deal: 'duplicate-search-onboarding-aha-deal',
		smartInvoice: 'duplicate-search-onboarding-aha-smart-invoice',
		quote: 'duplicate-search-onboarding-aha-quote',
		dynamic: 'duplicate-search-onboarding-aha-dynamic'
	};
	class Preference {
		save(field, ahaGroupKey) {
			if (field !== 'ahaSeen' && field !== 'tourStarted') {
				throw new TypeError('Unknown duplicate search onboarding preference');
			}
			const option = field === 'ahaSeen' ? ahaGroupKey && ['crm.tour', AhaOptionNames[ahaGroupKey], 'closed'] : ['crm', 'duplicate-search-onboarding-tour', 'tourStarted'];
			if (!option) {
				throw new TypeError('Aha group is required to save its preference');
			}
			const [category, optionName, optionField] = option;
			const {
				userOptions
			} = window.BX;
			userOptions.save(category, optionName, optionField, 'Y', false);
		}
	}

	class Preferences {
		#state;
		#preference = new Preference();
		constructor(state) {
			this.#state = state;
		}
		consumeAha(ahaGroupKey) {
			if (!ahaGroupKey || this.#state.hasSeenAha(ahaGroupKey)) {
				return;
			}
			this.#state.markAhaSeen(ahaGroupKey);
			this.#save('ahaSeen', ahaGroupKey);
		}
		beginTour() {
			if (this.#state.hasStartedTour()) {
				return;
			}
			this.#state.markTourStarted();
			this.#save('tourStarted');
		}
		#save(field, ahaGroupKey) {
			try {
				this.#preference.save(field, ahaGroupKey);
			} catch {
			}
		}
	}

	class Tour {
		#id;
		#guide;
		#options;
		#hasContent;
		#started = false;
		#shown = false;
		#finished = false;
		#pausing = false;
		constructor(options) {
			this.#id = options.id;
			this.#options = options;
			this.#hasContent = options.steps.every(step => main_core.Type.isStringFilled(step.title) && main_core.Type.isStringFilled(step.text)) && (!options.action || main_core.Type.isStringFilled(options.action.text));
			this.#guide = new ui_tour.Guide({
				id: options.id,
				steps: options.steps.map(step => ({
					...step,
					title: main_core.Text.encode(step.title),
					text: main_core.Text.encode(step.text),
					buttons: options.action ? [{
						text: main_core.Text.encode(options.action.text),
						event: this.#handleAction
					}] : options.onEvents ? [{
						text: main_core.Loc.getMessage('JS_UI_TOUR_BUTTON') ?? '',
						event: this.#handleNext
					}] : []
				})),
				canShowWithoutTarget: false,
				autoSave: false,
				overlay: options.overlay ?? true,
				onEvents: options.onEvents ?? false
			});
			this.#guide.steps.forEach(step => step.subscribe('Step:onShow', this.#handleShow));
			this.#guide.subscribe('UI.Tour.Guide:onFinish', this.#handleFinish);
		}
		getId() {
			return this.#id;
		}
		getGuide() {
			return this.#guide;
		}
		canShow() {
			if (this.#finished || !this.#hasContent) {
				return false;
			}
			const gate = this.#started && this.#options.canResume ? this.#options.canResume : this.#options.canShow;
			return gate() && this.#guide.steps.every(step => step.isTargetVisible());
		}
		show() {
			if (!this.#shown && this.canShow()) {
				this.#guide.start();
			}
		}
		isShown() {
			return this.#shown;
		}
		closeWithoutSave() {
			if (!this.#shown || this.#finished) {
				return;
			}
			this.#pausing = true;
			const currentStepIndex = this.#guide.currentStepIndex;
			try {
				this.#guide.close();
			} finally {
				this.#guide.currentStepIndex = currentStepIndex;
				this.#pausing = false;
				this.#shown = false;
			}
		}
		dismiss() {
			if (!this.#shown || this.#finished) {
				return false;
			}
			this.#guide.close();
			return true;
		}
		close() {
			if (this.#finished) {
				return;
			}
			this.#finished = true;
			if (this.#shown) {
				this.#guide.close();
			}
			this.#shown = false;
			this.#unsubscribe();
		}
		#handleShow = () => {
			if (this.#finished) {
				return;
			}
			const popup = this.#guide.getPopup()?.getPopupContainer();
			if (popup) {
				main_core.Dom.addClass(popup, 'crm-whats-new-slide-air');
				if (this.#options.onEvents && !this.#options.action) {
					const button = this.#guide.getPopup()?.getButtons()?.[0];
					const buttonNode = button?.getContainer();
					const isLastStep = this.#guide.currentStepIndex === this.#guide.steps.length - 1;
					if (buttonNode) {
						buttonNode.textContent = main_core.Loc.getMessage(isLastStep ? 'JS_UI_TOUR_BUTTON_CLOSE' : 'JS_UI_TOUR_BUTTON') ?? '';
					}
				}
			}
			this.#shown = true;
			if (!this.#started) {
				this.#started = true;
				this.#options.onFirstShow?.();
			}
		};
		#handleFinish = () => {
			const wasShown = this.#shown;
			this.#shown = false;
			if (this.#pausing || this.#finished) {
				return;
			}
			this.#finished = true;
			if (wasShown) {
				this.#options.onFinish?.();
			}
			this.#unsubscribe();
		};
		#handleAction = () => {
			if (this.dismiss()) {
				this.#options.action?.run();
			}
		};
		#handleNext = () => {
			if (!this.#shown || this.#finished) {
				return;
			}
			if (this.#guide.currentStepIndex === this.#guide.steps.length - 1) {
				this.dismiss();
				return;
			}
			this.#guide.handleClickOnNextBtn();
		};
		#unsubscribe() {
			this.#guide.steps.forEach(step => step.unsubscribe('Step:onShow', this.#handleShow));
			this.#guide.unsubscribe('UI.Tour.Guide:onFinish', this.#handleFinish);
		}
	}

	class Aha extends Tour {
		constructor(options) {
			super({
				...options,
				steps: [{
					target: options.target,
					title: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_ONBOARDING_AHA_TITLE') ?? '',
					text: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_ONBOARDING_AHA_TEXT') ?? '',
					events: {
						onShow: event => {
							const guide = event?.getData()?.guide;
							const popup = guide?.getPopup()?.getPopupContainer();
							if (!popup) {
								return;
							}
							let classList = 'crm-whats-new-slide-air';
							if (main_core.Type.isArrayFilled(guide.steps[0].buttons)) {
								classList += ' --with-buttons';
							}
							main_core.Dom.addClass(popup, `${classList} crm-duplicate-search-onboarding-aha`);
						}
					}
				}],
				action: {
					text: main_core.Loc.getMessage('CRM_DUPLICATE_SEARCH_ONBOARDING_AHA_CTA') ?? '',
					run: options.onAction
				},
				overlay: false,
				onEvents: true
			});
		}
	}

	class Walkthrough extends Tour {
		constructor(options) {
			const rootRef = 'current' in options.root ? options.root : {
				current: options.root
			};
			const isContextAvailable = () => rootRef.current?.isConnected === true && options.isOpen();
			super({
				id: options.id,
				canShow: () => isContextAvailable() && options.canShow(),
				canResume: () => isContextAvailable() && (options.canResume?.() ?? true),
				onFirstShow: options.onFirstShow,
				onFinish: options.onFinish,
				onEvents: true,
				steps: ['fields', 'rule', 'templates', 'start'].map(name => ({
					target: () => rootRef.current?.querySelector(`[data-onboarding="${name}"]`) ?? null,
					title: main_core.Loc.getMessage(`CRM_DUPLICATE_SEARCH_ONBOARDING_TOUR_${name.toUpperCase()}_TITLE`) ?? '',
					text: main_core.Loc.getMessage(`CRM_DUPLICATE_SEARCH_ONBOARDING_TOUR_${name.toUpperCase()}_TEXT`) ?? ''
				}))
			});
		}
	}

	class Onboarding {
		#state;
		#preferences;
		#tourManager;
		#bannerDispatcher;
		#grids = new Map();
		#generations = new Map();
		constructor(state = new State(), preferences = new Preferences(state), tourManager = crm_tourManager.TourManager.getInstance(), bannerDispatcher = new crm_integration_ui_bannerDispatcher.BannerDispatcher()) {
			this.#state = state;
			this.#preferences = preferences;
			this.#tourManager = tourManager;
			this.#bannerDispatcher = bannerDispatcher;
		}
		configure(gridId, config) {
			const current = this.#grids.get(gridId);
			if (current) {
				this.#closeContext(current);
			}
			this.#state.configure(gridId, config);
			const generation = (this.#generations.get(gridId) ?? 0) + 1;
			this.#generations.set(gridId, generation);
			this.#grids.set(gridId, {
				gridId,
				config,
				generation,
				configuredAt: performance.now(),
				aha: null,
				tour: null,
				tourRoot: null,
				tourRootRef: null,
				tourStarted: false,
				ahaRegistrations: new Map(),
				ahaObserver: null,
				tourObserver: null
			});
		}
		registerAha(registration) {
			const context = this.#grids.get(registration.gridId);
			if (!context) {
				return;
			}
			context.ahaRegistrations.set(registration.source ?? 'settings', registration);
			this.#observeAhaTargets(context);
			this.#registerAha(context);
		}
		onMenuOpen(gridId, source = 'settings') {
			const context = this.#grids.get(gridId);
			const registration = context ? this.#getAhaRegistration(context) : null;
			if ((registration?.source ?? 'settings') === source && context?.aha?.isShown()) {
				context.aha.dismiss();
			}
		}
		registerTour(registration) {
			const context = this.#grids.get(registration.gridId);
			if (!context || context.tour && context.tourRoot === registration.root) {
				return;
			}
			if (!context.config.enabled || this.#state.hasStartedTour()) {
				return;
			}
			context.tour?.close();
			if (context.tourRootRef) {
				context.tourRootRef.current = null;
			}
			const rootRef = {
				current: registration.root
			};
			const tour = new Walkthrough({
				id: this.#getId('tour', registration.gridId, context.generation),
				root: rootRef,
				isOpen: registration.isOpen,
				canShow: () => this.#canShowTour(context),
				canResume: () => this.#canResumeTour(context, registration),
				onFirstShow: () => {
					context.tourStarted = true;
					this.#preferences.beginTour();
				},
				onFinish: () => {
					context.tourStarted = true;
				}
			});
			context.tour = tour;
			context.tourRoot = registration.root;
			context.tourRootRef = rootRef;
			this.#queueWalkthrough(context, tour, registration.sliderId);
		}
		closeTour(gridId, root) {
			const context = this.#grids.get(gridId);
			if (!context || context.tourRoot !== root) {
				return;
			}
			const tour = context.tour;
			context.tourObserver?.disconnect();
			context.tourObserver = null;
			context.tour = null;
			context.tourRoot = null;
			if (context.tourRootRef) {
				context.tourRootRef.current = null;
				context.tourRootRef = null;
			}
			tour?.close();
		}
		#queueWalkthrough(context, tour, sliderId) {
			if (!tour.canShow()) {
				this.#observeWalkthroughTargets(context, tour, sliderId);
				return;
			}
			context.tourObserver?.disconnect();
			context.tourObserver = null;
			this.#bannerDispatcher.toQueue(onDone => {
				if (!tour.canShow()) {
					onDone();
					this.#observeWalkthroughTargets(context, tour, sliderId);
					return;
				}
				const guide = tour.getGuide();
				let released = false;
				const finish = () => {
					if (!released) {
						released = true;
						guide.unsubscribe('UI.Tour.Guide:onFinish', finish);
						onDone();
					}
				};
				guide.subscribe('UI.Tour.Guide:onFinish', finish);
				try {
					tour.show();
				} finally {
					if (!tour.isShown()) {
						finish();
					}
				}
			}, crm_integration_ui_bannerDispatcher.Priority.HIGH, {
				context: sliderId ? {
					sliderId
				} : {}
			});
		}
		#observeWalkthroughTargets(context, tour, sliderId) {
			if (context.tour !== tour || !context.tourRoot || main_core.Type.isUndefined(MutationObserver)) {
				return;
			}
			context.tourObserver?.disconnect();
			const observer = new MutationObserver(() => {
				if (tour.canShow()) {
					observer.disconnect();
					context.tourObserver = null;
					this.#queueWalkthrough(context, tour, sliderId);
				}
			});
			observer.observe(context.tourRoot, {
				attributes: true,
				attributeFilter: ['class', 'hidden', 'style'],
				childList: true,
				subtree: true
			});
			context.tourObserver = observer;
			if (tour.canShow()) {
				observer.disconnect();
				context.tourObserver = null;
				this.#queueWalkthrough(context, tour, sliderId);
			}
		}
		disposeGrid(gridId) {
			const context = this.#grids.get(gridId);
			if (context) {
				this.#closeContext(context);
				this.#grids.delete(gridId);
			}
			this.#state.disposeGrid(gridId);
		}
		#canShowAha(context, registration) {
			const elapsed = performance.now() - context.configuredAt;
			const serverNow = context.config.serverNow + elapsed;
			return context.config.enabled && context.config.ahaEligible && context.config.ahaGroupKey !== null && !this.#state.hasSeenAha(context.config.ahaGroupKey) && serverNow < context.config.ahaExpiresAt && registration.isAvailable() && this.#isTargetVisible(registration.target) && !registration.isMenuOpen();
		}
		#registerAha(context) {
			if (this.#grids.get(context.gridId) !== context || context.config.ahaGroupKey === null || this.#state.hasSeenAha(context.config.ahaGroupKey)) {
				return;
			}
			if (!context.aha) {
				const getRegistration = () => this.#getAhaRegistration(context);
				context.aha = new Aha({
					id: this.#getId('aha', context.gridId, context.generation),
					target: () => getRegistration()?.target ?? null,
					canShow: () => {
						const registration = getRegistration();
						return registration !== null && this.#canShowAha(context, registration);
					},
					onFirstShow: () => this.#preferences.consumeAha(context.config.ahaGroupKey),
					onAction: () => {
						const registration = getRegistration();
						if (!registration) {
							return;
						}
						void registration.openSearch();
					}
				});
			}
			this.#tourManager.registerWithLaunch(context.aha);
		}
		#getAhaRegistration(context) {
			for (const source of ['settings', 'group-actions']) {
				const registration = context.ahaRegistrations.get(source);
				if (registration && registration.isAvailable() && this.#isTargetVisible(registration.target)) {
					return registration;
				}
			}
			return null;
		}
		#isTargetVisible(target) {
			if (!target.isConnected) {
				return false;
			}
			let element = target;
			while (element) {
				const style = window.getComputedStyle(element);
				if (style.display === 'none' || style.visibility === 'hidden') {
					return false;
				}
				element = element.parentElement;
			}
			return true;
		}
		#observeAhaTargets(context) {
			context.ahaObserver?.disconnect();
			if (main_core.Type.isUndefined(MutationObserver)) {
				return;
			}
			const roots = new Set();
			const gridRoot = document.getElementById(context.gridId);
			if (gridRoot) {
				roots.add(gridRoot);
			}
			for (const registration of context.ahaRegistrations.values()) {
				if (registration.target.parentElement) {
					roots.add(registration.target.parentElement);
				}
			}
			const observer = new MutationObserver(() => this.#registerAha(context));
			for (const root of roots) {
				observer.observe(root, {
					attributes: true,
					attributeFilter: ['class', 'hidden', 'style'],
					childList: true,
					subtree: true
				});
			}
			context.ahaObserver = observer;
		}
		#canShowTour(context) {
			return context.config.enabled && !this.#state.hasStartedTour();
		}
		#canResumeTour(context, registration) {
			return this.#grids.get(registration.gridId) === context && registration.root.isConnected && registration.isOpen();
		}
		#closeContext(context) {
			context.ahaObserver?.disconnect();
			context.ahaObserver = null;
			context.tourObserver?.disconnect();
			context.tourObserver = null;
			if (context.aha?.isShown()) {
				context.aha.dismiss();
			}
			context.aha?.close();
			context.tour?.close();
			context.ahaRegistrations.clear();
			context.aha = null;
			context.tour = null;
			context.tourRoot = null;
			if (context.tourRootRef) {
				context.tourRootRef.current = null;
				context.tourRootRef = null;
			}
		}
		#getId(scenario, gridId, generation) {
			return `crm.duplicate-search-onboarding.${scenario}.${gridId}.${generation}`;
		}
	}

	class DuplicateSearchOnboarding {
		static #instance = null;
		#onboarding = new Onboarding();
		static getInstance() {
			this.#instance ??= new DuplicateSearchOnboarding();
			return this.#instance;
		}
		configure(gridId, config) {
			this.#onboarding.configure(gridId, config);
		}
		registerAha(registration) {
			this.#onboarding.registerAha(registration);
		}
		onMenuOpen(gridId, source = 'settings') {
			this.#onboarding.onMenuOpen(gridId, source);
		}
		registerTour(registration) {
			this.#onboarding.registerTour(registration);
		}
		closeTour(gridId, root) {
			this.#onboarding.closeTour(gridId, root);
		}
		disposeGrid(gridId) {
			this.#onboarding.disposeGrid(gridId);
		}
	}

	exports.DuplicateSearchOnboarding = DuplicateSearchOnboarding;
	exports.Preferences = Preferences;
	exports.State = State;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.Crm.Integration.UI, BX.Crm, BX.UI.Tour);
//# sourceMappingURL=duplicate-search-onboarding.bundle.js.map
