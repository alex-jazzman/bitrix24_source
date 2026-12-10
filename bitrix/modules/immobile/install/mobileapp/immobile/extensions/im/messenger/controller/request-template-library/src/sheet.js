/**
 * @module im/messenger/controller/request-template-library/src/sheet
 */
jn.define('im/messenger/controller/request-template-library/src/sheet', (require, exports, module) => {
	const { Color } = require('tokens');
	const { animate } = require('animation');
	const { isOnline } = require('device/connection');
	const { Alert } = require('alert');
	const { BottomSheet } = require('bottom-sheet');
	const { Icon } = require('ui-system/blocks/icon');
	const { FloatingActionButton, FloatingActionButtonType } = require('ui-system/form/buttons/floating-action-button');
	const { PopupMenu } = require('ui-system/popups/popup-menu');
	const { LoadingScreenComponent } = require('layout/ui/loading-screen');
	const { PerfPoint } = require('debug/prism');

	const { Loc } = require('im/messenger/loc');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { EventType } = require('im/messenger/const');
	const { getLogger } = require('im/messenger/lib/logger');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const {
		LaunchSection,
		ScenarioSection,
		ScenarioView,
		ScenarioViewDepth,
	} = require('im/messenger/controller/request-template-library/src/const');
	const { LibrarySource } = require('im/messenger/controller/request-template-library/src/source/types');
	const { CatalogSource } = require('im/messenger/controller/request-template-library/src/source/catalog-source');
	const {
		isRecordReady,
		toLaunchPayload,
	} = require('im/messenger/controller/request-template-library/src/source/record-readiness');
	const { ScenarioPicker } = require('im/messenger/controller/request-template-library/src/picker');
	const {
		ScenarioSections,
		getSectionRecords,
		getSectionTitle,
		toLaunchSection,
	} = require('im/messenger/controller/request-template-library/src/sections');
	const { ScenarioListView } = require('im/messenger/controller/request-template-library/src/list');
	const { ScenarioForm } = require('im/messenger/controller/request-template-library/src/form');
	const { ScenarioType } = require('im/messenger/controller/request-template-library/src/const');
	const { SheetHeader } = require('im/messenger/controller/request-template-library/src/common');

	const logger = getLogger('dialog--request-template-library');

	/**
	 * Height of the sheet in the position of the picker: the header (44), the label of the group (38),
	 * two rows of tiles (132 + 8 + 132) and the space below. The native sheet adds the handle and the
	 * safe area itself. The unfolded states do not change the height.
	 */
	const PICKER_HEIGHT = 420;

	/** Duration of a transition between the screens of the sheet — the same as the sheet slides in. */
	const SLIDE_MS = 280;

	/** The leaving screen shifts less than the entering one: the layers overlap, not drift apart. */
	const LEAVE_SHIFT_RATIO = 0.25;

	/** An instant step: place the layers before the transition itself. */
	const SLIDE_PLACE_MS = 1;

	/** One sheet at a time: a second tap on the button must not start a second one. */
	let openedSheet = null;

	/**
	 * @desc The width of the screen for the shift of the layers. Wrapped, so that the absence of access
	 *       to `device` does not break the render of the sheet: without the width a transition simply
	 *       becomes a change of opacity.
	 * @return {number}
	 */
	function getScreenWidth()
	{
		try
		{
			return device?.screen?.width ?? 0;
		}
		catch
		{
			return 0;
		}
	}

	/**
	 * @desc The single sheet of the library: the quick pick and "All scenarios" (sections → list). All
	 *       of it is states of one sheet and not separate screens — the person does not leave the
	 *       dialog with the agent.
	 * @class ScenarioLibrarySheet
	 */
	class ScenarioLibrarySheet extends LayoutComponent
	{
		/**
		 * @param {{onSelect?: Function, parentLayout?: Layout}} params
		 * @return {Promise}
		 */
		static async open({ onSelect = null, parentLayout = null } = {})
		{
			if (openedSheet)
			{
				return Promise.resolve(null);
			}

			if (!isOnline())
			{
				Notification.showOfflineToast();

				return Promise.resolve(null);
			}

			const sheet = new BottomSheet({ titleParams: { text: '' } });
			openedSheet = sheet;

			if (parentLayout)
			{
				sheet.setParentWidget(parentLayout);
			}

			sheet
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.setMediumPositionHeight(PICKER_HEIGHT, true)
				.disableOnlyMediumPosition()
				.enableAdoptHeightByKeyboard()
				.setComponent((widget) => new ScenarioLibrarySheet({
					layout: widget,
					onSelect,
					onClose: () => sheet.close(),
				}))
			;

			const point = new PerfPoint('IM Request Template Sheet Open').start();
			try
			{
				const widget = await sheet.open();
				widget?.on('onViewRemoved', () => {
					openedSheet = null;
				});

				if (!widget)
				{
					openedSheet = null;
				}

				return widget;
			}
			catch (error)
			{
				// a sheet that did not open leaves no one to release the guard: without this the
				// button stays dead in every chat of the assistant until the application restarts
				openedSheet = null;
				logger.error(`${ScenarioLibrarySheet.name}.open: the sheet did not open`, error);

				return null;
			}
			finally
			{
				point.end();
			}
		}

		constructor(props)
		{
			super(props);

			this.source = new CatalogSource();
			this.isClosed = false;
			this.isRunning = false;

			this.state = {
				view: ScenarioView.picker,
				section: ScenarioSection.recommended,
				catalog: null,
				// the record the form edits and its full text; both are empty for a new one
				record: null,
				instruction: '',
				// the form of an edit is opened before its text arrives and waits for it on a loader
				pending: false,
				// the form remembers where it was opened from: "back" and "Cancel" return there
				returnTo: { view: ScenarioView.picker, section: ScenarioSection.recommended },
				// the screen that is leaving: lives only for the time of the transition
				leaving: null,
				direction: 1,
			};
		}

		componentDidMount()
		{
			BX.addCustomEvent(EventType.messenger.imFeaturesUpdated, this.#handleImFeaturesUpdated);
			this.floatingButton = new FloatingActionButton({
				testId: 'scenario-create-button',
				icon: Icon.PLUS,
				type: FloatingActionButtonType.COMMON,
				// in the mockup the "+" is translucent with a blur and not a solid blue one
				accentByDefault: false,
				layout: this.props.layout,
				onClick: () => this.#openForm(),
			});

			this.#actualizeFloatingButton();
			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendOpenQuickPick();
			this.#loadCatalog().catch((error) => {
				// a refusal must not leave the sheet on the loading screen forever
				logger.error(`${this.constructor.name}.componentDidMount: the catalog did not answer`, error);
				this.#showCatalogUnavailable();
			});
		}

		componentWillUnmount()
		{
			BX.removeCustomEvent(EventType.messenger.imFeaturesUpdated, this.#handleImFeaturesUpdated);
			this.isClosed = true;
			openedSheet = null;
			this.rowMenu?.hide();
		}

		#handleImFeaturesUpdated = ({ name, value } = {}) => {
			if (name === 'isAiRequestTemplatesAvailable' && value === false)
			{
				this.props.onClose?.();
			}
		};

		render()
		{
			/* Own column and not a design-system Box: Box does not stretch the root View and overrides
			   the style passed to it — the body of the sheet would have nowhere to take its height. */
			return View(
				{
					testId: 'scenario-library-sheet',
					resizableByKeyboard: true,
					safeArea: { bottom: true },
					style: {
						flex: 1,
						backgroundColor: Color.bgContentPrimary.toHex(),
					},
				},
				this.#renderStack(),
			);
		}

		/**
		 * @desc The screens of the sheet lie in two layers: the lower one holds the leaving screen, the
		 *       upper one the current. A transition is the entering of the new one sideways and the
		 *       leaving of the previous.
		 *
		 *       Both layers are drawn always, even when there is no transition. This is not decoration:
		 *       the ref callback of a native View fires only on creation, and after setState the layer
		 *       is reused — if the leaving layer were created only for the time of the transition, the
		 *       pair of refs would never exist at once and the animation would silently degrade into an
		 *       instant substitution.
		 */
		#renderStack()
		{
			const { view, section, record, instruction, pending, leaving, direction } = this.state;

			return View(
				{ style: { flex: 1 } },
				this.#renderLayer(leaving, {
					offset: 0,
					opacity: leaving ? 1 : 0,
					bindRef: this.#bindLeaveRef,
					testId: 'scenario-layer-leaving',
				}),
				this.#renderLayer({ view, section, record, instruction, pending }, {
					offset: leaving ? direction * getScreenWidth() : 0,
					opacity: leaving ? 0 : 1,
					bindRef: this.#bindEnterRef,
					testId: 'scenario-layer',
				}),
			);
		}

		/**
		 * @param {?{view: string, section: string}} screen
		 * @param {{offset: number, opacity: number, bindRef: Function, testId: string}} params
		 */
		#renderLayer(screen, { offset, opacity, bindRef, testId })
		{
			return View(
				{
					testId,
					ref: bindRef,
					// an empty layer is transparent but still lies over the chat: taps pass through it,
					// otherwise it would eat the taps of the neighbouring screen
					clickable: Boolean(screen),
					style: {
						position: 'absolute',
						top: 0,
						bottom: 0,
						// stretched by both edges and shifted by the pair left/right: this way the layer
						// does not depend on whether the width of the screen is known
						left: offset,
						right: -offset,
						opacity,
					},
				},
				screen && this.#renderHeader(screen),
				screen && this.#renderBody(screen),
			);
		}

		#bindEnterRef = (ref) => {
			this.enterRef = ref;
		};

		#bindLeaveRef = (ref) => {
			this.leaveRef = ref;
		};

		/**
		 * @param {{view: string, section: string, record: ?ScenarioRecord}} screen
		 */
		#renderHeader({ view, section, record })
		{
			if (view === ScenarioView.picker)
			{
				// the title of the picker is drawn by the picker itself — it is its first line
				return null;
			}

			const title = {
				[ScenarioView.sections]: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ALL_TITLE'),
				[ScenarioView.list]: getSectionTitle(this.state.catalog, section),
				[ScenarioView.form]: record
					? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_TITLE_EDIT')
					: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_FORM_TITLE_CREATE'),
			}[view];

			/* The hint about sending lives as a subtitle in the header of the list: there it is part of
			   the title of the screen and not a scrap of text above the first row. */
			const subtitle = view === ScenarioView.list
				? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_LIST_HINT')
				: null;

			return SheetHeader({ title, subtitle, onBack: this.#onBack });
		}

		/**
		 * @param {{view: string, section: string, record: ?ScenarioRecord, instruction: string,
		 *          pending: boolean}} screen
		 */
		#renderBody({ view, section, record, instruction, pending })
		{
			const { catalog } = this.state;

			if (!catalog)
			{
				return new LoadingScreenComponent();
			}

			if (view === ScenarioView.sections)
			{
				return new ScenarioSections({
					catalog,
					onOpenSection: this.#openSection,
					onSearch: this.#search,
					// the screen of sections has no rows of its own: `onRun` is spent by the results of the
					// search alone, so the value of the section is set here and not inside the screen
					onRun: (chosen) => this.#run(chosen, LaunchSection.search),
					onToggleFavorite: this.#toggleFavorite,
					onMore: this.#openRowMenu,
				});
			}

			if (view === ScenarioView.list)
			{
				return ScenarioListView({
					section,
					records: getSectionRecords(catalog, section),
					onRun: (chosen) => this.#run(chosen, toLaunchSection(section)),
					onToggleFavorite: this.#toggleFavorite,
					onMore: this.#openRowMenu,
					onCreate: () => this.#openForm(),
				});
			}

			if (view === ScenarioView.form)
			{
				if (pending)
				{
					return new LoadingScreenComponent();
				}

				return new ScenarioForm({
					record,
					instruction,
					onSave: this.#save,
					onCancel: this.#onBack,
				});
			}

			return ScenarioPicker({
				catalog,
				onRun: (chosen) => this.#run(chosen, LaunchSection.picker),
				onOpenAll: this.#openSections,
				onCreate: () => this.#openForm(),
			});
		}

		/* ── The catalog ───────────────────────────────────────────── */

		async #loadCatalog()
		{
			const catalog = await this.source.picker({ source: LibrarySource.chatMobile });
			if (this.isClosed)
			{
				return false;
			}

			if (catalog.error)
			{
				this.#showRefusal(catalog.error);
				if (!this.state.catalog)
				{
					this.props.onClose?.();
				}

				return false;
			}

			this.setState({ catalog });

			return true;
		}

		/**
		 * @desc A catalog that did not answer leaves the sheet with nothing to draw. Better to say so and
		 *       close than to keep a loading screen that never ends.
		 */
		#showCatalogUnavailable()
		{
			if (this.isClosed)
			{
				return;
			}

			Notification.showErrorToast(
				{ message: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_CATALOG_UNAVAILABLE') },
				this.props.layout,
			);
			this.props.onClose?.();
		}

		#showRefusal(error)
		{
			logger.warn(`${this.constructor.name}: the catalog refused the action`, error.code);
			Notification.showErrorToast(
				{
					message: error.message
						|| Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_CATALOG_UNAVAILABLE'),
				},
				this.props.layout,
			);
		}

		/**
		 * @desc The barrier of the network stands before the call of the source: without it the action
		 *       would leave for the catalog and come back as a mute failure.
		 * @return {boolean}
		 */
		#requireOnline()
		{
			if (isOnline())
			{
				return true;
			}

			Notification.showOfflineToast({}, this.props.layout);

			return false;
		}

		/**
		 * @desc Three answers, and the sections tell them apart: the found records, `null` to wipe
		 *       the results, and `undefined` to leave on the screen what is already drawn. A refusal
		 *       takes the last one: the toast has already said what happened, and an empty list on
		 *       top of it would read as "nothing found".
		 * @param {string} query
		 * @return {Promise<SearchResponse | null | undefined>}
		 */
		#search = async (query) => {
			if (query.trim() === '')
			{
				return null;
			}

			if (!this.#requireOnline())
			{
				return null;
			}

			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendSearch();
			const answer = await this.source.search({ query, source: LibrarySource.chatMobile });
			if (answer.error)
			{
				if (!this.isClosed)
				{
					this.#showRefusal(answer.error);
				}

				return undefined;
			}

			return answer;
		};

		/**
		 * @desc The answer carries the mark the catalog settled on. It is applied to the map of records
		 *       of the current answer without a redraw: the row updates itself, and the sections see the
		 *       new mark when they are drawn next time.
		 * @param {ScenarioRecord} record
		 * @return {Promise<?FavoriteResponse>}
		 */
		#toggleFavorite = async (record) => {
			if (!this.#requireOnline())
			{
				return null;
			}

			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendToggleFavorite();
			const answer = await this.source.toggleFavorite({ id: record.id });
			if (this.isClosed)
			{
				return null;
			}

			if (answer.error)
			{
				this.#showRefusal(answer.error);

				return null;
			}

			this.#applyFavorite(answer);

			return answer;
		};

		/**
		 * @param {FavoriteResponse} answer
		 */
		#applyFavorite({ id, isFavorite })
		{
			const { catalog } = this.state;
			const stored = catalog?.items?.[id];
			if (!stored)
			{
				return;
			}

			stored.isFavorite = isFavorite;

			// an answer of the catalog may carry no section at all — the rest of the code reads a missing
			// section as an empty one, and the switch must not be the only place that falls on it
			const favorite = (catalog.sections?.favorite ?? []).filter((itemId) => itemId !== id);

			catalog.sections = {
				...catalog.sections,
				favorite: isFavorite ? [...favorite, id] : favorite,
			};
		}

		/* ── Navigation ────────────────────────────────────────────── */

		#openSections = () => {
			if (!this.#requireOnline())
			{
				return;
			}

			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendOpenWindow();
			this.#go({ view: ScenarioView.sections });
		};

		#openSection = (section) => {
			if (!this.#requireOnline())
			{
				return;
			}

			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendSelectSection();
			this.#go({ view: ScenarioView.list, section });
		};

		/**
		 * @desc The form remembers where it was opened from: "back" and "Cancel" return there.
		 * @param {?ScenarioRecord} [record]
		 * @param {string} [instruction]
		 * @param {boolean} [pending] the form is opened before its text arrives and waits on a loader
		 */
		#openForm(record = null, instruction = '', pending = false)
		{
			if (!this.#requireOnline())
			{
				return;
			}

			const { view, section, returnTo } = this.state;

			this.#go({
				view: ScenarioView.form,
				record,
				instruction,
				pending,
				returnTo: view === ScenarioView.form ? returnTo : { view, section },
			});
		}

		#onBack = () => {
			const { view, returnTo } = this.state;

			if (view === ScenarioView.list)
			{
				this.#go({ view: ScenarioView.sections });

				return;
			}

			if (view === ScenarioView.form)
			{
				this.#go({ view: returnTo.view, section: returnTo.section, record: null, instruction: '' });

				return;
			}

			this.#go({ view: ScenarioView.picker });
		};

		/**
		 * @desc A transition to another screen of the sheet: the previous one goes sideways, the new one
		 *       enters from the side the movement leads to (deeper — from the right, back — from the left).
		 * @param {object} nextState
		 */
		#go(nextState)
		{
			// the leaving screen keeps its own record and text: it is drawn for the whole transition, and
			// the values of the state by then belong to the screen that is entering
			const { view, section, record, instruction, pending } = this.state;
			const from = { view, section, record, instruction, pending };
			const nextView = nextState.view ?? from.view;
			const direction = ScenarioViewDepth[nextView] >= ScenarioViewDepth[from.view] ? 1 : -1;

			// waiting belongs to the screen that asked for it: every other transition ends it
			this.setState({ pending: false, ...nextState, leaving: from, direction }, () => {
				this.#actualizeFloatingButton();
				this.#slide();
			});
		}

		/**
		 * @desc The floating "+" lives on the screen of sections only, as in the lists of Bitrix24.
		 */
		#actualizeFloatingButton()
		{
			if (!this.floatingButton)
			{
				return;
			}

			if (this.state.view === ScenarioView.sections)
			{
				this.floatingButton.show();

				return;
			}

			this.floatingButton.hide();
		}

		#slide()
		{
			const { direction } = this.state;
			const enter = this.enterRef;
			const leave = this.leaveRef;
			const width = getScreenWidth();
			const finish = () => this.setState({ leaving: null });

			if (!enter?.animate || !leave?.animate || width === 0)
			{
				// there is nothing to animate with — the screen just changes
				finish();

				return;
			}

			const from = direction * width;
			const shift = Math.round(width * LEAVE_SHIFT_RATIO) * direction;

			/* Both the position and the opacity move: if the native animation of the position turns out
			   to be unavailable, the transition still reads as a soft change and not as a jerk. The first
			   step is instant: it repeats what the render has already set and guarantees the starting
			   position even if the native layout has not applied it yet. */
			try
			{
				Promise.all([
					animate(enter, { left: from, right: -from, opacity: 0, duration: SLIDE_PLACE_MS }),
					animate(leave, { left: 0, right: 0, opacity: 1, duration: SLIDE_PLACE_MS }),
				])
					.then(() => Promise.all([
						animate(enter, { left: 0, right: 0, opacity: 1, duration: SLIDE_MS }),
						animate(leave, { left: -shift, right: shift, opacity: 0, duration: SLIDE_MS }),
					]))
					.then(finish)
					.catch(finish)
				;
			}
			catch
			{
				finish();
			}
		}

		/* ── Actions ───────────────────────────────────────────────── */

		/**
		 * @desc The launch asks the catalog for the full text, checks the record is ready, closes the
		 *       sheet and hands the record over. Sending is not its business: the receiver is the one who
		 *       opened it.
		 *
		 *       The section is told by the place of the call and is never read out of the state of the
		 *       sheet: the state keeps the screen that is open, and by the time of the launch it may
		 *       already be another one.
		 * @param {ScenarioRecord} record
		 * @param {?string} [section]
		 */
		#run = async (record, section = null) => {
			if (!this.#requireOnline() || this.isRunning)
			{
				return;
			}

			// two quick taps on a tile both reach the send: the guard holds until the sheet closes, and
			// the launch closes it itself
			this.isRunning = true;
			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendLaunch();

			const instruction = await this.source.instruction(record.id).catch((error) => {
				logger.error(`${this.constructor.name}.run: the catalog did not answer`, error);

				return null;
			});

			if (this.isClosed)
			{
				return;
			}

			if (instruction?.error)
			{
				this.isRunning = false;
				this.#showRefusal(instruction.error);

				return;
			}

			if (!isRecordReady(record, instruction))
			{
				// the record cannot be launched, so the sheet stays open and the next tap is allowed
				this.isRunning = false;
				logger.warn(`${this.constructor.name}.run: the record has no instruction`, record.id);
				Notification.showErrorToast(
					{ message: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_RECORD_UNAVAILABLE') },
					this.props.layout,
				);

				return;
			}

			this.props.onClose?.();
			this.props.onSelect?.(toLaunchPayload(record, instruction, section));
		};

		/**
		 * @desc Menu of a row. The switch of favorites belongs to the row, so the menu calls the handler
		 *       of the row itself and the row redraws alone.
		 * @param {{ref: object, isFavorite: boolean, toggleFavorite: Function}} params
		 */
		#openRowMenu = ({ record, ref, isFavorite, toggleFavorite }) => {
			const favoriteTitle = isFavorite
				? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ACTION_FAVORITE_REMOVE')
				: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ACTION_FAVORITE_ADD');

			const items = [
				{
					id: 'favorite',
					title: favoriteTitle,
					icon: Icon.BOOKMARK,
					onItemSelected: () => toggleFavorite(),
				},
			];

			// a record of a person can be edited and removed; a record of the catalog only marked
			if (record.type === ScenarioType.personal)
			{
				items.push(
					{
						id: 'edit',
						title: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ACTION_EDIT'),
						icon: Icon.EDIT,
						onItemSelected: () => {
							this.#openEditForm(record);
						},
					},
					{
						id: 'delete',
						title: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_ACTION_DELETE'),
						icon: Icon.TRASHCAN,
						destructive: true,
						onItemSelected: () => this.#confirmDelete(record),
					},
				);
			}

			// the previous menu is closed by hand: two menus at once leave the first one hanging over the
			// list with no way to reach it
			this.rowMenu?.hide();
			this.rowMenu = new PopupMenu(items);
			this.rowMenu.show({ target: ref });
		};

		/**
		 * @desc The form of an edit never opens empty: saving an empty one would overwrite the real
		 *       instruction. The full text is asked for separately and checked by the same rule the
		 *       launch is checked by.
		 *
		 *       The screen itself is opened at once and waits for the text on a loader: the catalog can
		 *       be slow, and a tap that leads nowhere reads as a broken one. A refusal takes the form
		 *       back to where it was opened from.
		 * @param {ScenarioRecord} record
		 */
		async #openEditForm(record)
		{
			if (!this.#requireOnline())
			{
				return;
			}

			this.#openForm(record, '', true);

			const instruction = await this.source.instruction(record.id);
			// the screen the text was asked for may be gone: back, another record, the whole sheet
			if (this.isClosed || !this.#isWaitingForForm(record))
			{
				return;
			}

			if (instruction?.error)
			{
				this.#onBack();
				this.#showRefusal(instruction.error);

				return;
			}

			if (!isRecordReady(record, instruction))
			{
				logger.warn(`${this.constructor.name}.openEditForm: the record has no instruction`, record.id);
				this.#onBack();
				Notification.showErrorToast(
					{ message: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_RECORD_UNAVAILABLE') },
					this.props.layout,
				);

				return;
			}

			this.setState({ instruction, pending: false });
		}

		/**
		 * @param {ScenarioRecord} record
		 * @return {boolean}
		 */
		#isWaitingForForm(record)
		{
			const { view, pending, record: opened } = this.state;

			return view === ScenarioView.form && pending && opened?.id === record.id;
		}

		/**
		 * @desc Saving does not launch the record: it appears among the records of the person. The
		 *       refusal of the catalog goes back to the form, which shows its text and keeps what was
		 *       typed.
		 * @param {PersonalDraft} draft
		 * @return {Promise<?PersonalWriteResult>}
		 */
		#save = async (draft) => {
			if (!this.#requireOnline())
			{
				return null;
			}

			const { record } = this.state;
			const analytics = AnalyticsService.getInstance().requestTemplateLibraryAnalytics;
			if (record)
			{
				analytics.sendUpdate();
			}
			else
			{
				analytics.sendCreate();
			}

			const answer = record
				? await this.source.update(record.id, draft)
				: await this.source.create(draft);

			if (this.isClosed || answer.error)
			{
				return answer;
			}

			if (!(await this.#showPersonalRecords()))
			{
				return answer;
			}

			this.#showDone(record
				? Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_TOAST_UPDATED')
				: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_TOAST_SAVED'));

			return answer;
		};

		/**
		 * @desc Removal asks for a confirmation: the record leaves every list it was in and does not
		 *       come back.
		 * @param {ScenarioRecord} record
		 */
		#confirmDelete(record)
		{
			if (!this.#requireOnline())
			{
				return;
			}

			Alert.confirm(
				Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_DELETE_CONFIRM_TITLE'),
				Loc.getMessage(
					'IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_DELETE_CONFIRM_TEXT',
					{ '#TITLE#': record.title },
				),
				[
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_DELETE_CONFIRM_CANCEL'),
						type: 'cancel',
					},
					{
						text: Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_DELETE_CONFIRM_OK'),
						type: 'destructive',
						onPress: () => {
							this.#remove(record);
						},
					},
				],
			);
		}

		/**
		 * @param {ScenarioRecord} record
		 */
		async #remove(record)
		{
			AnalyticsService.getInstance().requestTemplateLibraryAnalytics.sendRemove();
			const answer = await this.source.remove(record.id);
			if (this.isClosed)
			{
				return;
			}

			if (answer.error)
			{
				// the same reading as everywhere else: a refusal with no text of its own takes the
				// general one, an empty line would leave the toast without an explanation
				this.#showRefusal(answer.error);

				return;
			}

			if (!(await this.#showPersonalRecords()))
			{
				return;
			}

			this.#showDone(Loc.getMessage('IMMOBILE_MESSENGER_REQUEST_TEMPLATE_LIBRARY_TOAST_DELETED'));
		}

		/**
		 * @desc The catalog is asked anew and the list of the person is shown: the new text is visible
		 *       at once, without switching the section by hand.
		 * @return {Promise<boolean>}
		 */
		async #showPersonalRecords()
		{
			if (!(await this.#loadCatalog()) || this.isClosed)
			{
				return false;
			}

			this.#go({
				view: ScenarioView.list,
				section: ScenarioSection.personal,
				record: null,
				instruction: '',
			});

			return true;
		}

		/**
		 * @param {string} message
		 */
		#showDone(message)
		{
			Notification.showToastWithParams({ message, icon: Icon.CHECK }, this.props.layout);
		}
	}

	module.exports = { ScenarioLibrarySheet };
});
