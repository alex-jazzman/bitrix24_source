BX.namespace('BX.Disk');
BX.Disk.FolderListClass = (function() {
	const folderInfoButtons = new WeakMap();
	// Snapshots taken by the Delete key of the tile: the panel passes its own item node to the same method.
	const tileDeleteSnapshots = new WeakSet();

	const FolderListClass = function(parameters)
	{
		this.layout = parameters.layout || {};
		this.errors = parameters.errors || [];
		this.showSearchNotice = parameters.showSearchNotice;
		this.information = parameters.information || '';
		// BX.Disk.RightsPopup, built on the first opening of the rights
		this.rightsPopup = null;

		this.currentFolder = parameters.currentFolder || {};
		this.gridId = parameters.gridId;
		this.isTrashMode = parameters.isTrashMode;
		this.actionPanel = parameters.actionPanel || {};
		this.actionPanelBinding = null;
		this.filterValueToSkipSearchUnderLinks = parameters.filterValueToSkipSearchUnderLinks || {};
		this.filterId = parameters.filterId;
		this.searchSessionId = 0;
		this.activeSearchSession = null;
		this.searchGeneration = 0;
		this.searchRestart = null;
		// SearchResultsStreaming: without it the search in connected folders is the one before the feature
		this.searchResultsStreamingEnabled = parameters.searchResultsStreamingEnabled === true;

		if (BX.Main.gridManager)
		{
			this.commonGrid = new BX.Disk.Model.FolderList.CommonGrid({
				instance: BX.Main.gridManager.getById(this.gridId).instance,
				getReloadUrl: this.buildGridPageUrl.bind(this),
			});
		}
		else
		{
			this.commonGrid = new BX.Disk.Model.FolderList.CommonGrid({
				instance: BX.Main.tileGridManager.getById(this.gridId).instance,
				getReloadUrl: this.buildGridPageUrl.bind(this),
			});
		}

		this.destinationPickerSession = 0;
		this.makeGridContainerFocusable();

		this.filter = BX.Main.filterManager.getById(this.filterId);

		this.relativePath = parameters.relativePath;
		this.gridShowTreeButton = BX(parameters.gridShowTreeButton);
		this.rootObject = parameters.rootObject || {};
		this.destinationRootObject = parameters.destinationRootObject && parameters.destinationRootObject.id
			? parameters.destinationRootObject
			: this.rootObject
		;
		this.storage = parameters.storage || {};
		this.storage.manage = this.storage.manage || {};
		this.enabledModZip = parameters.enabledModZip || false;
		this.enabledExternalLink = parameters.enabledExternalLink;
		this.enabledObjectLock = parameters.enabledObjectLock;
		this.destinationPickerEnabled = parameters.destinationPickerEnabled === true;
		this.enabledDockedUploader = parameters.enabledDockedUploader || false;
		// Server-built action opening the tariff limit popup; set only when the common
		// storage is blocked, i.e. when the "Add" button leads to that popup too.
		this.uploadBlocker = BX.type.isFunction(parameters.uploadBlocker) ? parameters.uploadBlocker : null;
		this.componentId = parameters.componentId;
		this.getFilesCountAndSize = parameters.getFilesCountAndSize || {};
		this.cacheExternalLinks = {};
		this.createBlankFileUrl = parameters.createBlankFileUrl;
		this.renameBlankFileUrl = parameters.renameBlankFileUrl;
		this.defaultService = parameters.defaultService;
		this.defaultServiceLabel = parameters.defaultServiceLabel;

		this.isUserCollaber = parameters.isUserCollaber;
		this.collaberTourOnAddButtonId = parameters.collaberTourOnAddButtonId;
		this.isCollaberTourOnAddButtonViewed = parameters.isCollaberTourOnAddButtonViewed;
		this.readonlyCollabFolderStateCookieName = parameters.readonlyCollabFolderStateCookieName;

		this.sortFields = parameters.sortFields;
		this.sort = parameters.sort;

		this.actionGroupButton = parameters.actionGroupButton || 'move';
		this.isBitrix24 = parameters.isBitrix24 || false;

		this.destFormName = parameters.destFormName || 'folder-list-destFormName';

		this.ajaxUrl = '/bitrix/components/bitrix/disk.folder.list/ajax.php';
		this.baseGridPageUrl = document.location.toString();

		BX.Disk.Page.changeFolder({
			id: this.currentFolder.id,
			name: this.currentFolder.name,
			uniqueCode: this.currentFolder.uniqueCode,
			uls: this.currentFolder.uls,
		});

		BX.Disk.Page.changeStorage(this.storage);

		this.setEvents();
		this.initFolderInfoButtons();
		this.initActionPanel();
		this.initFavorites(parameters.favorites);

		if (this.shouldUseHistory())
		{
			window.history.replaceState(
				{
					disk: true,
					folder: {
						id: this.currentFolder.id,
						name: this.currentFolder.name,
						uniqueCode: this.currentFolder.uniqueCode,
						uls: this.currentFolder.uls,
					},
				},
				null,
				this.baseGridPageUrl,
			);
		}

		this.workWithLocationHash();
		this.processCommand();

		if (this.errors.length > 0)


    { this.showErrors();
		}

		if (this.information.length > 0)


    { this.showInformation();
		}

		if (!this.currentFolder.canAdd)
		{
			this.setInactiveStateToCreateItemsButton();
		}

		if (this.needRunFilterUnderLinks())
		{
			this.rerunFilter();
		}

		this.analytics = parameters.analytics || null;

		const showObject = parameters.showObject ?? null;

		if (typeof showObject === 'object' && showObject !== null)
		{
			const showObjectNode = document.getElementById('showObject');

			if (showObjectNode)
			{
				setTimeout(() => showObjectNode.click());
			}
		}

		this.isViewByUnifiedLink = parameters.isViewByUnifiedLink ?? false;

		// The folder this instance shows. BX.Disk.Page is document-wide and every instance
		// (page + sliders) overwrites it, so the docked context is kept per instance.
		this.dockedUploaderFolderId = this.currentFolder.id ?? null;

		this.mountDockedUploader();
		this.wireDockedUploaderTriggers();
		this.initTrashCanCleaner(parameters.trashCanCleanerBootstrap);

		this.thumbnailReadyListener = null;
		this.thumbnailSliderDestroyHandler = null;
		this.startThumbnailReadyListener(parameters.thumbnailPullTag);
	};

	// The page learns about the thumbnails getting ready for the folder it was opened with. The server
	// gives the tag even when every thumbnail of the page is ready: a file uploaded later gets one too.
	FolderListClass.prototype.startThumbnailReadyListener = function(tag)
	{
		const Listener = BX.Reflection.getClass('BX.Disk.Thumbnail.ThumbnailReadyListener');
		if (!BX.type.isStringFilled(tag) || !Listener)
		{
			return;
		}

		this.thumbnailGridNode = this.commonGrid.getContainer();
		this.thumbnailReadyListener = new Listener(tag, this.handleThumbnailReady.bind(this));
		this.thumbnailReadyListener.start();

		// A slider is destroyed with everything inside it and tells nobody, so the instance checks
		// whether its markup is still in the document once the slider has taken it out.
		this.thumbnailSliderDestroyHandler = () => {
			setTimeout(() => {
				if (this.thumbnailGridNode && !document.contains(this.thumbnailGridNode))
				{
					this.stopThumbnailReadyListener();
				}
			});
		};
		BX.addCustomEvent('SidePanel.Slider:onDestroy', this.thumbnailSliderDestroyHandler);
	};

	FolderListClass.prototype.stopThumbnailReadyListener = function()
	{
		if (this.thumbnailSliderDestroyHandler)
		{
			BX.removeCustomEvent('SidePanel.Slider:onDestroy', this.thumbnailSliderDestroyHandler);
			this.thumbnailSliderDestroyHandler = null;
		}

		if (this.thumbnailReadyListener)
		{
			this.thumbnailReadyListener.stop();
			this.thumbnailReadyListener = null;
		}
	};

	/**
	 * The page went to another folder without a reload: it listens to the thumbnails of that folder instead.
	 * The list brings the tag with its markup. The tile gets only its items, so the tag is asked for.
	 * @param {number|string} folderId
	 */
	FolderListClass.prototype.restartThumbnailReadyListener = function(folderId)
	{
		this.stopThumbnailReadyListener();
		if (!BX.Reflection.getClass('BX.Disk.Thumbnail.ThumbnailReadyListener'))
		{
			return;
		}

		const tag = this.readThumbnailPullTagOfGridAnswer();
		if (tag !== null)
		{
			this.startThumbnailReadyListener(tag);

			return;
		}

		const requestedFolderId = String(folderId);
		BX.ajax.runComponentAction('bitrix:disk.folder.list', 'subscribeToThumbnails', {
			mode: 'class',
			data: {
				folderId,
			},
		}).then((response) => {
			// The user may have gone further while the answer was on its way.
			if (String(this.currentFolder.id) !== requestedFolderId)
			{
				return;
			}

			this.stopThumbnailReadyListener();
			this.startThumbnailReadyListener(response.data?.tag);
		}).catch((response) => {
			console.warn('Disk: the thumbnails of the folder are not followed', response);
		});
	};

	/**
	 * The tag the list brought with the markup of the folder; null when the answer was not the list.
	 * @returns {string|null}
	 */
	FolderListClass.prototype.readThumbnailPullTagOfGridAnswer = function()
	{
		if (!this.commonGrid.isGrid())
		{
			return null;
		}

		const answer = this.commonGrid.instance.getData().getResponse();
		const container = BX.type.isDomNode(answer) ? answer.closest('[data-thumbnail-pull-tag]') : null;

		return container ? container.dataset.thumbnailPullTag : null;
	};

	/**
	 * Shows the thumbnail on every item of the file: the file itself and the links to it.
	 * @param {{objectId: number, realObjectId: number, previewUrl: string, kind?: string}} event
	 */
	FolderListClass.prototype.handleThumbnailReady = function(event)
	{
		const gridNode = this.commonGrid.getContainer();
		if (!gridNode || !document.contains(gridNode))
		{
			this.stopThumbnailReadyListener();

			return;
		}

		if (this.commonGrid.isTile())
		{
			(this.commonGrid.instance.items || []).forEach((item) => {
				if (Number(item.realObjectId) === event.realObjectId && BX.type.isFunction(item.showThumbnail))
				{
					item.showThumbnail(event.previewUrl, event.kind);
				}
			});

			return;
		}

		gridNode
			.querySelectorAll(`.bx-file-icon-container-small[data-real-object-id="${event.realObjectId}"]`)
			.forEach((iconNode) => this.showListThumbnail(iconNode, event.previewUrl))
		;
	};

	// The icon stays until the picture has loaded: a thumbnail that fails to load leaves the icon in place.
	FolderListClass.prototype.showListThumbnail = function(iconNode, previewUrl)
	{
		const titleNode = iconNode.closest('.bx-disk-object-name')?.querySelector('.bx-disk-folder-title');
		const name = titleNode ? titleNode.textContent.trim() : '';

		const thumbnail = BX.create('img', {
			attrs: {
				className: 'disk-folder-list-thumbnail',
				alt: name,
			},
		});
		thumbnail.addEventListener('load', () => {
			iconNode.querySelectorAll(':scope > img.disk-folder-list-thumbnail').forEach((previous) => {
				if (previous !== thumbnail)
				{
					BX.remove(previous);
				}
			});
			BX.addClass(iconNode, 'disk-folder-list-icon-has-thumbnail');
		}, { once: true });
		thumbnail.addEventListener('error', () => BX.remove(thumbnail), { once: true });

		iconNode.prepend(thumbnail);
		thumbnail.src = previewUrl;
	};

	FolderListClass.prototype.getDockedUploaderContext = function()
	{
		return {
			storageId: this.storage.id,
			folderId: this.dockedUploaderFolderId,
			componentId: this.componentId,
		};
	};

	// Follows the navigation of this instance only: a folder opened in a slider must not
	// move the target of the page instance (AC-068).
	FolderListClass.prototype.changeDockedUploaderFolder = function(folderId)
	{
		this.dockedUploaderFolderId = folderId ?? null;

		if (this.enabledDockedUploader && BX.Disk.DockedUploader)
		{
			BX.Disk.DockedUploader.routeContext(this.getDockedUploaderContext());
		}
	};

	// Mounts the document-level singleton widget (idempotent). Repeated calls from
	// other folder.list instances (page + sliders) only route the default target.
	FolderListClass.prototype.mountDockedUploader = function()
	{
		if (!this.enabledDockedUploader || !BX.Disk.DockedUploader)
		{
			return;
		}

		BX.Disk.DockedUploader.mount(this.getDockedUploaderContext());
	};

	// The widget itself is loaded on demand, so waiting for the gesture would delay the
	// first row ("Analysing content...", AC-013). The points that precede the gesture -
	// the "Upload file" trigger opening the system picker, a file drag entering the
	// container - pull the bundle in beforehand. This is a prefetch and not an execution
	// path: the result is dropped, and a stand serving a bundle without the method simply
	// keeps loading on the gesture.
	FolderListClass.prototype.warmUpDockedUploader = function()
	{
		if (!BX.Disk.DockedUploader || !BX.type.isFunction(BX.Disk.DockedUploader.warmUp))
		{
			return;
		}

		Promise.resolve(BX.Disk.DockedUploader.warmUp()).catch(() => {
			// The gesture reports a failed load itself, so nothing is left to report here.
		});
	};

	// The showcase answers a failed load of the widget bundle with this code and with no
	// other (disk.docked-uploader, LOAD_FAILED_CODE). It is not a rejected upload: main.core
	// keeps the rejected promise of the extension for the rest of the visit, so every later
	// gesture of this page is answered from that memory and only a reload brings the widget
	// back - which is what the phrase asks for.
	const DOCKED_UPLOADER_BUNDLE_UNAVAILABLE = 'DISK_DOCKED_BUNDLE_UNAVAILABLE';

	// Refusals of the whole REQUEST, each with the phrase that names its reason. They are
	// the ones the widget cannot explain: the queue chain rolls its optimistic queue back on
	// them, so there is no row left to carry the explanation and this notification is the
	// only thing the user sees. Per-row domain refusals are deliberately absent - the widget
	// shows those in the row they belong to - and so are the two request-level codes that
	// name a programming error rather than something the user can act on
	// (DISK_DOCKED_MISSING_TARGET, DISK_DOCKED_ROOT_DENIED).
	//
	// Three different conversations live here and are worded apart: a ceiling that is full
	// (wait for the running uploads / send fewer at a time), a pace that is too fast (wait a
	// minute), and a feature that is switched off portal-wide (reload, the classic uploader
	// takes over).
	const DOCKED_UPLOADER_REFUSAL_PHRASES = new Map([
		[DOCKED_UPLOADER_BUNDLE_UNAVAILABLE, 'DISK_FOLDER_LIST_DOCKED_LOAD_FAILED'],
		['DISK_DOCKED_LIMIT_USER', 'DISK_FOLDER_LIST_DOCKED_LIMIT_USER'],
		['DISK_DOCKED_LIMIT_USER_RETAINED', 'DISK_FOLDER_LIST_DOCKED_LIMIT_USER_RETAINED'],
		['DISK_DOCKED_LIMIT_BATCH', 'DISK_FOLDER_LIST_DOCKED_LIMIT_BATCH'],
		['DISK_DOCKED_LIMIT_PATH', 'DISK_FOLDER_LIST_DOCKED_LIMIT_PATH'],
		['DISK_DOCKED_RATE_LIMIT', 'DISK_FOLDER_LIST_DOCKED_RATE_LIMIT'],
		['DISK_DOCKED_DISABLED', 'DISK_FOLDER_LIST_DOCKED_DISABLED'],
	]);

	// Instances with wired triggers, in wiring order (page first, then sliders). Only used
	// to route triggers of surfaces that name no owner.
	const dockedUploaderInstances = [];

	// Nothing tells the component that an instance is gone - a slider is destroyed with
	// everything inside it - so the registry is swept where it is read. filter() hands the
	// sweep a copy, so the entries take themselves off it as they go.
	const sweepDeadDockedUploaderInstances = function()
	{
		dockedUploaderInstances
			.filter((instance) => instance.isDockedUploaderDetached())
			.forEach((instance) => instance.unwireDockedUploaderTriggers());
	};

	// Wires the user-facing upload triggers to the docked widget (AC-057): the "Upload
	// file" menu/empty-state entry (reusing the same onDiskUploadPopupShow signal the
	// legacy input listened to) and drag&drop onto the Disk container. The widget itself is
	// a document-level singleton, but the triggers are not: each instance (page, slider)
	// wires its own container and menu and enqueues with its own context (AC-068/AC-070).
	// When the flag is off nothing is wired and the legacy input/DnD stay in charge -
	// folder_list.php owns that ownership boundary, so at most one uploader is ever mounted.
	FolderListClass.prototype.wireDockedUploaderTriggers = function()
	{
		if (!this.enabledDockedUploader || !BX.Disk.DockedUploader)
		{
			return;
		}

		this.dockedUploaderContainer = this.findDockedUploaderContainer();
		// What says the instance is still here. The grid container is the one node every
		// layout has - the trashcan included, where no drop zone is bound at all - and it
		// leaves the document with the markup of its own instance. A reload does not take
		// it away: the core replaces the rows inside it, not the node.
		this.dockedUploaderGridNode = this.commonGrid.getContainer();
		dockedUploaderInstances.push(this);

		this.dockedUploaderInput = this.createDockedUploaderFileTrigger();
		this.dockedUploaderInputHolder = BX.create('div', { style: { display: 'none' } });
		document.body.appendChild(this.dockedUploaderInputHolder);
		this.dockedUploaderInputHolder.appendChild(this.dockedUploaderInput);
		this.dockedUploaderFolderInput = BX.create('input', {
			props: { type: 'file', multiple: true },
			attrs: { webkitdirectory: 'webkitdirectory', tabindex: '-1', 'aria-hidden': 'true' },
			dataset: { testid: 'disk-docked-uploader-folder-input' },
		});
		BX.bind(this.dockedUploaderFolderInput, 'change', this.onDockedUploaderInputChange.bind(this));
		this.dockedUploaderInputHolder.appendChild(this.dockedUploaderFolderInput);

		// window outlives the instance, so both handlers are kept: bind() answers with
		// another function every time, and one that is not kept can never be taken off.
		this.dockedUploaderPopupShowHandler = this.showDockedUploaderFileTrigger.bind(this);
		this.dockedUploaderPopupCloseHandler = this.hideDockedUploaderFileTrigger.bind(this);

		BX.addCustomEvent(window, 'onDiskUploadPopupShow', this.dockedUploaderPopupShowHandler);
		BX.addCustomEvent(window, 'onDiskUploadPopupClose', this.dockedUploaderPopupCloseHandler);

		this.bindDockedUploaderDropZone();
	};

	// A closed slider that the panel keeps for reuse stays in the document and is opened
	// again with the very same instance, so being closed is not what makes an instance
	// dead - being taken out of the document is.
	FolderListClass.prototype.isDockedUploaderDetached = function()
	{
		return Boolean(this.dockedUploaderGridNode) && !document.contains(this.dockedUploaderGridNode);
	};

	// Takes off everything wireDockedUploaderTriggers put on. The drop zone handlers are
	// left to the detached container: main.core holds them in a WeakMap keyed by the node,
	// so letting go of the node is what releases them - and the zone of a dead instance
	// receives no events anyway.
	FolderListClass.prototype.unwireDockedUploaderTriggers = function()
	{
		const index = dockedUploaderInstances.indexOf(this);
		if (index === -1)
		{
			return;
		}

		dockedUploaderInstances.splice(index, 1);

		BX.removeCustomEvent(window, 'onDiskUploadPopupShow', this.dockedUploaderPopupShowHandler);
		BX.removeCustomEvent(window, 'onDiskUploadPopupClose', this.dockedUploaderPopupCloseHandler);

		if (this.dockedUploaderDropCueHideTimer)
		{
			clearTimeout(this.dockedUploaderDropCueHideTimer);
			this.dockedUploaderDropCueHideTimer = null;
		}

		this.unbindDockedUploaderTriggerActivation();

		// A shown trigger holds the input instead of the holder, so it is taken off itself.
		BX.remove(this.dockedUploaderInput);
		BX.remove(this.dockedUploaderInputHolder);

		this.dockedUploaderPopupShowHandler = null;
		this.dockedUploaderPopupCloseHandler = null;
		this.dockedUploaderInput = null;
		this.dockedUploaderFolderInput = null;
		this.dockedUploaderInputHolder = null;
		this.dockedUploaderContainer = null;
		this.dockedUploaderDropZone = null;
		this.dockedUploaderGridNode = null;
	};

	// The Disk container of this instance: on a page the site template wraps the component
	// in #bx-disk-container, in a slider the template prints its own around the grid. It is
	// looked up from the grid of this instance, because getElementById would hand every
	// instance the first container in the document.
	//
	// Spaces wraps the component in markup of its own and prints no such container at all,
	// so there the zone falls back to the file list of only_grid.php - one node per
	// instance, reached by the same walk up from its own grid. The container is tried first
	// and the two are deliberately not merged into one closest() selector list: the file
	// list is the nearer ancestor, so a list would shrink the zone of the Disk page from
	// the whole container to the grid alone.
	//
	// The fallback stops at the trashcan, where there is no folder to upload into. Its page
	// prints no #bx-disk-container either, so today it has no zone by accident of the
	// markup; the gate keeps that, deliberately, instead of handing the trashcan a working
	// drop zone. A trashcan that does have the container (a slider) keeps what it has -
	// the gate belongs to the fallback, not to the binding.
	FolderListClass.prototype.findDockedUploaderContainer = function()
	{
		const grid = this.commonGrid.getContainer();
		if (!grid)
		{
			return null;
		}

		const container = grid.closest('#bx-disk-container');
		if (container)
		{
			return container;
		}

		return this.isTrashMode ? null : grid.closest('.bx-disk-interface-filelist');
	};

	// Which instance a trigger belongs to. Our own surfaces name their component; a surface
	// that names none (spaces toolbar, disk.documents) is matched by the container holding
	// its node, and a node outside every container falls to the first instance still wired -
	// the legacy single-owner behaviour, so exactly one instance answers such a trigger.
	FolderListClass.prototype.ownsDockedUploaderTrigger = function(node, componentId)
	{
		sweepDeadDockedUploaderInstances();

		// A dead instance answers nothing, whoever the trigger names: componentId is one
		// constant for the whole document, so it cannot tell a dead instance from a live one
		// either.
		if (!dockedUploaderInstances.includes(this))
		{
			return false;
		}

		if (componentId)
		{
			return componentId === this.componentId;
		}

		const owner = dockedUploaderInstances.find((instance) => instance.containsDockedUploaderNode(node));

		return owner ? owner === this : dockedUploaderInstances[0] === this;
	};

	FolderListClass.prototype.containsDockedUploaderNode = function(node)
	{
		return Boolean(node && this.dockedUploaderContainer && this.dockedUploaderContainer.contains(node));
	};

	// A transparent file input overlaid over the "Upload file" node: a click on the node
	// lands on the input and opens the native picker, then the selection goes straight
	// into the docked queue.
	//
	// It is a pointer target and nothing else. Left in the tab order it puts an invisible
	// control (opacity 0, no focus ring) on the way of a keyboard user, and being announced
	// inside the menu item it overlays it doubles the name of that item ("File File", with a
	// focusable button nested in a menuitem). Out of both trees, the item alone is what the
	// user meets - and what carries the gesture to the input, see the activation below.
	FolderListClass.prototype.createDockedUploaderFileTrigger = function()
	{
		const input = BX.create('input', {
			props: { type: 'file', multiple: true },
			attrs: { tabindex: '-1', 'aria-hidden': 'true' },
			dataset: { testid: 'disk-docked-uploader-file-input' },
			style: {
				position: 'absolute',
				top: '0',
				left: '0',
				width: '100%',
				height: '100%',
				margin: '0',
				padding: '0',
				opacity: '0',
				cursor: 'pointer',
			},
		});

		BX.bind(input, 'change', this.onDockedUploaderInputChange.bind(this));

		return input;
	};

	FolderListClass.prototype.openDockedUploaderFolderPicker = function()
	{
		this.dockedUploaderFolderInput?.click();
	};

	FolderListClass.prototype.getAddMenu = function()
	{
		return BX.PopupMenu?.getMenuById(`popupMenuAdd_${this.componentId}`);
	};

	FolderListClass.prototype.onDockedUploaderInputChange = function(event)
	{
		const input = event.target;
		const files = input?.files;
		if (!files || files.length === 0)
		{
			return;
		}

		const addMenu = this.getAddMenu();
		if (addMenu?.getMenuContainer().contains(input))
		{
			addMenu.close();
		}

		this.handleDockedUploaderResult(
			BX.Disk.DockedUploader.pickFromInput(files, this.getDockedUploaderContext()),
		);

		// Reset so re-picking the same file fires change again (LBS section 2 U1 parity).
		input.value = '';
	};

	FolderListClass.prototype.showDockedUploaderFileTrigger = function(node, componentId)
	{
		if (!node || !this.dockedUploaderInput || !this.ownsDockedUploaderTrigger(node, componentId))
		{
			return;
		}

		// The user is picking a file in the system dialog right now.
		this.warmUpDockedUploader();

		BX.style(node, 'position', 'relative');
		node.appendChild(this.dockedUploaderInput);
		this.bindDockedUploaderTriggerActivation(node);
	};

	// Carries a keyboard activation of the trigger down to the input. A pointer click needs
	// nothing: the input covers the node and receives the click itself. A keyboard one lands
	// on the menu item (main.popup activates the focused item by click()ing its container),
	// which is an ANCESTOR of the input, so the event never reaches it on its own.
	FolderListClass.prototype.bindDockedUploaderTriggerActivation = function(node)
	{
		this.unbindDockedUploaderTriggerActivation();

		// The item is what the menu focuses and clicks; a surface with no menu around it
		// (the empty-state block) forwards from the node itself.
		const trigger = node.closest('.menu-popup-item') || node;

		this.dockedUploaderTriggerNode = trigger;
		this.dockedUploaderTriggerClickHandler = (event) => {
			// The click of a pointer already went to the input, and forwarding it back would
			// open the system dialog a second time.
			if (this.dockedUploaderInput && event.target !== this.dockedUploaderInput)
			{
				this.dockedUploaderInput.click();
			}
		};

		BX.bind(trigger, 'click', this.dockedUploaderTriggerClickHandler);
	};

	FolderListClass.prototype.unbindDockedUploaderTriggerActivation = function()
	{
		if (this.dockedUploaderTriggerNode && this.dockedUploaderTriggerClickHandler)
		{
			BX.unbind(this.dockedUploaderTriggerNode, 'click', this.dockedUploaderTriggerClickHandler);
		}

		this.dockedUploaderTriggerNode = null;
		this.dockedUploaderTriggerClickHandler = null;
	};

	FolderListClass.prototype.hideDockedUploaderFileTrigger = function(node, componentId)
	{
		if (!this.dockedUploaderInputHolder || !this.dockedUploaderInput)
		{
			return;
		}

		if (!this.ownsDockedUploaderTrigger(node, componentId))
		{
			return;
		}

		this.unbindDockedUploaderTriggerActivation();
		this.dockedUploaderInputHolder.appendChild(this.dockedUploaderInput);
	};

	FolderListClass.prototype.bindDockedUploaderDropZone = function()
	{
		const zone = this.dockedUploaderContainer;
		if (!zone)
		{
			return;
		}

		this.dockedUploaderDropZone = zone;
		this.dockedUploaderDropCueHideTimer = null;

		// The cue is positioned against the zone, and the file list Spaces falls back to is
		// no containing block of its own, unlike #bx-disk-container.
		BX.addClass(zone, 'disk-folder-list-drop-zone');
		zone.appendChild(this.createDockedUploaderDropOverlay());

		BX.bind(zone, 'dragenter', this.onDockedUploaderDragEnter.bind(this));
		BX.bind(zone, 'dragover', this.onDockedUploaderDragOver.bind(this));
		BX.bind(zone, 'dragleave', this.onDockedUploaderDragLeave.bind(this));
		BX.bind(zone, 'drop', this.onDockedUploaderDrop.bind(this));
	};

	// Full-container drop cue shown while an OS file drag hovers the Disk grid. The inner
	// block sticks to the viewport so the hint stays visible when the container is taller
	// than the screen. Visibility is driven by the disk-folder-list-drop-target class.
	FolderListClass.prototype.createDockedUploaderDropOverlay = function()
	{
		return BX.create('div', {
			props: { className: 'disk-folder-list-drop-overlay' },
			dataset: { testid: 'disk-docked-uploader-drop-overlay' },
			children: [
				BX.create('div', {
					props: { className: 'disk-folder-list-drop-overlay__content' },
					children: [
						BX.create('div', {
							props: { className: 'disk-folder-list-drop-overlay__title' },
							text: BX.message('DISK_FOLDER_LIST_DOCKED_DROPZONE_TITLE'),
						}),
						BX.create('div', {
							props: { className: 'disk-folder-list-drop-overlay__descr' },
							text: BX.message('DISK_FOLDER_LIST_DOCKED_DROPZONE_DESCR'),
						}),
					],
				}),
			],
		});
	};

	// Only OS file drags carry a "Files" data type; internal grid item drags (move/copy)
	// do not, so they are left untouched (no preventDefault, no capture).
	FolderListClass.prototype.isDockedUploaderFileDrag = function(event)
	{
		const transfer = event.dataTransfer;
		if (!transfer || !transfer.types)
		{
			return false;
		}

		return Array.prototype.indexOf.call(transfer.types, 'Files') !== -1;
	};

	FolderListClass.prototype.onDockedUploaderDragEnter = function(event)
	{
		if (!this.isDockedUploaderFileDrag(event))
		{
			return;
		}

		// A blocked storage still intercepts the drag, otherwise the browser would open the
		// dropped file; the cue stays hidden because nothing will be queued.
		event.preventDefault();
		if (this.uploadBlocker)
		{
			return;
		}

		// Hundreds of milliseconds are left until the drop - enough for the bundle to arrive.
		this.warmUpDockedUploader();

		this.showDockedUploaderDropCue();
	};

	FolderListClass.prototype.onDockedUploaderDragOver = function(event)
	{
		if (!this.isDockedUploaderFileDrag(event))
		{
			return;
		}

		event.preventDefault();
		if (event.dataTransfer)
		{
			// dropEffect 'none' would suppress the drop event itself, so the blocked branch
			// keeps 'copy' and answers the drop with the limit popup.
			event.dataTransfer.dropEffect = 'copy';
		}

		if (this.uploadBlocker)
		{
			return;
		}

		this.showDockedUploaderDropCue();
	};

	FolderListClass.prototype.onDockedUploaderDragLeave = function()
	{
		// Moving the pointer between the container and its children fires a leave immediately
		// followed by an enter/over, so hiding is debounced and gets cancelled by the next
		// enter/over (legacy _prepareLeave/_cancelLeave behaviour).
		this.scheduleDockedUploaderDropCueHide();
	};

	FolderListClass.prototype.onDockedUploaderDrop = function(event)
	{
		if (!this.isDockedUploaderFileDrag(event))
		{
			return;
		}

		event.preventDefault();
		this.hideDockedUploaderDropCue();

		// Tariff parity with the "Add" button (ERR-016): on a blocked common storage the drop
		// opens the same limit popup instead of queueing bytes that the commit would reject.
		if (this.uploadBlocker)
		{
			this.uploadBlocker();

			return;
		}

		this.handleDockedUploaderResult(
			BX.Disk.DockedUploader.pickFromDrop(event.dataTransfer, this.getDockedUploaderContext()),
		);
	};

	FolderListClass.prototype.showDockedUploaderDropCue = function()
	{
		if (this.dockedUploaderDropCueHideTimer)
		{
			clearTimeout(this.dockedUploaderDropCueHideTimer);
			this.dockedUploaderDropCueHideTimer = null;
		}

		BX.addClass(this.dockedUploaderDropZone, 'disk-folder-list-drop-target');
	};

	FolderListClass.prototype.scheduleDockedUploaderDropCueHide = function()
	{
		if (this.dockedUploaderDropCueHideTimer)
		{
			clearTimeout(this.dockedUploaderDropCueHideTimer);
		}

		this.dockedUploaderDropCueHideTimer = setTimeout(this.hideDockedUploaderDropCue.bind(this), 100);
	};

	FolderListClass.prototype.hideDockedUploaderDropCue = function()
	{
		if (this.dockedUploaderDropCueHideTimer)
		{
			clearTimeout(this.dockedUploaderDropCueHideTimer);
			this.dockedUploaderDropCueHideTimer = null;
		}

		BX.removeClass(this.dockedUploaderDropZone, 'disk-folder-list-drop-target');
	};

	FolderListClass.prototype.handleDockedUploaderResult = function(result)
	{
		Promise.resolve(result)
			.then((errorCode) => {
				if (errorCode)
				{
					this.notifyDockedUploaderError(errorCode);
				}
			})
			.catch(() => {
				this.notifyDockedUploaderError();
			});
	};

	FolderListClass.prototype.notifyDockedUploaderError = function(errorCode)
	{
		if (!BX.Disk || !BX.type.isFunction(BX.Disk.showModalWithStatusAction))
		{
			return;
		}

		// Every other code is a domain refusal the widget itself shows in the row it belongs
		// to, so those keep the generic notification the empty message stands for.
		const phrase = DOCKED_UPLOADER_REFUSAL_PHRASES.get(errorCode);
		const message = phrase ? BX.message(phrase) : '';

		BX.Disk.showModalWithStatusAction({ status: 'error', message });
	};

	FolderListClass.prototype.openSharingPopup = function(params)
	{
		params = params || {};

		const object = params.object || {};
		if (!object.id)
		{
			console.error('FolderListClass.openSharingPopup: object.id is required');

			return;
		}

		BX.Runtime.loadExtension('disk.sharing-access-popup')
			.then(({ SharingPopupDialog }) => {
				const popup = new SharingPopupDialog();
				popup.open({
					objectId: object.id,
				});
			})
			.catch((error) => {
				console.error('Failed to open disk.sharing-access-popup', error);
			});
	};

	FolderListClass.prototype.closeRowActionsMenu = function(objectId)
	{
		const id = String(objectId);

		if (BX.Main.gridManager)
		{
			BX.Main.gridManager.getById(this.gridId)?.instance?.getRows().getById(id)?.closeActionsMenu();
		}

		if (BX.Main.tileGridManager)
		{
			BX.Main.tileGridManager.getInstanceById(this.gridId)?.getItem(id)?.destroyActionsMenu();
		}
	};

	FolderListClass.prototype.rerunFilter = function()
	{
		const fakePromise = new BX.Promise();
		this.onFilterApply(this.filter.getParam('FILTER_ID'), {}, this.filter, fakePromise);
		fakePromise.fulfill();
	};

	FolderListClass.prototype.showInformation = function()
	{
		BX.Disk.showModalWithStatusAction({ status: 'success', message: this.information });
	};

	FolderListClass.prototype.showErrors = function()
	{
		BX.Disk.showModalWithStatusAction({ status: 'error', errors: this.errors });
	};

	FolderListClass.prototype.onHashChange = function()
	{
		const matches = document.location.hash.match(/hl-(\d+)/g);
		if (matches)
		{
			const command = (document.location.hash.match(/!([A-Za-z]+)/g) || []).pop();
			for (const i in matches)
			{
				if (!matches.hasOwnProperty(i))
				{
					continue;
				}
				const hl = matches[i];
				const number = hl.match(/hl-(\d+)/);
				if (number && number[1])
				{
					if (this.commonGrid.getItemById(number[1]))
					{
						this.commonGrid.scrollTo(number[1]);
						this.commonGrid.selectItemById(number[1]);
						this.runCommandOnObjectId(command, number[1]);
					}
					else if (command // we didn't find object on current page. May be it will be shown after reload :)
						&& window.BXIM && BX.type.isFunction(BXIM.isOpenNotify) && BXIM.isOpenNotify())
					{
						document.location.reload();
						if (BX.type.isFunction(BXIM.closeMessenger))
						{
							BXIM.closeMessenger();
						}
					}
				}
			}

			if (
				window.BXIM
				&& BX.type.isFunction(BXIM.isOpenNotify)
				&& BX.type.isFunction(BXIM.closeMessenger)
				&& BXIM.isOpenNotify()
			)
			{
				BXIM.closeMessenger();
			}
		}
	};

	FolderListClass.prototype.processCommand = function()
	{
		if (BX.Disk.getUrlParameter('cmd') === 'openSliderBp' && this.storage.bpListLink)
		{
			const currentUrl = new URL(window.location.href);
			const params = new URLSearchParams(currentUrl.search);
			params.delete('cmd');
			currentUrl.search = params.toString();
			window.history.replaceState(null, null, currentUrl.toString());

			this.openSlider(this.storage.bpListLink);
		}
	};

	FolderListClass.prototype.shouldUseHistory = function()
	{
		return top === window;
	};

	FolderListClass.prototype.workWithLocationHash = function()
	{
		setTimeout(BX.delegate(function() {
			this.onHashChange();
		}, this), 350);
	};

	FolderListClass.prototype.setEvents = function()
	{
		this.bindPrivateSharingRefresh();
		BX.bind(this.getFilesCountAndSize.button, 'click', BX.proxy(this.onClickGetFilesCountAndSizeButtonButton, this));
		BX.bind(window, 'hashchange', BX.proxy(this.onHashChange, this));
		BX.bindDelegate(this.commonGrid.getContainer(), 'click', { className: 'js-disk-grid-open-folder' }, this.openGridFolder.bind(this));
		['click', 'dblclick', 'mousedown', 'keydown'].forEach((eventName) => {
			BX.bind(
				this.commonGrid.getContainer(),
				eventName,
				this.handleFolderInfoEvent.bind(this),
				true,
			);
		});
		BX.bind(this.sort.layout.label, 'click', this.showGridSortingMenu.bind(this));

		for (let i = 0; i < this.layout.changeViewButtons.length; ++i)
		{
			BX.bind(BX(this.layout.changeViewButtons[i]), 'click', this.changeView.bind(this));
		}

		BX.addCustomEvent('SidePanel.Slider:onMessage', this.onSliderMessage.bind(this));
		BX.addCustomEvent('Disk.OnlyOffice:onSaved', this.handleDocumentSaved.bind(this));

		BX.bind(window, 'popstate', this.onPopState.bind(this));

		BX.addCustomEvent('onIframeElementLoadDataToView', BX.proxy(this.onIframeElementLoadDataToView, this));
		BX.addCustomEvent('onBeforeElementShow', BX.proxy(this.onBeforeElementShow, this));

		BX.addCustomEvent('onCreateExtendedFolder', BX.proxy(this.onCreateExtendedFolder, this));

		BX.addCustomEvent('Grid::beforeRequest', this.onBeforeGridRequest.bind(this));
		BX.addCustomEvent('BX.TileGrid.Grid:beforeReload', this.onBeforeGridRequest.bind(this));
		if (this.commonGrid.isGrid())
		{
			BX.addCustomEvent(this.commonGrid.getContainer(), 'Grid::optionsChanged', this.onGridOptionsChanged.bind(this));
		}
		BX.addCustomEvent('Grid::updated', this.onGridUpdated.bind(this));
		BX.addCustomEvent('BX.Main.Filter:beforeApply', this.onBeforeFilterApply.bind(this));
		BX.addCustomEvent('BX.Main.Filter:apply', this.onFilterApply.bind(this));

		BX.addCustomEvent('onPopupFileUploadClose', this.onPopupFileUploadClose.bind(this));

		if (this.isTrashMode)
		{
			BX.addCustomEvent('onStepperProgress', this.onStepperHasBeenFinished.bind(this));
			BX.addCustomEvent('onStepperHasBeenFinished', this.onStepperHasBeenFinished.bind(this));
		}

		BX.addCustomEvent('Disk.Page:onChangeFolder', this.onChangeFolder.bind(this));
		BX.addCustomEvent('Disk.TileItem.Item:onItemDblClick', this.onItemDblClick.bind(this));
		BX.addCustomEvent('Disk.TileItem.Item:onItemEnter', this.onItemDblClick.bind(this));
		BX.addCustomEvent('Disk.TileItem.Item:onTitleClick', this.handleTitleClickOnTileItem.bind(this));
		BX.addCustomEvent('Disk.Breadcrumbs:onClickBreadcrumb', this.handleClickOnBreadcrumb.bind(this));
		BX.addCustomEvent(this.commonGrid.instance, 'TileGrid.Grid:onItemRemove', this.handleItemRemoveByTileGrid.bind(this));
		BX.addCustomEvent(this.commonGrid.instance, 'TileGrid.Grid:onItemMove', this.onItemMove.bind(this));
		this.bindTileDeleteKey();

		BX.addCustomEvent('Disk:onChangeDocumentService', this.onChangeDocumentService.bind(this));
		BX.addCustomEvent('Disk.FolderListClass:onFolderBeforeOpen', this.updateViewControlsHref.bind(this));
		BX.addCustomEvent('Disk.FolderListClass:onPopState', this.updateViewControlsHref.bind(this));

		BX.addCustomEvent(window, 'onDiskUploadAgentInitialized', this.onDiskUploadAgentInitialized.bind(this));
		// Every show: an item whose look failed to load on the first one is tried again on the next one.
		BX.addCustomEvent('onPopupShow', this.onBitrixGptMenuShow.bind(this));
	};

	FolderListClass.prepareBitrixGptAction = async function(action, surface)
	{
		if (!action || action.id !== 'bitrixgpt')
		{
			return false;
		}

		try
		{
			// Only the look and the click handler: the chat itself is prepared by the click.
			const { fileChatCoordinator, applyFileChatMenuItemLook } = await BX.Runtime.loadExtension('disk.aiassistant');
			Object.assign(action, {
				className: 'disk-folder-list-context-menu-item',
				onclick: () => {
					// The coordinator prepares the chat and shows its error itself, and only this click asks for it.
					fileChatCoordinator.open({
						entryPoint: 'disk.file-chat',
						fileId: action.fileId,
						surface,
					}).catch(() => {});
				},
			});
			applyFileChatMenuItemLook(action);

			return true;
		}
		catch
		{
			// The menu is being opened, nobody has asked for BitrixGPT yet: it goes without the item.
			return false;
		}
	};

	// The item stands right above Delete, or last when the menu has no Delete.
	FolderListClass.addBitrixGptMenuItem = function(menu, action)
	{
		if (menu && action && !menu.getMenuItem('bitrixgpt'))
		{
			menu.addMenuItem(action, 'delete');
		}
	};

	// The item goes to the menu it was prepared for, and only while that menu is on screen: the
	// menu may close or be dropped while the look loads, and its next show offers the item again.
	FolderListClass.offerBitrixGptMenuItem = function(menu, action, prepare)
	{
		if (!menu || !action || menu.getMenuItem('bitrixgpt'))
		{
			return Promise.resolve(false);
		}

		return prepare().then((isReady) => {
			if (!isReady || !menu.getPopupWindow().isShown())
			{
				return false;
			}

			FolderListClass.addBitrixGptMenuItem(menu, action);

			return true;
		});
	};

	FolderListClass.prototype.prepareBitrixGptAction = function(action, surface = 'disk.folder.list')
	{
		return FolderListClass.prepareBitrixGptAction(action, surface);
	};

	FolderListClass.prototype.onBitrixGptMenuShow = function(popup)
	{
		const popupId = String(popup.getId());
		const rowMenuPrefix = 'menu-popup-main-grid-actions-menu-';
		if (!this.commonGrid.isGrid() || !popupId.startsWith(rowMenuPrefix))
		{
			return Promise.resolve(false);
		}

		// The menu is taken by the popup on screen: once the grid redraws the row, the row hands
		// out a new menu that nobody sees.
		const menu = BX.Main.MenuManager.getMenuById(popupId.replace(/^menu-popup-/, ''));
		if (menu?.getPopupWindow() !== popup)
		{
			return Promise.resolve(false);
		}

		const row = this.commonGrid.instance.getRows().getById(popupId.slice(rowMenuPrefix.length));
		const action = (row?.getActions() || []).find((item) => item.id === 'bitrixgpt');

		return FolderListClass.offerBitrixGptMenuItem(menu, action, () => this.prepareBitrixGptAction(action));
	};

	FolderListClass.prototype.initActionPanel = function()
	{
		if (this.actionPanelBinding || !this.actionPanel.renderTo)
		{
			return;
		}

		this.actionPanelBinding = new BX.Disk.FolderListActionPanel({
			folderList: this,
			commonGrid: this.commonGrid,
			renderTo: this.actionPanel.renderTo,
			groupActions: this.actionPanel.groupActions,
		});
	};

	FolderListClass.prototype.getCurrentActionPanel = function()
	{
		return this.actionPanelBinding ? this.actionPanelBinding.getPanel() : null;
	};

	FolderListClass.prototype.onBeforeFilterApply = function(filterId, data, filter, promise) {
		if (filterId !== this.filterId)
		{
			return;
		}

		this.invalidatePrivateSharingRefresh();
		this.cancelSearchSession();
		this.isFiltetedFolderList = true;
		promise.then(() => {
			if (filter.getSearch().getSearchString() || filter.getSearch().getSquares().length > 0)
			{
				this.blockSorting();
			}
			else
			{
				this.unblockSorting();
			}
		});
	};

	FolderListClass.prototype.blockSorting = function()
	{
		if (this.commonGrid.isGrid())
		{
			this.commonGrid.instance.blockSorting();
		}
		this.sort.layout.label.disabled = true;
	};

	FolderListClass.prototype.unblockSorting = function()
	{
		if (this.commonGrid.isGrid())
		{
			this.commonGrid.instance.unblockSorting();
		}
		this.sort.layout.label.disabled = false;
	};

	const _getSymlinksUnderObjectId = [];
	FolderListClass.prototype.getSymlinksUnderObjectId = function(object, session)
	{
		const objectId = object.id;
		if (_getSymlinksUnderObjectId[objectId] !== undefined)
		{
			const result = new BX.Promise();
			result.fulfill(
				!session || this.isCurrentSearchSession(session) ? _getSymlinksUnderObjectId[objectId] : [],
			);

			return result;
		}
		const promise = new BX.Promise();

		BX.Disk.ajax({
			method: 'POST',
			dataType: 'json',
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'showSymlinks'),
			data: object,
			onsuccess: (data) => {
				if (!data || data.status !== 'success' || !BX.type.isArray(data.items))
				{
					promise.reject(data);

					return;
				}

				_getSymlinksUnderObjectId[objectId] = data.items;
				promise.fulfill(
					!session || this.isCurrentSearchSession(session) ? _getSymlinksUnderObjectId[objectId] : [],
				);
			},
			onfailure: (error) => {
				promise.reject(error);
			},
		});

		return promise;
	};

	FolderListClass.prototype.needRunFilterUnderLinks = function()
	{
		if (!this.filter.getSearch().getSearchString() && this.filter.getSearch().getSquares().length === 0)
		{
			return false;
		}

		for (const field in this.filterValueToSkipSearchUnderLinks)
		{
			if (!this.filterValueToSkipSearchUnderLinks.hasOwnProperty(field))
			{
				continue;
			}

			const value = this.filterValueToSkipSearchUnderLinks[field];
			const filterFieldsValues = this.filter.getFilterFieldsValues();
			if (filterFieldsValues[field] == value)
			{
				return false;
			}
		}

		return true;
	};

	FolderListClass.prototype.showPopupWindowInfo = function(target) {
		this.popupWindowInfo = new BX.PopupWindow('disk-folder-list-popup-info', target, {
			className: 'disk-folder-list-popup-info',
			autoHide: true,
			zIndex: 200,
			closeByEsc: true,
			offsetTop: 5,
			width: target.offsetWidth - 20,
			content: `<span class="disk-folder-list-popup-info-content">${BX.message('DISK_FOLDER_LIST_SEARCH_INDEX_NOTICE_1')}</span>`,
		});

		this.popupWindowInfo.show();
	};

	FolderListClass.prototype.onFilterApply = function(filterId, data, filter, promise, params)
	{
		if (this.showSearchNotice && filter.getSearch().getSearchString())
		{
			setTimeout(() => {
				this.showPopupWindowInfo(filter.search.container);
			}, 200);
		}

		if (filterId !== this.filterId)
		{
			return;
		}

		if (this.favorites)
		{
			this.favorites.setFilterActive(this.isFavoritesFilterApplied(filter));
		}

		this.invalidatePrivateSharingRefresh();
		this.cancelSearchSession();
		let session = null;
		let folder = null;
		if (this.needRunFilterUnderLinks())
		{
			this.runAfterFilterOpenFolder = this.resetFilter.bind(this);
			folder = BX.Disk.Page.getFolder();
			folder.link = window.location.pathname.toString();
			session = this.beginSearchSession(folder);
		}

		if (this.commonGrid.isTile())
		{
			promise = promise.then(() => {
				const reloadData = {};
				if (this.isCurrentSearchSession(session))
				{
					session.requestData = reloadData;
				}

				return this.commonGrid.reload(null, reloadData);
			});

			if (this.favorites)
			{
				promise.then(() => {
					this.mountFavoriteStars();
				});
			}
		}

		if (!session)
		{
			return;
		}

		promise.then(() => {
			if (!this.isCurrentSearchSession(session))
			{
				return;
			}

			if (this.searchResultsStreamingEnabled)
			{
				this.searchUnderLinks(session, folder);
			}
			else
			{
				this.searchUnderLinksBlocking(session, folder);
			}
		}, () => {
			this.finishSearchSession(session);
		});
	};

	/**
	 * The search before SearchResultsStreaming: an empty list is faded, and a failed list of connected
	 * folders ends the search without a word.
	 */
	FolderListClass.prototype.searchUnderLinksBlocking = function(session, folder)
	{
		if (!this.commonGrid.countItems())
		{
			if (this.commonGrid.isTile())
			{
				this.commonGrid.instance.removeEmptyBlock();
				this.commonGrid.instance.setMinHeightContainer();
			}

			session.faded = true;
			this.commonGrid.fade();
		}

		this.getSymlinksUnderObjectId(folder, session).then(
			(items) => {
				this.searchConnectedFolders(session, items);
			},
			() => {
				this.finishSearchSession(session);
			},
		);
	};

	/**
	 * The part of a search that follows the own results: the list of connected folders, then each of
	 * them in turn. The loader below the results is there from the start of the wait.
	 */
	FolderListClass.prototype.searchUnderLinks = function(session, folder)
	{
		if (!this.commonGrid.countItems() && this.commonGrid.isTile())
		{
			this.commonGrid.instance.removeEmptyBlock();
			this.commonGrid.instance.setMinHeightContainer();
		}

		this.showSearchProcessInConnectedFolders(session);
		this.getSymlinksUnderObjectId(folder, session).then(
			(items) => {
				this.searchConnectedFolders(session, items);
			},
			() => {
				if (this.isCurrentSearchSession(session))
				{
					BX.Disk.showModalWithStatusAction({ status: 'error' });
				}
				this.finishSearchSession(session);
			},
		);
	};

	FolderListClass.prototype.searchConnectedFolders = function(session, items)
	{
		if (!this.searchResultsStreamingEnabled)
		{
			this.searchConnectedFoldersBlocking(session, items);

			return;
		}

		let queue = new BX.Promise();
		const startPromise = queue;

		this.showSearchProcessInConnectedFolders(session);
		items.forEach((symlink) => {
			queue = queue.then(() => {
				return this.requestConnectedFolder(session, symlink);
			});
		});

		queue.then(
			() => {
				// a folder that failed leaves the search incomplete: it ends without telling success
				this.finishSearchSession(session, !session.incomplete);
			},
			() => {
				this.finishSearchSession(session);
			},
		);

		startPromise.fulfill();
	};

	FolderListClass.prototype.requestConnectedFolder = function(session, symlink)
	{
		const requestPromise = new BX.Promise();
		if (!this.isCurrentSearchSession(session))
		{
			requestPromise.fulfill();

			return requestPromise;
		}

		const data = {
			viewGridStorageId: BX.Disk.Page.getStorage().id,
		};
		const source = { url: symlink.link, data };
		this.activeSearchSession.requestData = data;
		const apply = (response) => {
			if (this.isCurrentSearchSession(session))
			{
				this.applySearchResponse(session, response);
				this.privateSharingSearchSources = this.privateSharingSearchSources || [];
				if (!this.privateSharingSearchSources.some((entry) => entry.url === source.url))
				{
					this.privateSharingSearchSources.push(source);
				}
			}

			requestPromise.fulfill();
		};
		const fail = () => {
			session.incomplete = true;
			requestPromise.fulfill();
		};

		this.showSearchProcessInConnectedFolders(session);

		if (this.commonGrid.isGrid())
		{
			// Read in the background of the grid: Grid.Data.request would disable select all, fire
			// Grid::beforeRequest and never report an HTTP failure to its error callback.
			const grid = this.commonGrid.instance;
			this.commonGrid.requestSearchSource(source).then((response) => {
				const container = BX.create('div', { html: BX.processHTML(response).HTML });
				const gridData = new BX.Grid.Data(grid);
				gridData.response = container.querySelector(`#${grid.getContainerId()}`);
				if (!gridData.response)
				{
					throw new TypeError('Invalid connected folder search response');
				}
				apply(gridData.getResponse());
			}).catch(fail);
		}
		else
		{
			BX.ajax.promise({
				url: BX.util.add_url_param(symlink.link, {
					grid_id: this.commonGrid.getId(),
					internal: true,
				}),
				method: 'POST',
				dataType: 'json',
				data,
			}).then(
				(response) => {
					try
					{
						apply(response);
					}
					catch
					{
						fail();
					}
				},
				fail,
			);
		}

		return requestPromise;
	};

	/**
	 * The queue before SearchResultsStreaming: the connected folders one after another, the overlay over the
	 * list while one before the last is read, and a failed folder stops the queue.
	 */
	FolderListClass.prototype.searchConnectedFoldersBlocking = function(session, items)
	{
		let queue = new BX.Promise();
		const startPromise = queue;

		items.forEach((symlink, index) => {
			queue = queue.then(() => {
				return this.requestConnectedFolderBlocking(session, symlink, items.length === index + 1);
			});
		});

		queue.then(
			() => {
				this.finishSearchSession(session, true);
			},
			() => {
				this.finishSearchSession(session);
			},
		);

		startPromise.fulfill();
	};

	FolderListClass.prototype.requestConnectedFolderBlocking = function(session, symlink, isLast)
	{
		const requestPromise = new BX.Promise();
		if (!this.isCurrentSearchSession(session))
		{
			requestPromise.fulfill();

			return requestPromise;
		}

		const grid = this.commonGrid.instance;
		const data = {
			viewGridStorageId: BX.Disk.Page.getStorage().id,
		};
		const source = { url: symlink.link, data };
		this.activeSearchSession.requestData = data;
		const rememberSource = () => {
			if (this.isCurrentSearchSession(session))
			{
				this.privateSharingSearchSources = this.privateSharingSearchSources || [];
				if (!this.privateSharingSearchSources.some((entry) => entry.url === source.url))
				{
					this.privateSharingSearchSources.push(source);
				}
			}
		};

		if (!isLast && this.commonGrid.countItems() > 0)
		{
			this.showSearchProcessInConnectedFolders(session);
		}

		if (this.commonGrid.isGrid())
		{
			const gridData = grid.getData();
			gridData.request(
				symlink.link,
				'POST',
				data,
				null,
				() => {
					try
					{
						if (this.isCurrentSearchSession(session))
						{
							this.applySearchResponse(session, gridData.getResponse());
							rememberSource();
						}

						requestPromise.fulfill();
					}
					catch (error)
					{
						requestPromise.reject(error);
					}
				},
				(xhr, error) => {
					requestPromise.reject(error || xhr);
				},
			);
		}
		else
		{
			BX.ajax.promise({
				url: BX.util.add_url_param(symlink.link, {
					grid_id: this.commonGrid.getId(),
					internal: true,
				}),
				method: 'POST',
				dataType: 'json',
				data,
			}).then(
				(response) => {
					try
					{
						if (this.isCurrentSearchSession(session))
						{
							this.applySearchResponse(session, response);
							rememberSource();
						}

						requestPromise.fulfill();
					}
					catch (error)
					{
						requestPromise.reject(error);
					}
				},
				(error) => {
					requestPromise.reject(error);
				},
			);
		}

		return requestPromise;
	};

	FolderListClass.prototype.applySearchResponse = function(session, response)
	{
		if (!this.isCurrentSearchSession(session))
		{
			return false;
		}

		if (this.commonGrid.isGrid())
		{
			const grid = this.commonGrid.instance;
			const bodyRows = BX.Grid.Utils.getByClass(response, grid.settings.get('classBodyRow'));
			if (!BX.type.isArray(bodyRows))
			{
				throw new TypeError('Invalid connected folder search response');
			}

			// an empty answer still carries the template row next to the empty stub
			const dataRows = bodyRows.filter((row) => {
				return BX.Dom.attr(row, 'data-id') !== 'template_0'
					&& !BX.hasClass(row, grid.settings.get('classEmptyRows'));
			});

			if (dataRows.length === 0)
			{
				return true;
			}

			BX.remove(BX.Grid.Utils.getByClass(grid.getContainer(), grid.settings.get('classEmptyRows'), true));
			grid.adjustEmptyTable(dataRows);
			grid.getUpdater().appendBodyRows(dataRows);
			grid.getRows().reset();
			grid.bindOnRowEvents();
			grid.updateCounterDisplayed();
			grid.updateCounterSelected();
			this.initFolderInfoButtons();

			return true;
		}

		if (
			!response
			|| !response.data
			|| !response.data.tileGrid
			|| !BX.type.isArray(response.data.tileGrid.items)
		)
		{
			throw new TypeError('Invalid connected folder search response');
		}

		response.data.tileGrid.items.forEach((item) => {
			this.commonGrid.instance.appendItem(item);
		});
		this.restoreTileFocus(session);

		return true;
	};

	FolderListClass.prototype.resetFilter = function()
	{
		this.isFiltetedFolderList = false;
		this.unblockSorting();
		this.filter.getApi().setFields({});
		this.filter.getSearch().clearForm();
		this.filter.getSearch().adjustPlaceholder();
		if (this.favorites)
		{
			this.favorites.setFilterActive(false);
		}
	};

	FolderListClass.prototype.onChangeDocumentService = function(service)
	{
		const shouldHide = service !== 'l';

		this.commonGrid.getIds().forEach((objectId) => {
			const actionEdit = this.commonGrid.getActionById(objectId, 'edit');
			if (!actionEdit)
			{
				return;
			}
			actionEdit.hide = shouldHide;
			const menu = this.commonGrid.getActionsMenu(objectId);
			menu.getMenuItem('edit').hide = shouldHide;

			if (shouldHide)
			{
				BX.addClass(menu.getMenuItem('edit').layout.item, 'disk-popup-menu-hidden-item');
			}
			else
			{
				BX.removeClass(menu.getMenuItem('edit').layout.item, 'disk-popup-menu-hidden-item');
			}
		});
	};

	FolderListClass.prototype.updateViewControlsHref = function(folder)
	{
		if (!folder.link) return;

		const url = new URL(folder.link);
		const uls = new URLSearchParams(url.search).get('_uls');

		if (!uls) return;

		for (const viewButton of this.layout.changeViewButtons)
		{
			if (!viewButton.dataset.viewUrl) continue;

			const viewButtonUrl = new URL(viewButton.dataset.viewUrl, document.location.href);
			const viewButtonSearchParams = new URLSearchParams(viewButtonUrl.search);
			const viewButtonUls = viewButtonSearchParams.get('_uls');

			if (!viewButtonUls || viewButtonUls === uls) continue;

			viewButtonSearchParams.set('_uls', uls);

			viewButton.dataset.viewUrl = `?${viewButtonSearchParams.toString()}`;
		}
	};

	FolderListClass.prototype.onDiskUploadAgentInitialized = function (fileUpload)
	{
		this.updateFileUploadUls(fileUpload, this.currentFolder.uls);
	};

	FolderListClass.prototype.updateFileUploadUls = function (fileUpload, uls)
	{
		if (!this.isViewByUnifiedLink) return;

		fileUpload.updateUls(uls);
	};

	const TILE_MOVE_FAILURES_SHOWN = 5;
	const TILE_MOVE_NOTIFICATION_DELAY = 6000;

	FolderListClass.prototype.onItemMove = function(sourceItem, destinationItem, grid)
	{
		if (this.isTrashMode)
		{}
		else
		{
			const batch = this.getTileMoveBatch(destinationItem);
			const index = batch.start();
			// The card taken out still fades in the document, with the focus it may hold.
			const heldFocus = this.tileHoldsFocus(sourceItem);

			BX.ajax.runAction('disk.api.commonActions.move', {
				analyticsLabel: 'folder.list.dd',
				data: {
					objectId: sourceItem.getId(),
					toFolderId: destinationItem.getId(),
				},
			}).then(
				() => this.finishTileMove(batch),
				(response) => {
					// BX.Promise swallows the exceptions of the handlers: the drop is closed whatever happens.
					try
					{
						batch.fail(index, sourceItem.title, this.getTileMoveErrorReason(response));
						this.restoreRejectedTile(batch, grid, sourceItem, heldFocus);
					}
					finally
					{
						this.finishTileMove(batch);
					}
				},
			);
		}
	};

	/**
	 * The grid moves every selected card of one drop in a synchronous loop, so the moves of one drop are the ones
	 * started before the next microtask; their failures go in one notification.
	 */
	FolderListClass.prototype.getTileMoveBatch = function(destinationItem)
	{
		if (this.tileMoveBatch)
		{
			return this.tileMoveBatch;
		}

		const batch = {
			destination: destinationItem.title,
			count: 0,
			pending: 0,
			failures: [],
			open: true,
			reloaded: false,
			notified: false,
			start()
			{
				this.pending += 1;

				return this.count++;
			},
			fail(index, name, reason)
			{
				this.failures.push({ index, name, reason });
			},
			finish()
			{
				this.pending -= 1;
			},
			close()
			{
				this.open = false;
			},
			// true only for the first call: the notification and the reload are made once per drop
			markNotified()
			{
				const isFirst = !this.notified;
				this.notified = true;

				return isFirst;
			},
			markReloaded()
			{
				const isFirst = !this.reloaded;
				this.reloaded = true;

				return isFirst;
			},
		};
		this.tileMoveBatch = batch;

		queueMicrotask(() => {
			batch.close();
			if (this.tileMoveBatch === batch)
			{
				this.tileMoveBatch = null;
			}
			this.flushTileMoveBatch(batch);
		});

		return batch;
	};

	FolderListClass.prototype.finishTileMove = function(batch)
	{
		batch.finish();
		this.flushTileMoveBatch(batch);
	};

	FolderListClass.prototype.flushTileMoveBatch = function(batch)
	{
		if (batch.open || batch.pending > 0 || batch.failures.length === 0 || !batch.markNotified())
		{
			return;
		}

		this.showTileMoveErrorNotification(batch);
	};

	/**
	 * The card was taken out when it was dropped: it comes back with the favorite mark of the store, which the star
	 * of the card may have changed after the card was drawn.
	 */
	FolderListClass.prototype.syncTileBeforeRestore = function(item)
	{
		const state = this.favorites?.isFavorite?.(Number(item.getId()));
		if (BX.type.isBoolean(state) && BX.type.isBoolean(item.isFavorite))
		{
			// eslint-disable-next-line no-param-reassign -- the card taken out keeps its fields and comes back with them
			item.isFavorite = state;
		}
	};

	FolderListClass.prototype.tileHoldsFocus = function(item)
	{
		const container = item?.layout?.container;

		return BX.type.isElementNode(container) && container.contains(document.activeElement);
	};

	FolderListClass.prototype.restoreRejectedTile = function(batch, grid, item, heldFocus = false)
	{
		const tileGrid = grid || this.commonGrid.instance;
		if (BX.type.isFunction(tileGrid.restoreItem))
		{
			this.syncTileBeforeRestore(item);
			// false: the list has changed meanwhile and no longer has the place of the card
			const restored = tileGrid.restoreItem(item);
			// The card comes back in a new node, and the focus its old node held fell on the body:
			// it goes to the actions button of the card, unless the user has put it elsewhere (WCAG 2.4.3).
			if (restored && heldFocus && this.focusFellNowhere())
			{
				const button = this.getDestinationPickerInitiator(item.getId());
				if (button)
				{
					BX.focus(button);
				}
			}
		}
		else if (batch.markReloaded())
		{
			this.commonGrid.reload();
		}
	};

	/**
	 * The message of the server, or null when the answer has none to show: an aborted request, an answer that is
	 * not JSON or a network error.
	 */
	FolderListClass.prototype.getTileMoveErrorReason = function(response)
	{
		const errors = BX.type.isArray(response?.errors) ? response.errors : [];
		const error = errors.find((candidate) => {
			return BX.type.isPlainObject(candidate)
				&& candidate.code !== 'NETWORK_ERROR'
				&& BX.type.isStringFilled(candidate.message)
			;
		});

		return error ? error.message : null;
	};

	FolderListClass.prototype.showTileMoveErrorNotification = function(batch)
	{
		const failures = [...batch.failures].sort((a, b) => a.index - b.index);
		const lines = [
			BX.Loc.getMessage('DISK_FOLDER_LIST_TILE_MOVE_FAILED', { '#TARGET_FOLDER#': batch.destination }),
		];
		failures.slice(0, TILE_MOVE_FAILURES_SHOWN).forEach((failure) => {
			lines.push(
				failure.reason === null
					? BX.Loc.getMessage('DISK_FOLDER_LIST_TILE_MOVE_FAILURE_UNKNOWN', { '#NAME#': failure.name })
					: BX.Loc.getMessage('DISK_FOLDER_LIST_TILE_MOVE_FAILURE', {
						'#NAME#': failure.name,
						'#REASON#': failure.reason,
					}),
			);
		});

		const rest = failures.length - TILE_MOVE_FAILURES_SHOWN;
		if (rest > 0)
		{
			lines.push(BX.Loc.getMessage('DISK_FOLDER_LIST_TILE_MOVE_FAILURES_MORE', { '#COUNT#': rest }));
		}

		BX.UI.Notification.Center.notify({
			content: BX.create('span', {
				attrs: { 'data-testid': 'disk-tile-move-error-notification' },
				children: lines.map((line) => BX.create('div', { text: line })),
			}),
			autoHideDelay: TILE_MOVE_NOTIFICATION_DELAY,
		});
	};

	FolderListClass.prototype.handleItemRemoveByTileGrid = function(item)
	{
		if (this.commonGrid.isInternalRemoval())
		{
			return;
		}

		if (!this.isTrashMode)
		{
			BX.ajax.runAction('disk.api.commonActions.markDeleted', {
				analyticsLabel: 'folder.list.dd',
				data: {
					objectId: item.getId(),
				},
			});
		}
	};

	/**
	 * Delete of ui.tilegrid takes the cards out at once and moves each object to the trashcan one by one.
	 * An own property shadows the method of the prototype for this grid only: the grid calls it on Delete
	 * before any node is removed, so the key goes the way of the group delete of the panel instead.
	 */
	FolderListClass.prototype.bindTileDeleteKey = function()
	{
		if (this.commonGrid.isGrid())
		{
			return;
		}

		const instance = this.commonGrid.instance;
		this.tileDeletePending = false;
		this.tilePageIds = this.readTilePageIds(instance);

		// The page of the address is what the last redraw drew: the portions loaded on scroll are appended.
		BX.addCustomEvent('BX.TileGrid.Grid:redraw', (grid) => {
			if (grid === instance)
			{
				this.tilePageIds = this.readTilePageIds(instance);
			}
		});

		instance.removeSelectedItems = () => this.handleTileDeleteKey(instance);
	};

	FolderListClass.prototype.readTilePageIds = function(instance)
	{
		return new Set((instance.items || []).map((item) => String(item.id)));
	};

	FolderListClass.prototype.canDeleteByGroup = function()
	{
		const groups = this.actionPanel?.groupActions?.GROUPS || [];
		const items = (groups[0] && groups[0].ITEMS) || [];

		return items.some((item) => item.VALUE === 'delete');
	};

	FolderListClass.prototype.handleTileDeleteKey = function(instance)
	{
		if (
			this.isTrashMode
			|| this.tileDeletePending
			|| !this.canDeleteByGroup()
			|| instance.getSelectedItems().length === 0
			|| !document.contains(this.commonGrid.getContainer())
			|| instance !== BX.Main.tileGridManager?.getById(this.gridId)?.instance
		)
		{
			return;
		}

		this.tileDeletePending = true;
		const snapshot = this.createTileDeleteSnapshot(instance);

		// The dialog is built in a promise of its own: a failure there has to release the key as well.
		BX.Runtime.loadExtension('ui.dialogs.messagebox').then(() => {
			return this.openConfirmDeleteGroup(snapshot);
		}).catch(() => {
			this.tileDeletePending = false;
		});
	};

	/**
	 * What the Delete key saw: Escape and a click in the dialog reset the selection of the grid before
	 * the dialog is answered.
	 *
	 * @returns {{
	 *     focused: ?Element,
	 *     selectedIds: Array<number|string>,
	 *     selectedUniqueCodes: Array<string>,
	 *     firstSelectedId: number|string,
	 *     neighbourId: ?(number|string),
	 *     pageIds: Set<string>,
	 *     confirmed: boolean,
	 *     closed: boolean,
	 * }}
	 */
	FolderListClass.prototype.createTileDeleteSnapshot = function(instance)
	{
		const items = instance.items || [];
		const selected = instance.getSelectedItems();
		const first = items.indexOf(selected[0]);
		const last = items.indexOf(selected[selected.length - 1]);
		const neighbour = items.slice(last + 1).find((item) => !item.selected)
			|| items.slice(0, Math.max(first, 0)).reverse().find((item) => !item.selected)
			|| null
		;

		const snapshot = {
			focused: document.activeElement || null,
			selectedIds: selected.map((item) => item.getId()),
			selectedUniqueCodes: selected
				.map((item) => item.uniqueCode)
				.filter((uniqueCode) => BX.type.isStringFilled(uniqueCode)),
			firstSelectedId: selected[0].getId(),
			neighbourId: neighbour ? neighbour.getId() : null,
			pageIds: new Set(this.tilePageIds),
			confirmed: false,
			closed: false,
		};
		tileDeleteSnapshots.add(snapshot);

		return snapshot;
	};

	FolderListClass.prototype.getTileFocusTarget = function(objectId)
	{
		if (objectId === null || objectId === undefined || this.commonGrid.isGrid())
		{
			return null;
		}

		const item = this.commonGrid.instance.getItem(objectId);
		const link = item?.item?.titleLink;
		if (BX.type.isElementNode(link) && document.contains(link))
		{
			return link;
		}

		const card = item?.item?.container;

		return BX.type.isElementNode(card) && document.contains(card) ? card.querySelector(FOCUSABLE_CONTROL) : null;
	};

	// The dialog is closed without a deletion: the focus goes back to where Delete was pressed.
	FolderListClass.prototype.cancelTileDelete = function(snapshot)
	{
		this.tileDeletePending = false;

		const focused = snapshot.focused;
		const restore = () => {
			const target = BX.type.isElementNode(focused) && focused !== document.body && document.contains(focused)
				? focused
				: this.getTileFocusTarget(snapshot.firstSelectedId)
			;
			if (target)
			{
				target.focus();
			}
		};

		// The focus trap of the dialog keeps the page inert until it is deactivated right after onClose.
		restore();
		queueMicrotask(restore);
	};

	FolderListClass.prototype.getTileDeletedIds = function(snapshot)
	{
		const remaining = new Set(this.commonGrid.getIds().map(String));

		return snapshot.selectedIds.filter((id) => snapshot.pageIds.has(String(id)) && !remaining.has(String(id)));
	};

	FolderListClass.prototype.finishTileDelete = function(snapshot, deletedIds)
	{
		this.tileDeletePending = false;

		const container = this.commonGrid.getContainer();
		const target = this.getTileFocusTarget(snapshot.neighbourId)
			|| (BX.type.isElementNode(container) ? container : null)
		;
		if (target)
		{
			target.focus();
		}

		if (BX.type.isArray(deletedIds) && deletedIds.length > 0)
		{
			announceSearchState(BX.Loc.getMessage('DISK_FOLDER_LIST_INF_AFTER_ACTION_DELETE'));
		}
	};

	// A request of the dialog failed: an open dialog stays for another try, a closed one gives the focus back.
	FolderListClass.prototype.failTileDelete = function(snapshot)
	{
		if (snapshot && snapshot.closed)
		{
			this.cancelTileDelete(snapshot);
		}
	};

	FolderListClass.prototype.onItemDblClick = function(item)
	{
		if (item.isFolder)
		{
			if (!item.item.titleLink.getAttribute('href'))
			{
				return;
			}

			this.onOpenFolder({
				id: item.getId(),
				name: item.name,
				uniqueCode: item.uniqueCode,
				link: item.item.titleLink.href,
				uls: item.item.titleLink.dataset.uls,
			});
		}
		else
		{
			// BX.SidePanel.Instance.open(item.link);
			BX.fireEvent(item.item.titleLink, 'click');
		}
	};

	FolderListClass.prototype.handleTitleClickOnTileItem = function(item, event)
	{
		if (item.isFolder)
		{
			this.openFolderByAnchor(item.item.titleLink, event);
		}
	};

	FolderListClass.prototype.handleClickOnBreadcrumb = function(breadcrumbLink, event)
	{
		this.openFolderByAnchor(breadcrumbLink, event);
	};

	FolderListClass.prototype.onChangeFolder = function(folder, newFolder)
	{
		if (BX.type.isFunction(this.runAfterFilterOpenFolder))
		{
			this.runAfterFilterOpenFolder();
			this.runAfterFilterOpenFolder = null;

			const folderState = history.state.folder;
			folderState.link = window.location.href;

			BX.onCustomEvent('Disk.FolderListClass:openFolderAfterFilter', [folderState]);
		}
	};

	FolderListClass.prototype.onGridUpdated = function(grid)
	{
		this.initFolderInfoButtons();
		this.readFavoritesLoadError(grid);
		this.mountFavoriteStars();

		const ownGrid = grid && BX.type.isFunction(grid.getId) && grid.getId() === this.gridId;
		if (ownGrid && this.searchRestart?.afterGridUpdate > 0)
		{
			this.searchRestart.afterGridUpdate--;
			if (this.searchRestart.afterGridUpdate === 0)
			{
				this.restartSearch(this.searchRestart);
			}
		}
	};

	// The favorites data of the page is not redrawn over ajax: a failed list of the redraw is told by its answer.
	const FAVORITES_LOAD_ERROR_HEADER = 'X-Disk-Favorites-Load-Error';

	FolderListClass.prototype.readFavoritesLoadError = function(grid)
	{
		if (!this.favorites || !grid || !BX.type.isFunction(grid.getId) || grid.getId() !== this.gridId)
		{
			return;
		}

		const xhr = BX.type.isFunction(grid.getData) ? grid.getData()?.xhr : null;
		if (!xhr || !BX.type.isFunction(xhr.getResponseHeader))
		{
			return;
		}

		this.favorites.setLoadError(xhr.getResponseHeader(FAVORITES_LOAD_ERROR_HEADER) === 'Y');
	};

	// BX.Disk.FolderListFavorites of the lists of the page by the id of their grid: the cards of the tile
	// are drawn by the tile grid, which knows nothing of the list.
	const favoritesByGridId = new Map();

	FolderListClass.prototype.initFavorites = function(favorites)
	{
		this.favorites = null;
		if (!favorites || favorites.enabled !== true || !BX.Disk.FolderListFavorites)
		{
			return;
		}

		favoritesByGridId.get(this.gridId)?.destroy();

		const container = document.querySelector(
			`[data-role="disk-favorites-state-${CSS.escape(String(this.componentId))}"]`,
		);
		this.favorites = BX.Disk.FolderListFavorites.create({
			componentId: this.componentId,
			enabled: true,
			filterActive: favorites.filterActive === true,
			loadError: favorites.loadError === true,
			showOnboarding: favorites.showOnboarding === true,
			container: container || this.commonGrid.getContainer().parentNode,
			removeRow: (objectId) => this.removeRow(objectId),
			getRowCount: () => this.commonGrid.countItems(),
			reload: () => this.commonGrid.reload(),
		});
		favoritesByGridId.set(this.gridId, this.favorites);

		this.mountFavoriteStars();
	};

	FolderListClass.prototype.mountFavoriteStars = function()
	{
		if (!this.favorites)
		{
			return;
		}

		this.favorites.mountGridStars(this.commonGrid.getContainer());
		if (this.commonGrid.isTile())
		{
			(this.commonGrid.instance.items || []).forEach((item) => FolderListClass.mountTileFavoriteStar(item));
		}
	};

	FolderListClass.mountTileFavoriteStar = function(item)
	{
		if (typeof item.isFavorite !== 'boolean' || !item.item?.container || !item.gridTile)
		{
			return;
		}

		favoritesByGridId.get(item.gridTile.getId())?.mountTileStar(
			Number(item.getId()),
			item.isFolder === true,
			item.isFavorite,
			item.item.container,
			item.title,
		);
	};

	// An inline rename of a card changes its title in place, without a redraw that would remount the star.
	FolderListClass.updateFavoriteName = function(item, name)
	{
		if (!item.gridTile)
		{
			return;
		}

		favoritesByGridId.get(item.gridTile.getId())?.updateName(Number(item.getId()), name);
	};

	FolderListClass.prototype.isFavoritesFilterApplied = function(filter)
	{
		const values = filter && BX.type.isFunction(filter.getFilterFieldsValues) ? filter.getFilterFieldsValues() : {};
		const value = values ? values.FAVORITE : null;

		return Array.isArray(value) ? value.includes('Y') : value === 'Y';
	};

	FolderListClass.prototype.getSelectedObjectIds = function()
	{
		return this.commonGrid.getSelectedIds().map(Number).filter((id) => id > 0);
	};

	FolderListClass.prototype.addSelectedToFavorites = function()
	{
		return this.favorites?.addSelected(this.getSelectedObjectIds());
	};

	FolderListClass.prototype.removeSelectedFromFavorites = function()
	{
		return this.favorites?.removeSelected(this.getSelectedObjectIds());
	};

	FolderListClass.createFolderInfoButton = function(uniqueCode, size = BX.UI.ButtonSize.EXTRA_EXTRA_SMALL)
	{
		const button = new BX.UI.Button({
			useAirDesign: true,
			style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
			size,
			icon: BX.UI.ButtonIcon.INFO,
			className: 'disk-folder-info__button js-disk-folder-info',
			props: {
				'data-testid': 'disk-folder-info-button',
				'aria-label': BX.message('DISK_FOLDER_LIST_FOLDER_INFO'),
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
			},
			dataset: { uniqueCode },
		});
		const container = button.getContainer();
		folderInfoButtons.set(container, button);

		return container;
	};

	FolderListClass.prototype.initFolderInfoButtons = function()
	{
		this.commonGrid.getContainer().querySelectorAll('.js-disk-folder-info-placeholder').forEach((anchor) => {
			anchor.replaceWith(FolderListClass.createFolderInfoButton(anchor.dataset.uniqueCode, BX.UI.ButtonSize.SMALL));
		});
	};

	FolderListClass.prototype.handleFolderInfoEvent = function(event)
	{
		const button = event.target.closest('.js-disk-folder-info');
		if (!button)
		{
			return;
		}

		if (event.type === 'keydown' && !['Enter', ' '].includes(event.key))
		{
			return;
		}

		event.stopPropagation();
		if (event.type === 'click')
		{
			event.preventDefault();
			this.showFolderInfo(button, button.dataset.uniqueCode);
		}
	};

	FolderListClass.prototype.buildFolderInfoContent = function(data)
	{
		const fields = [
			['DISK_FOLDER_LIST_FOLDER_INFO_NAME', data.name],
			['DISK_FOLDER_LIST_FOLDER_INFO_SIZE', data.directFilesSizeFormatted],
			['DISK_FOLDER_LIST_FOLDER_INFO_FILES', data.directFilesCount],
			['DISK_FOLDER_LIST_FOLDER_INFO_FOLDERS', data.directFoldersCount],
		];

		return BX.create('div', {
			props: { className: 'disk-folder-info' },
			attrs: { 'data-testid': 'disk-folder-info-content' },
			children: fields.map(([phrase, value]) => BX.create('div', {
				props: { className: 'disk-folder-info__field' },
				children: [
					BX.create('span', {
						props: { className: 'disk-folder-info__label' },
						text: `${BX.message(phrase)}: `,
					}),
					BX.create('span', {
						props: { className: 'disk-folder-info__value' },
						text: String(value),
					}),
				],
			})),
		});
	};

	FolderListClass.prototype.cancelFolderInfoRequest = function()
	{
		if (!this.folderInfoRequest)
		{
			return;
		}

		const { button, uiButton, loader } = this.folderInfoRequest;
		loader.destroy();
		uiButton.setIcon(BX.UI.ButtonIcon.INFO);
		uiButton.setProps({ disabled: null });
		BX.removeClass(button, '--loading');
		button.removeAttribute('aria-busy');
		button.setAttribute('aria-label', BX.message('DISK_FOLDER_LIST_FOLDER_INFO'));
		this.folderInfoRequest = null;
	};

	FolderListClass.prototype.showFolderInfo = function(button, uniqueCode)
	{
		if (this.folderInfoRequest?.button === button)
		{
			return;
		}

		if (button.getAttribute('aria-expanded') === 'true')
		{
			this.folderInfoPopup?.close();

			return;
		}

		this.folderInfoPopup?.destroy();
		this.cancelFolderInfoRequest();
		const uiButton = folderInfoButtons.get(button);
		const loader = new BX.Loader({
			target: button,
			size: uiButton.getSize() === BX.UI.ButtonSize.SMALL ? 20 : 14,
			strokeWidth: 4,
		});
		const request = { button, uiButton, loader };
		this.folderInfoRequest = request;
		uiButton.setIcon(null);
		uiButton.setProps({ disabled: true });
		BX.addClass(button, '--loading');
		button.setAttribute('aria-busy', 'true');
		button.setAttribute('aria-label', BX.message('DISK_FOLDER_LIST_FOLDER_INFO_LOADING'));
		loader.show();

		const showError = () => {
			if (this.folderInfoRequest === request)
			{
				this.cancelFolderInfoRequest();
				BX.UI.Notification.Center.notify({
					content: BX.message('DISK_FOLDER_LIST_FOLDER_INFO_ERROR'),
				});
			}
		};
		BX.ajax.runAction('disk.api.unifiedlinkactions.getFolderInfo', {
			data: { uniqueCode },
		}).then((response) => {
			if (this.folderInfoRequest !== request)
			{
				return;
			}
			if (!button.isConnected)
			{
				this.cancelFolderInfoRequest();

				return;
			}
			const data = response?.data;
			if (
				!data
				|| typeof data.name !== 'string'
				|| typeof data.directFilesSizeFormatted !== 'string'
				|| !Number.isInteger(data.directFilesCount)
				|| !Number.isInteger(data.directFoldersCount)
			)
			{
				showError();

				return;
			}
			this.cancelFolderInfoRequest();
			const title = button.closest('.main-grid-row, .disk-folder-list-item')
				?.querySelector('.bx-disk-folder-title, .disk-folder-list-item-title-link');
			const popup = new BX.PopupWindow(`disk-folder-info-${this.componentId}`, button, {
				content: this.buildFolderInfoContent({ ...data, name: title?.textContent ?? data.name }),
				className: 'disk-folder-info-popup',
				ariaLabel: BX.message('DISK_FOLDER_LIST_FOLDER_INFO'),
				focusTrap: { restoreFocus: button },
				autoHide: true,
				closeByEsc: true,
				closeIcon: false,
				contentNoPaddings: true,
				events: {
					onPopupClose: () => popup.destroy(),
					onPopupDestroy: () => {
						button.setAttribute('aria-expanded', 'false');
						if (button.isConnected)
						{
							button.focus({ preventScroll: true });
						}
						if (this.folderInfoPopup === popup)
						{
							this.folderInfoPopup = null;
						}
					},
				},
			});
			this.folderInfoPopup = popup;
			button.setAttribute('aria-expanded', 'true');
			popup.show();
		}).catch(showError);
	};

	FolderListClass.prototype.onGridOptionsChanged = function(grid)
	{
		const options = grid.getUserOptions().getCurrentOptions();
		this.sort.sortBy = options.last_sort_by;
		this.sort.direction = options.last_sort_order;

		this.setSortingLabel(this.sort.sortBy);
	};

	FolderListClass.prototype.onBeforeGridRequest = function(ctx, requestParams)
	{
		if (this.gridId !== requestParams.gridId || this.privateSharingDisposed)
		{
			return;
		}

		const searchWasRunning = Boolean(this.activeSearchSession);
		const awaitingRedraws = this.searchRestart?.afterGridUpdate || 0;
		const rowChange = this.searchResultsStreamingEnabled
			&& (searchWasRunning || awaitingRedraws > 0)
			&& this.isGridRowChangeRequest(requestParams.data)
		;
		const redrawsAwaited = rowChange ? awaitingRedraws : 0;
		if (requestParams.data !== this.commonGrid.privateSharingRequestData)
		{
			const searchRequest = this.activeSearchSession?.requestData === requestParams.data;
			const pending = searchRequest && (this.privateSharingPending || this.privateSharingReload);
			this.invalidatePrivateSharingRefresh(false);
			this.privateSharingPending = Boolean(pending);
			// The pending refresh lost its ids with the invalidation, so only the full cycle can cover it.
			this.privateSharingFullCycle = Boolean(pending);
			if (!searchRequest)
			{
				this.cancelSearchSession(false);
			}
		}

		// An inline edit or a row update keeps the listing: the grid redraws it with the answer and the
		// search is started again once Grid::updated tells the last redraw is done. The inline editor
		// saves once more on the blur its own redraw causes, so the redraws are counted.
		if (rowChange && !this.activeSearchSession && (searchWasRunning || redrawsAwaited > 0))
		{
			// A renamed folder moves the connected folders inside it to other addresses, and a change of a row
			// does not tell whether a folder was renamed: the list of connected folders is read again.
			this.rememberSearchRestart({ afterGridUpdate: redrawsAwaited + 1, rereadSources: true });
		}

		this.cancelFolderInfoRequest();
		this.folderInfoPopup?.destroy();

		if (!requestParams.url)
		{
			requestParams.url = this.buildGridPageUrl(requestParams.data);
		}
		else
		{
			// The grid builds the sort url from window.location, which stays at the opening folder
			// inside a slider iframe (no pushState there), so the sort is moved onto the current folder.
			const sortParams = new URL(requestParams.url, window.location.href).searchParams;
			if (sortParams.has('by') || sortParams.has('order'))
			{
				const sort = {};
				['by', 'order'].forEach((name) => {
					if (sortParams.has(name))
					{
						sort[name] = sortParams.get(name);
					}
				});
				requestParams.url = BX.util.add_url_param(this.buildGridPageUrl({ clear_nav: 'Y' }), sort);
			}
		}

		if (this.commonGrid.isTile() && requestParams.data !== this.commonGrid.privateSharingRequestData)
		{
			const page = new URL(requestParams.url, window.location.href)
				.searchParams.get(`nav-${this.gridId}`)?.match(/^page-(\d+)$/)
			;
			this.commonGrid.firstTilePage = requestParams.data.clear_nav === 'Y' ? 1 : Number(page?.[1]) || 1;
		}

		if (requestParams.data.controls)
		{
			const obj = {};
			requestParams.data.rows.forEach((e) => {
				obj[e] = { ID: e };
			});

			requestParams.data.rows = obj;
		}

		if (requestParams.data.FIELDS || requestParams.data.ID)
		{
			if (requestParams.data.FIELDS)
			{
				requestParams.data.rows = requestParams.data.FIELDS;
			}
			else if (requestParams.data.ID)
			{
				const objId = {};
				requestParams.data.ID.forEach((id) => {
					objId[id] = { ID: id };
				});

				requestParams.data.rows = objId;
			}

			requestParams.data.FIELDS = null;
			requestParams.data.ID = null;
			requestParams.data.controls = requestParams.data.controls || {};

			if (this.commonGrid.isGrid())
			{
				requestParams.data.controls = BX.mergeEx(requestParams.data.controls, BX.clone(requestParams.data));
			}
		}
	};

	/**
	 * The grid does not keep the page number in the address, so a request without an explicit url
	 * has to carry the current page on its own.
	 * @param {Object} [requestData]
	 * @returns {string}
	 */
	FolderListClass.prototype.buildGridPageUrl = function(requestData)
	{
		const navParam = `nav-${this.gridId}`;
		const currentPage = this.getCurrentGridPage();

		if (currentPage <= 1 || (requestData && requestData.clear_nav === 'Y'))
		{
			return BX.util.remove_url_param(this.baseGridPageUrl, navParam);
		}

		return BX.util.add_url_param(this.baseGridPageUrl, {
			[navParam]: `page-${currentPage}`,
		});
	};

	/**
	 * @returns {number} Zero when the view has no paged navigation.
	 */
	FolderListClass.prototype.getCurrentGridPage = function()
	{
		const instance = this.commonGrid.instance;
		if (this.commonGrid.isTile())
		{
			return instance.navigation ? instance.navigation.currentPage : 0;
		}

		if (!this.commonGrid.isGrid() || !BX.type.isFunction(instance.getCurrentPage))
		{
			return 0;
		}

		return instance.getCurrentPage();
	};

	FolderListClass.prototype.runCommandOnObjectId = function(command, objectId)
	{
		if (!command)
		{
			return;
		}

		switch (command.toLowerCase())
		{
			case '!disconnect':
			case '!detach':
				var menuItem = this.commonGrid.getActionsMenu(objectId).getMenuItem(command.toLowerCase().slice(1));
				if (!menuItem || !menuItem.onclick)
				{
					return;
				}

				eval(menuItem.onclick);
				break;
			case '!share':
				var menuItem = this.commonGrid.getActionsMenu(objectId).getMenuItem('share-section');
				if (!menuItem || !menuItem.hasSubMenu())
				{
					return;
				}
				menuItem.addSubMenu(menuItem._items);
				menuItem = menuItem.getSubMenu().getMenuItem(command.toLowerCase().slice(1));
				if (!menuItem || !menuItem.onclick)
				{
					return;
				}

				eval(menuItem.onclick);
				break;
			case '!show':
				var linkWithObject = BX(`disk_obj_${objectId}`);
				if (linkWithObject)
				{
					BX.fireEvent(linkWithObject, 'click');
				}
				break;
			default:
				break;
		}
	};

	// todo create object which will describe folder/file.
	function getObjectDataId(objectId)
	{
		const row = this.getRow(objectId);

		return {
			row: this.getRow(objectId),
			title: BX.findChild(row.node, {
				tagName: 'a',
				className: 'bx-disk-folder-title',
			}, true),
			icon: BX.findChild(row.node, (node) => {
				return BX.type.isElementNode(node) && (BX.hasClass(node, 'bx-disk-file-icon') || BX.hasClass(node, 'bx-disk-folder-icon'));
			}, true),
		};
	}

	function getIconElementByObjectId(objectId)
	{
		const row = this.getRow(objectId);

		return BX.findChild(row.node, (node) => {
			return BX.type.isElementNode(node) && (BX.hasClass(node, 'bx-disk-file-icon') || BX.hasClass(node, 'bx-disk-folder-icon'));
		}, true);
	}

	FolderListClass.prototype.scrollToObject = function(objectId)
	{
		const row = this.getRow(objectId);
		this.scrollToRow(row);
	};

	FolderListClass.prototype.scrollToRow = function(row)
	{
		const rowNode = row.node;

		(new BX.easing({
			duration: 500,
			start: { scroll: window.pageYOffset || document.documentElement.scrollTop },
			finish: { scroll: BX.pos(rowNode).top },
			transition: BX.easing.makeEaseOut(BX.easing.transitions.quart),
			step(state) {
				window.scrollTo(0, state.scroll);
			},
		})).animate();
	};

	FolderListClass.prototype.openMenuWithServices = function(targetElement) {
		const obElementViewer = new BX.CViewer({});
		BX.PopupMenu.show(
			'disk_open_menu_with_services',
			BX(targetElement),
			[
				{
					text: BX.message('DISK_FOLDER_TOOLBAR_LABEL_LOCAL_BDISK_EDIT'),
					className: 'bx-viewer-popup-item item-b24',
					href: '#',
					onclick: BX.delegate(function(e) {
						if (BX.CViewer.isEnableLocalEditInDesktop())
						{
							this.setEditService('l');
							BX.adjust(BX('bx-disk-default-service-label'), { text: BX.message('DISK_FOLDER_TOOLBAR_LABEL_LOCAL_BDISK_EDIT') });
							BX.PopupMenu.destroy('disk_open_menu_with_services');
						}
						else
						{
							this.helpDiskDialog();
						}

						return BX.PreventDefault(e);
					}, obElementViewer),
				},
				{
					text: obElementViewer.getNameEditService('google'),
					className: 'bx-viewer-popup-item item-gdocs',
					href: '#',
					onclick: BX.delegate(function(e) {
						this.setEditService('google');
						BX.adjust(BX('bx-disk-default-service-label'), { text: this.getNameEditService('google') });
						BX.PopupMenu.destroy('disk_open_menu_with_services');

						return BX.PreventDefault(e);
					}, obElementViewer),
				},
				{
					text: obElementViewer.getNameEditService('office365'),
					className: 'bx-viewer-popup-item item-office365',
					href: '#',
					onclick: BX.delegate(function(e) {
						this.setEditService('office365');
						BX.adjust(BX('bx-disk-default-service-label'), { text: this.getNameEditService('office365') });
						BX.PopupMenu.destroy('disk_open_menu_with_services');

						return BX.PreventDefault(e);
					}, obElementViewer),
				},
				{
					text: obElementViewer.getNameEditService('skydrive'),
					className: 'bx-viewer-popup-item item-office',
					href: '#',
					onclick: BX.delegate(function(e) {
						this.setEditService('skydrive');
						BX.adjust(BX('bx-disk-default-service-label'), { text: this.getNameEditService('skydrive') });
						BX.PopupMenu.destroy('disk_open_menu_with_services');

						return BX.PreventDefault(e);
					}, obElementViewer),
				},
			],
			{
				angle: {
					position: 'top',
					offset: 45,
				},
				autoHide: true,
				overlay: {
					opacity: 0.01,
				},
			},
		);
	};

	FolderListClass.prototype.blockFeatures = function() {
		BX.PopupWindowManager.create('bx-disk-business-tools-info', null, {
			content: BX('bx-bitrix24-business-tools-info'),
			closeIcon: true,
			onPopupClose()
			{
				this.destroy();
			},
			autoHide: true,
			zIndex: 11000,
		}).show();
	};

	FolderListClass.prototype.runCreatingFile = function(
		documentType,
		service,
		popupItem,
		onSuccess = null,
		byUnifiedLink = false,
		onFailure = null
	) {
		if (BX.message('disk_restriction'))
		{
			this.blockFeatures();

			return;
		}

		if (service === 'l' && BX.Disk.Document.Local.Instance.isEnabled())
		{
			BX.Disk.Document.Local.Instance.createFile({
				type: documentType,
				targetFolderId: BX.Disk.Page.getFolder().id,
				uls: this.currentFolder.uls,
			}).then((response) => {
				const reloadUrlParams = {};
				const uls = response.uls || response.object?.uls;

				if (BX.type.isStringFilled(uls))
				{
					reloadUrlParams._uls = uls;
				}

				this.commonGrid.reload(BX.Disk.getUrlToShowObjectInGrid(response.object.id, reloadUrlParams));
				if (onSuccess)
				{
					onSuccess(response);
				}
			}, () => {
				onFailure?.();
			});

			return;
		}

		const analytics = {
			...this.analytics,
			c_sub_section: 'new_element',
		};

		const createProcess = new BX.Disk.Document.CreateProcess({
			typeFile: documentType,
			targetFolderId: BX.Disk.Page.getFolder().id,
			serviceCode: service,
			byUnifiedLink,
			triggerNode: popupItem?.layout?.item,
			onAfterSave: function(response) {
				if (response.status === 'success')
				{
					const reloadUrlParams = {};
					const uls = response.uls || response.object?.uls;

					if (BX.type.isStringFilled(uls))
					{
						reloadUrlParams._uls = uls;
					}

					this.commonGrid.reload(BX.Disk.getUrlToShowObjectInGrid(response.object.id, reloadUrlParams));
					if (onSuccess)
					{
						onSuccess(response);
					}
				}
			}.bind(this),
			onAfterCreateFile: (response) => {
				popupItem?.getMenuWindow()?.getParentMenuWindow()?.close();
				if (response.status === 'success')
				{
					this.commonGrid.reload();
				}
			},
			analytics,
			uls: this.currentFolder.uls,
		});

		createProcess.start();
	};

	FolderListClass.prototype.changeView = function(event)
	{
		const button = event.currentTarget;
		if (button.getAttribute('aria-pressed') === 'true')
		{
			return;
		}

		const tileSize = button.dataset.viewTileSize;
		if (this.commonGrid.isTile() && tileSize)
		{
			this.commonGrid.instance.changeTileSize(tileSize);
			this.setPressedViewButton(button);

			if (this.shouldUseHistory())
			{
				window.history.replaceState(null, null, BX.util.remove_url_param(document.location.toString(), 'viewSize'));
			}

			BX.ajax.runComponentAction('bitrix:disk.folder.list', 'saveViewOptions', {
				analyticsLabel: `tile.${tileSize}`,
				mode: 'class',
				data: {
					storageId: BX.Disk.Page.getStorage().id,
					viewMode: 'tile',
					viewSize: tileSize,
				},
			});

			return;
		}

		window.location.assign(new URL(button.dataset.viewUrl, document.location.href));
	};

	FolderListClass.prototype.setPressedViewButton = function(pressedButton)
	{
		for (const button of this.layout.changeViewButtons)
		{
			const isPressed = button === pressedButton;
			button.setAttribute('aria-pressed', isPressed ? 'true' : 'false');
			button.classList.toggle('disk-folder-list-view-item-active', isPressed);
		}
	};

	FolderListClass.prototype.createFolder = function() {
		const self = this;
		const idSuffix = BX.util.getRandomString(6);
		const inputId = `disk-new-create-filename-${idSuffix}`;
		const errorId = `disk-new-create-folder-error-${idSuffix}`;

		const errorNode = BX.create('div', {
			props: {
				id: errorId,
				className: 'bx-disk-popup-error',
			},
			attrs: {
				role: 'alert',
				'data-testid': 'disk-folder-create-error',
			},
			style: {
				marginTop: '8px',
				color: 'var(--ui-color-accent-main-alert, #f76d63)',
				fontSize: '13px',
			},
		});

		const input = BX.create('input', {
			props: {
				id: inputId,
				className: 'bx-disk-popup-input',
				type: 'text',
				value: '',
			},
			attrs: {
				required: 'required',
				'aria-required': 'true',
				'aria-invalid': 'false',
				'aria-describedby': errorId,
				'data-testid': 'disk-folder-create-name-input',
			},
			style: {
				fontSize: '16px',
				marginTop: '10px',
			},
		});

		const clearError = () => {
			if (errorNode.textContent === '')
			{
				return;
			}
			errorNode.textContent = '';
			input.setAttribute('aria-invalid', 'false');
		};

		const showError = () => {
			BX.addClass(input, 'disk-animated disk-animate-shake');
			input.addEventListener('animationend', () => {
				BX.removeClass(input, 'disk-animated disk-animate-shake');
			}, { once: true });

			errorNode.textContent = BX.message('DISK_FOLDER_ERROR_EMPTY_NAME_CREATE_FOLDER');
			input.setAttribute('aria-invalid', 'true');
			BX.focus(input);
		};

		BX.bind(input, 'input', clearError);

		const content = BX.create('div', {
			children: [
				BX.create('label', {
					props: {
						className: 'bx-disk-popup-label',
					},
					attrs: {
						for: inputId,
					},
					children: [
						BX.create('span', {
							props: {
								className: 'req',
							},
							attrs: {
								'aria-hidden': 'true',
							},
							text: '*',
						}),
						BX.create('span', {
							text: BX.message('DISK_FOLDER_LABEL_NAME_CREATE_FOLDER'),
						}),
					],
				}),
				input,
				errorNode,
			],
		});

		this.showAirMessageBox({
			title: BX.message('DISK_FOLDER_TITLE_CREATE_FOLDER'),
			message: content,
			popupOptions: {
				closeByEsc: true,
				focusTrap: true,
				events: {
					onAfterPopupShow() {
						BX.focus(input);
					},
				},
			},
			buttonsFactory(messageBox) {
				let submitting = false;

				const submit = (button) => {
					if (submitting)
					{
						return;
					}

					const newName = input.value;
					if (!newName || !newName.replaceAll(/\s+/g, ''))
					{
						showError();

						return;
					}

					self.getAddMenu()?.close();

					submitting = true;
					button.setWaiting(true);

					BX.Disk.ajax({
						method: 'POST',
						dataType: 'json',
						url: BX.Disk.addToLinkParam(self.ajaxUrl, 'action', 'addFolder'),
						data: {
							targetFolderId: BX.Disk.Page.getFolder().id,
							name: newName,
							uls: self.currentFolder.uls ?? '',
						},
						onsuccess(data) {
							if (!data)
							{
								submitting = false;
								button.setWaiting(false);

								return;
							}

							if (data.status && data.status === 'success')
							{
								messageBox.close();

								const reloadUrlParams = {
									resetFilter: 1,
								};

								if (BX.type.isStringFilled(data.folder.uls))
								{
									reloadUrlParams._uls = data.folder.uls;
								}

								self.commonGrid.reload(
									BX.Disk.getUrlToShowObjectInGrid(data.folder.id, reloadUrlParams),
									{},
								).then(() => {
									self.resetFilter();
									self.commonGrid.selectItemById(data.folder.id);

									if (self.commonGrid.isGrid())
									{
										const row = self.getRow(data.folder.id);
										self.scrollToRow(row);
									}
								});
							}
							else
							{
								submitting = false;
								button.setWaiting(false);
								BX.Disk.showModalWithStatusAction(data);
							}
						},
					});
				};

				const createButton = new BX.UI.Button({
					text: BX.message('DISK_FOLDER_BTN_CREATE_FOLDER'),
					useAirDesign: true,
					style: BX.UI.AirButtonStyle.FILLED,
					wide: true,
					onclick(button) {
						submit(button);
					},
				});
				createButton.getContainer().setAttribute('data-testid', 'disk-folder-create-submit-btn');

				BX.bind(input, 'keydown', (event) => {
					if (event.key === 'Enter')
					{
						event.preventDefault();
						submit(createButton);
					}
				});

				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_JS_BTN_CLOSE'));
				cancelButton.setWide(true);
				cancelButton.getContainer().setAttribute('data-testid', 'disk-folder-create-cancel-btn');

				return [createButton, cancelButton];
			},
		});
	};

	/**
	 *
	 * @param {BX.UI.Button} button
	 * @param e
	 */
	FolderListClass.prototype.onClickManageConnectButton = function(button, e)
	{
		if (button.getIcon() === BX.UI.Button.Icon.DISK)
		{
			BX.Disk.ajax({
				method: 'POST',
				dataType: 'json',
				url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'connectToUserStorage'),
				data: {
					objectId: this.storage.rootObject.id,
				},
				onsuccess: BX.delegate(function(response)
				{
					BX.Disk.showModalWithStatusAction(response);
					if (response.status != 'success')
					{
						return;
					}
					button.setIcon(BX.UI.Button.Icon.DONE);
					button.setText(BX.message('DISK_FOLDER_LIST_LABEL_ALREADY_CONNECT_DISK'));

					if (response.manage.link)
					{
						this.storage.manage.link = BX.clone(response.manage.link, true);
					}
				}, this),
			});
		}
		else if (button.getIcon() === BX.UI.Button.Icon.DONE)
		{
			this.openConfirmDetach({
				object: {
					id: this.storage.manage.link.object.id,
					name: this.storage.name,
					isFolder: true,
				},
				onSuccess(response) {
					if (response && response.status == 'success')
					{
						response.message = BX.message('DISK_FOLDER_LIST_LABEL_DISCONNECTED_DISK');
					}
					BX.Disk.showModalWithStatusAction(response);

					button.setIcon(BX.UI.Button.Icon.DISK);
					button.setText(BX.message('DISK_FOLDER_LIST_LABEL_CONNECT_DISK'));
				},
			});
		}
	};

	FolderListClass.prototype.showTree = function(params)
	{
		const bindElement = params.bindElement || null;
		const textElement = params.textElement || null;
		const valueElement = params.valueElement || null;
		const onSelect = params.onSelect || null;

		let targetObjectId = null;
		let targetObjectNode = null;

		const modalTree = new BX.Disk.Tree.Modal(params.rootObject || this.destinationRootObject, {
			enableKeyboardNavigation: false,
			events: {
				onSelectFolder(node, objectId) {
					if (!node.getAttribute('data-can-add'))
					{
						BX.removeClass(node, 'selected');

						return;
					}

					targetObjectId = objectId;
					if (targetObjectNode)
					{
						BX.removeClass(targetObjectNode, 'selected');
					}
					targetObjectNode = node;
					if (targetObjectId && valueElement)
					{
						valueElement.value = targetObjectId;
					}

					if (targetObjectId && BX.type.isFunction(onSelect))
					{
						onSelect(targetObjectId);
					}
				},
				onUnSelectFolder(node) {
					targetObjectId = null;
					targetObjectNode = null;
					const pos = BX('grid_group_action_target_object');
					pos && BX.remove(pos);
				},
			},
			modalParameters: {
				bindElement,
				title: params.title,
				buttons: params.buttons,
			},
		});
		modalTree.show();
	};

	FolderListClass.prototype.onClickGetFilesCountAndSizeButtonButton = function(e)
	{
		BX.Disk.ajax({
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'calculateFileSizeAndCount'),
			method: 'POST',
			dataType: 'json',
			data: {
				folderId: this.currentFolder.id,
			},
			onsuccess: BX.delegate(function(response) {
				if (!response || response.status != 'success')
				{
					BX.Disk.showModalWithStatusAction(response);

					return;
				}

				BX.adjust(this.getFilesCountAndSize.sizeContainer, { text: response.size });
				BX.adjust(this.getFilesCountAndSize.countContainer, { text: response.count });
			}, this),
		});
	};

	FolderListClass.prototype.handleDocumentSaved = function(object, documentSession)
	{
		const item = this.commonGrid.getItemById(object.id);
		if (!item || this.commonGrid.isTile())
		{
			return;
		}

		this.commonGrid.instance.updateRow(object.id, null, null, () => {
			const rowNode = this.commonGrid.instance.getRows().getById(object.id).getNode();
			if (!rowNode)
			{
				return;
			}

			BX.addClass(rowNode, 'main-grid-row-checked');
			setInterval(() => {
				BX.removeClass(rowNode, 'main-grid-row-checked');
			}, 8000);
		});
	};

	FolderListClass.prototype.onSliderMessage = function(event) {
		const eventData = event.getData();
		if (event.getEventId() === 'Disk.File:onMarkDeleted' && eventData.objectId)
		{
			setTimeout(() => {
				this.removeRow(eventData.objectId);
			}, 500);
		}

		if (event.getEventId() === 'Disk.File:onDelete' && eventData.objectId)
		{
			setTimeout(() => {
				this.removeRow(eventData.objectId);
			}, 500);
		}

		if (event.getEventId() === 'Disk.File:onRestore' && eventData.objectId)
		{
			setTimeout(() => {
				this.removeRow(eventData.objectId);
			}, 500);
		}

		if (event.getEventId() === 'Disk.File:onNewVersionUploaded')
		{
			const reloadUrlParams = {};

			if (BX.type.isStringFilled(eventData.object.uls))
			{
				reloadUrlParams._uls = eventData.object.uls;
			}

			this.commonGrid.reload(BX.Disk.getUrlToShowObjectInGrid(eventData.object.id, reloadUrlParams));
		}

		if (event.getEventId() === 'Disk.OnlyOffice:onSaved')
		{
			if (eventData.object)
			{
				this.commonGrid.reload(BX.Disk.getUrlToShowObjectInGrid(eventData.object.id));
			}
			else
			{
				this.commonGrid.reload();
			}
		}

		if (event.getEventId() === 'Disk.OnlyOffice:onClosed' && eventData.object && eventData.process === 'create')
		{
			this.commonGrid.reload(BX.Disk.getUrlToShowObjectInGrid(eventData.object.id));
		}

		if (event.getEventId() === 'Disk.File:onAddSharing')
		{
			this.onPrivateSharingChanged(eventData);
		}
	};

	FolderListClass.prototype.bindPrivateSharingRefresh = function()
	{
		if (this.unsubscribePrivateSharing)
		{
			return;
		}

		this.privateSharingDisposed = false;
		this.privateSharingEventIds = new Set();
		this.privateSharingObjectIds = new Set();
		this.privateSharingFullCycle = false;
		this.privateSharingHandler = this.onPrivateSharingChanged.bind(this);
		this.unsubscribePrivateSharing = BX.Disk.SharingEvents.subscribePrivateSharingChanged(this.privateSharingHandler);
		this.privateSharingPageHideHandler = (event) => {
			if (event.persisted)
			{
				this.privateSharingSuspended = true;
				this.invalidatePrivateSharingRefresh();
			}
			else
			{
				this.unbindPrivateSharingRefresh();
			}
		};

		this.privateSharingPageShowHandler = (event) => {
			if (event.persisted && this.privateSharingSuspended && !this.privateSharingDisposed)
			{
				this.privateSharingSuspended = false;
				this.privateSharingPending = true;
				this.privateSharingFullCycle = true;
				this.schedulePrivateSharingRefresh();
			}
		};
		BX.Event.bind(window, 'pagehide', this.privateSharingPageHideHandler);
		BX.Event.bind(window, 'pageshow', this.privateSharingPageShowHandler);
		this.privateSharingContainer = this.commonGrid.getContainer();
		this.privateSharingObserver = new MutationObserver(() => {
			if (!document.contains(this.privateSharingContainer))
			{
				this.unbindPrivateSharingRefresh();
			}
		});
		this.privateSharingObserver.observe(document.body, { childList: true, subtree: true });
	};

	FolderListClass.prototype.cancelPrivateSharingRefresh = function()
	{
		clearTimeout(this.privateSharingTimer);
		this.privateSharingTimer = null;
		this.privateSharingPending = false;
	};

	FolderListClass.prototype.invalidatePrivateSharingRefresh = function(clearLoading = true)
	{
		this.cancelPrivateSharingRefresh();
		this.privateSharingObjectIds = new Set();
		this.privateSharingFullCycle = false;
		if (this.commonGrid.cancelPrivateSharingReload)
		{
			this.commonGrid.cancelPrivateSharingReload(clearLoading);
		}
	};

	FolderListClass.prototype.unbindPrivateSharingRefresh = function()
	{
		this.privateSharingDisposed = true;
		this.invalidatePrivateSharingRefresh();

		if (this.unsubscribePrivateSharing)
		{
			this.unsubscribePrivateSharing();
			this.unsubscribePrivateSharing = null;
			BX.Event.unbind(window, 'pagehide', this.privateSharingPageHideHandler);
			BX.Event.unbind(window, 'pageshow', this.privateSharingPageShowHandler);
			this.privateSharingObserver.disconnect();
		}
	};

	FolderListClass.prototype.onPrivateSharingChanged = function(change)
	{
		if (this.privateSharingDisposed || !document.contains(this.privateSharingContainer))
		{
			this.unbindPrivateSharingRefresh();

			return;
		}

		const objectId = Number(change && change.objectId);
		if (!Number.isSafeInteger(objectId) || objectId <= 0 || !this.isPrivateSharingObjectVisible(objectId))
		{
			return;
		}

		if (change.eventId)
		{
			if (this.privateSharingEventIds.has(change.eventId))
			{
				return;
			}
			this.privateSharingEventIds.add(change.eventId);
			if (this.privateSharingEventIds.size > 256)
			{
				this.privateSharingEventIds.delete(this.privateSharingEventIds.values().next().value);
			}
		}

		this.privateSharingObjectIds.add(objectId);
		this.privateSharingPending = true;
		this.schedulePrivateSharingRefresh();
	};

	FolderListClass.prototype.isPrivateSharingObjectVisible = function(objectId)
	{
		return this.commonGrid.getIds().some((id) => {
			if (Number(id) === objectId)
			{
				return true;
			}
			const item = this.commonGrid.getItemById(id);
			const realObjectId = item.realObjectId || (item.node && item.node.dataset.realObjectId);
			if (realObjectId)
			{
				return Number(realObjectId) === objectId;
			}

			// Table rows do not expose the link target; isSymlink also includes ordinary sharing.
			return this.commonGrid.isGrid() || item.isSymlink;
		});
	};

	FolderListClass.prototype.schedulePrivateSharingRefresh = function()
	{
		if (this.privateSharingSuspended || this.privateSharingReload || this.activeSearchSession
			|| (this.privateSharingTimer !== null && this.privateSharingTimer !== undefined))
		{
			return;
		}
		this.privateSharingTimer = setTimeout(() => {
			this.privateSharingTimer = null;
			if (!this.privateSharingPending || this.privateSharingDisposed || this.activeSearchSession)
			{
				return;
			}
			this.privateSharingPending = false;
			const objectIds = [...this.privateSharingObjectIds];
			const fullCycle = this.privateSharingFullCycle;
			this.privateSharingObjectIds = new Set();
			this.privateSharingFullCycle = false;
			this.privateSharingReload = Promise.resolve().then(() => this.commonGrid.reload(null, null, {
				sharingRefresh: true,
				searchSources: this.privateSharingSearchSources || [],
				objectIds,
				fullCycle,
				onRangeChanged: () => {
					this.privateSharingPending = true;
					this.privateSharingFullCycle = true;
				},
			}));
			const settled = () => {
				this.privateSharingReload = null;
				if (this.privateSharingPending && !this.privateSharingDisposed)
				{
					this.schedulePrivateSharingRefresh();
				}
			};
			this.privateSharingReload.then(settled).catch(settled);
		}, 0);
	};

	FolderListClass.prototype.onPopState = function(e)
	{
		const state = e.state;
		if (!state || !state.disk || !state.folder)
		{
			window.location.reload();

			return;
		}

		if (!state.folder.link)
		{
			state.folder.link = window.location.href;
		}

		BX.onCustomEvent('Disk.FolderListClass:onPopState', [state.folder]);

		this.openFolder(state.folder.id, state.folder);
	};

	FolderListClass.prototype.openGridFolder = function(event)
	{
		if (event.shiftKey || event.ctrlKey)
		{
			return;
		}

		const element = event.target || event.srcElement;
		if (!element.dataset.objectId)
		{
			return;
		}

		const row = this.getRow(element.dataset.objectId);
		const a = BX.findChildByClassName(row.node, 'js-disk-grid-folder');
		BX.fireEvent(a, 'click');
	};

	FolderListClass.prototype.openFolderByAnchor = function(anchor, event)
	{
		if (event.which !== 1 || event.ctrlKey || event.metaKey)
		{
			return;
		}

		if (this.onOpenFolderByAnchor(anchor))
		{
			event.preventDefault();
		}
	};

	FolderListClass.prototype.onOpenFolderByAnchor = function(anchor)
	{
		if (!anchor.getAttribute('href'))
		{
			return false;
		}

		const canAdd = anchor.dataset.canAdd;
		const folder = {
			id: anchor.dataset.objectId,
			canAdd: canAdd === undefined ? undefined : (canAdd === 'true' || canAdd === '1'),
			link: anchor.href,
			name: anchor.textContent.trim(),
			node: anchor,
			uniqueCode: anchor.dataset.uniqueCode,
			uls: anchor.dataset.uls,
		};

		return this.onOpenFolder(folder);
	};

	/**
	 * @param {Object} folder
	 * @param {number} [folder.id]
	 * @param {string} [folder.link]
	 * @param {string} [folder.name]
	 * @param {Node} [folder.node]
	 * @returns {boolean}
	 */
	FolderListClass.prototype.onOpenFolder = function(folder)
	{
		// The root crumb of the trash has no folder id and is rendered as "0": the browser opens it by href
		// so that the page leaves the trash mode.
		if (!folder.id || String(folder.id) === '0')
		{
			return false;
		}

		BX.onCustomEvent('Disk.FolderListClass:onFolderBeforeOpen', [folder]);

		const state = {
			disk: true,
			folder: {
				id: folder.id,
				name: folder.name,
				uniqueCode: folder.uniqueCode,
				uls: folder.uls,
			},
		};

		if (this.shouldUseHistory())
		{
			window.history.pushState(
				state,
				null,
				folder.link,
			);
		}
		BX.onCustomEvent('Window:onPushState', [state, null, folder.link]);
		this.baseGridPageUrl = folder.link;

		this.openFolder(folder.id, folder);

		return true;
	};

	FolderListClass.prototype.openFolderByContextMenu = function(anchor, event, folderId, folder)
	{
		event.preventDefault();

		folder.link = anchor.href;
		folder.id = folderId;

		this.onOpenFolder(folder);
	};

	/**
	 * @param {number} folderId
	 * @param {Object} folder
	 * @param {number} [folder.id]
	 * @param {string} [folder.link]
	 * @param {string} [folder.name]
	 * @param {Node} [folder.node]
	 * @returns {boolean}
	 */
	FolderListClass.prototype.openFolder = function(folderId, folder)
	{
		this.cancelPrivateSharingRefresh();
		if (this.privateSharingReload)
		{
			const alreadyQueued = Boolean(this.privateSharingNavigation);
			this.privateSharingNavigation = { folderId, folder };
			if (alreadyQueued)
			{
				return this.privateSharingReload;
			}

			// TileGrid redraws before settling; finish it before requesting another folder.
			const navigate = () => {
				const navigation = this.privateSharingNavigation;
				this.privateSharingNavigation = null;
				if (!this.privateSharingDisposed)
				{
					this.openFolder(navigation.folderId, navigation.folder);
				}
			};

			return this.privateSharingReload.then(navigate, navigate);
		}
		this.cancelSearchSession();
		this.baseGridPageUrl = folder.link;

		return this.commonGrid.reload(folder.link, {
			resetFilter: 1,
		}).then(() => {
			if (!BX.type.isFunction(this.runAfterFilterOpenFolder))
			{
				this.resetFilter();
			}

			BX.onCustomEvent('Disk.FolderListClass:onFolderOpen', [folder, this.isFiltetedFolderList]);

			BX.Disk.Page.changeFolder({
				id: folder.id,
				name: folder.name,
				uniqueCode: folder.uniqueCode,
				uls: folder.uls,
			});

			this.currentFolder.id = folder.id;
			this.currentFolder.name = folder.name;
			this.currentFolder.uniqueCode = folder.uniqueCode;
			this.currentFolder.uls = folder.uls;
			this.changeDockedUploaderFolder(folder.id);
			this.restartThumbnailReadyListener(folder.id);

			if (folder.canAdd === undefined)
			{
				BX.ajax.runAction('disk.api.folder.getAllowedOperationsRights', {
					analyticsLabel: 'folder.list',
					getParameters: {
						_uls: folder.uls ?? '',
					},
					data: {
						folderId: folder.id,
					},
				}).then((response) => {
					const operations = response.data.operations;
					operations.disk_add ? this.setActiveStateToCreateItemsButton() : this.setInactiveStateToCreateItemsButton();

					folder.canAdd = Boolean(operations.disk_add);
				});
			}
			else
			{
				folder.canAdd ? this.setActiveStateToCreateItemsButton() : this.setInactiveStateToCreateItemsButton();
			}

			window.scroll(0, 0);
		});
	};

	FolderListClass.prototype.onClickDeleteGroup = function(e)
	{
		if (!this.commonGrid.instance.IsActionEnabled())

		{ return false;
		}
		const allRows = document.getElementById(`actallrows_${this.commonGrid.instance.table_id}`);

		this.openConfirmDeleteGroup({
			attemptDeleteAll: allRows && allRows.checked,
		});
		BX.PreventDefault(e);

		return false;
	};

	FolderListClass.prototype.removeRow = function(objectId, onRemoved)
	{
		// before SearchResultsStreaming a removal leaves a running search to the request of the grid, if any
		const searchWasRunning = this.searchResultsStreamingEnabled && Boolean(this.activeSearchSession);
		if (searchWasRunning)
		{
			// A late answer must not bring the object back; it may also be a connected folder, so the
			// next pass lists the connected folders of this folder afresh.
			delete _getSymlinksUnderObjectId[BX.Disk.Page.getFolder()?.id];
			this.cancelSearchSession();
		}
		// A row removed while the grid still redraws for an earlier change: the request of the grid for this
		// row cancels the search waiting for those redraws, so it is to wait for this one as well.
		const awaitedRestart = this.searchResultsStreamingEnabled && !searchWasRunning && this.commonGrid.isGrid()
			&& this.searchRestart?.afterGridUpdate > 0
			? this.searchRestart
			: null
		;

		this.commonGrid.removeItemById(objectId, onRemoved);
		const restartCancelled = awaitedRestart !== null && this.searchRestart === null;

		BX.onCustomEvent('onRemoveRowFromDiskList', [objectId]);

		if (searchWasRunning)
		{
			if (this.commonGrid.isGrid())
			{
				// The grid drops the row by a request of its own that redraws the table.
				this.rememberSearchRestart({ afterGridUpdate: 1 });
			}
			else
			{
				this.commonGrid.reload(null, null, { searchRestart: this.rememberSearchRestart() });
			}
		}
		else if (restartCancelled)
		{
			this.rememberSearchRestart({ ...awaitedRestart, afterGridUpdate: awaitedRestart.afterGridUpdate + 1 });
		}
	};

	FolderListClass.prototype.getRow = function(objectId)
	{
		return this.commonGrid.instance.getRows().getById(objectId);
	};

	FolderListClass.prototype.setInactiveStateToCreateItemsButton = function()
	{
		this.blockCreateItemsButton();

		if (this.isUserCollaber)
		{
			this.addHintToCreateItemButtons();
		}
	};

	FolderListClass.prototype.setActiveStateToCreateItemsButton = function()
	{
		this.unblockCreateItemsButton();

		if (this.isUserCollaber)
		{
			this.removeHintFromCreateItemButtons();
			this.showCollaberTourOnCreateItemsButton();
		}
	};

	FolderListClass.prototype.showCollaberTourOnCreateItemsButton = function()
	{
		if (!this.isCollaberTourOnAddButtonViewed)
		{
			const guide = new BX.UI.Tour.Guide({
				id: this.collaberTourOnAddButtonId,
				simpleMode: true,
				overlay: false,
				onEvents: true,
				autoSave: true,
				steps: [
					{
						target: this.layout.createItemsButton,
						title: BX.message('DISK_FOLDER_LIST_COLLABER_TOUR_ON_ADD_BUTTON_TITLE'),
						text: BX.message('DISK_FOLDER_LIST_COLLABER_TOUR_ON_ADD_BUTTON_TEXT'),
						position: 'left',
						condition: {
							color: 'white',
							bottom: false,
							top: false,
						},
					},
				],
			});
			guide.getPopup().setWidth(420);

			guide.start();

			this.isCollaberTourOnAddButtonViewed = true;
		}
	};

	FolderListClass.prototype.blockCreateItemsButton = function()
	{
		if (this.layout.createItemsButton)
		{
			this.layout.createItemsButton.classList.add('ui-btn-disabled');
		}

		this.isCreateItemsBlocked = true;
		this.setEmptyBlockDisabled(true);
	};

	FolderListClass.prototype.unblockCreateItemsButton = function()
	{
		if (this.layout.createItemsButton)
		{
			this.layout.createItemsButton.classList.remove('ui-btn-disabled');
		}

		this.isCreateItemsBlocked = false;
		this.setEmptyBlockDisabled(false);
	};

	FolderListClass.prototype.setEmptyBlockDisabled = function(disabled)
	{
		const nodeIds = [this.layout.emptyBlockUploadFileButtonId, this.layout.emptyBlockCreateFolderButtonId];
		nodeIds.forEach((nodeId) => {
			const node = nodeId ? document.getElementById(nodeId) : null;
			if (!node)
			{
				return;
			}

			node.classList.toggle('disk-folder-list-no-data-disabled', disabled);

			// the upload one is the box around its button, the folder one is the button itself
			const button = node.matches('button') ? node : node.querySelector('button');
			if (button)
			{
				button.disabled = disabled;
			}
		});
	};

	FolderListClass.buildEmptyBlock = function(componentId)
	{
		const isDisabled = (node) => node.classList.contains('disk-folder-list-no-data-disabled');
		// the grid rebuilds the block on its own (sorting, cancelled search), so the ban is taken over here
		const isAddBlocked = BX.Disk[`FolderListClass_${componentId}`]?.isCreateItemsBlocked === true;
		const disabledClass = isAddBlocked ? ' disk-folder-list-no-data-disabled' : '';

		// the upload overlay of disk.file.upload lands in the box, next to the button, never inside it
		const uploadBox = BX.create('div', {
			attrs: {
				'data-testid': 'disk-folder-list-empty-upload-box',
			},
			props: {
				id: 'disk-folder-list-no-data-upload-file',
				className: `disk-folder-list-no-data-inner-upload${disabledClass}`,
			},
			events: {
				mouseenter: () => {
					if (!isDisabled(uploadBox))
					{
						FolderListClass.openEmptyBlockUpload(uploadBox, componentId, false);
					}
				},
				mouseleave: () => {
					BX.onCustomEvent(window, 'onDiskUploadPopupClose', [uploadBox, componentId]);
				},
			},
			children: [
				BX.create('button', {
					attrs: {
						type: 'button',
						'data-testid': 'disk-folder-list-empty-upload',
					},
					props: {
						className: 'disk-folder-list-no-data-inner-create-file',
						disabled: isAddBlocked,
					},
					text: BX.message('DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FILE'),
					events: {
						click: () => {
							if (!isDisabled(uploadBox))
							{
								FolderListClass.openEmptyBlockUpload(uploadBox, componentId, true);
							}
						},
					},
				}),
			],
		});

		const folderButton = BX.create('button', {
			attrs: {
				type: 'button',
				'data-testid': 'disk-folder-list-empty-create-folder',
			},
			props: {
				id: 'disk-folder-list-no-data-create-folder',
				className: `disk-folder-list-no-data-inner-create-folder${disabledClass}`,
				disabled: isAddBlocked,
			},
			text: BX.message('DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FOLDER'),
			events: {
				click: () => {
					if (!isDisabled(folderButton))
					{
						BX.Disk[`FolderListClass_${componentId}`].createFolder();
					}
				},
			},
		});

		return BX.create('div', {
			attrs: {
				'data-testid': 'disk-folder-list-empty',
			},
			props: {
				className: 'disk-folder-list-no-data-inner',
			},
			children: [
				BX.create('div', {
					props: {
						className: 'disk-folder-list-no-data-inner-message',
					},
					text: BX.message('DISK_FOLDER_LIST_EMPTY_BLOCK_MESSAGE'),
				}),
				BX.create('div', {
					props: {
						className: 'disk-folder-list-no-data-inner-variable',
					},
					children: [uploadBox, folderButton],
				}),
			],
		});
	};

	// componentId routes the trigger to its own docked uploader instance (page or slider)
	FolderListClass.openEmptyBlockUpload = function(box, componentId, byActivation)
	{
		BX.onCustomEvent(window, 'onDiskUploadPopupShow', [box, componentId]);

		// the overlay carries a title of its own and would be read out as a second button
		box.querySelector('label')?.setAttribute('aria-hidden', 'true');

		if (byActivation)
		{
			// synchronous: the browser opens the file dialog only in answer to an action of the user.
			// The docked uploader has no such input: its trigger on the box takes the bubbling click.
			document.getElementById('inputContainerFolderList')?.click();
		}
	};

	FolderListClass.prototype.addHintToCreateItemButtons = function()
	{
		if (this.layout.createItemsButton)
		{
			this.layout.createItemsButton.dataset.hint = this.getCollaberHintForCreateItemButtons();
			delete this.layout.createItemsButton.dataset.hintInit;
			BX.UI.Hint.initNode(this.layout.createItemsButton);
		}
	};

	FolderListClass.prototype.getCollaberHintForCreateItemButtons = function()
	{
		const isReadonlyCollabFolder = BX.Http.Cookie.get(this.readonlyCollabFolderStateCookieName) === '1';
		if (isReadonlyCollabFolder)
		{
			return BX.message('DISK_FOLDER_LIST_COLLABER_HINT_FOR_READONLY_FOLDER_IN_COLLAB');
		}

		return BX.message('DISK_FOLDER_LIST_COLLABER_HINT');
	};

	FolderListClass.prototype.removeHintFromCreateItemButtons = function()
	{
		if (this.layout.createItemsButton)
		{
			delete this.layout.createItemsButton.dataset.hint;
		}
	};

	FolderListClass.prototype.renameInline = function(objectId)
	{
		if (this.commonGrid.isTile())
		{
			const item = this.commonGrid.instance.getItem(objectId);
			if (item)
			{
				this.keepFocusThroughMenuClose(() => item.onRename());
			}

			return;
		}

		this.commonGrid.instance.getRows().unselectAll();
		const row = this.commonGrid.instance.getRows().getById(objectId);
		row.select();
		this.commonGrid.instance.editSelected();

		const editorContainer = BX.Grid.Utils.getByClass(row.getNode(), 'main-grid-editor-container', true);
		const input = BX.findChild(editorContainer, {
			tag: 'input',
		}, true);

		if (input)
		{
			// The field is left once: the save of Enter reloads the table and the cancel of Escape
			// may blur the input (e.g. in Chrome), and that blur would save again. So the first of
			// Enter, Escape and blur decides, the rest are ignored. A name left as it was is not
			// sent: saving it would only rename the object to itself and reload the table.
			const initialValue = input.value;
			let left = false;
			const leave = (save) => {
				if (left)
				{
					return;
				}

				left = true;
				if (save && input.value !== initialValue)
				{
					this.commonGrid.instance.editSelectedSave();
				}
				else
				{
					// The selection was swapped above for the edited row silently, and no reload comes
					// to set the counter and the panel right, so the list is left unselected as a
					// reload of a save would leave it.
					const grid = this.commonGrid.instance;
					grid.editSelectedCancel();
					row.unselect();
					grid.adjustCheckAllCheckboxes();
					grid.updateCounterSelected();
					BX.onCustomEvent(window, 'Grid::allRowsUnselected', [grid]);
				}
			};

			BX.bind(input, 'keydown', (event) => {
				if (event.key === 'Enter')
				{
					event.stopPropagation();
					event.preventDefault();

					leave(true);
				}

				if (event.key === 'Escape')
				{
					event.stopPropagation();
					event.preventDefault();

					leave(false);
				}
			});
			BX.bind(input, 'blur', (event) => {
				event.stopPropagation();
				event.preventDefault();

				leave(true);
			});

			this.keepFocusThroughMenuClose(() => {
				BX.focus(input);

				let selectionEnd = input.value.length;
				if (row.getNode().dataset.isFile === 'true')
				{
					const extensionPosition = input.value.lastIndexOf('.');
					selectionEnd = extensionPosition > 0 ? extensionPosition : input.value.length;
				}

				input.setSelectionRange(0, selectionEnd);
			});
		}
	};

	// Activates the inline-rename field and keeps its focus when the actions menu closes.
	//
	// The row/tile actions menu is a popup that may own an a11y focus-trap (ui.a11y). On
	// close the trap restores focus to the element that was focused before the menu opened
	// by dispatching a cancelable 'a11y:restore-focus' event (FocusNavigator.restoreFocus).
	// That blurs the rename field → editSelectedSave/runRename → the rename collapses.
	//
	// Two independent problems, two parts of the fix:
	//   1) The restore may run synchronously, via requestAnimationFrame, or on the close
	//      animation, so a timer can't reliably win the race. We cancel the restore instead:
	//      intercept the first 'a11y:restore-focus' and preventDefault it.
	//   2) The activation itself must run after the menu's click/close cycle — in tile mode
	//      running it synchronously inside the menu-item click is undone by the close. So we
	//      defer focusFn to the next tick.
	// Together: the activation runs once the menu is gone and the restore can't steal focus,
	// regardless of its timing. If a11y/focus-trap is off, no event fires and focus just stays.
	FolderListClass.prototype.keepFocusThroughMenuClose = function(focusFn)
	{
		const onRestore = (event) => {
			event.preventDefault();
			document.removeEventListener('a11y:restore-focus', onRestore, true);
		};

		document.addEventListener('a11y:restore-focus', onRestore, true);

		// Safety: drop the listener if no restore happens (a11y/focus-trap is off).
		setTimeout(() => {
			document.removeEventListener('a11y:restore-focus', onRestore, true);
		}, 2000);

		setTimeout(focusFn, 0);
	};

	FolderListClass.prototype.processGridGroupActionRestore = function()
	{
		const selectedRows = this.commonGrid.getSelectedIds();
		if (selectedRows.length === 0)
		{
			return;
		}

		const messageDescription = BX.message('DISK_TRASHCAN_TRASH_RESTORE_DESCR_MULTIPLE');
		this.showAirMessageBox({
			title: BX.message('DISK_TRASHCAN_TRASH_RESTORE_TITLE'),
			message: messageDescription,
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_JS_BTN_CANCEL'));
				cancelButton.setWide(true);

				return [
					new BX.UI.Button({
						text: BX.message('DISK_TRASHCAN_ACT_RESTORE'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.FILLED,
						wide: true,
						onclick: (button) => {
							button.setWaiting(true);

							if (this.isViewByUnifiedLink)
							{
								this.restoreGroupByUnifiedLink(button, messageBox, selectedRows);

								return;
							}

							BX.ajax.runAction('disk.api.commonActions.restoreCollection', {
								analyticsLabel: 'folder.list',
								data: {
									objectCollection: selectedRows,
								},
							}).then((response) => {
								if (response.status === 'success')
								{
									if (response.data.restoredObjectIds.length > 1)
									{
										BX.Disk.showModalWithStatusAction({
											status: 'success',
											message: BX.message('DISK_TRASHCAN_TRASH_RESTORE_SUCCESS'),
										});
										this.commonGrid.reload();
									}
									else
									{
										const firstObjectId = response.data.restoredObjectIds.pop();
										window.document.location = BX.Disk.getUrlToShowObjectInGrid(firstObjectId);
									}
								}

								messageBox.close();
							}, (response) => {
								messageBox.close();
								this.showRestoreFailure(response);
							});
						},
					}),
					cancelButton,
				];
			},
		});
	};

	FolderListClass.prototype.restoreGroupByUnifiedLink = function(button, messageBox, selectedRows)
	{
		const selectedUniqueCodes = this.commonGrid.getSelectedUniqueCodes();

		if (
			selectedRows.length === 0
			|| selectedUniqueCodes.length !== selectedRows.length
			|| !this.storage.id
			|| !BX.type.isStringFilled(this.currentFolder.uls)
		)
		{
			button.setWaiting(false);
			BX.Disk.showModalWithStatusAction({ status: 'error' });

			return;
		}

		BX.ajax.runAction('disk.api.unifiedlinkactions.restoreCollection', {
			analyticsLabel: 'folder.list',
			data: {
				storageId: this.storage.id,
				trashUls: this.currentFolder.uls,
				uniqueCodes: selectedUniqueCodes,
			},
		}).then((response) => {
			if (response.status === 'success')
			{
				if (response.data.restoredObjectIds.length > 1)
				{
					BX.Disk.showModalWithStatusAction({
						status: 'success',
						message: BX.message('DISK_TRASHCAN_TRASH_RESTORE_SUCCESS'),
					});
					this.commonGrid.reload();
				}
				else
				{
					const firstObjectId = response.data.restoredObjectIds.pop();
					window.document.location = BX.Disk.getUrlToShowObjectInGrid(firstObjectId);
				}
			}

			messageBox.close();
		}).catch((response) => {
			messageBox.close();
			this.showRestoreFailure(response);
		});
	};

	/**
	 * A folder may come back only in part: the files the format policy refuses stay in the trash,
	 * and the answer is an error. So every refusal is shown and the grid is read anew.
	 */
	FolderListClass.prototype.showRestoreFailure = function(response)
	{
		const messages = [...new Set(
			(response?.errors ?? [])
				.map((error) => error?.message)
				.filter((message) => BX.type.isStringFilled(message)),
		)];

		if (messages.length === 0)
		{
			messages.push(BX.message('DISK_JS_STATUS_ACTION_ERROR'));
		}

		BX.UI.Notification.Center.notify({
			content: BX.create('div', {
				children: messages.map((message) => BX.create('div', { text: message })),
			}),
		});

		this.commonGrid.reload();
	};

	FolderListClass.prototype.openConfirmRestore = function(parameters)
	{
		const name = parameters.object.name;
		const objectId = parameters.object.id;
		const isFolder = parameters.object.isFolder;
		const uniqueCode = parameters.object.uniqueCode;
		let messageDescription = '';
		if (isFolder)
		{
			messageDescription = BX.message('DISK_TRASHCAN_TRASH_RESTORE_FOLDER_CONFIRM');
		}
		else
		{
			messageDescription = BX.message('DISK_TRASHCAN_TRASH_RESTORE_FILE_CONFIRM');
		}

		this.showAirMessageBox({
			title: BX.message('DISK_TRASHCAN_TRASH_RESTORE_TITLE'),
			message: this.formatAirMessageBoxFileName(messageDescription, name),
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_JS_BTN_CANCEL'));
				cancelButton.setWide(true);

				return [
					new BX.UI.Button({
						text: BX.message('DISK_TRASHCAN_ACT_RESTORE'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.FILLED,
						wide: true,
						onclick: (button) => {
							button.setWaiting(true);

							let action = 'disk.api.commonActions.restore';

							let data = {
								objectId,
							};

							if (BX.type.isStringFilled(uniqueCode))
							{
								action = 'disk.api.unifiedlinkactions.restore';

								data = {
									uniqueCode,
								};
							}

							BX.ajax.runAction(action, {
								analyticsLabel: 'folder.list',
								data,
							}).then((response) => {
								messageBox.close();
								this.commonGrid.selectItemById(objectId);

								const reloadUrlParams = {};

								if (BX.type.isStringFilled(response.data.object?.uls))
								{
									reloadUrlParams._uls = response.data.object.uls;
								}

								window.document.location = BX.Disk.getUrlToShowObjectInGrid(
									response.data.object.id,
									reloadUrlParams,
								);
							}, (response) => {
								messageBox.close();
								this.showRestoreFailure(response);
							});
						},
					}),
					cancelButton,
				];
			},
		});
	};

	FolderListClass.prototype.formatAirMessageBoxFileName = function(message, name)
	{
		const safeName = BX.util.htmlspecialchars(name);
		const chars = Array.from(name);
		const dotIndex = chars.lastIndexOf('.');
		const extLength = dotIndex > 0 ? chars.length - dotIndex : 0;
		const tailLength = Math.min(chars.length, Math.max(12, Math.min(extLength + 2, 20)));
		const head = BX.util.htmlspecialchars(chars.slice(0, chars.length - tailLength).join(''));
		const tail = BX.util.htmlspecialchars(chars.slice(chars.length - tailLength).join(''));
		const fileName = '<span class="disk-air-message-box-file-name-sr-only">' + safeName + '</span>'
			+ '<span class="disk-air-message-box-file-name" aria-hidden="true">' + head + '</span>'
			+ '<span class="disk-air-message-box-file-name-tail" aria-hidden="true">' + tail + '</span>';
		const wrapFileName = (leftPart, rightPart) => {
			return '<span'
				+ ' class="disk-air-message-box-file-name-wrapper"'
				+ ' data-testid="disk-air-message-box-file-name"'
				+ ' title="' + safeName + '">'
				+ leftPart
				+ fileName
				+ rightPart
				+ '</span>'
			;
		};

		return message
			.replace(/(["'])#NAME#\1(\?)/g, (match, quote, questionMark) => {
				return wrapFileName(quote, quote + '&nbsp;' + questionMark);
			})
			.replace(/(["'])#NAME#\1/g, (match, quote) => {
				return wrapFileName(quote, quote);
			})
			.replace(/#NAME#(\?)/g, (match, questionMark) => {
				return wrapFileName('', questionMark);
			})
			.replace(/#NAME#/g, () => {
				return wrapFileName('', '');
			})
		;
	};

	FolderListClass.prototype.showAirMessageBox = function(options)
	{
		return BX.Runtime.loadExtension('ui.dialogs.messagebox').then(() => {
			const maxWidth = options.maxWidth || 650;
			const messageBox = BX.UI.Dialogs.MessageBox.create({
				title: options.title,
				message: options.message,
				modal: true,
				useAirDesign: true,
				maxWidth,
				popupOptions: options.popupOptions || {},
			});

			if (BX.type.isFunction(options.buttonsFactory))
			{
				const buttons = options.buttonsFactory(messageBox);
				if (buttons === null)
				{
					return;
				}

				messageBox.setButtons(buttons);
			}

			const popupContainer = messageBox.getPopupWindow().getPopupContainer();
			popupContainer.classList.add('disk-air-message-box-fit-content', '--content-text');
			if (options.className)
			{
				popupContainer.classList.add(options.className);
			}

			messageBox.show();
		});
	};

	FolderListClass.prototype.copyLinkInternalLink = function(link, target)
	{
		target.classList.add('menu-popup-item-accept', 'disk-folder-list-context-menu-item-accept-animate');
		target.style.minWidth = `${target.offsetWidth}px`;
		const textNode = target.querySelector('.menu-popup-item-text');
		if (textNode)
		{
			textNode.textContent = BX.message('DISK_FOLDER_LIST_ACT_COPIED_INTERNAL_LINK');
		}

		BX.clipboard.copy(link);
	};

	FolderListClass.prototype.openConfirmDelete = function(parameters)
	{
		let name = parameters.object.name;
		const objectId = parameters.object.id;
		if (this.commonGrid.isTile())
		{
			// The menu item carries the name from the page load, while an inline rename
			// in the tile mode updates only the card without reloading it.
			const item = this.commonGrid.instance.getItem(objectId);
			if (item && item.pendingRename)
			{
				// The card title is optimistic until the server answers, so the popup waits for the saved name.
				item.pendingRename.then(() => this.openConfirmDelete(parameters));

				return;
			}

			if (item && BX.type.isStringFilled(item.title))
			{
				name = item.title;
			}
		}

		const isFolder = parameters.object.isFolder;
		const isDeleted = parameters.object.isDeleted;
		const uniqueCode = parameters.object.uniqueCode;

		const canMarkDeleted = parameters.canMarkDeleted === true;
		const canDelete = parameters.canDelete === true;
		const canMarkDeletedObject = !isDeleted && canMarkDeleted;
		if (!canMarkDeletedObject && !canDelete)
		{
			return;
		}

		let messageCode = '';

		if (isDeleted)
		{
			messageCode = isFolder
				? 'DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FOLDER_CONFIRM'
				: 'DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FILE_CONFIRM';
		}
		else if (canMarkDeletedObject && canDelete)
		{
			messageCode = isFolder
				? 'DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_FOLDER_CONFIRM'
				: 'DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_FILE_CONFIRM';
		}
		else if (canMarkDeletedObject)
		{
			messageCode = isFolder
				? 'DISK_FOLDER_LIST_TRASH_DELETE_FOLDER_CONFIRM'
				: 'DISK_FOLDER_LIST_TRASH_DELETE_FILE_CONFIRM';
		}
		else
		{
			messageCode = isFolder
				? 'DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FOLDER_CONFIRM'
				: 'DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FILE_CONFIRM';
		}

		this.showAirMessageBox({
			title: BX.message('DISK_FOLDER_LIST_TRASH_DELETE_TITLE'),
			message: this.formatAirMessageBoxFileName(BX.message(messageCode), name),
			className: 'disk-air-message-box-equal-buttons',
			buttonsFactory: (messageBox) => {
				const buttons = [];
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_FOLDER_LIST_TRASH_CANCEL_DELETE_BUTTON'));

				if (canMarkDeletedObject)
				{
					buttons.push(new BX.UI.Button({
						text: BX.message('DISK_FOLDER_LIST_TRASH_DELETE_BUTTON'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.FILLED,
						onclick: (button) => {
							button.setWaiting(true);

							let promise;

							if (BX.type.isStringFilled(uniqueCode))
							{
								promise = BX.ajax.runAction('disk.api.unifiedlinkactions.markDeleted', {
									data: {
										uniqueCode,
									},
								});
							}
							else
							{
								promise = BX.ajax.runAction('disk.api.commonActions.markDeleted', {
									analyticsLabel: 'folder.list',
									data: {
										objectId,
									},
								});
							}

							promise.then(() => {
								messageBox.close();
								this.removeRow(objectId);
							}, () => {
								button.setWaiting(false);
							});
						},
					}));
				}

				if (canDelete)
				{
					buttons.push(new BX.UI.Button({
						text: BX.message('DISK_FOLDER_LIST_TRASH_DESTROY_BUTTON'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.OUTLINE,
						onclick: (button) => {
							button.setWaiting(true);

							BX.ajax.runAction('disk.api.commonActions.delete', {
								analyticsLabel: 'folder.list',
								data: {
									objectId,
								},
							}).then(() => {
								messageBox.close();
								this.removeRow(objectId);
							}, () => {
								button.setWaiting(false);
							});
						},
					}));
				}

				buttons.push(cancelButton);

				return buttons;
			},
		});
	};

	FolderListClass.prototype.onPopupFileUploadClose = function(diskUpload, fileId, uploadedFile)
	{
		const reloadUrlParams = {
			resetFilter: 1,
		};

		if (BX.type.isPlainObject(uploadedFile) && BX.type.isStringFilled(uploadedFile.uls))
		{
			reloadUrlParams._uls = uploadedFile.uls;
		}

		this.commonGrid.reload(BX.Disk.getUrlToShowObjectInGrid(fileId, reloadUrlParams)).then(() => {
			this.resetFilter();
			this.commonGrid.selectItemById(fileId);

			if (this.commonGrid.isGrid())
			{
				const row = this.getRow(fileId);
				this.scrollToRow(row);
			}
		});
	};

	FolderListClass.prototype.onStepperHasBeenFinished = function(stepper)
	{
		const cleaner = this.trashCanCleaner;
		if (cleaner)
		{
			if (!this.isTrashCanCleanerConnected() || cleaner.terminalReload)
			{
				return;
			}

			const reload = Promise.resolve(this.commonGrid.reload());
			cleaner.indexReloads.add(reload);
			reload.then(() => {
				cleaner.indexReloads.delete(reload);
			}, (response) => {
				cleaner.indexReloads.delete(reload);
				if (this.isTrashCanCleanerConnected())
				{
					BX.Disk.showModalWithStatusAction(response);
				}
			});

			return;
		}

		// we don't want to analyze: is it our stepper or not. Because there is strange and not useful structure.
		this.commonGrid.reload();
	};

	FolderListClass.prototype.initTrashCanCleaner = function(bootstrap)
	{
		if (!this.isTrashMode || bootstrap?.enabled !== true)
		{
			return;
		}

		const container = this.commonGrid.getContainer();
		if (!container)
		{
			return;
		}

		let scope = container;
		let block = null;
		while (scope && !block)
		{
			block = scope.querySelector(`[data-disk-trash-cleaner][data-storage-id="${this.storage.id}"]`);
			scope = scope.parentElement;
		}

		const snapshot = bootstrap.cleaner;
		const cleaner = this.trashCanCleaner = {
			container,
			block,
			active: snapshot?.storageId === this.storage.id && snapshot.active === true,
			launching: false,
			pending: false,
			readRequested: false,
			timer: null,
			generation: 0,
			suspended: false,
			disposed: false,
			indexReloads: new Set(),
			terminalReload: null,
		};

		cleaner.visibilityHandler = () => {
			if (document.hidden)
			{
				this.invalidateTrashCanCleaner();
			}
			else if (cleaner.active)
			{
				this.requestTrashCanCleaner();
			}
		};
		cleaner.pageHideHandler = (event) => {
			if (event.persisted)
			{
				cleaner.suspended = true;
				this.invalidateTrashCanCleaner();
			}
			else
			{
				this.disposeTrashCanCleaner();
			}
		};
		cleaner.pageShowHandler = (event) => {
			if (event.persisted && !cleaner.disposed)
			{
				cleaner.suspended = false;
				if (cleaner.active)
				{
					this.requestTrashCanCleaner();
				}
			}
		};
		document.addEventListener('visibilitychange', cleaner.visibilityHandler);
		window.addEventListener('pagehide', cleaner.pageHideHandler);
		window.addEventListener('pageshow', cleaner.pageShowHandler);
		cleaner.observer = new MutationObserver(() => {
			if (!this.isTrashCanCleanerConnected())
			{
				this.disposeTrashCanCleaner();
			}
		});
		cleaner.observer.observe(document.body, { childList: true, subtree: true });

		this.renderTrashCanCleaner(cleaner.active ? snapshot.progress : null);
		if (cleaner.active)
		{
			this.requestTrashCanCleaner();
		}
	};

	FolderListClass.prototype.isTrashCanCleanerConnected = function()
	{
		return this.trashCanCleaner
			&& !this.trashCanCleaner.disposed
			&& document.contains(this.trashCanCleaner.container)
		;
	};

	FolderListClass.prototype.invalidateTrashCanCleaner = function()
	{
		const cleaner = this.trashCanCleaner;
		clearTimeout(cleaner.timer);
		cleaner.timer = null;
		cleaner.generation++;
		cleaner.readRequested = false;
	};

	FolderListClass.prototype.disposeTrashCanCleaner = function()
	{
		const cleaner = this.trashCanCleaner;
		if (!cleaner || cleaner.disposed)
		{
			return;
		}

		this.invalidateTrashCanCleaner();
		cleaner.disposed = true;
		document.removeEventListener('visibilitychange', cleaner.visibilityHandler);
		window.removeEventListener('pagehide', cleaner.pageHideHandler);
		window.removeEventListener('pageshow', cleaner.pageShowHandler);
		cleaner.observer.disconnect();
	};

	FolderListClass.prototype.renderTrashCanCleaner = function(progress)
	{
		const cleaner = this.trashCanCleaner;
		if (!this.isTrashCanCleanerConnected() || !cleaner.block)
		{
			return;
		}

		const hasProgress = cleaner.active && progress && progress.count > 0;
		cleaner.block.hidden = !cleaner.active;
		cleaner.block.querySelector('[data-disk-trash-cleaner-counter]').hidden = !hasProgress;
		for (const [selector, value] of [
			['[data-disk-trash-cleaner-steps]', hasProgress ? String(progress.steps) : ''],
			['[data-disk-trash-cleaner-count]', hasProgress ? String(progress.count) : ''],
		])
		{
			const node = cleaner.block.querySelector(selector);
			if (node.textContent !== value)
			{
				node.textContent = value;
			}
		}

		const progressbar = cleaner.block.querySelector('.main-stepper-bar');
		for (const [attribute, value] of [
			['aria-valuemin', '0'],
			['aria-valuemax', hasProgress ? String(progress.count) : ''],
			['aria-valuenow', hasProgress ? String(progress.steps) : ''],
		])
		{
			if (!hasProgress)
			{
				progressbar.removeAttribute(attribute);
			}
			else if (progressbar.getAttribute(attribute) !== value)
			{
				progressbar.setAttribute(attribute, value);
			}
		}
		const percent = hasProgress
			? Math.floor(Math.max(0, Math.min(progress.steps, progress.count)) * 100 / progress.count)
			: 0
		;
		const line = cleaner.block.querySelector('[data-disk-trash-cleaner-bar]');
		if (line.style.width !== `${percent}%`)
		{
			line.style.width = `${percent}%`;
		}
	};

	FolderListClass.prototype.requestTrashCanCleaner = function()
	{
		this.trashCanCleaner.readRequested = true;
		this.readTrashCanCleaner();
	};

	FolderListClass.prototype.readTrashCanCleaner = function()
	{
		const cleaner = this.trashCanCleaner;
		if (!this.isTrashCanCleanerConnected())
		{
			this.disposeTrashCanCleaner();

			return;
		}
		if (!cleaner.active || !cleaner.readRequested || cleaner.pending || cleaner.suspended || document.hidden)
		{
			return;
		}

		clearTimeout(cleaner.timer);
		cleaner.timer = null;
		cleaner.readRequested = false;
		cleaner.pending = true;
		const generation = cleaner.generation;
		BX.ajax.runComponentAction('bitrix:disk.folder.list', 'getSteppers', {
			mode: 'class',
			data: { trashMode: true, storageId: this.storage.id },
		}).then((response) => {
			this.onTrashCanCleanerResponse(generation, response, false);
		}, (response) => {
			this.onTrashCanCleanerResponse(generation, response, true);
		});
	};

	FolderListClass.prototype.onTrashCanCleanerResponse = function(generation, response, failed)
	{
		const cleaner = this.trashCanCleaner;
		cleaner.pending = false;
		if (!this.isTrashCanCleanerConnected())
		{
			this.disposeTrashCanCleaner();

			return;
		}
		if (generation !== cleaner.generation || cleaner.suspended || document.hidden)
		{
			if (cleaner.readRequested)
			{
				this.readTrashCanCleaner();
			}

			return;
		}
		if (failed)
		{
			this.finishTrashCanCleaner(response);

			return;
		}

		const snapshot = response.data?.cleaner;
		if (snapshot?.storageId === this.storage.id && BX.Type.isBoolean(snapshot.active))
		{
			cleaner.active = snapshot.active;
			if (!cleaner.active)
			{
				this.finishTrashCanCleaner();

				return;
			}

			this.renderTrashCanCleaner(snapshot.progress);
		}
		cleaner.timer = setTimeout(() => this.requestTrashCanCleaner(), 2000);
	};

	FolderListClass.prototype.finishTrashCanCleaner = function(response)
	{
		const cleaner = this.trashCanCleaner;
		this.invalidateTrashCanCleaner();
		cleaner.active = false;
		cleaner.launching = false;
		this.renderTrashCanCleaner(null);
		if (response)
		{
			BX.Disk.showModalWithStatusAction(response);
		}

		// Earlier index reads can contain pre-terminal rows; the terminal readback must follow them.
		const earlierReloads = [...cleaner.indexReloads, cleaner.terminalReload].filter(Boolean);
		const reload = Promise.all(earlierReloads.map((pending) => pending.then(() => {}, () => {}))).then(() => {
			if (this.isTrashCanCleanerConnected())
			{
				return this.commonGrid.reload();
			}
		});
		cleaner.terminalReload = reload;
		const release = () => {
			if (cleaner.terminalReload === reload)
			{
				cleaner.terminalReload = null;
			}
		};
		reload.then(release, (error) => {
			release();
			if (this.isTrashCanCleanerConnected())
			{
				BX.Disk.showModalWithStatusAction(error);
			}
		});
	};

	FolderListClass.prototype.openConfirmEmptyTrash = function()
	{
		const storageId = this.storage.id;
		this.showAirMessageBox({
			title: BX.message('DISK_FOLDER_LIST_TITLE_EMPTY_TRASH_TITLE'),
			message: BX.message('DISK_FOLDER_LIST_TRASH_EMPTY_TRASH_DESCRIPTION'),
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_JS_BTN_CANCEL'));
				cancelButton.setWide(true);

				return [
					new BX.UI.Button({
						text: BX.message('DISK_FOLDER_LIST_TITLE_EMPTY_TRASH'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.FILLED,
						wide: true,
						onclick: (button) => {
							const cleaner = this.trashCanCleaner;
							if (!this.isTrashCanCleanerConnected() || cleaner.launching || cleaner.active)
							{
								messageBox.close();

								return;
							}

							button.setWaiting(true);
							this.invalidateTrashCanCleaner();
							cleaner.launching = true;
							BX.ajax.runAction('disk.api.trashcan.empty', {
								analyticsLabel: 'folder.list',
								data: {
									storageId,
								},
							}).then(() => {
								cleaner.launching = false;
								if (this.isTrashCanCleanerConnected())
								{
									cleaner.active = true;
									this.requestTrashCanCleaner();
									messageBox.close();
								}
							}, (response) => {
								cleaner.launching = false;
								if (this.isTrashCanCleanerConnected())
								{
									BX.Disk.showModalWithStatusAction(response);
									messageBox.close();
								}
							});
						},
					}),
					cancelButton,
				];
			},
		});
	};

	FolderListClass.prototype.openConfirmDetach = function(parameters)
	{
		const name = parameters.object.name;
		const objectId = parameters.object.id;
		const isFolder = parameters.object.isFolder;
		const onSuccess = parameters.onSuccess;
		let messageDescription = '';
		if (isFolder)
		{
			messageDescription = BX.message('DISK_FOLDER_LIST_DETACH_FOLDER_CONFIRM');
		}
		else
		{
			messageDescription = BX.message('DISK_FOLDER_LIST_DETACH_FILE_CONFIRM');
		}
		this.showAirMessageBox({
			title: isFolder ? BX.message('DISK_FOLDER_LIST_DETACH_FOLDER_TITLE') : BX.message('DISK_FOLDER_LIST_DETACH_FILE_TITLE'),
			message: messageDescription.replace('#NAME#', BX.util.htmlspecialchars(name)),
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_FOLDER_LIST_TRASH_CANCEL_DELETE_BUTTON'));
				cancelButton.setWide(true);

				return [
					new BX.UI.Button({
						text: BX.message('DISK_FOLDER_LIST_DETACH_BUTTON'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.FILLED,
						wide: true,
						onclick: (button) => {
							button.setWaiting(true);

							BX.Disk.ajax({
								method: 'POST',
								dataType: 'json',
								url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'detach'),
								data: {
									objectId,
								},
								onsuccess: BX.delegate(function(data) {
									if (!data)
									{
										button.setWaiting(false);
										return;
									}

									if (data.status == 'success')
									{
										messageBox.close();

										if (BX.type.isFunction(onSuccess))
										{
											BX.delegate(onSuccess, this)(data);
										}
										else
										{
											this.removeRow(objectId);
										}

										return;
									}

									button.setWaiting(false);
									BX.Disk.showModalWithStatusAction(data);
								}, this),
							});
						},
					}),
					cancelButton,
				];
			},
		});
	};

	FolderListClass.prototype.openConfirmDeleteGroup = function(tileContext = null)
	{
		// The panel passes its own item node here, the Delete key of the tile its snapshot.
		const snapshot = tileDeleteSnapshots.has(tileContext) ? tileContext : null;
		const messageDescription = BX.message('DISK_FOLDER_LIST_TRASH_DELETE_GROUP_CONFIRM');
		let deleteButton = null;

		return this.showAirMessageBox({
			title: BX.message('DISK_FOLDER_LIST_TRASH_DELETE_TITLE'),
			message: `<span data-role="disk-delete-group-question">${messageDescription}</span>`,
			popupOptions: {
				closeByEsc: true,
				events: {
					onShow: (event) => {
						this.describeDeleteGroupDialog(event.getTarget());
						deleteButton?.getContainer()?.focus();
					},
					onClose: () => {
						if (!snapshot || snapshot.confirmed)
						{
							return;
						}

						snapshot.closed = true;
						// A request in flight decides the outcome itself.
						if (!deleteButton?.isWaiting())
						{
							this.cancelTileDelete(snapshot);
						}
					},
				},
			},
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_FOLDER_LIST_TRASH_CANCEL_DELETE_BUTTON'));
				cancelButton.setWide(true);
				deleteButton = new BX.UI.Button({
					text: BX.message('DISK_FOLDER_LIST_TRASH_DELETE_BUTTON'),
					useAirDesign: true,
					style: BX.UI.AirButtonStyle.FILLED,
					wide: true,
					onclick: (button) => {
						button.setWaiting(true);

						if (this.isViewByUnifiedLink)
						{
							this.markDeletedGroupByUnifiedLink(button, messageBox, snapshot);

							return;
						}

						const values = {};
						values[this.commonGrid.getActionKey()] = 'delete';

						const data = {
							// A click in the dialog resets the selection of the tile grid.
							rows: snapshot ? [...snapshot.selectedIds] : this.commonGrid.getSelectedIds(),
							controls: values,
						};

						this.commonGrid.reload(null, data).then(() => {
							if (!snapshot)
							{
								messageBox.close();

								return;
							}

							snapshot.confirmed = true;
							messageBox.close();
							this.finishTileDelete(snapshot, this.getTileDeletedIds(snapshot));
						}, () => {
							button.setWaiting(false);
							this.failTileDelete(snapshot);
						});
					},
				});
				const buttons = [deleteButton];

				const canWeDestroyAll = false;
				// this.commonGrid.instance.getRows().getSelected().forEach(function(row) {
				// 	if (!row.node.dataset.canDestroy)
				// 	{
				// 		canWeDestroyAll = false;
				// 	}
				// });

				if (canWeDestroyAll)
				{
					buttons.push(
						new BX.UI.Button({
							text: BX.message('DISK_FOLDER_LIST_TRASH_DESTROY_BUTTON'),
							useAirDesign: true,
							style: BX.UI.AirButtonStyle.OUTLINE,
							wide: true,
							onclick: (button) => {
								button.setWaiting(true);

								const values = {};
								values[this.commonGrid.getActionKey()] = 'destroy';

								const data = {
									rows: this.commonGrid.getSelectedIds(),
									controls: values,
								};

								this.commonGrid.reload(null, data).then(() => {
									messageBox.close();
								}, () => {
									button.setWaiting(false);
								});
							},
						}),
					);
				}

				buttons.push(cancelButton);

				return buttons;
			},
		});
	};

	FolderListClass.prototype.markDeletedGroupByUnifiedLink = function(button, messageBox, tileContext = null)
	{
		const selectedRows = tileContext ? tileContext.selectedIds : this.commonGrid.getSelectedIds();
		const selectedUniqueCodes = tileContext
			? tileContext.selectedUniqueCodes
			: this.commonGrid.getSelectedUniqueCodes()
		;

		if (
			selectedRows.length === 0
			|| selectedUniqueCodes.length !== selectedRows.length
			|| !BX.type.isStringFilled(this.currentFolder.uniqueCode)
		)
		{
			button.setWaiting(false);
			BX.Disk.showModalWithStatusAction({ status: 'error' });

			return;
		}

		BX.ajax.runAction('disk.api.unifiedlinkactions.markDeletedCollection', {
			analyticsLabel: 'folder.list',
			data: {
				uniqueCode: this.currentFolder.uniqueCode,
				uniqueCodes: selectedUniqueCodes,
			},
		}).then((response) => {
			if (!tileContext)
			{
				messageBox.close();
				this.commonGrid.reload();

				return;
			}

			const snapshot = tileContext;
			snapshot.confirmed = true;
			messageBox.close();
			// The focus goes to a card of the redrawn grid, so it waits for the reload.
			const finish = () => {
				this.finishTileDelete(snapshot, response?.data?.markedDeletedObjectIds || []);
			};
			this.commonGrid.reload().then(finish).catch(finish);
		}).catch(response => {
			button.setWaiting(false);
			BX.Disk.showModalWithStatusAction(response);
			this.failTileDelete(tileContext);
		});
	};

	/**
	 * The popup names the dialog by its title on its own; the question becomes its description.
	 *
	 * @param {BX.Main.Popup} popup
	 */
	FolderListClass.prototype.describeDeleteGroupDialog = function(popup)
	{
		const container = popup.getPopupContainer();
		const question = popup.getContentContainer().querySelector('[data-role="disk-delete-group-question"]');
		if (question)
		{
			question.id = `disk-folder-list-delete-group-question-${popup.getId()}`;
			container.setAttribute('aria-describedby', question.id);
		}

		if (!container.hasAttribute('aria-label') && !container.hasAttribute('aria-labelledby'))
		{
			const title = document.getElementById(`popup-window-titlebar-text-${popup.getId()}`);
			if (title)
			{
				container.setAttribute('aria-labelledby', title.id);
			}
		}
	};

	FolderListClass.prototype.canDestroySelected = function()
	{
		const ids = this.commonGrid.getSelectedIds();
		if (ids.length === 0)
		{
			return false;
		}

		if (this.commonGrid.isGrid())
		{
			const selectedRows = this.commonGrid.instance.getRows().getSelected();

			return selectedRows.length === ids.length && selectedRows.every((row) => {
				return row.getNode().dataset.canDestroy === '1';
			});
		}

		const items = this.commonGrid.instance.getSelectedItems();

		return items.length === ids.length && items.every((item) => {
			return item.canDelete === true;
		});
	};

	FolderListClass.prototype.refreshDestroyGroupAction = function()
	{
		const panel = this.getCurrentActionPanel();
		if (!panel)
		{
			return;
		}

		const item = panel.getItemById('destroy');
		if (!item)
		{
			return;
		}

		if (this.canDestroySelected())
		{
			item.show();
		}
		else
		{
			item.hide();
		}

		panel.refreshOverflow();
	};

	FolderListClass.prototype.openConfirmDestroyGroup = function()
	{
		if (!this.canDestroySelected())
		{
			return;
		}

		const messageDescription = BX.message('DISK_FOLDER_LIST_TRASH_DESTROY_GROUP_CONFIRM');
		this.showAirMessageBox({
			title: BX.message('DISK_FOLDER_LIST_TRASH_DELETE_TITLE'),
			message: messageDescription,
			buttonsFactory: (messageBox) => {
				if (!this.canDestroySelected())
				{
					this.refreshDestroyGroupAction();

					return null;
				}

				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_JS_BTN_CANCEL'));
				cancelButton.setWide(true);

				return [
					new BX.UI.Button({
						text: BX.message('DISK_FOLDER_LIST_TRASH_DESTROY_BUTTON'),
						useAirDesign: true,
						style: BX.UI.AirButtonStyle.FILLED,
						wide: true,
						onclick: (button) => {
							if (!this.canDestroySelected())
							{
								messageBox.close();
								this.refreshDestroyGroupAction();

								return;
							}

							const selectedIds = this.commonGrid.getSelectedIds();
							button.setWaiting(true);

							const values = {};
							values[this.commonGrid.getActionKey()] = 'destroy';

							const data = {
								rows: selectedIds,
								controls: values,
							};

							this.commonGrid.reload(null, data).then(() => {
								messageBox.close();
							}, () => {
								button.setWaiting(false);
							});
						},
					}),
					cancelButton,
				];
			},
		});
	};

	FolderListClass.prototype.downloadGroup = function()
	{
		const selectedRows = this.commonGrid.getSelectedIds();
		if (selectedRows.length === 0)
		{
			return;
		}

		if (!this.commonGrid.canDownloadSelectedItems())
		{
			this.showErrorPopup(BX.Loc.getMessage('DISK_FOLDER_LIST_ACT_DOWNLOAD_ACCESS_DENIED'));

			return;
		}

		if (this.isViewByUnifiedLink)
		{
			this.downloadGroupByUnifiedLink(selectedRows);

			return;
		}

		BX.ajax.runAction('disk.api.commonActions.checkFileLimit', {
			data: {
				objectCollection: selectedRows,
			},
		}).then((response) => {
			if (response.data.isFileLimitExceeded === false)
			{
				BX.ajax.runAction('disk.api.commonActions.getArchiveLink', {
					analyticsLabel: 'folder.list',
					data: {
						objectCollection: selectedRows,
					},
				}).then((responseSecond) => {
					this.downloadFile(responseSecond.data.downloadArchiveUri);
					this.showArchiveSkippedFilesNotification(responseSecond.data.skippedCount);
				}).catch((responseSecond) => {
					BX.Disk.showModalWithStatusAction(responseSecond);
				});
			}
			else
			{
				this.showErrorPopup();
			}
		}).catch((response) => {
			BX.Disk.showModalWithStatusAction(response);
		});
	};

	FolderListClass.prototype.downloadGroupByUnifiedLink = function(selectedRows)
	{
		const selectedUniqueCodes = this.commonGrid.getSelectedUniqueCodes();

		if (
			selectedUniqueCodes.length !== selectedRows.length
			|| !BX.type.isStringFilled(this.currentFolder.uniqueCode)
		)
		{
			this.showErrorPopup();

			return;
		}

		const data = {
			uniqueCode: this.currentFolder.uniqueCode,
			uniqueCodes: selectedUniqueCodes,
		};

		BX.ajax.runAction('disk.api.unifiedlinkactions.checkFileLimit', {
			data,
		}).then(response => {
			if (response.data.isFileLimitExceeded === false)
			{
				BX.ajax.runAction('disk.api.unifiedlinkactions.getArchiveLink', {
					analyticsLabel: 'folder.list',
					data,
				}).then(responseSecond => {
					this.downloadFile(responseSecond.data.downloadArchiveUri);
					this.showArchiveSkippedFilesNotification(responseSecond.data.skippedCount);
				}).catch(responseSecond => {
					BX.Disk.showModalWithStatusAction(responseSecond);
				});
			}
			else
			{
				this.showErrorPopup();
			}
		}).catch(response => {
			BX.Disk.showModalWithStatusAction(response);
		});
	};

	FolderListClass.prototype.checkFileLimit = async function(folderId, downloadArchiveUri, uls)
	{
		BX.ajax.runAction('disk.api.folder.checkFileLimit', {
			getParameters: {
				_uls: uls ?? '',
			},
			data: {
				id: folderId,
			},
		}).then((response) => {
			if (response.data.isFileLimitExceeded === false)
			{
				this.downloadFile(downloadArchiveUri);
				this.showArchiveSkippedFilesNotification(response.data.skippedCount);
			}
			else
			{
				this.showErrorPopup();
			}
		}).catch((response) => {
			BX.Disk.showModalWithStatusAction(response);
		});
	};

	FolderListClass.prototype.downloadFolderArchiveByUnifiedLink = function(folderUniqueCode)
	{
		if (
			!BX.type.isStringFilled(folderUniqueCode)
			|| !BX.type.isStringFilled(this.currentFolder.uniqueCode)
		)
		{
			this.showErrorPopup();

			return;
		}

		const data = {
			uniqueCode: this.currentFolder.uniqueCode,
			uniqueCodes: [folderUniqueCode],
		};

		BX.ajax.runAction('disk.api.unifiedlinkactions.checkFileLimit', {
			data,
		}).then(response => {
			if (response.data.isFileLimitExceeded === false)
			{
				BX.ajax.runAction('disk.api.unifiedlinkactions.getFolderArchiveLink', {
					analyticsLabel: 'folder.list',
					data,
				}).then(responseSecond => {
					this.downloadFile(responseSecond.data.downloadArchiveUri);
					this.showArchiveSkippedFilesNotification(responseSecond.data.skippedCount);
				}).catch(responseSecond => {
					BX.Disk.showModalWithStatusAction(responseSecond);
				});
			}
			else
			{
				this.showErrorPopup();
			}
		}).catch(response => {
			BX.Disk.showModalWithStatusAction(response);
		});
	};

	FolderListClass.prototype.showErrorPopup = function(
		message = BX.Loc.getMessage('DISK_FOLDER_LIST_ACT_DOWNLOAD_ERROR'),
	)
	{
		BX.Runtime.loadExtension('ui.dialogs.messagebox').then((exports) => {
			exports.MessageBox.show({
				message,
				buttons: exports.MessageBoxButtons.OK,
				onOk(messageBox) {
					messageBox.close();
				},
				useAirDesign: true,
			});
		});
	};

	FolderListClass.prototype.downloadFile = function(url)
	{
		window.location.href = url;
	};

	FolderListClass.prototype.openConfirmCopyGroup = function(initiator)
	{
		if (this.openDestinationPickerForGroup('copy', initiator))
		{
			return;
		}

		let destinationFolderId;
		const self = this;
		const buttons = [
			new BX.PopupWindowButton({
				text: BX.message('DISK_FOLDER_LIST_TITLE_GRID_TOOLBAR_COPY_BUTTON'),
				className: 'ui-btn ui-btn-success',
				events: {
					click(e) {
						if (!destinationFolderId)
						{
							return;
						}

						this.addClassName('ui-btn-clock');

						if (self.isViewByUnifiedLink)
						{
							self.copyGroupByUnifiedLink(destinationFolderId)
								.then(() => {
									BX.PopupWindowManager.getCurrentPopup().close();
								})
								.catch((response) => {
									this.removeClassName('ui-btn-clock');
									BX.PopupWindowManager.getCurrentPopup()?.close();
									BX.Disk.showModalWithStatusAction(response);
								})
							;

							return;
						}

						const popup = BX.PopupWindowManager.getCurrentPopup();
						const finish = (response) => {
							if (popup)
							{
								popup.close();
							}

							// the write node may still refuse a file of the selection the quota allowed
							self.commonGrid.reload();
							BX.Disk.showModalWithStatusAction(response);
						};

						BX.ajax.runComponentAction('bitrix:disk.folder.list', 'copyObjects', {
							mode: 'class',
							data: {
								objectIds: self.commonGrid.getSelectedIds(),
								destinationFolderId,
							},
						}).then((response) => {
							finish({ status: 'success', message: response.data.message });
						}).catch((response) => {
							finish(response);
						});
					},
				},
			}),
			new BX.PopupWindowButton({
				text: BX.message('DISK_JS_BTN_CANCEL'),
				className: 'ui-btn ui-btn-link',
				events: {
					click(e) {
						BX.PopupWindowManager.getCurrentPopup().close();
					},
				},
			}),
		];
		buttons.forEach((button) => button.removeClassName('popup-window-button'));

		this.showTree({
			title: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_MANY_COPY_TO'),
			buttons,
			onSelect(targetObjectId) {
				destinationFolderId = targetObjectId;
			},
		});
	};

	FolderListClass.prototype.getUnifiedLinkGroupActionData = function(targetFolderId)
	{
		const selectedRows = this.commonGrid.getSelectedIds();
		const selectedUniqueCodes = this.commonGrid.getSelectedUniqueCodes();

		if (
			selectedRows.length === 0
			|| selectedUniqueCodes.length !== selectedRows.length
			|| !BX.type.isStringFilled(this.currentFolder.uniqueCode)
			|| !targetFolderId
		)
		{
			return null;
		}

		return {
			uniqueCode: this.currentFolder.uniqueCode,
			uniqueCodes: selectedUniqueCodes,
			targetFolderId,
		};
	};

	FolderListClass.prototype.rejectUnifiedLinkGroupAction = function()
	{
		const promise = new BX.Promise();

		promise.reject({ status: 'error' });

		return promise;
	};

	FolderListClass.prototype.copyGroupByUnifiedLink = function(targetFolderId)
	{
		const data = this.getUnifiedLinkGroupActionData(targetFolderId);

		if (!data)
		{
			return this.rejectUnifiedLinkGroupAction();
		}

		const copying = BX.ajax.runAction('disk.api.unifiedlinkactions.copyCollection', {
			analyticsLabel: 'folder.list',
			data,
		});

		// A legacy promise does not pass an undefined reload result through catch.
		return Promise.resolve(copying).then(() => {
			return this.commonGrid.reload();
		}).catch((response) => {
			// a refusal may hold for a part of the selection only, and the rest is copied already
			this.commonGrid.reload();

			throw response;
		});
	};

	FolderListClass.prototype.openConfirmMoveGroup = function(initiator)
	{
		if (this.openDestinationPickerForGroup('move', initiator))
		{
			return;
		}

		let destinationFolderId;
		const self = this;
		const buttons = [
			new BX.PopupWindowButton({
				text: BX.message('DISK_FOLDER_LIST_TITLE_GRID_TOOLBAR_MOVE_BUTTON'),
				className: 'ui-btn ui-btn-success',
				events: {
					click(e) {
						if (!destinationFolderId)
						{
							return;
						}

						this.addClassName('ui-btn-clock');

						if (self.isViewByUnifiedLink)
						{
							self.moveGroupByUnifiedLink(destinationFolderId)
								.then(() => {
									BX.PopupWindowManager.getCurrentPopup().close();
								})
								.catch((response) => {
									this.removeClassName('ui-btn-clock');
									BX.Disk.showModalWithStatusAction(response);
								})
							;

							return;
						}

						const values = {};
						values[self.commonGrid.getActionKey()] = 'move';
						values.destinationFolderId = destinationFolderId;

						const data = {
							rows: self.commonGrid.getSelectedIds(),
							controls: values,
						};

						self.commonGrid.reload(null, data).then(() => {
							BX.PopupWindowManager.getCurrentPopup().close();
						});
					},
				},
			}),
			new BX.PopupWindowButton({
				text: BX.message('DISK_JS_BTN_CANCEL'),
				className: 'ui-btn ui-btn-link',
				events: {
					click(e) {
						BX.PopupWindowManager.getCurrentPopup().close();
					},
				},
			}),
		];
		buttons.forEach((button) => button.removeClassName('popup-window-button'));

		this.showTree({
			title: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_MANY_MOVE_TO'),
			buttons,
			onSelect(targetObjectId) {
				destinationFolderId = targetObjectId;
			},
		});
	};

	FolderListClass.prototype.moveGroupByUnifiedLink = function(targetFolderId)
	{
		const data = this.getUnifiedLinkGroupActionData(targetFolderId);

		if (!data)
		{
			return this.rejectUnifiedLinkGroupAction();
		}

		return BX.ajax.runAction('disk.api.unifiedlinkactions.moveCollection', {
			analyticsLabel: 'folder.list',
			data,
		}).then(() => {
			return this.commonGrid.reload();
		});
	};

	FolderListClass.prototype.connectObjectToDisk = function(parameters)
	{
		const name = parameters.object.name;
		const objectId = parameters.object.id;
		const isFolder = parameters.object.isFolder;

		BX.Disk.ajaxPromise({
			method: 'POST',
			dataType: 'json',
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'connectToUserStorage'),
			data: {
				objectId,
			},
		}).then((response) => {
			if (!response)
			{
				return;
			}

			if (response.status == 'success')
			{
				this.commonGrid.getActionById(objectId, 'connect').hide = true;

				const menu = this.commonGrid.getActionsMenu(objectId);
				menu.getMenuItem('connect').hide = true;
				BX.addClass(menu.getMenuItem('connect').layout.item, 'disk-popup-menu-hidden-item');

				BX.Disk.showModalWithStatusAction({
					status: 'success',
					message: isFolder
						? BX.message('DISK_FOLDER_LIST_SUCCESS_CONNECT_TO_DISK_FOLDER').replace('#NAME#', name)
						: BX.message('DISK_FOLDER_LIST_SUCCESS_CONNECT_TO_DISK_FILE').replace('#NAME#', name),
				});
			}
			else
			{
				response.errors = response.errors || [{}];
				BX.Disk.showModalWithStatusAction({
					status: 'error',
					message: response.errors.pop().message,
				});
			}
		});
	};

	FolderListClass.prototype.unlockFile = function(parameters)
	{
		const name = parameters.object.name;
		const objectId = parameters.object.id;

		BX.Disk.ajaxPromise({
			method: 'POST',
			dataType: 'json',
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'unlock'),
			data: {
				objectId,
			},
		}).then((response) => {
			if (!response)
			{
				return;
			}

			if (response.status == 'success')
			{
				this.commonGrid.getActionById(objectId, 'lock').hide = false;
				this.commonGrid.getActionById(objectId, 'unlock').hide = true;

				const menu = this.commonGrid.getActionsMenu(objectId);
				menu.getMenuItem('lock').hide = false;
				menu.getMenuItem('unlock').hide = true;
				BX.removeClass(menu.getMenuItem('lock').layout.item, 'disk-popup-menu-hidden-item');
				BX.addClass(menu.getMenuItem('unlock').layout.item, 'disk-popup-menu-hidden-item');

				this.hideLockIcon(objectId);
			}
			else
			{
				response.errors = response.errors || [{}];
				BX.Disk.showModalWithStatusAction({
					status: 'error',
					message: response.errors.pop().message,
				});
			}
		});
	};

	FolderListClass.prototype.lockFile = function(parameters) {
		const name = parameters.object.name;
		const objectId = parameters.object.id;

		BX.Disk.ajaxPromise({
			method: 'POST',
			dataType: 'json',
			url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'lock'),
			data: {
				objectId,
			},
		}).then((response) => {
			if (!response)
			{
				return;
			}

			if (response.status == 'success')
			{
				this.commonGrid.getActionById(objectId, 'unlock').hide = false;
				this.commonGrid.getActionById(objectId, 'lock').hide = true;

				const menu = this.commonGrid.getActionsMenu(objectId);
				menu.getMenuItem('unlock').hide = false;
				menu.getMenuItem('lock').hide = true;
				BX.removeClass(menu.getMenuItem('unlock').layout.item, 'disk-popup-menu-hidden-item');
				BX.addClass(menu.getMenuItem('lock').layout.item, 'disk-popup-menu-hidden-item');

				this.showLockIcon(objectId);
			}
			else
			{
				response.errors = response.errors || [{}];
				BX.Disk.showModalWithStatusAction({
					status: 'error',
					message: response.errors.pop().message,
				});
			}
		});
	};

	FolderListClass.prototype.showSharingIcon = function(objectId)
	{
		if (this.commonGrid.isTile())
		{
			const item = this.commonGrid.instance.getItem(objectId);
			item && item.markAsShared();
		}
		else
		{
			const row = this.getRow(objectId);
			const icon = BX.findChildByClassName(row.node, 'bx-disk-file-icon', true) || BX.findChildByClassName(row.node, 'bx-disk-folder-icon', true);
			if (icon)
			{
				BX.addClass(icon, 'icon-shared shared icon-shared_1 icon-shared_2');
			}
		}
	};

	FolderListClass.prototype.hideSharingIcon = function(objectId)
	{
		if (this.commonGrid.isTile())
		{
			const item = this.commonGrid.instance.getItem(objectId);
			item && item.unmarkAsShared();
		}
		else
		{
			const row = this.getRow(objectId);
			const icon = BX.findChildByClassName(row.node, 'bx-disk-file-icon', true) || BX.findChildByClassName(row.node, 'bx-disk-folder-icon', true);
			if (icon)
			{
				BX.removeClass(icon, 'icon-shared shared icon-shared_1 icon-shared_2');
			}
		}
	};

	FolderListClass.prototype.showLockIcon = function(objectId)
	{
		if (this.commonGrid.isGrid())
		{
			const row = this.getRow(objectId);
			const lockIcon = BX.findChildByClassName(row.node, 'js-lock-icon', true);
			if (lockIcon)
			{
				BX.show(lockIcon, 'block');
			}
		}
		else
		{
			const item = this.commonGrid.instance.getItem(objectId);
			// a card taken out by a drag that is not answered yet is not in the grid
			if (item)
			{
				item.lock();
			}
		}
	};

	FolderListClass.prototype.hideLockIcon = function(objectId)
	{
		if (this.commonGrid.isGrid())
		{
			const row = this.getRow(objectId);
			const lockIcon = BX.findChildByClassName(row.node, 'js-lock-icon', true);
			if (lockIcon)
			{
				BX.hide(lockIcon, 'block');
			}
		}
		else
		{
			const item = this.commonGrid.instance.getItem(objectId);
			// a card taken out by a drag that is not answered yet is not in the grid
			if (item)
			{
				item.unlock();
			}
		}
	};

	FolderListClass.prototype.sortByColumn = function(sortBy, direction)
	{
		direction = direction || 'desc';

		this.sort.sortBy = sortBy;
		this.sort.direction = direction.toLowerCase();

		this.commonGrid.sortByColumn({
			sort_by: this.sort.sortBy,
			sort_order: this.sort.direction,
		});
	};

	FolderListClass.prototype.showGridSortingMenu = function()
	{
		const button = this.sort.layout.label;
		if (button.disabled)
		{
			return;
		}

		const toggleActiveMark = function(item) {
			const node = item.getLayout().item;
			node.classList.toggle('menu-popup-item-accept');
			node.classList.toggle('menu-popup-no-icon');
			node.setAttribute('aria-checked', node.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
		};

		const items = [];

		this.sortFields.forEach(function(item) {
			items.push({
				title: item.label,
				text: item.label,
				field: item.field,
				dataset: { sortKind: 'field', field: item.field },
				className: item.active ? 'menu-popup-item menu-popup-item-accept' : '',
				onclick: function(event, item) {
					this.sortByColumn(item.field, this.sort.direction);
					this.setSortingLabel(item.field);
					item.menuWindow.close();
				}.bind(this),
			});
		}, this);

		items.push(
			{
				delimiter: true,
			},
			{
				title: BX.message('DISK_FOLDER_LIST_LABEL_SORT_INVERSE_DIRECTION'),
				text: BX.message('DISK_FOLDER_LIST_LABEL_SORT_INVERSE_DIRECTION'),
				dataset: { sortKind: 'direction' },
				className: this.sort.direction === 'desc' ? 'menu-popup-item menu-popup-item-accept' : '',
				onclick: function(event, item) {
					this.inverseSortByColumn();
					toggleActiveMark(item);
					item.menuWindow.close();
				}.bind(this),
			},
			{
				delimiter: true,
			},
			{
				title: BX.message('DISK_FOLDER_LIST_LABEL_SORT_MIX_MODE'),
				text: BX.message('DISK_FOLDER_LIST_LABEL_SORT_MIX_MODE'),
				dataset: { sortKind: 'mix' },
				className: this.sort.mix ? 'menu-popup-item menu-popup-item-accept' : '',
				onclick: function(event, item) {
					this.toggleMixSort();
					toggleActiveMark(item);
					item.menuWindow.close();
				}.bind(this),
			},
		);

		const setExpanded = (isExpanded) => {
			button.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
		};

		const menu = BX.PopupMenu.create(
			'disk-folder-list-sorting-menu',
			button,
			items,
			{
				autoHide: true,
				className: 'disk-folder-list-sorting-menu',
				offsetTop: 0,
				offsetLeft: 35,
				angle: {
					offset: 45,
				},
				ariaLabel: BX.message('DISK_FOLDER_LIST_LABEL_SORT_BY'),
				// The trap of ui.a11y brings the focus back to the button; main.popup adds it by
				// default only when the portal option asks for it.
				focusTrap: { initialFocus: 'container' },
				events: {
					onPopupShow: () => setExpanded(true),
					onPopupClose()
					{
						setExpanded(false);
						BX.PopupMenu.destroy('disk-folder-list-sorting-menu');
						this.destroy();
					},
					onPopupDestroy: () => setExpanded(false),
				},
			},
		);

		// main.popup stamps role="menuitem" over the attrs of an item, so the roles of choice are set afterwards
		menu.getMenuItems().forEach((item) => {
			if (item.isDelimiter())
			{
				return;
			}

			const node = item.getLayout().item;
			const kind = node.dataset.sortKind;
			node.setAttribute('role', kind === 'field' ? 'menuitemradio' : 'menuitemcheckbox');
			node.setAttribute('aria-checked', this.isSortItemChecked(kind, node.dataset.field) ? 'true' : 'false');
		});

		menu.show();
	};

	FolderListClass.prototype.isSortItemChecked = function(kind, field)
	{
		if (kind === 'field')
		{
			const activeField = this.sortFields.find((item) => item.active);

			return Boolean(activeField) && activeField.field === field;
		}

		if (kind === 'direction')
		{
			return this.sort.direction === 'desc';
		}

		return Boolean(this.sort.mix);
	};

	FolderListClass.prototype.setSortingLabel = function(field)
	{
		const sortField = this.sortFields.find((item) => item.field === field);
		if (!sortField)
		{
			return;
		}

		this.sortFields.forEach((item) => {
			item.active = item === sortField;
		});

		BX.adjust(this.sort.layout.label, {
			text: sortField.label,
		});
	};

	FolderListClass.prototype.inverseSortByColumn = function()
	{
		const inverseDirection = this.sort.direction === 'desc' ? 'asc' : 'desc';

		this.sortByColumn(this.sort.sortBy, inverseDirection);
	};

	FolderListClass.prototype.toggleMixSort = function()
	{
		if (this.sort.mix)
		{
			this.disableMixSort();
		}
		else
		{
			this.enableMixSort();
		}
	};

	FolderListClass.prototype.enableMixSort = function()
	{
		this.sort.mix = true;
		this.commonGrid.reload('', {
			sortMode: 'mix',
		});
	};

	FolderListClass.prototype.disableMixSort = function()
	{
		this.sort.mix = false;
		this.commonGrid.reload('', {
			sortMode: 'ord',
		});
	};

	FolderListClass.prototype.openExternalLinkDetailSettingsWithEditing = function(objectId)
	{
		// the window shows the link as it is: only its switcher creates one (Mantis #209091)
		BX.Disk.modalWindowActionLoader('disk.api.commonActions.getExternalLink', {
			analyticsLabel: 'folder.list',
			id: 'bx-disk-external-link-loader',
			postData: {
				objectId,
			},
			afterSuccessLoad(response) {
				if (!response || response.status != 'success')
				{
					BX.Disk.showModalWithStatusAction(response);

					return;
				}

				const state = response.data?.externalLink ?? {};
				const externalLink = new BX.Disk.Model.ExternalLink.Input({
					state,
					data: {
						objectId,
					},
					models: {
						externalLinkSettings: new BX.Disk.Model.ExternalLink.Settings({
							state,
						}),
						externalLinkDescription: new BX.Disk.Model.ExternalLink.Description({
							state,
						}),
					},
				});
				externalLink.render();

				BX.Disk.modalWindow({
					modalId: 'bx-disk-external-link',
					title: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_GET_EXT_LINK'),
					contentClassName: 'disk-popup-external-link-config',
					className: 'disk-external-link-popup',
					contentStyle: {},
					events: {
						onPopupClose() {
							this.destroy();
						},
					},
					content: [
						externalLink.getContainer(),
					],
					buttons: [
						new BX.PopupWindowCustomButton({
							text: BX.message('DISK_FOLDER_LIST_BTN_SAVE'),
							className: 'ui-btn ui-btn-success',
							events: {
								click() {
									externalLink.externalLinkSettings.save();
									BX.PopupWindowManager.getCurrentPopup().close();
									setTimeout(() => {
										BX.Disk.showModalWithStatusAction({ status: 'success' });
									}, 300);
								},
							},
						}),
						new BX.PopupWindowCustomButton({
							className: 'ui-btn ui-btn-link',
							text: BX.message('DISK_JS_BTN_CLOSE'),
							events: {
								click() {
									BX.PopupWindowManager.getCurrentPopup().close();
								},
							},
						}),
					],
				});
			},
		});
	};

	FolderListClass.prototype.onBeforeElementShow = function(viewer, element, status)
	{
		if (element.hasOwnProperty('image') || !BX.message('disk_restriction'))
		{
			return;
		}
		status.prevent = true;

		BX.PopupWindowManager.create('bx-disk-business-tools-info', null, {
			content: BX('bx-bitrix24-business-tools-info'),
			closeIcon: true,
			onPopupClose()
			{
				this.destroy();
			},
			autoHide: true,
			zIndex: 11000,
		}).show();
	};

	FolderListClass.prototype.onIframeElementLoadDataToView = function(element, responseData)
	{
		if (responseData && responseData.status === 'restriction' && BX('bx-bitrix24-business-tools-info'))
		{
			if (BX.CViewer && BX.CViewer.objNowInShow)
			{
				if (element.currentModalWindow)
				{
					element.currentModalWindow.close();
				}

				BX.CViewer.objNowInShow.close();
			}
			BX.PopupWindowManager.create('bx-disk-business-tools-info', null, {
				content: BX('bx-bitrix24-business-tools-info'),
				closeIcon: true,
				onPopupClose()
				{
					this.destroy();
				},
				autoHide: true,
				zIndex: 11000,
			}).show();
		}
	};

	FolderListClass.prototype.getExternalLink = function(objectId)
	{
		const objectData = BX.delegate(getObjectDataId, this)(objectId);
		const isFolder = BX.hasClass(objectData.icon, 'bx-disk-folder-icon');
		let queryUrl = this.ajaxUrl;

		queryUrl = BX.Disk.addToLinkParam(queryUrl, 'action', 'generateExternalLink');
		queryUrl = BX.Disk.addToLinkParam(queryUrl, 'isFolder', isFolder);

		BX.Disk.modalWindowLoader(queryUrl, {
			id: 'bx-disk-external-link-loader',
			responseType: 'json',
			postData: {
				objectId,
			},
			afterSuccessLoad: BX.delegate(function(response) {
				if (!response || response.status != 'success')
				{
					BX.Disk.showModalWithStatusAction(response);

					return;
				}
				this.cacheExternalLinks[objectId] = response.link;

				BX.Disk.modalWindow({
					modalId: 'bx-disk-external-link',
					title: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_GET_EXT_LINK'),
					contentClassName: 'tac',
					contentStyle: {},
					events: {
						onAfterPopupShow() {
							const inputExtLink = BX('disk-get-external-link');
							BX.focus(inputExtLink);
							inputExtLink.setSelectionRange(0, inputExtLink.value.length);
						},
						onPopupClose() {
							this.destroy();
						},
					},
					content: [
						BX.create('label', {
							props: {
								className: 'bx-disk-popup-label',
								for: 'disk-get-external-link',
							},
						}),
						BX.create('input', {
							style: {
								marginTop: '10px',
							},
							props: {
								id: 'disk-get-external-link',
								className: 'bx-viewer-inp',
								type: 'text',
								value: response.link,
							},
						}),
					],
					buttons: [
						new BX.PopupWindowCustomButton({
							text: BX.message('DISK_JS_BTN_CLOSE'),
							className: 'ui-btn ui-btn-link',
							events: {
								click() {
									BX.PopupWindowManager.getCurrentPopup().close();
								},
							},
						}),
					],

				});
			}, this),
		});

		return false;
	};

	FolderListClass.prototype.getInternalLink = function(internalLink)
	{
		BX.Disk.modalWindow({
			modalId: 'bx-disk-internal-link',
			title: BX.message('DISK_FOLDER_LIST_ACT_COPY_INTERNAL_LINK'),
			contentClassName: 'tac',
			contentStyle: {},
			events: {
				onAfterPopupShow() {
					const inputLink = BX('disk-get-internal-link');
					BX.focus(inputLink);
					inputLink.setSelectionRange(0, inputLink.value.length);
				},
				onPopupClose() {
					this.destroy();
				},
			},
			content: [
				BX.create('label', {
					props: {
						className: 'bx-disk-popup-label',
						for: 'disk-get-internal-link',
					},
				}),
				BX.create('input', {
					style: {
						marginTop: '10px',
					},
					props: {
						id: 'disk-get-internal-link',
						className: 'bx-viewer-inp',
						type: 'text',
						value: internalLink,
					},
				}),
			],
			buttons: [
				new BX.PopupWindowCustomButton({
					text: BX.message('DISK_JS_BTN_CLOSE'),
					className: 'ui-btn ui-btn-link',
					events: {
						click() {
							BX.PopupWindowManager.getCurrentPopup().close();
						},
					},
				}),
			],
		});
	};

	const DESTINATION_PICKER_NOTIFICATION_DELAY = 6000;

	const DESTINATION_PICKER_MESSAGES = {
		move: {
			file: 'DISK_FOLDER_LIST_DESTINATION_PICKER_FILE_MOVED',
			folder: 'DISK_FOLDER_LIST_DESTINATION_PICKER_FOLDER_MOVED',
		},
		copy: {
			file: 'DISK_FOLDER_LIST_DESTINATION_PICKER_FILE_COPIED',
			folder: 'DISK_FOLDER_LIST_DESTINATION_PICKER_FOLDER_COPIED',
		},
	};

	// The popup is opened from the row menu, which is destroyed before the popup shows,
	// so the focus goes back to the control the menu itself was opened from: the actions
	// button of the row (WCAG 2.4.3). The button keeps its own tab stop, so it stays
	// in the Tab order after the popup closes (WCAG 2.1.1).
	FolderListClass.prototype.getDestinationPickerInitiator = function(objectId)
	{
		const item = this.commonGrid.getItemById(objectId);
		let button = null;
		if (BX.type.isFunction(item?.getActionsButton))
		{
			button = item.getActionsButton();
		}
		else if (BX.type.isFunction(item?.getActionBlock))
		{
			button = item.getActionBlock();
		}

		if (!BX.type.isElementNode(button))
		{
			return null;
		}

		// A native control or a node with its own tabindex already takes the focus and is left
		// as is. Only a node that cannot take the focus by itself gets a programmatic stop,
		// which lets the focus come back without putting it into the Tab order.
		if (!button.hasAttribute('tabindex') && !button.matches(FOCUSABLE_CONTROL))
		{
			button.setAttribute('tabindex', '-1');
		}

		return button;
	};

	// The cards standing next to this one when the popup opens: one of them takes over its
	// place in the reading order if the row itself does not survive the operation.
	FolderListClass.prototype.getDestinationPickerNeighbours = function(objectId)
	{
		const ids = this.commonGrid.getIds();
		const index = ids.findIndex((id) => String(id) === String(objectId));
		if (index === -1)
		{
			return [];
		}

		return [ids[index + 1], ids[index - 1]].filter((id) => id !== undefined);
	};

	// Where the focus goes once the popup is closed. The node the picker captured at open()
	// leaves the document whenever the level is redrawn or the row is dropped, and the picker
	// then restores nothing at all, so the target is looked up again: the same card, a card
	// next to it, the list itself as the last stop (WCAG 2.4.3).
	FolderListClass.prototype.getDestinationPickerFocusTarget = function(objectId, neighbourIds)
	{
		for (const id of [objectId, ...neighbourIds])
		{
			const button = this.getDestinationPickerInitiator(id);
			if (button)
			{
				return button;
			}
		}

		const container = this.commonGrid.getContainer();

		return BX.type.isElementNode(container) ? container : null;
	};

	// The container carries no tab stop of its own; a programmatic one lets it serve as the last
	// stop of the focus without joining the Tab order.
	FolderListClass.prototype.makeGridContainerFocusable = function()
	{
		const container = this.commonGrid.getContainer();
		if (BX.type.isElementNode(container) && !container.hasAttribute('tabindex'))
		{
			container.setAttribute('tabindex', '-1');
		}
	};

	FolderListClass.prototype.restoreDestinationPickerFocus = function(objectId, neighbourIds)
	{
		BX.focus(this.getDestinationPickerFocusTarget(objectId, neighbourIds));
	};

	FolderListClass.prototype.holdsDestinationPickerFocus = function()
	{
		const container = this.commonGrid.getContainer();

		return BX.type.isElementNode(container) && container.contains(document.activeElement);
	};

	const FOCUSABLE_CONTROL = 'a[href], button, input, select, textarea, summary, '
		+ '[contenteditable]:not([contenteditable="false"])'
	;
	const MODAL_SURFACE = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';

	// Whether the focus is held by nothing: a node that leaves the document with the old level drops
	// it on the body or on the page container, neither of which is a tab stop of its own. A control
	// the user gave the focus to themselves is their choice and must not be taken back (WCAG 2.4.3).
	FolderListClass.prototype.focusFellNowhere = function()
	{
		const active = document.activeElement;
		if (!BX.type.isElementNode(active) || active === document.body || active === document.documentElement)
		{
			return true;
		}

		// A dialog gives the focus to its own root, which is no tab stop either, so it looks exactly
		// like the page container - and taking the focus from there drops the user out of the dialog.
		if (active.closest(MODAL_SURFACE))
		{
			return false;
		}

		const tabIndex = Number.parseInt(active.getAttribute('tabindex'), 10);

		return !active.matches(FOCUSABLE_CONTROL) && (Number.isNaN(tabIndex) || tabIndex < 0);
	};

	FolderListClass.prototype.openDestinationPicker = function(objectToMove, operation)
	{
		const neighbourIds = this.getDestinationPickerNeighbours(objectToMove.id);
		this.destinationPickerSession += 1;
		const session = this.destinationPickerSession;
		let pickerOpen = true;
		let folderCreatedHere = false;
		let applied = false;

		// A redraw of the level is asynchronous and may land after the popup is gone, taking the
		// node the focus was given back to away with the old level. Only a focus the redraw itself
		// dropped is repaired here: the one the user moved away stays where they put it, and the
		// focus of a popup opened since belongs to that newer session.
		const keepFocusAfter = BX.delegate(function(redrawn) {
			if (!BX.type.isFunction(redrawn?.then))
			{
				return;
			}

			redrawn.then(BX.delegate(function() {
				if (
					!pickerOpen
					&& session === this.destinationPickerSession
					&& !this.holdsDestinationPickerFocus()
					&& this.focusFellNowhere()
				)
				{
					this.restoreDestinationPickerFocus(objectToMove.id, neighbourIds);
				}
			}, this));
		}, this);

		new BX.Disk.DestinationPicker.DestinationPicker().open({
			objectId: objectToMove.id,
			operation,
			objectName: objectToMove.name,
			initiator: this.getDestinationPickerInitiator(objectToMove.id),
			onApply: BX.delegate(function(result) {
				applied = true;
				keepFocusAfter(this.applyDestinationPickerResult(objectToMove, operation, result, folderCreatedHere));
			}, this),
			onFolderCreated: BX.delegate(function(payload) {
				folderCreatedHere = folderCreatedHere || this.isCurrentFolderId(payload.parentFolderId);
			}, this),
			// The chosen destination is gone, so the level on screen may be stale as well. A bare
			// reload redraws whatever level the list stands on now, on its current page, and takes
			// no item off the grid; the refusal itself is already shown by the popup.
			onTargetGone: BX.delegate(function() {
				keepFocusAfter(this.commonGrid.reload());
			}, this),
			// The picker gives the focus back to the node it captured at open(), and that node is
			// gone once the level has been redrawn or the row dropped. onClose is the last step of
			// the closing, so the list has the final say about where the focus lands.
			onClose: BX.delegate(function() {
				pickerOpen = false;
				this.restoreDestinationPickerFocus(objectToMove.id, neighbourIds);
				// A folder created in the level on screen stays there without an apply as well.
				if (folderCreatedHere && !applied)
				{
					keepFocusAfter(this.commonGrid.reload());
				}
			}, this),
			onError(error) {
				console.error('Disk folder list: destination picker did not open', error);
			},
		});
	};

	FolderListClass.prototype.isCurrentFolderId = function(folderId)
	{
		return Boolean(this.currentFolder) && String(folderId) === String(this.currentFolder.id);
	};

	// The list is updated from the operation response: the side effects of the model are
	// partly asynchronous, and the moved row has to leave at once. A folder created in the
	// popup inside the level on screen is not in that response, so the level is read again.
	// Returns the redraw it started, if any, so the caller can wait for the level to settle.
	FolderListClass.prototype.applyDestinationPickerResult = function(
		objectToMove,
		operation,
		result,
		folderCreatedHere = false,
	)
	{
		let redrawn = null;
		if (operation === 'move')
		{
			// A move to another storage answers with a newly created object, so the row is
			// dropped by the id the popup was opened with, not by the id that came back.
			// The grid redraws the table with the answer of the server, after the popup is gone,
			// and the node the focus was given back to leaves with the old rows.
			const removed = this.commonGrid.isGrid() ? new BX.Promise() : null;
			this.removeRow(objectToMove.id, removed ? () => removed.fulfill() : undefined);
			redrawn = removed;
			// A row of the grid is removed by a request that redraws the whole table already.
			if (folderCreatedHere && this.commonGrid.isTile())
			{
				redrawn = this.commonGrid.reload();
			}
		}
		else if (folderCreatedHere || this.isCurrentFolderId(result.destination.id))
		{
			redrawn = this.commonGrid.reload();
		}

		this.showDestinationPickerNotification(operation, result);
		this.showCopySkippedFilesNotification(result);

		return redrawn;
	};

	FolderListClass.prototype.showArchiveSkippedFilesNotification = function(skippedCount)
	{
		if (!skippedCount)
		{
			return;
		}

		BX.UI.Notification.Center.notify({
			content: BX.create('span', {
				attrs: {
					'data-testid': 'disk-archive-skipped-files-notification',
				},
				text: BX.Loc.getMessagePlural('DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES', skippedCount, {
					'#COUNT#': skippedCount,
				}),
			}),
			autoHideDelay: DESTINATION_PICKER_NOTIFICATION_DELAY,
		});
	};

	FolderListClass.prototype.showCopySkippedFilesNotification = function(result)
	{
		if (!result.skippedFilesCount)
		{
			return;
		}

		BX.UI.Notification.Center.notify({
			content: BX.create('span', {
				attrs: {
					'data-testid': 'disk-copy-skipped-files-notification',
				},
				text: BX.Loc.getMessagePlural('DISK_FOLDER_LIST_COPY_SKIPPED_FILES', result.skippedFilesCount, {
					'#COUNT#': result.skippedFilesCount,
				}),
			}),
			autoHideDelay: DESTINATION_PICKER_NOTIFICATION_DELAY,
		});
	};

	FolderListClass.prototype.showDestinationPickerNotification = function(operation, result)
	{
		const messages = DESTINATION_PICKER_MESSAGES[operation];
		const message = BX.Loc.getMessage(result.object.isFolder ? messages.folder : messages.file);

		BX.UI.Notification.Center.notify({
			content: BX.create('span', {
				attrs: {
					'data-testid': 'disk-move-copy-notification',
				},
				text: message.replace('#TARGET_FOLDER#', result.destination.name),
			}),
			autoHideDelay: DESTINATION_PICKER_NOTIFICATION_DELAY,
		});
	};

	// Fallback for a page that has not loaded the facade: the limit the picker refuses above.
	const DESTINATION_PICKER_MAX_SELECTION = 100;

	const DESTINATION_PICKER_SELECTION_MESSAGES = {
		move: 'DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED',
		copy: 'DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED',
	};

	FolderListClass.prototype.getDestinationPickerMaxSelection = function()
	{
		const limit = BX.Disk.DestinationPicker?.DESTINATION_PICKER_MAX_SELECTION;

		return BX.type.isNumber(limit) ? limit : DESTINATION_PICKER_MAX_SELECTION;
	};

	/**
	 * Routes a group action of the panel to the new popup. Returns false when the old tree has to
	 * open instead: the popup is turned off, or the list is viewed by a unified link, which the
	 * popup does not serve. One selected row is the single scenario, named by its row.
	 */
	FolderListClass.prototype.openDestinationPickerForGroup = function(operation, initiator)
	{
		if (!this.destinationPickerEnabled || this.isViewByUnifiedLink)
		{
			return false;
		}

		const ids = this.commonGrid.getSelectedIds().map((id) => Number(id));
		if (ids.length === 0)
		{
			return true;
		}

		if (ids.length === 1)
		{
			this.openDestinationPicker({ id: ids[0], name: this.getObjectNameById(ids[0]) }, operation);

			return true;
		}

		const limit = this.getDestinationPickerMaxSelection();
		if (ids.length > limit)
		{
			BX.UI.Notification.Center.notify({
				content: BX.create('span', {
					attrs: {
						'data-testid': 'disk-move-copy-selection-limit-notification',
					},
					text: BX.Loc.getMessage('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_LIMIT', {
						'#LIMIT#': String(limit),
					}),
				}),
				autoHideDelay: DESTINATION_PICKER_NOTIFICATION_DELAY,
			});

			return true;
		}

		this.openDestinationPickerForSelection(ids, operation, initiator);

		return true;
	};

	// The name the popup quotes in its header: a tile carries it, a row of the grid draws it in its title.
	FolderListClass.prototype.getObjectNameById = function(objectId)
	{
		if (this.commonGrid.isTile())
		{
			const name = this.commonGrid.getItemById(objectId)?.name;

			return BX.type.isStringFilled(name) ? name : '';
		}

		const title = document.getElementById(`disk_obj_${objectId}`);

		return title ? title.textContent.trim() : '';
	};

	// The control of the panel the popup was opened from, while the panel is still there: it
	// goes with the selection, and the moved rows take the selection with them.
	FolderListClass.prototype.getSelectionPickerFocusTarget = function(initiator)
	{
		if (
			BX.type.isElementNode(initiator)
			&& document.body.contains(initiator)
			&& initiator.offsetParent !== null
			&& this.commonGrid.getSelectedIds().length > 0
		)
		{
			return initiator;
		}

		const container = this.commonGrid.getContainer();

		return BX.type.isElementNode(container) ? container : null;
	};

	FolderListClass.prototype.openDestinationPickerForSelection = function(objectIds, operation, initiator)
	{
		this.destinationPickerSession += 1;
		const session = this.destinationPickerSession;
		let pickerOpen = true;
		let folderCreatedHere = false;
		let applied = false;

		// The same repair as for a single object: a redraw landing after the popup is gone may take
		// the node the focus was given back to, and only a focus the redraw dropped is put back.
		const keepFocusAfter = BX.delegate(function(redrawn) {
			if (!BX.type.isFunction(redrawn?.then))
			{
				return;
			}

			redrawn.then(BX.delegate(function() {
				if (
					!pickerOpen
					&& session === this.destinationPickerSession
					&& !this.holdsDestinationPickerFocus()
					&& this.focusFellNowhere()
				)
				{
					BX.focus(this.getSelectionPickerFocusTarget(initiator));
				}
			}, this));
		}, this);

		new BX.Disk.DestinationPicker.DestinationPicker().open({
			objectIds,
			operation,
			initiator: BX.type.isElementNode(initiator) ? initiator : null,
			onApply: BX.delegate(function(result) {
				applied = true;
				keepFocusAfter(
					this.applyDestinationPickerSelectionResult(objectIds, operation, result, folderCreatedHere),
				);
			}, this),
			onFolderCreated: BX.delegate(function(payload) {
				folderCreatedHere = folderCreatedHere || this.isCurrentFolderId(payload.parentFolderId);
			}, this),
			// The list is read again on its current page, the popup stays open with its refusal.
			onTargetGone: BX.delegate(function() {
				keepFocusAfter(this.commonGrid.reload());
			}, this),
			onClose: BX.delegate(function() {
				pickerOpen = false;
				BX.focus(this.getSelectionPickerFocusTarget(initiator));
				if (folderCreatedHere && !applied)
				{
					keepFocusAfter(this.commonGrid.reload());
				}

				// The click that closed the popup is not over yet: the tile grid reads it as a click
				// outside and drops the selection, and the panel control the focus was given to goes
				// with it. Once the click is done, a focus left on nothing goes to the list.
				setTimeout(() => {
					if (session === this.destinationPickerSession && this.focusFellNowhere())
					{
						BX.focus(this.getSelectionPickerFocusTarget(initiator));
					}
				});
			}, this),
			onError(error) {
				console.error('Disk folder list: destination picker did not open', error);
			},
		});
	};

	// Every requested row leaves on a move: a descendant chosen together with its folder (a search
	// shows both) went along with it. A copy changes the list only when it lands in the folder on
	// screen.
	FolderListClass.prototype.applyDestinationPickerSelectionResult = function(
		objectIds,
		operation,
		result,
		folderCreatedHere = false,
	)
	{
		this.showCopySkippedFilesNotification(result);

		if (result.failures.length > 0)
		{
			this.showDestinationPickerPartialNotification(operation, result);

			// Which rows stayed is known by the failures, but a descendant moved along with its
			// folder or a copy landing here is not: the list is read again as a whole.
			return this.commonGrid.reload();
		}

		let redrawn = null;
		if (operation === 'move' && this.commonGrid.isGrid())
		{
			// A row of the grid is removed by a request of its own that redraws the whole table, so
			// the table is read once instead, and only the listeners of the list hear of every row.
			objectIds.forEach((id) => BX.onCustomEvent('onRemoveRowFromDiskList', [id]));
			redrawn = this.commonGrid.reload();
		}
		else if (operation === 'move')
		{
			objectIds.forEach((id) => this.removeRow(id));
			if (folderCreatedHere)
			{
				redrawn = this.commonGrid.reload();
			}
		}
		else if (folderCreatedHere || this.isCurrentFolderId(result.destination.id))
		{
			redrawn = this.commonGrid.reload();
		}

		const count = result.objects.length;
		BX.UI.Notification.Center.notify({
			content: BX.create('span', {
				attrs: {
					'data-testid': 'disk-move-copy-notification',
				},
				text: BX.Loc.getMessagePlural(DESTINATION_PICKER_SELECTION_MESSAGES[operation], count, {
					'#COUNT#': String(count),
					'#TARGET_FOLDER#': result.destination.name,
				}),
			}),
			autoHideDelay: DESTINATION_PICKER_NOTIFICATION_DELAY,
		});

		return redrawn;
	};

	// Refusals named one a line before the rest is only counted: the notification must not
	// grow past the screen.
	const DESTINATION_PICKER_FAILURES_SHOWN = 5;

	const DESTINATION_PICKER_PARTIAL_MESSAGES = {
		move: 'DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PARTIAL',
		copy: 'DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PARTIAL',
	};

	// "N of M" and why the rest was refused. Names and reasons come from the disk and from the
	// server, so they go in as text, never as markup.
	FolderListClass.prototype.showDestinationPickerPartialNotification = function(operation, result)
	{
		const lines = [
			BX.Loc.getMessage(DESTINATION_PICKER_PARTIAL_MESSAGES[operation], {
				'#COUNT#': String(result.objects.length),
				'#TOTAL#': String(result.total),
				'#TARGET_FOLDER#': result.destination.name,
			}),
			...result.failures.slice(0, DESTINATION_PICKER_FAILURES_SHOWN).map((failure) => {
				return BX.Loc.getMessage('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_FAILURE', {
					'#NAME#': failure.name,
					'#REASON#': failure.message,
				});
			}),
		];

		const rest = result.failures.length - DESTINATION_PICKER_FAILURES_SHOWN;
		if (rest > 0)
		{
			lines.push(BX.Loc.getMessage('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_FAILURES_MORE', {
				'#COUNT#': String(rest),
			}));
		}

		BX.UI.Notification.Center.notify({
			content: BX.create('span', {
				attrs: {
					'data-testid': 'disk-move-copy-notification-partial',
				},
				children: lines.map((line) => BX.create('div', { text: line })),
			}),
			autoHideDelay: DESTINATION_PICKER_NOTIFICATION_DELAY,
		});
	};

	FolderListClass.prototype.openCopyModalWindow = function(rootObject, objectToMove)
	{
		if (this.destinationPickerEnabled)
		{
			this.openDestinationPicker(objectToMove, 'copy');

			return;
		}

		let targetObjectId = null;
		let targetObjectNode = null;

		const buttons = [
			new BX.PopupWindowButton({
				text: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_COPY_TO_BUTTON'),
				className: 'ui-btn ui-btn-success',
				events: {
					click: BX.delegate(function(e) {
						if (!targetObjectId)
						{
							BX.PreventDefault(e);

							return false;
						}

						BX.PopupWindowManager.getCurrentPopup().close();
						BX.PreventDefault(e);

						BX.Disk.ajax({
							method: 'POST',
							dataType: 'json',
							url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'copyTo'),
							data: {
								objectId: objectToMove.id,
								targetObjectId,
								uls: objectToMove.uls || null,
							},
							onsuccess(data) {
								if (!data)
								{
									return;
								}

								if (data.status == 'success')
								{
									if (data.isFolder)
									{
										data.message = BX.message('DISK_FOLDER_LIST_OK_FOLDER_COPIED').replace('#FOLDER#', data.name);
									}
									else
									{
										data.message = BX.message('DISK_FOLDER_LIST_OK_FILE_COPIED').replace('#FILE#', data.name);
									}
									data.message = data.message.replace('#TARGET_FOLDER#', data.destination.name);

									BX.Disk.showModalWithStatusAction(data);

									return;
								}
								BX.Disk.showModalWithStatusAction(data);
							},
						});

						return false;
					}, this),
				},
			}),
			new BX.PopupWindowButton({
				text: BX.message('DISK_JS_BTN_CANCEL'),
				className: 'ui-btn ui-btn-link',
				events: {
					click(e)
					{
						BX.PopupWindowManager.getCurrentPopup().close();
					},
				},
			}),
		];
		buttons.forEach((button) => button.removeClassName('popup-window-button'));

		const modalTree = new BX.Disk.Tree.Modal(rootObject || this.destinationRootObject, {
			returnFocusTo: this.getDestinationPickerInitiator(objectToMove.id),
			events: {
				onSelectFolder(node, objectId) {
					if (!node.getAttribute('data-can-add'))
					{
						BX.removeClass(node, 'selected');

						return;
					}

					if (targetObjectNode)
					{
						BX.removeClass(targetObjectNode, 'selected');
					}
					targetObjectId = objectId;
					targetObjectNode = node;
				},
				onUnSelectFolder() {
					targetObjectId = null;
					targetObjectNode = null;
				},
			},
			modalParameters: {
				title: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_TREE'),
				contentTitle: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_COPY_TO').replace('#NAME#', objectToMove.name),
				buttons,
			},
		});
		modalTree.show();
	};

	// The legacy window has given the focus back to the "…" of the row already, and the reload
	// replaces every row node: a focus dropped with them is repaired before the page puts it
	// anywhere else (WCAG 2.4.3), by the same rule as after the destination picker.
	FolderListClass.prototype.keepMoveModalFocusAfter = function(redrawn, objectId, neighbourIds)
	{
		return redrawn.then(() => {
			if (this.holdsDestinationPickerFocus() || !this.focusFellNowhere())
			{
				return;
			}

			const target = this.getDestinationPickerFocusTarget(objectId, neighbourIds);
			BX.focus(target);
			if (BX.type.isElementNode(target) && document.activeElement !== target)
			{
				this.focusOnceGridShown(target);
			}
		});
	};

	// The first reload of the page gives the grid container a short load animation that starts
	// hidden, so nothing in the list takes the focus until it is over, and the page may park the lost
	// focus elsewhere meanwhile. That is no choice of the user: the focus goes to the list once the
	// grid is shown, unless the user has pressed a key or a pointer since, or a window holds the focus.
	FolderListClass.prototype.focusOnceGridShown = function(target)
	{
		const container = this.commonGrid.getContainer();
		let userActed = false;
		let timer = null;
		const onUserAction = () => {
			userActed = true;
		};

		const onShown = (event) => {
			if (event && event.target !== container)
			{
				return;
			}

			BX.Event.unbind(container, 'animationend', onShown);
			BX.Event.unbind(document, 'keydown', onUserAction, true);
			BX.Event.unbind(document, 'pointerdown', onUserAction, true);
			clearTimeout(timer);

			if (!userActed && target.isConnected && !document.activeElement?.closest(MODAL_SURFACE))
			{
				BX.focus(target);
			}
		};

		BX.Event.bind(container, 'animationend', onShown);
		BX.Event.bind(document, 'keydown', onUserAction, true);
		BX.Event.bind(document, 'pointerdown', onUserAction, true);
		timer = setTimeout(onShown, 500);
	};

	FolderListClass.prototype.openMoveModalWindow = function(rootObject, objectToMove)
	{
		if (this.destinationPickerEnabled)
		{
			this.openDestinationPicker(objectToMove, 'move');

			return;
		}

		let targetObjectId = null;
		let targetObjectNode = null;
		const neighbourIds = this.getDestinationPickerNeighbours(objectToMove.id);

		const buttons = [
			new BX.PopupWindowButton({
				text: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_MOVE_TO_BUTTON'),
				className: 'ui-btn ui-btn-success',
				events: {
					click: BX.delegate(function(e) {
						if (!targetObjectId)
						{
							BX.PreventDefault(e);

							return false;
						}

						BX.PopupWindowManager.getCurrentPopup().close();
						BX.PreventDefault(e);

						BX.Disk.ajaxPromise({
							method: 'POST',
							dataType: 'json',
							url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'moveTo'),
							data: {
								objectId: objectToMove.id,
								targetObjectId,
								uls: objectToMove.uls || null,
							},
						}).then((response) => {
							if (this.commonGrid.isGrid())
							{
								this.commonGrid.instance.getRows().unselectAll();
							}
							this.commonGrid.selectItemById(objectToMove.id);
							this.keepMoveModalFocusAfter(this.commonGrid.reload(), objectToMove.id, neighbourIds);

							if (response.isFolder)
							{
								response.message = BX.message('DISK_FOLDER_LIST_OK_FOLDER_MOVED').replace('#FOLDER#', response.name);
							}
							else
							{
								response.message = BX.message('DISK_FOLDER_LIST_OK_FILE_MOVED').replace('#FILE#', response.name);
							}
							response.message = response.message.replace('#TARGET_FOLDER#', response.destination.name);

							BX.Disk.showModalWithStatusAction(response);
						});

						return false;
					}, this),
				},
			}),
			new BX.PopupWindowButton({
				text: BX.message('DISK_JS_BTN_CANCEL'),
				className: 'ui-btn ui-btn-link',
				events: {
					click(e)
					{
						BX.PopupWindowManager.getCurrentPopup().close();
					},
				},
			}),
		];
		buttons.forEach((button) => button.removeClassName('popup-window-button'));

		const modalTree = new BX.Disk.Tree.Modal(rootObject || this.destinationRootObject, {
			returnFocusTo: this.getDestinationPickerInitiator(objectToMove.id),
			events: {
				onSelectFolder(node, objectId) {
					if (!node.getAttribute('data-can-add'))
					{
						BX.removeClass(node, 'selected');

						return;
					}

					if (targetObjectNode)
					{
						BX.removeClass(targetObjectNode, 'selected');
					}

					targetObjectId = objectId;
					targetObjectNode = node;
				},
				onUnSelectFolder() {
					targetObjectId = null;
					targetObjectNode = null;
				},
			},
			modalParameters: {
				title: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_TREE'),
				contentTitle: BX.message('DISK_FOLDER_LIST_TITLE_MODAL_MOVE_TO').replace('#NAME#', objectToMove.name),
				buttons,
			},
		});
		modalTree.show();
	};

	let isChangedRights = false;
	let storageNewRights = {};
	let originalRights = {};
	let detachedRights = {};
	let moduleTasks = {};

	let entityToNewShared = {};

	function showAccessCodeFullName(item)
	{
		item = item || {};

		return (item.provider ? `${item.provider}: ` : '') + item.name;
	}

	function announceRightsChange(messageId, item)
	{
		BX.UI.Accessibility.LiveAnnouncer.announce(
			BX.message(messageId).replace('#NAME#', item.getTitle()),
			'polite',
		);
	}

	// one popup per list: its own counter of openings drops a repeated click and replaces an open window
	function openRightsPopup(folderList, params)
	{
		BX.Runtime.loadExtension('disk.rights-popup')
			.then(({ RightsPopup }) => {
				if (!folderList.rightsPopup)
				{
					folderList.rightsPopup = new RightsPopup();
				}

				folderList.rightsPopup.open(params);
			})
			.catch(() => {
				BX.Disk.showModalWithStatusAction({
					status: 'error',
					message: BX.message('DISK_FOLDER_LIST_RIGHTS_SELECTOR_LOAD_ERROR'),
				});
			});
	}

	FolderListClass.prototype.showRightsOnStorage = function()
	{
		openRightsPopup(this, {
			mode: 'storage',
			storageId: this.storage.id,
			isBitrix24: this.isBitrix24,
			// the menu of the files offers the rights of an object by the extended rights of the storage
			onClosed: ({ isExtendedRightsChanged }) => {
				if (isExtendedRightsChanged)
				{
					document.location.reload();
				}
			},
		});
	};

	FolderListClass.prototype.showRightsOnObjectDetail = function(params)
	{
		params = params || {};

		openRightsPopup(this, {
			mode: 'object',
			storageId: this.storage.id,
			objectId: params.object.id,
			objectName: params.object.name,
			isFolder: params.object.isFolder,
			isBitrix24: this.isBitrix24,
		});
	};

	FolderListClass.prototype.openSlider = function(url)
	{
		BX.SidePanel.Instance.open(url, {
			allowChangeHistory: false,
		});
	};

	FolderListClass.prototype.showSettingsOnBizproc = function()
	{
		const storageId = this.storage.id;
		let activationBizProc = '';

		BX.Disk.modalWindowLoader(
			BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'showSettingsOnBizproc'),
			{
				responseType: 'json',
				postData: {
					storageId,
				},
				afterSuccessLoad: BX.delegate(function(response)
				{
					if (response.status != 'success')
					{
						response.errors = response.errors || [{}];
						BX.Disk.showModalWithStatusAction({
							status: 'error',
							message: response.errors.pop().message,
						});
					}

					if (response.statusBizProc)
					{
						moduleTasks = BX.clone(response.tasks, true);
						BX.Disk.setModuleTasks(moduleTasks);
					}

					for (const i in response.rights)
					{
						if (!response.rights.hasOwnProperty(i))
						{
							continue;
						}
						const rightsByAccessCode = response.rights[i];
						for (const j in rightsByAccessCode)
						{
							if (!rightsByAccessCode.hasOwnProperty(j))
							{
								continue;
							}

							rights[i] = {
								item: {
									id: i,
									name: showAccessCodeFullName(response.accessCodeNames[i]),
									avatar: null,
								},
								type: 'group',
								right: {
									title: rightsByAccessCode[j].TASK.TITLE,
									id: rightsByAccessCode[j].TASK.ID,
								},
							};
						}
					}
					var modalWindow = BX.Disk.modalWindow({
						modalId: 'bx-disk-detail-sharing-folder-change-right',
						title: BX.message('DISK_FOLDER_LIST_RIGHTS_TITLE_MODAL_WITH_NAME').replace('#OBJECT#', response.object.name),
						withoutWindowManager: true,
						contentClassName: '',
						contentStyle: {
							// paddingTop: '30px',
							// paddingBottom: '70px'
						},
						events: {
							onAfterPopupShow: BX.delegate(function() {
								storageNewRights = BX.clone(rights, true);
								originalRights = BX.clone(rights, true);
								detachedRights = {};

								BX.Access.Init({
									groups: { disabled: this.isBitrix24 },
								});
								for (const key in storageNewRights)
								{
									if (!storageNewRights.hasOwnProperty(key))
									
									{ continue;
									}

									storageNewRights[key].isBitrix24 = this.isBitrix24;
									BX.Disk.appendSystemRight(storageNewRights[key]);
								}

								BX.addCustomEvent('onChangeSystemRight', BX.proxy(this.onChangeSystemRight, this));
								BX.addCustomEvent('onDetachSystemRight', BX.proxy(this.onDetachSystemRight, this));

								BX.bind(BX('feed-add-post-destination-container'), 'click', BX.delegate(function(e) {
									const startValue = {};
									for (const key in storageNewRights)
									{
										if (!storageNewRights.hasOwnProperty(key))
										
										{ continue;
										}
										startValue[key] = true;
									}
									BX.Access.SetSelected(startValue);

									BX.Access.ShowForm({
										showSelected: true,
										callback: BX.delegate(function(arRights) {
											const res = [];
											for (const provider in arRights)
											{
												for (const id in arRights[provider])
												{
													res.push(arRights[provider][id]);
													this.onSelectSystemRight(arRights[provider][id], provider);
												}
											}
										}, this),
									});

									return BX.PreventDefault(e);
								}, this));
							}, this),
							onPopupClose: BX.delegate(function() {
								BX.removeCustomEvent('onChangeSystemRight', BX.proxy(this.onChangeRight, this));
							}, this),
						},
						content: [
							BX.create('div', {
								props: {
									className: 'bx-disk-popup-content',
								},
								children: [
									BX.create('table', {
										props: {
											id: 'bx-disk-popup-shared-people-list',
											className: 'bx-disk-popup-shared-people-list',
										},
										children: [
											BX.create('thead', {
												html: '<tr>'
													+ `<td class="bx-disk-popup-shared-people-list-head-col1">${BX.message('DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS_USER')}</td>`
													+ `<td class="bx-disk-popup-shared-people-list-head-col2">${BX.message('DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS')}</td>`
													+ '<td class="bx-disk-popup-shared-people-list-head-col3"></td>'
												+ '</tr>',
											}),
										],
									}),
									BX.create('div', {
										props: {
											id: 'feed-add-post-destination-container',
											className: 'feed-add-post-destination-wrap',
										},
										children: [
											BX.create('span', {
												props: {
													className: 'feed-add-post-destination-item',
												},
											}),
											BX.create('span', {
												props: {
													id: 'feed-add-post-destination-input-box',
													className: 'feed-add-destination-input-box',
												},
												style: {
													background: 'transparent',
												},
												children: [
													BX.create('input', {
														props: {
															type: 'text',
															value: '',
															id: 'feed-add-post-destination-input',
															className: 'feed-add-destination-inp',
														},
													}),
												],
											}),
											BX.create('a', {
												props: {
													href: '#',
													id: 'bx-destination-tag',
													className: 'feed-add-destination-link',
												},
												style: {
													background: 'transparent',
												},
												text: BX.message('DISK_FOLDER_LIST_SHARING_LABEL_NAME_ADD_RIGHTS_USER'),
												events: {
													click: BX.delegate(() => {}, this),
												},
											}),
										],
									}),
								],
							}),
						],
						buttons: [
							new BX.PopupWindowCustomButton({
								text: BX.message('DISK_FOLDER_LIST_BTN_SAVE'),
								className: 'ui-btn ui-btn-success',
								events: {
									click: BX.delegate(function() {
										BX.Disk.ajax({
											method: 'POST',
											dataType: 'json',
											url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'saveRightsOnObject'),
											data: {
												objectId,
												objectNewRights: storageNewRights,
												detachedRights,
											},
											onsuccess: BX.delegate((response) => {
												if (!response)
												{
													return;
												}

												if (params.object.isFolder)
												{
													response.message = BX.message('DISK_FOLDER_LIST_OK_FOLDER_RIGHTS_MODIFIED').replace('#FOLDER#', params.object.name);
												}
												else
												{
													response.message = BX.message('DISK_FOLDER_LIST_OK_FILE_RIGHTS_MODIFIED').replace('#FILE#', params.object.name);
												}

												BX.Disk.showModalWithStatusAction(response);
											}, this),
										});

										if (modalWindow)
										{
											modalWindow.close();
										}
									}, this),
								},
							}),
							new BX.PopupWindowCustomButton({
								text: BX.message('DISK_JS_BTN_CANCEL'),
								className: 'ui-btn ui-btn-link',
								events: {
									click(e)
									{
										if (modalWindow)
										{
											modalWindow.close();
										}
									},
								},
							}),
						],
					});
				}, this),
			},
		);
	};

	FolderListClass.prototype.openSlider = function(url, options)
	{
		BX.SidePanel.Instance.open(url, Object.assign({
			allowChangeHistory: false,
		}, options || {}));
	};

	FolderListClass.prototype.showSettingsOnBizproc = function()
	{
		const storageId = this.storage.id;
		let activationBizProc = '';

		BX.Disk.modalWindowLoader(
			BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'showSettingsOnBizproc'),
			{
				responseType: 'json',
				postData: {
					storageId,
				},
				afterSuccessLoad: BX.delegate(function(response)
				{
					if (response.status != 'success')
					{
						response.errors = response.errors || [{}];
						BX.Disk.showModalWithStatusAction({
							status: 'error',
							message: response.errors.pop().message,
						});
					}

					if (response.statusBizProc)
					{
						activationBizProc = 'checked';
					}

					BX.Disk.modalWindow({
						modalId: 'bx-disk-settings-bizproc',
						title: BX.message('DISK_FOLDER_LIST_BIZPROC_TITLE_MODAL'),
						contentClassName: '',
						events: {},
						content: [
							BX.create('table', {
								html: `<tr><td><label for="activationBizProc">${BX.message('DISK_FOLDER_LIST_BIZPROC_LABEL')}</label></td>`
								+ `<td><input type="checkbox" id="activationBizProc" ${activationBizProc} /></td>`
								+ '</tr>',
							}),
						],
						buttons: [
							new BX.PopupWindowCustomButton({
								text: BX.message('DISK_FOLDER_LIST_BTN_SAVE'),
								className: 'ui-btn ui-btn-success',
								events: {
									click: BX.delegate(function() {
										BX.Disk.ajax({
											method: 'POST',
											dataType: 'json',
											url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'saveSettingsOnBizproc'),
											data: {
												storageId,
												activationBizproc: BX('activationBizProc').checked ? 1 : 0,
											},
											onsuccess: BX.delegate((response) => {
												if (!response)
												{
													return;
												}

												if (response.status == 'success')
												{
													BX.Disk.showModalWithStatusAction(response);
												}
												else
												{
													response.errors = response.errors || [{}];
													BX.Disk.showModalWithStatusAction({
														status: 'error',
														message: response.errors.pop().message,
													});
												}
												location.reload();
											}, this),
										});
									}, this),
								},
							}),
							new BX.PopupWindowCustomButton({
								text: BX.message('DISK_JS_BTN_CANCEL'),
								className: 'ui-btn ui-btn-link',
								events: {
									click(e)
									{
										BX.PopupWindowManager.getCurrentPopup().destroy();
									},
								},
							}),
						],

					});
				}, this),
			},
		);
	};

	FolderListClass.prototype.openWindowForSelectDocumentService = function()
	{
		BX.Disk.InformationPopups.openWindowForSelectDocumentService({});
	};

	FolderListClass.prototype.showHiddenContent = function(el)
	{
		el.style.display = (el.style.display == 'none') ? 'block' : 'none';
	};

	FolderListClass.prototype.hide = function(el)
	{
		if (!el.getAttribute('displayOld'))
		{
			el.setAttribute('displayOld', el.style.display);
		}
		el.style.display = 'none';
	};

	FolderListClass.prototype.showNetworkDriveConnect = function(params)
	{
		params = params || {};
		const link = params.link;
		const showHiddenContent = this.showHiddenContent;
		const hide = this.hide;
		showHiddenContent(BX('bx-disk-network-drive-full'));

		this.showAirMessageBox({
			title: BX.message('DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE'),
			message: BX.create('div', {
				style: {
					padding: '0 24px 0',
				},
				children: [
					BX.create('label', {
						text: `${BX.message('DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE_DESCR_MODAL')} :`,
						props: {
							className: 'bx-disk-popup-label',
						},
						attrs: {
							for: 'disk-get-network-drive-link',
						},
					}),
					BX.create('input', {
						style: {
							marginTop: '10px',
						},
						props: {
							id: 'disk-get-network-drive-link',
							className: 'bx-disk-popup-input',
							type: 'text',
							value: link,
						},
					}),
					BX('bx-disk-network-drive-full'),
				],
			}),
			popupOptions: {
				events: {
					onAfterPopupShow() {
						const inputLink = BX('disk-get-network-drive-link');
						BX.focus(inputLink);
						inputLink.setSelectionRange(0, inputLink.value.length);
					},
					onPopupClose() {
						hide(BX('bx-disk-network-drive'));
						const networkDriveLink = BX('bx-disk-network-drive-link');
						if (networkDriveLink)
						{
							networkDriveLink.setAttribute('aria-expanded', 'false');
						}
						hide(BX('bx-disk-network-drive-full'));
						document.body.appendChild(BX('bx-disk-network-drive-full'));
						this.destroy();
					},
				},
			},
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: BX.UI.AirButtonStyle.PLAIN_NO_ACCENT,
				});
				cancelButton.setText(BX.message('DISK_JS_BTN_CLOSE'));
				cancelButton.setWide(true);

				return [cancelButton];
			},
		});
		if (BX('bx-disk-network-drive-secure-label'))
		{
			hide(BX.findChildByClassName(BX('bx-disk-show-network-drive-connect'), 'bx-disk-popup-label'));
			hide(BX.findChildByClassName(BX('bx-disk-show-network-drive-connect'), 'bx-disk-popup-input'));
		}
	};

	FolderListClass.prototype.onCreateExtendedFolder = function() {
		this.showCreateFolderWithSharing({});
	};

	FolderListClass.prototype.showCreateFolderWithSharing = function()
	{
		entityToNewShared = {};
		storageNewRights = {};
		const storageId = this.storage.id;
		const rights = {};

		BX.Disk.modalWindowLoader(
			BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'showCreateFolderWithSharingInCommon'),
			{
				id: `folder_list_rights_detail_storage_${storageId}`,
				responseType: 'json',
				postData: {
					storageId,
				},
				afterSuccessLoad: BX.delegate(function(response)
				{
					if (response.status != 'success')
					{
						response.errors = response.errors || [{}];
						BX.Disk.showModalWithStatusAction({
							status: 'error',
							message: response.errors.pop().message,
						});
					}

					if (BX.Disk.isEmptyObject(moduleTasks))
					{
						moduleTasks = BX.clone(response.tasks, true);
						BX.Disk.setModuleTasks(moduleTasks);
					}

					for (const i in response.rights)
					{
						if (!response.rights.hasOwnProperty(i))
						{
							continue;
						}
						const rightsByAccessCode = response.rights[i];
						for (const j in rightsByAccessCode)
						{
							if (!rightsByAccessCode.hasOwnProperty(j))
							{
								continue;
							}

							rights[i] = {
								detachOnly: true,
								item: {
									id: i,
									name: response.accessCodeNames[i].name,
									avatar: null,
								},
								type: 'group',
								right: {
									title: rightsByAccessCode[j].TASK.TITLE,
									id: rightsByAccessCode[j].TASK.ID,
								},
							};
						}
					}

					BX.Disk.modalWindow({
						modalId: 'bx-disk-detail-sharing-create-folder',
						title: BX.message('DISK_FOLDER_LIST_CREATE_FOLDER_MODAL'),
						contentClassName: '',
						contentStyle: {},
						events: {
							onAfterPopupShow: BX.delegate(function() {
								BX.focus(BX('disk-new-create-filename'));
								storageNewRights = BX.clone(rights, true);

								for (const i in rights)
								{
									if (!rights.hasOwnProperty(i))
									{
										continue;
									}
									BX.Disk.appendRight(rights[i]);
								}

								BX.addCustomEvent('onChangeRightOfSharing', BX.proxy(this.onChangeRightOfSharing, this));
								BX.addCustomEvent('onChangeRight', BX.proxy(this.onChangeRight, this));
								BX.addCustomEvent('onDetachRight', BX.proxy(this.onDetachRight, this));

								BX.SocNetLogDestination.init({
									name: this.destFormName,
									searchInput: BX('feed-add-post-destination-input'),
									bindMainPopup: { node: BX('feed-add-post-destination-container'), offsetTop: '5px', offsetLeft: '15px' },
									bindSearchPopup: { node: BX('feed-add-post-destination-container'), offsetTop: '5px', offsetLeft: '15px' },
									callback: {
										select: BX.proxy(this.onSelectDestination, this),
										unSelect: BX.proxy(this.onUnSelectDestination, this),
										openDialog: BX.proxy(this.onOpenDialogDestination, this),
										closeDialog: BX.proxy(this.onCloseDialogDestination, this),
										openSearch: BX.proxy(this.onOpenSearchDestination, this),
										closeSearch: BX.proxy(this.onCloseSearchDestination, this),
									},
									items: response.destination.items,
									itemsLast: response.destination.itemsLast,
									itemsSelected: response.destination.itemsSelected,
								});

								const BXSocNetLogDestinationFormName = this.destFormName;
								BX.bind(BX('feed-add-post-destination-container'), 'click', (e) => { BX.SocNetLogDestination.openDialog(BXSocNetLogDestinationFormName); BX.PreventDefault(e);
								});
								BX.bind(BX('feed-add-post-destination-input'), 'keyup', BX.proxy(this.onKeyUpDestination, this));
								BX.bind(BX('feed-add-post-destination-input'), 'keydown', BX.proxy(this.onKeyDownDestination, this));
							}, this),
							onPopupClose: BX.delegate(() => {
								if (BX.SocNetLogDestination && BX.SocNetLogDestination.isOpenDialog())
								{
									BX.SocNetLogDestination.closeDialog();
								}

								BX.proxy_context.destroy();
							}, this),
							onPopupDestroy: BX.delegate(function() {
								BX.removeCustomEvent('onChangeRightOfSharing', BX.proxy(this.onChangeRightOfSharing, this));
								BX.removeCustomEvent('onChangeRight', BX.proxy(this.onChangeRight, this));
								BX.removeCustomEvent('onDetachRight', BX.proxy(this.onDetachRight, this));
							}, this),
						},
						content: [
							BX.create('div', {
								props: {
									className: 'bx-disk-popup-content-small',
								},
								children: [
									BX.create('label', {
										props: {
											className: 'bx-disk-popup-label',
											for: 'disk-new-create-filename',
										},
										children: [
											BX.create('span', {
												props: {
													className: 'req',
												},
												text: '*',
											}),
											BX.message('DISK_FOLDER_LIST_LABEL_NAME_CREATE_FOLDER'),
										],
									}),
									BX.create('input', {
										props: {
											id: 'disk-new-create-filename',
											className: 'bx-disk-popup-input',
											type: 'text',
											value: '',
										},
										style: {
											fontSize: '16px',
											marginTop: '10px',
										},
									}),
								],
							}),
							BX.create('div', {
								props: {
									className: 'bx-disk-popup-content',
								},
								children: [
									BX.create('table', {
										props: {
											id: 'bx-disk-popup-shared-people-list',
											className: 'bx-disk-popup-shared-people-list',
										},
										children: [
											BX.create('thead', {
												html: '<tr>'
													+ `<td class="bx-disk-popup-shared-people-list-head-col1">${BX.message('DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS_USER')}</td>`
													+ `<td class="bx-disk-popup-shared-people-list-head-col2">${BX.message('DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS')}</td>`
													+ '<td class="bx-disk-popup-shared-people-list-head-col3"></td>'
												+ '</tr>',
											}),
										],
									}),
									BX.create('div', {
										props: {
											id: 'feed-add-post-destination-container',
											className: 'feed-add-post-destination-wrap',
										},
										children: [
											BX.create('span', {
												props: {
													className: 'feed-add-post-destination-item',
												},
											}),
											BX.create('span', {
												props: {
													id: 'feed-add-post-destination-input-box',
													className: 'feed-add-destination-input-box',
												},
												style: {
													background: 'transparent',
												},
												children: [
													BX.create('input', {
														props: {
															type: 'text',
															value: '',
															id: 'feed-add-post-destination-input',
															className: 'feed-add-destination-inp',
														},
													}),
												],
											}),
											BX.create('a', {
												props: {
													href: '#',
													id: 'bx-destination-tag',
													className: 'feed-add-destination-link',
												},
												style: {
													background: 'transparent',
												},
												text: BX.message('DISK_FOLDER_LIST_SHARING_LABEL_NAME_ADD_RIGHTS_USER'),
												events: {
													click: BX.delegate(() => {}, this),
												},
											}),
										],
									}),
								],
							}),
						],
						buttons: [
							new BX.PopupWindowCustomButton({
								text: BX.message('DISK_FOLDER_LIST_BTN_SAVE'),
								className: 'ui-btn ui-btn-success',
								events: {
									click: BX.delegate(function() {
										const newName = BX('disk-new-create-filename').value;
										if (!newName)
										{
											BX.focus(BX('disk-new-create-filename'));

											return;
										}

										BX.Disk.ajax({
											method: 'POST',
											dataType: 'json',
											url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'createFolderWithSharing'),
											data: {
												name: newName,
												storageId,
												storageNewRights: storageNewRights || {},
												entityToNewShared: entityToNewShared || {},
											},
											onsuccess: BX.delegate((response) => {
												if (!response)
												{
													return;
												}
												BX.Disk.showModalWithStatusAction(response);
												if (response.status && response.status == 'success')
												{
													window.document.location = BX.Disk.getUrlToShowObjectInGrid(response.folder.id);
												}
											}, this),
										});

										BX.PopupWindowManager.getCurrentPopup().close();
									}, this),
								},
							}),
							new BX.PopupWindowCustomButton({
								text: BX.message('DISK_JS_BTN_CANCEL'),
								className: 'ui-btn ui-btn-link',
								events: {
									click(e)
									{
										BX.PopupWindowManager.getCurrentPopup().destroy();
									},
								},
							}),
						],
					});
				}, this),
			},
		);
	};

	FolderListClass.prototype.onSelectSystemRight = function(item)
	{
		const accessCode = BX.Disk.Rights.getAccessCodeByItem(item);
		if (!accessCode || storageNewRights[accessCode])
		{
			return;
		}

		isChangedRights = true;
		// A recipient taken back before the save must leave no detach behind: the server turns it into a
		// negative right on the same pair, and uniqualizeRightsOnObject drops both records. Its own
		// entry comes back with it, so the level the recipient had is not silently reset to the default.
		const detachedRight = detachedRights[accessCode];
		delete detachedRights[accessCode];

		storageNewRights[accessCode] = detachedRight || {
			item: {
				avatar: null,
				id: accessCode,
				name: item.getTitle(),
			},
			type: 'user', // todo fix nd actualize this. May be groups, users, departments, etc.
			right: 'read',
			isBitrix24: this.isBitrix24,
		};

		BX.Disk.appendSystemRight(storageNewRights[accessCode]);
		announceRightsChange('DISK_FOLDER_LIST_RIGHTS_ANNOUNCE_ADDED', item);
	};

	FolderListClass.prototype.onSelectRightDestination = function(item, type, search)
	{
		storageNewRights[item.id] = storageNewRights[item.id] || {};

		storageNewRights[item.id] = {
			item,
			type,
			right: storageNewRights[item.id].right || {},
		};

		BX.Disk.appendRight({
			destFormName: this.destFormName,
			item,
			type,
			right: storageNewRights[item.id].right,
		});
	};

	FolderListClass.prototype.onUnSelectRightDestination = function(item, type, search)
	{
		const entityId = item.id;

		delete storageNewRights[entityId];

		const child = BX.findChild(BX('bx-disk-popup-shared-people-list'), { attribute: { 'data-dest-id': `${String(entityId)}` } }, true);
		if (child)
		{
			BX.remove(child);
		}
	};

	FolderListClass.prototype.onChangeSystemRight = function(entityId, task)
	{
		if (storageNewRights[entityId])
		{
			isChangedRights = true;
			storageNewRights[entityId].right = {
				id: task.ID,
				title: task.TITLE,
			};
		}
	};

	FolderListClass.prototype.onDetachSystemRight = function(entityId)
	{
		if (storageNewRights[entityId])
		{
			isChangedRights = true;
			detachedRights[entityId] = storageNewRights[entityId];

			delete storageNewRights[entityId];
		}
	};

	FolderListClass.prototype.onChangeRight = function(entityId, task)
	{
		if (storageNewRights[entityId])
		{
			storageNewRights[entityId].right = {
				id: task.ID,
				title: task.TITLE,
			};
		}
	};

	FolderListClass.prototype.onDetachRight = function(entityId)
	{
		if (storageNewRights[entityId])
		{
			delete storageNewRights[entityId];
		}
	};

	FolderListClass.prototype.onSelectDestination = function(item, type, search)
	{
		entityToNewShared[item.id] = entityToNewShared[item.id] || {};
		BX.Disk.appendNewShared({
			destFormName: this.destFormName,
			item,
			type,
			right: entityToNewShared[item.id].right,
		});

		entityToNewShared[item.id] = {
			item,
			type,
			right: entityToNewShared[item.id].right || 'disk_access_read',
		};
	};

	FolderListClass.prototype.onUnSelectDestination = function(item, type, search)
	{
		const entityId = item.id;

		delete entityToNewShared[entityId];

		const child = BX.findChild(BX('bx-disk-popup-shared-people-list'), { attribute: { 'data-dest-id': `${String(entityId)}` } }, true);
		if (child)
		{
			BX.remove(child);
		}
	};

	FolderListClass.prototype.onChangeRightOfSharing = function(entityId, taskName)
	{
		if (entityToNewShared[entityId])
		{
			entityToNewShared[entityId].right = taskName;
		}
	};

	FolderListClass.prototype.onOpenDialogDestination = function()
	{
		BX.style(BX('feed-add-post-destination-input-box'), 'display', 'inline-block');
		BX.style(BX('bx-destination-tag'), 'display', 'none');
		BX.focus(BX('feed-add-post-destination-input'));
		if (BX.SocNetLogDestination.popupWindow)

		{ BX.SocNetLogDestination.popupWindow.adjustPosition({ forceTop: true });
		}
	};

	FolderListClass.prototype.onCloseDialogDestination = function()
	{
		const input = BX('feed-add-post-destination-input');
		if (!BX.SocNetLogDestination.isOpenSearch() && input && input.value.length <= 0)
		{
			BX.style(BX('feed-add-post-destination-input-box'), 'display', 'none');
			BX.style(BX('bx-destination-tag'), 'display', 'inline-block');
		}
	};

	FolderListClass.prototype.onOpenSearchDestination = function()
	{
		if (BX.SocNetLogDestination.popupSearchWindow)

		{ BX.SocNetLogDestination.popupSearchWindow.adjustPosition({ forceTop: true });
		}
	};

	FolderListClass.prototype.onCloseSearchDestination = function()
	{
		const input = BX('feed-add-post-destination-input');
		if (!BX.SocNetLogDestination.isOpenSearch() && input && input.value.length > 0)
		{
			BX.style(BX('feed-add-post-destination-input-box'), 'display', 'none');
			BX.style(BX('bx-destination-tag'), 'display', 'inline-block');
			BX('feed-add-post-destination-input').value = '';
		}
	};

	FolderListClass.prototype.onKeyDownDestination = function(event)
	{
		const BXSocNetLogDestinationFormName = this.destFormName;
		if (event.keyCode == 8 && BX('feed-add-post-destination-input').value.length <= 0)
		{
			BX.SocNetLogDestination.sendEvent = false;
			BX.SocNetLogDestination.deleteLastItem(BXSocNetLogDestinationFormName);
		}

		return true;
	};

	FolderListClass.prototype.onKeyUpDestination = function(event)
	{
		const BXSocNetLogDestinationFormName = this.destFormName;
		if (event.keyCode == 16 || event.keyCode == 17 || event.keyCode == 18 || event.keyCode == 20 || event.keyCode == 244 || event.keyCode == 224 || event.keyCode == 91)

		{ return false;
		}

		if (event.keyCode == 13)
		{
			BX.SocNetLogDestination.selectFirstSearchItem(BXSocNetLogDestinationFormName);

			return BX.PreventDefault(event);
		}

		if (event.keyCode == 27)
		{
			BX('feed-add-post-destination-input').value = '';
		}
		else
		{
			BX.SocNetLogDestination.search(BX('feed-add-post-destination-input').value, true, BXSocNetLogDestinationFormName);
		}

		if (BX.SocNetLogDestination.sendEvent && BX.SocNetLogDestination.isOpenDialog())

		{ BX.SocNetLogDestination.closeDialog();
		}

		if (event.keyCode == 8)
		{
			BX.SocNetLogDestination.sendEvent = true;
		}

		return BX.PreventDefault(event);
	};

	FolderListClass.prototype.resolveSearchHost = function()
	{
		const gridContainer = this.commonGrid.getContainer();
		const host = gridContainer.closest('.bx-disk-interface-filelist') || gridContainer;
		BX.addClass(host, 'bx-disk-interface-filelist-search-host');

		return host;
	};

	FolderListClass.prototype.beginSearchSession = function(folder)
	{
		this.cancelSearchSession();

		const session = {
			id: ++this.searchSessionId,
			folderId: folder.id,
			host: this.resolveSearchHost(),
			faded: false,
			incomplete: false,
			loader: null,
			loaderWrapper: null,
		};

		this.activeSearchSession = session;
		if (this.searchResultsStreamingEnabled)
		{
			// the list that searches over this grid: a reload of an action reaches it through the grid
			this.commonGrid.searchOwner = this;
			searchingListsByGridId.set(this.gridId, this);
		}
		BX.addClass(session.host, 'disk-running-filter');

		return session;
	};

	FolderListClass.prototype.cancelSearchSession = function(clearLoading = true)
	{
		const session = this.activeSearchSession;
		this.activeSearchSession = null;
		this.privateSharingSearchSources = [];
		// a cancelled search is not started again by a reload that was waiting for it
		this.searchRestart = null;
		this.searchGeneration = (this.searchGeneration || 0) + 1;
		this.tearDownSearchSession(session, clearLoading);
	};

	/**
	 * The search of this listing is to be started again once the action that changed it has redrawn
	 * the list. A new filter, a reset, a navigation or the next update cancels it first.
	 */
	FolderListClass.prototype.rememberSearchRestart = function(details = {})
	{
		this.searchRestart = {
			...details,
			generation: this.searchGeneration,
			folderId: BX.Disk.Page.getFolder()?.id,
			path: window.location.pathname,
		};

		return this.searchRestart;
	};

	/**
	 * Called by the grid for a reload: one that keeps the listing of a running search cancels the search
	 * and is followed by a new one. The search reloads and the private sharing refresh are its own.
	 */
	FolderListClass.prototype.takeSearchRestart = function(url, data)
	{
		const session = this.activeSearchSession;
		if (!session || session.requestData === data)
		{
			return null;
		}

		const focus = BX.type.isStringFilled(url) && url.includes('action=showObjectInGrid');
		if (BX.type.isStringFilled(url) && (!focus || /[?&]resetFilter=/.test(url)))
		{
			return null;
		}

		this.cancelSearchSession();

		return this.rememberSearchRestart({ focus });
	};

	FolderListClass.prototype.restartSearch = function(restart, responseUrl = null)
	{
		if (!restart || this.searchRestart !== restart || this.searchGeneration !== restart.generation)
		{
			return;
		}
		this.searchRestart = null;

		const folder = BX.Disk.Page.getFolder();
		if (!folder || folder.id !== restart.folderId || window.location.pathname !== restart.path)
		{
			return;
		}

		// showObjectInGrid lists the parent of the object: only the same listing is searched again,
		// another or an unknown one is a navigation
		if (restart.focus && !isSameListingPath(responseUrl, restart.path))
		{
			return;
		}

		if (!this.needRunFilterUnderLinks())
		{
			return;
		}

		if (restart.rereadSources)
		{
			delete _getSymlinksUnderObjectId[folder.id];
		}

		folder.link = window.location.pathname.toString();
		const session = this.beginSearchSession(folder);
		this.holdTileFocus(session, restart.focusObjectId ?? null);
		this.searchUnderLinks(session, folder);
	};

	/**
	 * Whether the search is still to be started again by this marker: a new filter, a navigation or a cancel
	 * takes it away, and the answer of the reload it waited for belongs to a listing that is gone.
	 */
	FolderListClass.prototype.isSearchRestartCurrent = function(restart)
	{
		return Boolean(restart) && this.searchRestart === restart && this.searchGeneration === restart.generation;
	};

	// The searching lists of the page by the id of their grid: a card of the tile reaches its list through it.
	const searchingListsByGridId = new Map();

	/**
	 * A card of the tile renames its object by a request of its own that the list does not see. A connected
	 * folder of a running search may answer with the old name, before or after the search ends, so the search
	 * is started anew once the renaming is done. Returns what the card calls then, or null when no search
	 * is running.
	 */
	FolderListClass.watchTileRename = function(item)
	{
		const list = item.gridTile ? searchingListsByGridId.get(item.gridTile.getId()) : null;
		if (!list?.activeSearchSession || list.commonGrid.instance !== item.gridTile)
		{
			return null;
		}

		const renaming = {
			generation: list.searchGeneration,
			path: window.location.pathname,
			isFolder: item.isFolder === true,
			objectId: item.getId(),
		};

		return () => list.onTileObjectRenamed(renaming);
	};

	FolderListClass.prototype.onTileObjectRenamed = function(renaming)
	{
		// The renaming belongs to the search it was made in, whether that one is still running or has ended
		// on its own. A new filter, a navigation or a cancel moves the generation on: that is another search.
		if (this.searchGeneration !== renaming.generation || window.location.pathname !== renaming.path)
		{
			return;
		}

		if (renaming.isFolder)
		{
			// the connected folders under a renamed folder are at other addresses now
			delete _getSymlinksUnderObjectId[BX.Disk.Page.getFolder()?.id];
		}
		// the keyboard of the renaming is kept on its object across the restart (holdTileFocus)
		const focusObjectId = this.isTileTitleFocused(renaming.objectId) ? renaming.objectId : null;
		this.cancelSearchSession();
		this.commonGrid.reload(null, null, { searchRestart: this.rememberSearchRestart({ focusObjectId }) });
	};

	/**
	 * Whether the keyboard focus is on the title of a card of the object, where the renaming leaves it; an object
	 * found through two folders has two cards. Another control the user has moved to, on the same card too, is theirs.
	 */
	FolderListClass.prototype.isTileTitleFocused = function(objectId)
	{
		const focused = document.activeElement;
		if (!objectId || !this.commonGrid.isTile() || !BX.type.isElementNode(focused))
		{
			return false;
		}

		return (this.commonGrid.instance.items || []).some((item) => (
			String(item.getId()) === String(objectId) && item.item?.titleLink === focused
		));
	};

	/**
	 * The restart that follows a renaming redraws the tile and takes the focused title away with its card.
	 * The keyboard goes back to a title of the same object as soon as one is on the page: right after the
	 * redraw or with a later portion of the restarted search. A key, a pointer or a focus of the user ends
	 * the wait, and so does the end of the session, so a card that comes late never takes the focus.
	 */
	FolderListClass.prototype.holdTileFocus = function(session, objectId)
	{
		if (!session || !objectId || !this.commonGrid.isTile())
		{
			return;
		}

		const events = ['keydown', 'pointerdown', 'focusin'];
		const hold = {
			objectId,
			release: () => {
				events.forEach((type) => document.removeEventListener(type, hold.release, true));
				if (session.tileFocus === hold)
				{
					session.tileFocus = null;
				}
			},
		};
		session.tileFocus = hold;
		events.forEach((type) => document.addEventListener(type, hold.release, true));

		this.restoreTileFocus(session);
	};

	FolderListClass.prototype.restoreTileFocus = function(session)
	{
		const hold = session?.tileFocus;
		if (!hold || !this.isCurrentSearchSession(session))
		{
			return;
		}

		const focused = document.activeElement;
		if (BX.type.isElementNode(focused) && focused !== document.body && document.contains(focused))
		{
			// the focus is on a control the user can see: it is theirs
			hold.release();

			return;
		}

		const target = this.getTileFocusTarget(hold.objectId);
		if (target)
		{
			hold.release();
			target.focus();
		}
	};

	FolderListClass.prototype.isGridRowChangeRequest = function(data)
	{
		if (!BX.type.isPlainObject(data))
		{
			return false;
		}

		if (data.FIELDS)
		{
			return true;
		}

		const options = BX.type.isFunction(this.commonGrid.instance?.getUserOptions)
			? this.commonGrid.instance.getUserOptions()
			: null
		;

		return Boolean(options && data.action && data.action === options.getAction('GRID_UPDATE_ROW'));
	};

	function isSameListingPath(url, path)
	{
		if (!BX.type.isStringFilled(url))
		{
			return false;
		}

		const normalize = (value) => decodeURIComponent(value).replace(/\/+$/, '');

		try
		{
			return normalize(new URL(url, window.location.href).pathname) === normalize(path);
		}
		catch
		{
			// a malformed address names no listing that is known
			return false;
		}
	}

	FolderListClass.prototype.finishSearchSession = function(session, succeeded)
	{
		if (!this.isCurrentSearchSession(session))
		{
			return;
		}

		this.activeSearchSession = null;
		if (this.privateSharingPending)
		{
			this.privateSharingFullCycle = true;
		}
		this.schedulePrivateSharingRefresh();
		this.tearDownSearchSession(session);

		if (succeeded === true && session.progressAnnounced)
		{
			announceSearchState(BX.message('DISK_FOLDER_LIST_SEARCH_CONNECTED_DONE_ARIA'));
		}
	};

	FolderListClass.prototype.isCurrentSearchSession = function(session)
	{
		return Boolean(
			session
			&& this.activeSearchSession
			&& this.activeSearchSession.id === session.id,
		);
	};

	FolderListClass.prototype.tearDownSearchSession = function(session, clearLoading = true)
	{
		if (!session)
		{
			return;
		}

		session.tileFocus?.release();
		this.removeSearchProcessInConnectedFolders(session);
		BX.removeClass(session.host, 'disk-running-filter');

		// only the search before SearchResultsStreaming fades an empty list; a request of the grid that
		// cancels it keeps the fade of its own
		if (session.faded)
		{
			session.faded = false;
			if (clearLoading)
			{
				this.commonGrid.unFade();
			}
		}

		this.restoreTileEmptyState();
	};

	FolderListClass.prototype.restoreTileEmptyState = function()
	{
		if (!this.commonGrid.countItems() && this.commonGrid.isTile())
		{
			this.commonGrid.instance.removeEmptyBlock();
			this.commonGrid.instance.setMinHeightContainer();
			this.commonGrid.instance.appendEmptyBlock();
		}
	};

	/**
	 * The loader of the connected folders: below the results, in the flow of the list, busy itself.
	 * The list with its results stays free to use.
	 */
	FolderListClass.prototype.showSearchProcessInConnectedFolders = function(session)
	{
		if (!this.searchResultsStreamingEnabled)
		{
			this.showSearchOverlayInConnectedFolders(session);

			return;
		}

		const resolvedHost = this.resolveSearchHost();
		const searchSession = session || this.activeSearchSession;
		if (!this.isCurrentSearchSession(searchSession) || searchSession.loader)
		{
			return;
		}

		const host = searchSession.host || resolvedHost;
		const spinner = BX.create('div', {
			props: {
				className: 'bx-disk-interface-filelist-loader-container',
			},
		});
		searchSession.loader = BX.create('div', {
			props: {
				className: 'bx-disk-interface-filelist-loader bx-disk-interface-filelist-loader--progressive',
			},
			attrs: {
				'data-testid': 'disk-search-results-loading',
				'aria-busy': 'true',
			},
			children: [
				spinner,
				BX.create('div', {
					props: {
						className: 'bx-disk-interface-filelist-loader-text',
					},
					text: BX.message('DISK_FOLDER_LIST_SEARCH_LOADING'),
				}),
			],
		});

		// the spinner of main.loader; without it the text alone tells the search goes on
		if (BX.type.isFunction(BX.Loader))
		{
			new BX.Loader({ size: 24, mode: 'inline' }).show(spinner);
		}
		BX.append(searchSession.loader, host);

		if (!searchSession.progressAnnounced)
		{
			announceSearchState(BX.message('DISK_FOLDER_LIST_SEARCH_LOADING'));
			searchSession.progressAnnounced = true;
		}
	};

	/**
	 * The overlay before SearchResultsStreaming: the big loader with the label over the whole list, which is
	 * busy meanwhile.
	 */
	FolderListClass.prototype.showSearchOverlayInConnectedFolders = function(session)
	{
		const resolvedHost = this.resolveSearchHost();
		const searchSession = session || this.activeSearchSession;
		if (!this.isCurrentSearchSession(searchSession) || searchSession.loader)
		{
			return;
		}

		const host = searchSession.host || resolvedHost;
		searchSession.loader = BX.create('div', {
			props: {
				className: 'bx-disk-interface-filelist-loader',
			},
			children: [
				BX.create('div', {
					props: {
						className: 'bx-disk-interface-filelist-loader-wrapper',
					},
					children: [
						searchSession.loaderWrapper = BX.create('div', {
							props: {
								className: 'bx-disk-interface-filelist-loader-container',
							},
						}),
						BX.create('div', {
							props: {
								className: 'bx-disk-interface-filelist-loader-text',
							},
							text: BX.message('DISK_FOLDER_LIST_SEARCH_PROGRESS_LABEL'),
						}),
					],
				}),
			],
		});

		const loader = new BX.Loader({ size: 170 });

		loader.show(searchSession.loaderWrapper);
		BX.append(searchSession.loader, host);

		if (!searchSession.progressAnnounced)
		{
			announceSearchState(BX.message('DISK_FOLDER_LIST_SEARCH_PROGRESS_LABEL'));
			searchSession.progressAnnounced = true;
		}

		host.setAttribute('aria-busy', 'true');
		searchSession.busyNode = host;
	};

	// the loader of either search, with the busy list of the overlay
	FolderListClass.prototype.removeSearchProcessInConnectedFolders = function(session)
	{
		const searchSession = session;
		if (!searchSession || !searchSession.loader)
		{
			return;
		}

		if (searchSession.loader.parentNode)
		{
			BX.remove(searchSession.loader);
		}

		searchSession.loader = null;
		searchSession.loaderWrapper = null;

		if (searchSession.busyNode)
		{
			searchSession.busyNode.removeAttribute('aria-busy');
			searchSession.busyNode = null;
		}
	};

	// the search keeps working without the announcer: it is only loaded through ui.action-panel
	function announceSearchState(text)
	{
		const announcer = BX.UI && BX.UI.Accessibility && BX.UI.Accessibility.LiveAnnouncer;
		if (announcer && BX.type.isFunction(announcer.announce))
		{
			announcer.announce(text, 'polite');
		}
	}

	return FolderListClass;
})();

(function() {
	'use strict';

	/**
	 * @namespace BX.Disk.Model.FolderList
	 */
	BX.namespace('BX.Disk.Model.FolderList');

	/**
	 *
	 * @param {object} parameters
	 * @extends {BX.Disk.Model.Item}
	 * @constructor
	 */
	BX.Disk.Model.FolderList.SearchProgress = function(parameters)
	{
		BX.Disk.Model.Item.apply(this, arguments);

		this.templateId = 'search-progress';
	};

	BX.Disk.Model.FolderList.SearchProgress.prototype =	{
		__proto__: BX.Disk.Model.Item.prototype,
		constructor: BX.Disk.Model.FolderList.SearchProgress,

		isTimeToShow()
		{
			return this.state.total > 0 && this.state.total !== this.state.current;
		},

		getDefaultStateValues()
		{
			return {
				isTimeToShow: this.isTimeToShow.bind(this),
			};
		},
	};

	BX.Disk.Model.FolderList.CommonGrid = function(parameters)
	{
		this.instance = parameters.instance;
		this.getReloadUrl = parameters.getReloadUrl;
		this.firstTilePage = this.isTile() ? Number(this.instance.navigation.currentPage) || 1 : 1;
		this.internalRemoval = false;
	};

	BX.Disk.Model.FolderList.CommonGrid.prototype =	{
		constructor: BX.Disk.Model.FolderList.CommonGrid,

		getId()
		{
			return this.instance.getId();
		},

		isGrid()
		{
			return !this.isTile();
		},

		isTile()
		{
			return BX.TileGrid.Grid && (this.instance instanceof BX.TileGrid.Grid);
		},

		getContainer()
		{
			return this.instance.getContainer();
		},

		fade()
		{
			if (this.isGrid())
			{
				this.instance.tableFade();
			}
			else
			{
				this.instance.setFadeContainer();
				this.instance.getLoader();
				this.instance.showLoader();
			}
		},

		unFade()
		{
			if (this.isGrid())
			{
				this.instance.tableUnfade();
			}
			else
			{
				this.instance.getLoader().hide();
				this.instance.unSetFadeContainer();
			}
		},

		getActionKey()
		{
			return (`action_button_${this.instance.getId()}`);
		},

		getSelectedIds()
		{
			if (this.isGrid())
			{
				return this.instance.getRows().getSelectedIds();
			}

			return this.instance.getSelectedItems().map((item) => {
				return item.getId();
			});
		},

		canDownloadSelectedItems()
		{
			if (this.isGrid())
			{
				return this.instance.getRows().getSelected().every((row) => {
					return ['1', 'true'].includes(row?.node?.dataset?.canDownload);
				});
			}

			return this.instance.getSelectedItems().every((item) => item.canDownload === true);
		},

			getSelectedUniqueCodes()
			{
				if (this.isGrid())
				{
					return this.getSelectedIds()
						.map(id => {
							const row = this.instance.getRows().getById(id);

							return row?.node?.dataset?.uniqueCode;
						})
						.filter(uniqueCode => BX.type.isStringFilled(uniqueCode))
					;
				}

				return this.instance.getSelectedItems()
					.map(item => item.uniqueCode)
					.filter(uniqueCode => BX.type.isStringFilled(uniqueCode))
				;
			},

		getIds()
		{
			if (this.isGrid())
			{
				return this.instance.getRows().getBodyChild().map((row) => {
					return row.getId();
				});
			}

			return this.instance.items.map((item) => {
				return item.id;
			});
		},

		countItems()
		{
			if (this.isGrid())
			{
				return this.instance.getRows().getBodyChild().length;
			}

			return this.instance.countItems();
		},

		reload(url, data, options = {})
		{
			data = data || {};
			const reloadUrl = !url && this.getReloadUrl && (this.isGrid() || options.sharingRefresh)
				? this.getReloadUrl(data) : url || undefined;
			// A reload of an action during a search keeps the listing: the search starts again after it.
			const searchRestart = options.sharingRefresh
				? null
				: options.searchRestart || this.searchOwner?.takeSearchRestart(url, data) || null
			;
			const ownRequest = Boolean(options.sharingRefresh || searchRestart);
			if (ownRequest)
			{
				this.privateSharingRequestData = data;
			}

			if (this.isGrid())
			{
				const promise = new BX.Promise();
				const instance = this.instance;
				let settled = false;
				let watchdog = null;
				let searchRows = [];
				const finish = (successful, result) => {
					if (settled)
					{
						return;
					}
					settled = true;
					clearTimeout(watchdog);
					if (this.cancelPrivateSharingReload === cancel)
					{
						this.cancelPrivateSharingReload = null;
						this.privateSharingRequestData = null;
					}

					if (successful)
					{
						promise.fulfill(result === undefined ? true : result);
						this.searchOwner?.restartSearch(searchRestart, searchRestart?.responseUrl);
					}
					else
					{
						promise.reject(result);
					}
				};

				const cancel = (clearLoading = true) => {
					if (clearLoading)
					{
						instance.tableUnfade();
						if (searchRestart)
						{
							instance.enableCheckAllCheckboxes();
						}
					}

					finish(false, { reason: 'sharing-refresh-cancelled' });
				};

				if (ownRequest)
				{
					this.cancelPrivateSharingReload = cancel;
					// The legacy transport has no finite default timeout; bound this reload to 60 seconds.
					watchdog = setTimeout(() => cancel(), 60000);
				}

				const render = () => {
					if (settled)
					{
						return;
					}

					try
					{
						this.reloadTableResponse(
							reloadUrl,
							data,
							{ ...options, ownRequest, searchRestart },
							searchRows,
							() => !settled,
							finish,
						);
					}
					catch (error)
					{
						clearTimeout(watchdog);
						this.cancelPrivateSharingReload = null;
						this.privateSharingRequestData = null;
						throw error;
					}
				};

				if (options.searchSources?.length > 0)
				{
					instance.tableFade();
					this.readSharingSearchRows(options.searchSources, () => !settled).then((rows) => {
						searchRows = rows;
						render();
					}).catch(() => {
						if (!settled)
						{
							cancel();
						}
					});
				}
				else
				{
					render();
				}

				return promise;
			}

			if (options.sharingRefresh)
			{
				return this.reloadTileSharingItems(reloadUrl, data, options);
			}

			if (!searchRestart)
			{
				return this.instance.reload(reloadUrl, data);
			}

			return this.reloadTileForSearch(reloadUrl, data, searchRestart);
		},

		/**
		 * The reload of the tile that a search is started again after. It sends what the native reload sends,
		 * but reads the answer itself: the native reload draws whatever answers last, and a new filter,
		 * a navigation or a cancel makes this answer stale before it comes. A stale answer is not drawn and
		 * leaves the loading of the newer request alone; the caller gets a rejection for it.
		 * showObjectInGrid answers with the listing of the parent of the object, and only the address its
		 * request ended at tells which one it is.
		 * The paging of the tile is held for the reload the way the native reload holds it: a portion asked
		 * for before is dropped, none is asked for meanwhile, and the paging is given back by this reload
		 * only while no newer one has taken the tile over.
		 */
		reloadTileForSearch(url, data, searchRestart)
		{
			const instance = this.instance;
			const result = new BX.Promise();
			const paging = Object.prototype.hasOwnProperty.call(instance, 'visibilityLoad')
				? instance.visibilityLoad
				: null
			;
			let generation = 0;
			let xhr = null;
			let request = null;
			const release = () => {
				if (this.privateSharingRequestData === data)
				{
					this.privateSharingRequestData = null;
				}
			};
			const ownsTile = () => (paging
				? paging.generation === generation && paging.reloadGeneration === generation
				: Boolean(this.searchOwner?.isSearchRestartCurrent(searchRestart))
			);
			// The public way to re-arm the native autoload over the tiles as they are: the same tile size.
			const rearmPaging = () => {
				if (paging && BX.type.isFunction(instance.changeTileSize))
				{
					instance.changeTileSize(instance.tileSize);
				}
			};
			const releasePaging = () => {
				if (paging)
				{
					paging.reloadGeneration = null;
					paging.waitExit = false;
				}
			};
			const stopLoading = () => {
				instance.loader?.destroy();
				instance.unSetFadeContainer();
				instance.unSetHeightContainer();
			};
			const giveUp = (reason) => {
				releasePaging();
				stopLoading();
				rearmPaging();
				result.reject(reason);
			};

			if (paging)
			{
				paging.generation += 1;
				generation = paging.generation;
				paging.reloadGeneration = null;
				paging.portionToken = null;
				instance.isLoadingNextPortion = false;
				instance.container?.removeAttribute?.('aria-busy');
			}

			if (BX.message.SITE_ID)
			{
				data.SITE_ID = BX.message.SITE_ID;
			}
			data.sessid = BX.bitrix_sessid();
			const eventArgs = {
				gridId: instance.getId(),
				url: BX.type.isString(url) ? url : document.location.toString(),
				data,
			};

			try
			{
				BX.onCustomEvent(window, 'BX.TileGrid.Grid:beforeReload', [instance, eventArgs]);
				request = BX.ajax.promise({
					url: BX.util.add_url_param(eventArgs.url, { grid_id: instance.getId(), internal: true }),
					data: eventArgs.data,
					method: 'POST',
					dataType: 'json',
					// The legacy transport has no finite default timeout; bound this reload to 60 seconds.
					timeout: 60,
					onrequeststart: (started) => {
						xhr = started;
					},
				});
				if (paging)
				{
					paging.reloadGeneration = generation;
				}
			}
			catch (error)
			{
				if (paging?.generation === generation)
				{
					rearmPaging();
				}

				throw error;
			}

			instance.setHeightContainer();
			instance.setFadeContainer();
			if (!instance.loader)
			{
				instance.getLoader();
			}
			instance.showLoader();

			request.then((response) => {
				release();
				if (!ownsTile())
				{
					result.reject({ reason: 'search-restart-cancelled' });

					return;
				}

				const items = response?.data?.tileGrid?.items;
				if (!this.searchOwner?.isSearchRestartCurrent(searchRestart))
				{
					giveUp({ reason: 'search-restart-cancelled' });

					return;
				}

				if (!Array.isArray(items))
				{
					giveUp({ reason: 'invalid-response', data: response });

					return;
				}

				// a user who has moved the focus off the renamed object meanwhile keeps it where it went
				if (searchRestart.focusObjectId && !this.searchOwner.isTileTitleFocused(searchRestart.focusObjectId))
				{
					searchRestart.focusObjectId = null;
				}

				releasePaging();
				instance.navigation = response.data.navigation;
				// the redraw re-arms the paging over the new tiles
				instance.redraw(items);
				stopLoading();
				this.searchOwner?.restartSearch(searchRestart, xhr?.responseURL || null);
				result.fulfill(response);
			}, (reason) => {
				release();
				if (ownsTile())
				{
					giveUp(reason);

					return;
				}

				result.reject(reason);
			});

			return result;
		},

		reloadTableResponse(reloadUrl, data, options, searchRows, isCurrent, finish)
		{
			const instance = this.instance;
			const gridData = instance.getData();
			const request = gridData.request;
			let intercepted = false;
			let view = null;
			const ownRequest = (requestUrl, method, requestData, action, success, error) => {
				if (intercepted || method !== 'POST' || requestData !== data)
				{
					return request.call(gridData, requestUrl, method, requestData, action, success, error);
				}
				intercepted = true;

				const onSuccess = (...args) => {
					if (isCurrent())
					{
						if (options.searchRestart)
						{
							// showObjectInGrid answers with the listing of the parent, after a redirect
							options.searchRestart.responseUrl = args[1]?.responseURL || null;
						}
						if (options.sharingRefresh)
						{
							view = {
								selectedIds: instance.getRows().getSelectedIds?.() || [],
								scrollTop: instance.getContainer().scrollTop,
							};
							if (searchRows.length > 0)
							{
								const rows = [...gridData.getBodyRows().filter((row) => {
									return !BX.hasClass(row, instance.settings.get('classEmptyRows'))
										&& row.dataset.id !== 'template_0';
								}), ...searchRows];
								gridData.bodyRows = [...new Map(rows.map((row) => [row.dataset.id, row])).values()];
							}
						}
						success.apply(gridData, args);
					}
				};

				const onError = (...args) => {
					if (!isCurrent())
					{
						return;
					}
					instance.tableUnfade();
					if (options.searchRestart)
					{
						instance.enableCheckAllCheckboxes();
					}
					try
					{
						if (BX.type.isFunction(error))
						{
							error.apply(gridData, args);
						}
					}
					finally
					{
						finish(false, args);
					}
				};

				return options.ownRequest
					? this.requestSharingTableResponse(
						requestUrl,
						requestData,
						onSuccess,
						onError,
						isCurrent,
						finish,
						Boolean(options.searchRestart),
					)
					: request.call(gridData, requestUrl, method, requestData, action, onSuccess, onError)
				;
			};

			if (!isCurrent())
			{
				return;
			}
			gridData.request = ownRequest;
			try
			{
				instance.reloadTable('POST', data, () => {
					if (isCurrent() && view)
					{
						view.selectedIds.forEach((id) => instance.getRows().getById(id)?.select());
						instance.getContainer().scrollTop = view.scrollTop;
						instance.updateCounterSelected?.();
						instance.adjustRows?.();
						instance.adjustCheckAllCheckboxes?.();
					}

					if (!options.sharingRefresh)
					{
						finish(true);
					}
				}, reloadUrl);
			}
			finally
			{
				gridData.request = request;
			}
		},

		requestSharingTableResponse(url, body, success, error, isCurrent, finish, reportFailure = false)
		{
			const grid = this.instance;
			const data = grid.getData();
			const eventArgs = { gridId: grid.getId(), url, method: 'POST', data: body };
			grid.disableCheckAllCheckboxes();
			BX.onCustomEvent(window, 'Grid::beforeRequest', [data, eventArgs]);
			if (eventArgs.cancelRequest || !isCurrent())
			{
				finish(false);

				return null;
			}
			const requestUrl = BX.Grid.Utils.addUrlParams(eventArgs.url || grid.baseUrl, {
				sessid: BX.bitrix_sessid(), internal: 'true', grid_id: grid.getId(), grid_action: 'showpage',
			});
			const xhr = BX.ajax({
				url: BX.Grid.Utils.ajaxUrl(requestUrl, grid.getAjaxId()),
				data: BX.Http.Data.convertObjectToFormData(eventArgs.data),
				method: eventArgs.method,
				dataType: 'html',
				processData: false,
				preparePost: false,
				headers: [
					{ name: 'X-Ajax-Grid-UID', value: grid.getAjaxId() },
					{ name: 'X-Ajax-Grid-Req', value: JSON.stringify({ action: 'showpage' }) },
				],
				onsuccess: (response) => {
					if (isCurrent())
					{
						try
						{
							this.applySharingTableResponse(response, xhr, success, error, isCurrent, finish);
						}
						catch (failure)
						{
							error(xhr, failure);
						}
					}
				},
				onerror: error,
				// BX.ajax reports an HTTP failure to onfailure only; the private sharing refresh leaves it
				// to its watchdog, the reload of an action ends on it
				onfailure: reportFailure ? error : null,
			});

			return xhr;
		},

		applySharingTableResponse(response, xhr, success, error, isCurrent, finish)
		{
			const grid = this.instance;
			if (grid.getParam('HANDLE_RESPONSE_ERRORS'))
			{
				let result = { messages: [] };
				try
				{
					result = JSON.parse(response);
				}
				catch
				{
					result = { messages: [] };
				}

				if (result.messages.length > 0)
				{
					grid.arParams.MESSAGES = result.messages;
					grid.messages.show();
					error(xhr);

					return;
				}
			}
			const parsed = BX.processHTML(response);
			const container = BX.create('div', { html: parsed.HTML });
			const snapshot = container.querySelector(`#${grid.getContainerId()}`);
			if (!snapshot)
			{
				error(xhr, 'Invalid sharing refresh response');

				return;
			}
			const scripts = parsed.SCRIPT.filter((script) => script.isInternal);
			const external = parsed.SCRIPT.filter((script) => !script.isInternal).map((script) => script.JS);
			const render = () => {
				if (!isCurrent())
				{
					return;
				}

				try
				{
					const data = grid.getData();
					data.reset();
					data.response = snapshot;
					data.xhr = xhr;
					BX.loadCSS(parsed.STYLE);
					BX.ajax.processScripts(scripts, true);
					if (!isCurrent())
					{
						return;
					}
					grid.enableCheckAllCheckboxes();
					success.call(data, parsed.HTML, xhr);
					if (isCurrent())
					{
						BX.ajax.processScripts(scripts, false);
						finish(true);
					}
				}
				catch (failure)
				{
					error(xhr, failure);
				}
			};

			if (external.length > 0)
			{
				BX.load(external, render);
			}
			else
			{
				render();
			}
		},

		/**
		 * One request of a connected folder as the grid sends it, read apart from the grid itself.
		 *
		 * @return {Promise<string>} the HTML of the answer
		 */
		requestSearchSource(source)
		{
			const grid = this.instance;

			return new Promise((resolve, reject) => {
				const url = BX.Grid.Utils.addUrlParams(source.url, {
					sessid: BX.bitrix_sessid(), internal: 'true', grid_id: grid.getId(), grid_action: 'showpage',
				});
				BX.ajax({
					url: BX.Grid.Utils.ajaxUrl(url, grid.getAjaxId()),
					data: BX.Http.Data.convertObjectToFormData(source.data),
					method: 'POST',
					dataType: 'html',
					processData: false,
					preparePost: false,
					headers: [
						{ name: 'X-Ajax-Grid-UID', value: grid.getAjaxId() },
						{ name: 'X-Ajax-Grid-Req', value: JSON.stringify({ action: 'showpage' }) },
					],
					onsuccess: resolve,
					onfailure: reject,
				});
			});
		},

		readSharingSearchRows(sources, isCurrent)
		{
			const grid = this.instance;
			const snapshots = [];
			let next = 0;
			let failed = false;
			const read = () => {
				if (next >= sources.length || failed || !isCurrent())
				{
					return Promise.resolve();
				}
				const index = next++;
				const source = sources[index];

				return this.requestSearchSource(source).then((response) => {
					if (!isCurrent())
					{
						return null;
					}
					const container = BX.create('div', { html: BX.processHTML(response).HTML });
					const data = new BX.Grid.Data(grid);
					data.response = container.querySelector(`#${grid.getContainerId()}`);
					if (!data.response)
					{
						throw new Error('Invalid sharing search refresh response');
					}
					snapshots[index] = data.getBodyRows().filter((row) => row.dataset.id !== 'template_0'
						&& !BX.hasClass(row, grid.settings.get('classEmptyRows')));

					return read();
				}).catch((error) => {
					failed = true;
					throw error;
				});
			};

			return Promise.all([read(), read()]).then(() => snapshots.flat());
		},

		reloadTileSharingItems(url, data, options)
		{
			const instance = this.instance;
			const ids = options.objectIds || [];
			// The limit of 10 ids mirrors TILE_ITEM_IDS_LIMIT in class.php; more ids go to the full cycle.
			if (options.fullCycle || ids.length === 0 || ids.length > 10 || (options.searchSources || []).length > 0
				|| !ids.every((id) => instance.getItem(id)))
			{
				return this.reloadTileSharing(url, data, options);
			}

			const gate = new BX.Promise();
			let watchdog = null;
			const settle = (successful, result) => {
				clearTimeout(watchdog);
				if (this.cancelPrivateSharingReload === cancel)
				{
					this.cancelPrivateSharingReload = null;
					this.privateSharingRequestData = null;
				}

				if (successful)
				{
					gate.fulfill(result);
				}
				else
				{
					gate.reject(result);
				}
			};

			const cancel = () => {
				if (gate.state === null)
				{
					settle(false, { reason: 'sharing-refresh-cancelled' });
				}
			};

			const isCurrent = () => gate.state === null && this.cancelPrivateSharingReload === cancel;
			// A late failure after the cancel is dropped; otherwise the full cycle takes over the same gate.
			const fallback = () => {
				if (!isCurrent())
				{
					return;
				}

				clearTimeout(watchdog);
				this.privateSharingRequestData = data;
				gate.resolve(this.reloadTileSharing(url, data, options));
			};

			this.cancelPrivateSharingReload = cancel;
			// The legacy transport has no finite default timeout; bound this refresh queue to 60 seconds.
			watchdog = setTimeout(cancel, 60000);
			// BX.TileGrid.Grid:beforeReload is intentionally not emitted: this request does not reload the grid.
			BX.ajax.promise({
				url: BX.util.add_url_param(this.getReloadUrl({ clear_nav: 'Y' }), {
					grid_id: instance.getId(),
					internal: true,
				}),
				method: 'POST',
				dataType: 'json',
				data: { sessid: BX.bitrix_sessid(), SITE_ID: BX.Loc.getMessage('SITE_ID'), tileItemIds: ids },
			}).then((response) => {
				if (!isCurrent())
				{
					return;
				}

				const items = response?.data?.tileGrid?.items;
				const receivedIds = new Set(BX.type.isArray(items) ? items.map((info) => String(info.id)) : []);
				if (!ids.every((id) => receivedIds.has(String(id))))
				{
					fallback();

					return;
				}

				this.applySharingTileItems(items);
				settle(true, response);
			}, fallback).catch(fallback);

			return gate;
		},

		applySharingTileItems(items)
		{
			items.forEach((info) => {
				const item = this.instance.getItem(info.id);
				if (!item)
				{
					return;
				}

				if (Boolean(info.isSymlink) !== Boolean(item.isSymlink))
				{
					if (info.isSymlink)
					{
						item.markAsShared();
					}
					else
					{
						item.unmarkAsShared();
					}
				}
				item.actions = info.actions;
				// An open menu keeps the old items until it closes, so the focus stays where the user is.
				if (item.actionsMenu?.popupWindow?.isShown())
				{
					item.actionsStale = true;
				}
				else
				{
					item.destroyActionsMenu();
				}
			});
		},

		reloadTileSharing(url, data, options)
		{
			const instance = this.instance;
			const lastPage = Number(instance.navigation.currentPage) || 1;
			const loadedCount = instance.items.length;
			const firstPage = Math.min(this.firstTilePage, lastPage);
			const gate = new BX.Promise();
			const ajaxPromise = BX.ajax.promise;
			let cancelled = false;
			let watchdog = null;
			const cleanup = () => {
				clearTimeout(watchdog);
				if (this.cancelPrivateSharingReload === cancel)
				{
					this.cancelPrivateSharingReload = null;
					this.privateSharingRequestData = null;
				}
			};

			const fail = (reason, clearLoading = true) => {
				if (gate.state === null)
				{
					cleanup();
					if (clearLoading && instance.loader)
					{
						instance.loader.destroy();
					}

					if (clearLoading)
					{
						instance.unSetFadeContainer();
						instance.unSetHeightContainer();
					}
					gate.reject(reason);
				}
			};

			const cancel = (clearLoading = true) => {
				cancelled = true;
				fail({ reason: 'sharing-refresh-cancelled' }, clearLoading);
			};

			this.cancelPrivateSharingReload = cancel;
			watchdog = setTimeout(() => cancel(), 60000);
			BX.ajax.promise = (requestOptions) => {
				if (requestOptions.data !== data)
				{
					return ajaxPromise(requestOptions);
				}

				BX.ajax.promise = ajaxPromise;

				return this.readSharingTilePages(
					ajaxPromise,
					requestOptions,
					options,
					firstPage,
					lastPage,
					loadedCount,
					gate,
					cleanup,
					fail,
					() => !cancelled,
				);
			};

			try
			{
				instance.reload(url, data);
			}
			catch (error)
			{
				fail(error);
			}
			finally
			{
				BX.ajax.promise = ajaxPromise;
			}

			return gate;
		},

		readSharingTilePages(
			ajaxPromise,
			requestOptions,
			options,
			firstPage,
			lastPage,
			loadedCount,
			gate,
			cleanup,
			fail,
			isActive,
		)
		{
			const instance = this.instance;
			const responses = [];
			const searchResponses = [];
			const sources = options.searchSources || [];
			let nextSource = 0;
			let nextPage = firstPage;
			const isCurrent = () => {
				if (gate.state !== null)
				{
					return false;
				}

				if (loadedCount !== instance.items.length || lastPage !== Number(instance.navigation.currentPage))
				{
					options.onRangeChanged();
					fail({ reason: 'sharing-refresh-range-changed' });

					return false;
				}

				return true;
			};

			const readPages = () => {
				if (!isCurrent() || (nextPage > lastPage && nextSource >= sources.length))
				{
					return Promise.resolve();
				}
				const page = nextPage <= lastPage ? nextPage++ : null;
				const sourceIndex = page === null ? nextSource++ : null;
				const source = sources[sourceIndex];

				return Promise.resolve(ajaxPromise({
					...requestOptions,
					url: source ? BX.util.add_url_param(source.url, { grid_id: instance.getId(), internal: true })
						: BX.util.add_url_param(requestOptions.url, { [`nav-${instance.getId()}`]: `page-${page}` }),
					data: source ? source.data : requestOptions.data,
				})).then((response) => {
					if (source)
					{
						searchResponses[sourceIndex] = response;
					}
					else
					{
						responses[page - firstPage] = response;
					}

					return readPages();
				}, fail);
			};
			Promise.all([readPages().catch(fail), readPages().catch(fail)]).then(() => {
				if (!isCurrent())
				{
					return;
				}

				if ([...responses, ...searchResponses].some((response) => !BX.type.isArray(response?.data?.tileGrid?.items)))
				{
					fail({ reason: 'sharing-refresh-invalid-response' });

					return;
				}
				const response = responses[responses.length - 1];
				const items = [...responses, ...searchResponses]
					.flatMap((snapshot) => snapshot.data.tileGrid.items);
				response.data.tileGrid.items = sources.length > 0
					? [...new Map(items.map((item) => [item.id, item])).values()] : items;
				this.applySharingTileResponse(response, gate, cleanup, isActive);
			}).catch(fail);

			return gate;
		},

		applySharingTileResponse(response, gate, cleanup, isActive)
		{
			const instance = this.instance;
			const selectedIds = instance.getSelectedItems().map((item) => item.id);
			const multiSelect = instance.isMultiSelectMode();
			const redraw = instance.redraw;
			instance.redraw = (...args) => {
				instance.redraw = redraw;
				redraw.apply(instance, args);
				if (isActive())
				{
					const selectedItems = selectedIds.map((id) => instance.getItem(id)).filter(Boolean);
					if (multiSelect && selectedItems.length > 0)
					{
						instance.setMultiSelectMode();
					}
					selectedItems.forEach((item) => {
						if (multiSelect)
						{
							instance.checkItem(item);
						}
						instance.selectItem(item);
					});
				}
			};

			try
			{
				gate.fulfill(response);
			}
			finally
			{
				instance.redraw = redraw;
				cleanup();
			}
		},

		getActionsMenu(itemId)
		{
			if (this.isGrid())
			{
				return this.instance.getRows().getById(itemId).getActionsMenu();
			}

			const item = this.instance.getItem(itemId);
			if (item)
			{
				return item.getActionsMenu();
			}
		},

		getItemById(id)
		{
			if (this.isGrid())
			{
				return this.instance.getRows().getById(id);
			}

			return this.instance.getItem(id);
		},

		scrollTo(id)
		{
			let contentNode;
			if (this.isGrid())
			{
				var row = this.instance.getRows().getById(id);
				if (row && row.node)
				{
					contentNode = row.node;
				}
			}
			else
			{
				const item = this.instance.getItem(id);
				if (row && row.node)
				{
					contentNode = row.getContainer();
				}
			}

			if (contentNode)
			{
				(new BX.easing({
					duration: 500,
					start: { scroll: window.pageYOffset || document.documentElement.scrollTop },
					finish: { scroll: BX.pos(contentNode).top },
					transition: BX.easing.makeEaseOut(BX.easing.transitions.quart),
					step(state) {
						window.scrollTo(0, state.scroll);
					},
				})).animate();
			}
		},

		getActionById(id, menuItemId)
		{
			const item = this.getItemById(id);
			if (!item)
			{
				return null;
			}

			const actions = item.getActions() || [];
			for (const action of actions)
			{
				if (action.id && action.id === menuItemId)
				{
					return action;
				}
			}

			return null;
		},

		isInternalRemoval()
		{
			return this.internalRemoval;
		},

		// onRemoved is called by the grid only: it drops a row once the server has redrawn the table,
		// while the tile grid drops the item at once.
		removeItemById(itemId, onRemoved)
		{
			BX.fireEvent(document.body, 'click');

			if (this.isGrid())
			{
				this.instance.removeRow(itemId, undefined, undefined, onRemoved);
			}
			else
			{
				const item = this.instance.getItem(itemId);
				if (item)
				{
					// The tile grid announces every removal as a deletion, so the flag tells
					// the subscriber that this one comes from the list code, not from a person.
					this.internalRemoval = true;
					try
					{
						this.instance.removeItem(item);
					}
					finally
					{
						this.internalRemoval = false;
					}
				}
			}
		},

		selectItemById(itemId)
		{
			let item;
			if (this.isGrid())
			{
				item = this.instance.getRows().getById(itemId);
				if (item)
				{
					item.select();
				}
			}
			else
			{
				item = this.instance.getItem(itemId);
				if (item)
				{
					this.instance.selectItem(item);
				}
			}
		},

		removeSelected()
		{
			if (this.isGrid())
			{
				this.instance.removeSelected();
			}
			else
			{
				// todo here we have to remove items from server
			}
		},

		sortByColumn(column)
		{
			this.instance.sortByColumn(column);
		},
	};

	BX.namespace('BX.Disk.TileGrid');

	// Kinds of the thumbnails the server marks the items with, each with a modifier of its own.
	const THUMBNAIL_KINDS = new Set(['video', 'document', 'svg']);

	/**
	 *
	 * @param options
	 * @extends {BX.TileGrid.Item}
	 * @constructor
	 */
	BX.Disk.TileGrid.Item = function(options)
	{
		BX.TileGrid.Item.apply(this, arguments);

		this.isDraggable = options.isDraggable;
		this.isDroppable = options.isDroppable;
		this.dblClickDelay = 0;
		this.title = options.name;
		this.uniqueCode = options.uniqueCode;
		this.isViewByUnifiedLink = options.isViewByUnifiedLink === true;
		this.isFolder = options.isFolder;
		// set only when the list shows the favorites
		this.isFavorite = options.isFavorite;
		this.showFolderInfo = options.showFolderInfo === true;
		this.folderInfoUniqueCode = options.folderInfoUniqueCode;
		this.isFile = options.isFile;
		this.canDownload = options.canDownload;
		this.isMailAttachments = options.isMailAttachments;
		this.canAdd = options.canAdd;
		this.canDelete = options.canDelete === true;
		this.isLocked = options.isLocked;
		this.isSymlink = options.isSymlink;
		this.image = options.image;
		this.realObjectId = Number(options.realObjectId) || 0;
		this.thumbnailKind = THUMBNAIL_KINDS.has(options.thumbnailKind) ? options.thumbnailKind : null;
		this.actions = options.actions;
		this.link = options.link;
		this.attributes = options.attributes;
		this.item = {
			container: null,
			action: null,
			title: null,
			titleWrapper: null,
			titleLink: null,
			renameBlock: null,
			titleInput: null,
			lock: null,
			symlink: null,
			bottom: null,
			imageBlock: null,
			picture: null,
			fileType: null,
			icons: null,
		};
		this.actionsMenu = null;
		this.actionsStale = false;
	};

	(function() {
		// One subscription per page, not per card: a card never unsubscribes, so subscriptions of its own
		// would pile up with every card and every redraw of the grid.
		const forEachCard = (grid, callback) => {
			(grid?.items || []).forEach((item) => {
				if (typeof item.cancelRenaming === 'function')
				{
					callback(item);
				}
			});
		};

		// The grid takes every card out of the renaming at once, and the field of a card lives only
		// while it is being renamed.
		//
		// What was typed is saved on the way out. The events reach a card whose field still holds
		// the focus, so there is no blur to save it: the list drops a card of its own or picks one
		// while the field is open. A card nobody renamed answers null, and a name nobody changed
		// goes no further than runRename, so neither costs a request.
		const leaveRenaming = (card) => card.runRename(card.cancelRenaming());

		BX.addCustomEvent(window, 'TileGrid.Grid:onItemDragStart', (dragDrop) => {
			forEachCard(dragDrop?.gridTile, (card) => card.actionsMenu?.popupWindow.close());
		});
		BX.addCustomEvent(window, 'BX.TileGrid.Grid:resetSelectAllItems', (grid) => {
			forEachCard(grid, leaveRenaming);
		});
		BX.addCustomEvent(window, 'BX.TileGrid.Grid:selectItem', (item, grid) => {
			forEachCard(grid, leaveRenaming);
		});
	})();

	BX.Disk.TileGrid.Item.prototype =	{
		__proto__: BX.TileGrid.Item.prototype,
		constructor: BX.TileGrid.Item,

		handleDblClick()
		{
			BX.onCustomEvent('Disk.TileItem.Item:onItemDblClick', [this]);
		},

		handleEnter()
		{
			BX.onCustomEvent('Disk.TileItem.Item:onItemEnter', [this]);
		},

		/**
		 *
		 * @returns {Element}
		 */
		getContent()
		{
			this.item.bottom = BX.create('div', {
				props: {
					className: 'disk-folder-list-item-bottom',
				},
				children: [
					this.getTitle(),
					this.getIconsContainer(),
				],
			});
			this.updateBottomStateClass();

			let containerClassName = this.isFile
				? 'disk-folder-list-item'
				: 'disk-folder-list-item disk-folder-list-item-folder'
			;
			if (this.thumbnailKind)
			{
				containerClassName += ` disk-folder-list-item-thumbnail-${this.thumbnailKind}`;
			}

			this.item.container = BX.create('div', {
				attrs: {
					className: containerClassName,
					'data-testid': `disk-folder-list-tile-item-${this.getId()}`,
				},
				children: [
					this.getImage(),
					this.getActionBlock(),
					this.item.bottom,
				],
				events: {
					contextmenu: function(event) {
						if (event.ctrlKey)
						{
							return;
						}

						this.showActionsMenu(event);
						this.gridTile.resetSelection();
						this.gridTile.selectItem(this);
						event.preventDefault();
					}.bind(this),
				},
			});

			if (this.showFolderInfo)
			{
				BX.addClass(this.item.container, 'disk-folder-list-item-with-info');
				const button = BX.Disk.FolderListClass.createFolderInfoButton(this.folderInfoUniqueCode);
				BX.addClass(button, 'disk-folder-info__button--tile --ui-context-content-light');
				this.item.icons.insertBefore(button, this.item.symlink);
			}

			BX.Disk.FolderListClass.mountTileFavoriteStar(this);

			return this.item.container;
		},

		setThumbnailKind(kind)
		{
			if (!THUMBNAIL_KINDS.has(kind) || kind === this.thumbnailKind)
			{
				return;
			}

			if (this.item.container)
			{
				if (this.thumbnailKind)
				{
					BX.removeClass(this.item.container, `disk-folder-list-item-thumbnail-${this.thumbnailKind}`);
				}
				BX.addClass(this.item.container, `disk-folder-list-item-thumbnail-${kind}`);
			}
			this.thumbnailKind = kind;
		},

		createPicture()
		{
			return BX.create('img', {
				attrs: {
					className: 'disk-folder-list-item-image-img',
					alt: this.title,
					'data-testid': 'disk-folder-list-tile-preview',
					decoding: 'async',
				},
				style: {
					display: 'none',
				},
			});
		},

		/**
		 * Puts a thumbnail that got ready after the page was built in place of the icon. The picture goes
		 * through the same load queue: a card out of view loads it when it comes into view.
		 * @param {string} previewUrl
		 * @param {string} [kind] video, document or svg; a document is drawn as a page on white
		 */
		showThumbnail(previewUrl, kind)
		{
			if (!this.isFile || !BX.type.isStringFilled(previewUrl))
			{
				return;
			}

			this.image = previewUrl;
			this.setThumbnailKind(kind);
			if (!this.item.imageBlock)
			{
				return;
			}

			// The queue loads an element once, so a new picture takes the place of a previous one,
			// which stays in view until the new one has loaded.
			const previous = this.item.picture;
			const picture = this.createPicture();
			picture.onload = () => {
				// The handler holds the previous picture: once it is done, the replaced pictures may be freed.
				picture.onload = null;
				if (previous)
				{
					BX.remove(previous);
				}
				BX.show(picture);
				BX.hide(this.item.fileType);
			};
			this.item.imageBlock.appendChild(picture);
			this.item.picture = picture;

			BX.Disk.imageLazyLoader.observe(this.item.imageBlock, picture, this.image);
		},

		lock()
		{
			this.isLocked = true;
			this.showStateIcon(this.item.lock, true, 'DISK_FOLDER_LIST_TILE_STATE_LOCKED');
		},

		unlock()
		{
			this.isLocked = false;
			this.showStateIcon(this.item.lock, false, 'DISK_FOLDER_LIST_TILE_STATE_LOCKED');
		},

		/**
		 * The icons are background images of the stylesheet, so their text alternative goes on the
		 * node itself. A hidden icon loses the label with the state: the card has nothing to tell.
		 * A null phrase leaves the icon a decoration: the state is named elsewhere on the card.
		 */
		showStateIcon(icon, shown, phrase)
		{
			icon.style.display = shown ? null : 'none';

			if (shown && phrase)
			{
				icon.setAttribute('role', 'img');
				icon.setAttribute('aria-label', BX.message(phrase));
			}
			else
			{
				icon.removeAttribute('role');
				icon.removeAttribute('aria-label');
			}

			this.updateBottomStateClass();
		},

		/**
		 * The renaming field takes the room the state icons leave, so the bottom block says whether
		 * a card carries any. The icons are shown and hidden long after the render, and the nodes
		 * themselves are the only place the answer stays current.
		 */
		updateBottomStateClass()
		{
			if (!this.item.bottom)
			{
				return;
			}

			const hasStateIcons = [this.item.lock, this.item.symlink].some(
				(icon) => icon !== null && icon.style.display !== 'none',
			);

			this.item.bottom.classList.toggle('disk-folder-list-item-bottom-without-icons', !hasStateIcons);
		},

		getIconsContainer()
		{
			this.item.lock = this.buildLockedIcon();
			this.item.symlink = this.buildSymlinkIcon();

			this.item.icons = BX.create('div', {
				props: {
					className: 'disk-folder-list-item-icons',
				},
				children: [
					this.item.lock,
					this.item.symlink,
				],
			});

			return this.item.icons;
		},

		buildLockedIcon()
		{
			const icon = BX.create('div', {
				attrs: {
					className: 'disk-folder-list-item-locked',
				},
			});

			this.showStateIcon(icon, this.isLocked, 'DISK_FOLDER_LIST_TILE_STATE_LOCKED');

			return icon;
		},

		buildSymlinkIcon()
		{
			const icon = BX.create('div', {
				attrs: {
					className: 'disk-folder-list-item-shared',
					'data-testid': 'disk-folder-list-tile-sharing-icon',
				},
			});

			// A shared folder is named by its type icon, so its own badge stays a decoration.
			this.showStateIcon(icon, this.isSymlink, this.isFolder ? null : 'DISK_FOLDER_LIST_TILE_STATE_SHARED');

			return icon;
		},

		/**
		 *
		 * @returns {Element}
		 */
		getTitle()
		{
			return this.item.title = BX.create('div', {
				props: {
					className: 'disk-folder-list-item-title',
				},
				children: [
					this.item.titleWrapper = BX.create('div', {
						props: {
							className: 'disk-folder-list-item-title-wrapper',
						},
						 children: [
							this.item.titleLink = BX.create('a', {
								attrs: {
						 			className: 'disk-folder-list-item-title-link',
						 			href: this.link,
						 			title: this.title,
									id: `disk_obj_${this.id}`,
						 		},
								events: {
									click: this.handleTitleClick.bind(this),
								},
						 		text: this.title,
						 		dataset: BX.mergeEx({
						 			objectId: this.id,
						 			canAdd: this.canAdd,
						 			uniqueCode: this.uniqueCode,
						 		}, this.attributes),
						 	}),
						 ],
					}),
				],
			});
		},

		handleTitleClick(event)
		{
			BX.onCustomEvent('Disk.TileItem.Item:onTitleClick', [this, event]);
		},

		/**
		 * The field and its label live only while the card is being renamed.
		 *
		 * @returns {Element}
		 */
		createRenameBlock()
		{
			const inputId = `disk-folder-list-tile-rename-input-${this.getId()}`;

			this.item.titleInput = BX.create('input', {
				attrs: {
					className: 'disk-folder-list-item-title-input',
					id: inputId,
					type: 'text',
					value: this.title,
				},
			});

			BX.bind(this.item.titleInput, 'click', (event) => {
				event.stopPropagation();
			});

			BX.bind(this.item.titleInput, 'keydown', (event) => {
				if (event.key === 'Escape')
				{
					// The value goes away with the node, so there is nothing left to save.
					this.cancelRenaming();

					event.preventDefault();
				}

				if (event.key === 'Enter')
				{
					this.runRename(this.cancelRenaming());

					event.preventDefault();
				}

				event.stopPropagation();
			});

			BX.bind(this.item.titleInput, 'blur', () => {
				this.runRename(this.cancelRenaming());
			});

			return BX.create('span', {
				children: [
					BX.create('label', {
						props: {
							className: 'disk-folder-list-item-title-input-label',
						},
						attrs: {
							for: inputId,
						},
						text: BX.message('DISK_FOLDER_LIST_TILE_RENAME_INPUT_LABEL'),
					}),
					this.item.titleInput,
				],
			});
		},

		onRename()
		{
			if (this.item.titleInput)
			{
				return;
			}

			// resetSelection() emits the grid event this card cancels renaming by, so it runs
			// before the field exists, not after.
			this.gridTile.resetSelection();
			jsDD.Disable();

			this.item.renameBlock = this.createRenameBlock();
			this.item.titleWrapper.prepend(this.item.renameBlock);

			BX.addClass(this.item.title, 'disk-folder-list-item-title-rename');
			this.item.titleInput.focus();
			if (this.isFile)
			{
				const lastDot = this.title.lastIndexOf('.');
				const selectionEnd = lastDot > 0 ? lastDot : this.title.length;
				this.item.titleInput.setSelectionRange(0, selectionEnd);
			}
			else
			{
				this.item.titleInput.select();
			}
		},

		/**
		 * Leaves the renaming mode and reports the typed value, which the node itself does not
		 * outlive. Cards nobody renamed answer null: the grid cancels renaming for all of them.
		 *
		 * @returns {?string}
		 */
		cancelRenaming()
		{
			if (!this.item.titleInput)
			{
				return null;
			}

			const value = this.item.titleInput.value;
			const renameBlock = this.item.renameBlock;
			// The field carries the focus only when the mode is left from the keyboard: a click
			// elsewhere has taken the focus away already, and taking it back would fight the user
			// for it. Without this the focus of a keyboard user falls to the body of the document.
			const keepsFocus = document.activeElement === this.item.titleInput;

			// Dropping the node may blur it, and the blur handler leaves the mode again: the
			// references go first, so the second pass finds nothing to save.
			this.item.titleInput = null;
			this.item.renameBlock = null;

			BX.removeClass(this.item.title, 'disk-folder-list-item-title-rename');
			renameBlock.remove();

			// The title takes the place the field held, so the focus stays where the eye is.
			const focusTarget = this.item.titleLink || this.item.action;
			if (keepsFocus && focusTarget)
			{
				focusTarget.focus();
			}

			jsDD.Enable();

			return value;
		},

		rename(newName)
		{
			BX.addClass(this.item.titleLink, 'disk-folder-list-item-title-link-renamed');

			this.item.titleLink.addEventListener('animationend', () => {
				BX.removeClass(this.item.titleLink, 'disk-folder-list-item-title-link-renamed');
			});

			this.item.titleLink.textContent = newName;
			this.item.titleLink.setAttribute('title', newName);
			this.title = newName;
			BX.Disk.FolderListClass.updateFavoriteName(this, newName);
			this.getActionBlock().setAttribute('aria-label', this.getActionsButtonName());

			// The preview carries the name of the object as its alternative, so it follows the
			// renaming too; a card without a preview has no node to update.
			if (this.item.picture)
			{
				this.item.picture.setAttribute('alt', newName);
			}

			this.rebuildLinkAfterRename(newName);

			jsDD.Enable();
		},

		rebuildLinkAfterRename(name)
		{
			if (this.link)
			{
				if (this.isFile)
				{
					this.link = this.link.slice(0, Math.max(0, this.link.lastIndexOf('/') + 1)) + encodeURIComponent(name);
				}
				else
				{
					this.link = `${this.link.slice(0, Math.max(0, this.link.lastIndexOf('/', this.link.length - 2) + 1)) + encodeURIComponent(name)}/`;
				}

				this.item.titleLink.href = this.link;
				this.actions.forEach(function(action) {
					if (action.id === 'open' && action.href)
					{
						action.href = this.link;
					}
				}, this);
			}

			this.destroyActionsMenu();
		},

		runRename(value)
		{
			if (value === null || value === this.title)
			{
				return;
			}

			const oldTitle = this.title;
			this.rename(value);

			let action = 'disk.api.commonActions.rename';

			let data = {
				objectId: this.getId(),
				newName: this.title,
				autoCorrect: true,
			};

			if (this.isViewByUnifiedLink && BX.type.isStringFilled(this.uniqueCode))
			{
				action = 'disk.api.unifiedlinkactions.rename';

				data = {
					uniqueCode: this.uniqueCode,
					newName: this.title,
					autoCorrect: true,
				};
			}

			let settle = null;
			const pendingRename = new Promise((resolve) => {
				settle = resolve;
			});
			this.pendingRename = pendingRename;
			const onSettled = () => {
				if (this.pendingRename === pendingRename)
				{
					this.pendingRename = null;
				}
				settle();
			};

			// a running search of the list is started anew once the object has its new name
			const onRenamed = BX.Disk.FolderListClass.watchTileRename(this);

			BX.ajax.runAction(action, {
				analyticsLabel: 'folder.list',
				data,
			}).then((response) => {
				if (response.data.object.name !== this.title)
				{
					this.rename(response.data.object.name);
				}
				if (onRenamed)
				{
					// Still before any other answer, but outside this chain: a failure of the list must not
					// take the new name back, and it stays an unhandled rejection, so it is not swallowed.
					void Promise.resolve().then(onRenamed);
				}
				onSettled();
			}).catch((response) => {
				BX.Disk.showModalWithStatusAction(response);
				this.rename(oldTitle);
				onSettled();
			});
		},

		afterRender()
		{
			if (!this.item.picture)
			{
				return;
			}

			this.item.picture.onload = function()
			{
				BX.show(this.item.picture);
				BX.hide(this.item.fileType);
			}.bind(this);

			BX.Disk.imageLazyLoader.observe(this.item.imageBlock, this.item.picture, this.image);
		},

		removeNode(withAnimation)
		{
			if (this.item.picture)
			{
				BX.Disk.imageLazyLoader.unobserve(this.item.imageBlock);
			}

			BX.TileGrid.Item.prototype.removeNode.call(this, withAnimation);
		},

		getImage()
		{
			const fileExtension = this.getFileExtension(this.title);

			this.item.imageBlock = BX.create('div', {
				attrs: {
					className: 'disk-folder-list-item-image',
				},
				children: [
					this.item.fileType = BX.create('div', {
						attrs: {
							className: `ui-icon ui-icon-file ui-icon-file-${fileExtension}`,
							// The type of the object is a decoration: its name is on the title link.
							'aria-hidden': 'true',
						},
						style: {
							width: this.isFolder ? '85%' : '70%',
						},
						html: '<i></i>',
					}),
					// The source arrives later, when the card comes into view; the alternative is
					// known from the start and goes in as an attribute, never as markup.
					this.item.picture = (this.image ? this.createPicture() : null),
				],
			});

			this.showFolderSharedState(this.isSymlink);

			return this.item.imageBlock;
		},

		/**
		 * A folder carries its shared state on the type icon, the node whose class the sharing
		 * togglers change, so the label lives there too, instead of the decoration.
		 */
		showFolderSharedState(shared)
		{
			if (!this.isFolder)
			{
				return;
			}

			if (shared)
			{
				this.item.fileType.removeAttribute('aria-hidden');
				this.item.fileType.setAttribute('role', 'img');
				this.item.fileType.setAttribute('aria-label', BX.message('DISK_FOLDER_LIST_TILE_STATE_SHARED'));
			}
			else
			{
				this.item.fileType.removeAttribute('role');
				this.item.fileType.removeAttribute('aria-label');
				this.item.fileType.setAttribute('aria-hidden', 'true');
			}
		},

		markAsShared()
		{
			this.isSymlink = true;

			if (this.isFolder)
			{
				this.item.fileType.classList.add(
					this.isMailAttachments ? 'ui-icon-file-folder-mail-shared' : 'ui-icon-file-folder-shared'
				);
				this.showFolderSharedState(true);
				if (this.item.symlink)
				{
					// The badge of a folder is a decoration: its type icon already names the state.
					this.showStateIcon(this.item.symlink, true, null);
				}
			}
			else if (this.item.symlink)
			{
				this.showStateIcon(this.item.symlink, true, 'DISK_FOLDER_LIST_TILE_STATE_SHARED');
			}
		},

		unmarkAsShared()
		{
			this.isSymlink = false;

			if (this.isFolder)
			{
				this.item.fileType.classList.remove(
					this.isMailAttachments ? 'ui-icon-file-folder-mail-shared' : 'ui-icon-file-folder-shared'
				);
				this.showFolderSharedState(false);
				if (this.item.symlink)
				{
					this.showStateIcon(this.item.symlink, false, null);
				}
			}
			else if (this.item.symlink)
			{
				this.showStateIcon(this.item.symlink, false, 'DISK_FOLDER_LIST_TILE_STATE_SHARED');
			}
		},

		/**
		 *
		 * @returns {string}
		 */
		getFileExtension(fileName)
		{
			let fileExtension = fileName.slice(Math.max(0, fileName.lastIndexOf('.') + 1));

			switch (fileExtension)
			{
				case 'mp4':
				case 'mkv':
				case 'mpeg':
				case 'avi':
				case '3gp':
				case 'flv':
				case 'm4v':
				case 'ogg':
				case 'swf':
				case 'wmv':
					fileExtension = 'mov';
					break;

				case 'txt':
					fileExtension = 'txt';
					break;

				case 'doc':
				case 'docx':
					fileExtension = 'doc';
					break;

				case 'xls':
				case 'xlsx':
					fileExtension = 'xls';
					break;

				case 'php':
					fileExtension = 'php';
					break;

				case 'pdf':
					fileExtension = 'pdf';
					break;

				case 'ppt':
				case 'pptx':
					fileExtension = 'ppt';
					break;

				case 'rar':
					fileExtension = 'rar';
					break;

				case 'zip':
					fileExtension = 'zip';
					break;

				case 'set':
					fileExtension = 'set';
					break;

				case 'mov':
					fileExtension = 'mov';
					break;

				case 'img':
				case 'jpg':
				case 'jpeg':
				case 'gif':
					fileExtension = 'img';
					break;

				case 'flp':
				case 'board':
					fileExtension = 'board';
					break;

				case 'odf':
					fileExtension = 'odf';
					break;

				case 'odt':
					fileExtension = 'odt';
					break;

				case 'ods':
					fileExtension = 'ods';
					break;

				case 'odp':
					fileExtension = 'odp';
					break;

				default:
					fileExtension = 'empty';
			}

			this.isFolder ? fileExtension = 'folder' : null;
			this.isSymlink && this.isFolder ? fileExtension = 'folder-shared' : null;
			this.isFolder && this.isMailAttachments ? fileExtension = 'folder-mail' : null;
			this.isSymlink && this.isFolder && this.isMailAttachments ? fileExtension = 'folder-mail-shared' : null;

			return fileExtension;
		},

		getActionBlock()
		{
			if (!this.item.action)
			{
				this.item.action = BX.create('button', {
					attrs: {
						className: 'disk-folder-list-item-action',
						type: 'button',
						'data-testid': 'disk-folder-list-tile-actions-btn',
						'aria-label': this.getActionsButtonName(),
						'aria-haspopup': 'true',
						'aria-expanded': 'false',
					},
					events: {
						click: function(event) {
							this.showActionsMenu(event, BX.getEventTarget(event));
						}.bind(this),
						keydown: function(event) {
							// The grid opens its current card on Enter pressed anywhere inside the
							// tile, and the button lives inside one. The keys the button acts on
							// itself stop here; its activation stays native.
							if (event.key === 'Enter' || event.key === ' ')
							{
								event.stopPropagation();
							}
						},
					},
				});
			}

			return this.item.action;
		},

		getActionsButtonName()
		{
			const phrase = this.isFile
				? 'DISK_FOLDER_LIST_TILE_ACTIONS_BUTTON_FILE'
				: 'DISK_FOLDER_LIST_TILE_ACTIONS_BUTTON_FOLDER';

			// A replacer function puts the name in as it is: a string replacement would expand
			// $&, $` and the like, and the name of an object comes from the user.
			return BX.message(phrase).replace('#NAME#', () => this.title);
		},

		setActionsExpanded(expanded)
		{
			this.getActionBlock().setAttribute('aria-expanded', expanded ? 'true' : 'false');
		},

		getActions()
		{
			return this.actions;
		},

		prepareBitrixGptAction()
		{
			const action = (this.actions || []).find((item) => item.id === 'bitrixgpt');

			return BX.Disk.FolderListClass.prepareBitrixGptAction(action, 'disk.folder.list');
		},

		destroyActionsMenu()
		{
			this.actionsStale = false;
			if (this.actionsMenu)
			{
				this.actionsMenu.destroy();
				this.actionsMenu = null;
			}
		},

		getActionsMenu(target)
		{
			// A refresh that lands while the menu fades out comes after its close event, so the
			// stale menu is dropped on the next request instead.
			if (this.actionsStale && this.actionsMenu && !this.actionsMenu.popupWindow.isShown())
			{
				this.destroyActionsMenu();
			}

			if (this.actionsMenu)
			{
				return this.actionsMenu;
			}

			this.actionsMenu = BX.PopupMenu.create(`-disk-folder-list-item-action-menu${this.getId()}`, target, this.actions, {
				autoHide: true,
				offsetLeft: 20,
				angle: true,
				// Five cards of the list look alike, so the menu names the object it belongs to.
				// The option reaches the popup through the menu and lands on the node holding
				// role="menu"; the menu is dropped on renaming, so the name never goes stale.
				ariaLabel: this.getActionsButtonName(),
				// The trap of ui.a11y brings the focus back to the button that opened the menu.
				// Passed explicitly: by default main.popup adds it only when the portal keeps
				// useFocusTrapInDialogs on, and without the trap there is no way back.
				focusTrap: { initialFocus: 'container' },
				// The menu closes by a click outside, by an item and by Escape alike, so the
				// popup itself is the only place that knows whether it is open.
				events: {
					onPopupShow: () => this.setActionsExpanded(true),
					onPopupClose: () => {
						this.setActionsExpanded(false);
						if (this.actionsStale)
						{
							this.actionsStale = false;
							setTimeout(() => this.destroyActionsMenu(), 0);
						}
					},
					onPopupDestroy: () => this.setActionsExpanded(false),
				},
			});

			BX.bind(this.actionsMenu.popupWindow.popupContainer, 'click', (event) => {
				const actionsMenu = this.getActionsMenu();
				if (actionsMenu)
				{
					const target = BX.getEventTarget(event);
					const item = BX.findParent(target, {
						className: 'menu-popup-item',
					}, 10);

					if (!item || !item.dataset.preventCloseContextMenu)
					{
						actionsMenu.close();
					}
				}
			});

			return this.actionsMenu;
		},

		showActionsMenu(event, bindElement)
		{
 			BX.fireEvent(document.body, 'click');

			const actionsMenu = this.getActionsMenu(bindElement);
			actionsMenu.show();
			BX.Disk.FolderListClass.offerBitrixGptMenuItem(
				actionsMenu,
				(this.actions || []).find((item) => item.id === 'bitrixgpt'),
				() => this.prepareBitrixGptAction(),
			).catch(() => {});

			if (!bindElement)
			{
				actionsMenu.popupWindow.popupContainer.style.top = `${event.pageY}px`;
				actionsMenu.popupWindow.popupContainer.style.left = `${event.pageX - 35}px`;
			}
			else if (bindElement)
			{
				const pos = BX.pos(bindElement);
				pos.forceBindPosition = true;
				actionsMenu.popupWindow.setBindElement(bindElement);
				actionsMenu.popupWindow.adjustPosition(pos);
			}
		},
	};
})();

(function() {
	'use strict';

	BX.namespace('BX.Disk');

	// The tile grid drops its selection on every click outside a subtree marked this way, and the
	// panel with its popups lives in the document body.
	const PANEL_DATASET = { 'tile-grid': 'tile-grid-stop-close' };

	// Group actions arrive from class.php with the handler serialized as JS source. The value of
	// an item picks a real method here, so the product actions of the folder list need no eval.
	const GROUP_ACTIONS = {
		download: { method: 'downloadGroup', icon: 'o-download' },
		copy: { method: 'openConfirmCopyGroup', icon: 'o-copy' },
		move: { method: 'openConfirmMoveGroup', icon: 'o-move-to' },
		delete: { method: 'openConfirmDeleteGroup', icon: 'o-trashcan' },
		restore: { method: 'processGridGroupActionRestore', icon: 'o-refresh' },
		destroy: { method: 'openConfirmDestroyGroup', icon: 'o-trashcan' },
	};

	// Row actions carry the icon as an svg url; the panel draws names of ui.icon-set.
	const ROW_ACTION_ICONS = {
		'disk-icon-opened-eye': 'go-to-m',
		ui_icon_actionpanel_connect_to_disk: 'o-disk-shared',
		ui_icon_actionpanel_copy: 'o-copy',
		ui_icon_actionpanel_download: 'o-download',
		ui_icon_actionpanel_edit: 'o-document-update',
		ui_icon_actionpanel_general_access: 'o-key',
		ui_icon_actionpanel_history: 'o-clock-back',
		ui_icon_actionpanel_lock: 'lock-m',
		ui_icon_actionpanel_move: 'o-move-to',
		ui_icon_actionpanel_open: 'o-info-circle',
		ui_icon_actionpanel_recover: 'o-refresh',
		ui_icon_actionpanel_remove: 'o-trashcan',
		ui_icon_actionpanel_rename: 'edit-m',
		ui_icon_actionpanel_share: 'o-share',
		ui_icon_actionpanel_unlock: 'unlock-m',
	};

	// The class the panel puts on the popup of an item menu. A nested submenu is built by
	// ui.system.menu out of the options of its own branch, so the class travels with them.
	const MENU_CLASS = 'ui-air-action-panel__menu';

	const OWN_CLICK_PARENTS = [
		'ui-air-action-panel',
		MENU_CLASS,
		'main-grid-container',
		'ui-grid-tile-item',
	];

	/**
	 * A menu handler is called without an event, while an inline onclick always had the native one
	 * of the click on the item. The node of the item stands for the target, the rest of the surface
	 * an event has is not reproduced.
	 */
	function createStubEvent(node)
	{
		return {
			type: 'click',
			target: node,
			currentTarget: node,
			preventDefault: () => {},
			stopPropagation: () => {},
		};
	}

	/**
	 * The server names a dataset key the way a DOMStringMap reads it, the panel takes the suffix of
	 * the attribute: `preventCloseContextMenu` has to reach the node as `data-prevent-close-context-menu`
	 * to stay readable as `node.dataset.preventCloseContextMenu`, the way the legacy item wrote it.
	 */
	function mapDataset(dataset)
	{
		if (!BX.type.isPlainObject(dataset))
		{
			return null;
		}

		return Object.entries(dataset).reduce((result, [key, value]) => {
			result[key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)] = value;

			return result;
		}, {});
	}

	/**
	 * Attributes of an action reach the node as they came, save for the inline handlers: the panel
	 * runs functions, and the source the server sends has a single supported route through
	 * buildSourceHandler. An `on*` attribute would be a second one, past every check of that route.
	 */
	function mapAttributes(attributes)
	{
		if (!BX.type.isPlainObject(attributes))
		{
			return null;
		}

		return Object.entries(attributes).reduce((result, [name, value]) => {
			if (/^on/i.test(name))
			{
				console.error(`Disk.FolderListActionPanel: an inline handler attribute is dropped, ${name}`);

				return result;
			}

			result[name] = value;

			return result;
		}, {});
	}

	/**
	 * The server marks with `preventCloseContextMenu` the entries a click must leave the menu open
	 * over, the copy-link one of the share section above all. A menu of ui.system.menu decides that
	 * for a whole level, so a single marked entry keeps its level and the levels over it open, the
	 * way the legacy submenu on BX.PopupMenu did for all of them.
	 */
	function keepsMenuOpen(items)
	{
		if (!BX.type.isArray(items))
		{
			return false;
		}

		return items.some((item) => BX.type.isPlainObject(item.dataset) && item.dataset.preventCloseContextMenu);
	}

	/**
	 * A group action carries what it runs either in an ONCHANGE of its own or, the way a DROPDOWN
	 * keeps it, in the options it opens. An entry with neither is a passive control (a label, a
	 * placeholder), and dropping it costs no behavior.
	 */
	function carriesBehavior(item)
	{
		return [item.ONCHANGE, item.ITEMS].some((value) => BX.type.isArray(value) && value.length > 0);
	}

	function resolveIcon(url)
	{
		if (!BX.type.isNotEmptyString(url))
		{
			return null;
		}

		return ROW_ACTION_ICONS[url.split('/').pop().replace(/\.svg$/, '')] || null;
	}

	/**
	 * @namespace BX.Disk
	 * @param {{
	 *     folderList: BX.Disk.FolderListClass,
	 *     commonGrid: BX.Disk.Model.FolderList.CommonGrid,
	 *     renderTo: HTMLElement,
	 *     groupActions: ?Object
	 * }} options
	 */
	const FolderListActionPanel = function(options)
	{
		this.folderList = options.folderList;
		this.commonGrid = options.commonGrid;
		this.renderTo = options.renderTo;
		this.groupActions = options.groupActions || null;

		// Compiled group handlers are shared by every rebuild: the source of an action never changes.
		this.compiledHandlers = new Map();
		this.groupItemsBuilt = false;
		this.subscriptions = [];
		this.outerClickHandler = null;

		this.panel = new BX.UI.AirActionPanel({
			renderTo: this.renderTo,
			dataset: PANEL_DATASET,
			onResetAll: this.resetSelection.bind(this),
			// The panel owns the only resize subscription of the pair and calls back once per frame.
			onGeometryChange: this.adjustHeight.bind(this),
		});

		this.bindEvents();
	};

	FolderListActionPanel.prototype = {
		getPanel()
		{
			return this.panel;
		},

		bindEvents()
		{
			const hide = this.hide.bind(this);

			if (this.commonGrid.isGrid())
			{
				const handleSelect = this.handleGridSelect.bind(this);

				this.subscribe(null, 'Grid::thereSelectedRows', handleSelect);
				this.subscribe(null, 'Grid::allRowsSelected', handleSelect);
				['Grid::updated', 'Grid::noSelectedRows', 'Grid::allRowsUnselected'].forEach((eventName) => {
					this.subscribe(null, eventName, hide);
				});
			}
			else
			{
				const handleSelect = this.handleTileSelect.bind(this);

				this.subscribe(window, 'BX.TileGrid.Grid:selectItem', handleSelect);
				this.subscribe(window, 'BX.TileGrid.Grid:checkItem', handleSelect);
				this.subscribe(window, 'BX.TileGrid.Grid:unSelectItem', this.handleTileUnSelect.bind(this));
				[
					'BX.TileGrid.Grid:redraw',
					'BX.TileGrid.Grid:defineEscapeKey',
					'BX.TileGrid.Grid:lastSelectedItem',
					'BX.TileGrid.Grid:multiSelectModeOff',
				].forEach((eventName) => {
					this.subscribe(window, eventName, hide);
				});
			}

			this.outerClickHandler = this.handleOuterClick.bind(this);
			BX.bind(window, 'click', this.outerClickHandler);
		},

		/** Every custom event is kept with its bound handler, so destroy() takes off exactly what it put on. */
		subscribe(target, eventName, handler)
		{
			this.subscriptions.push({ target, eventName, handler });

			if (target)
			{
				BX.addCustomEvent(target, eventName, handler);
			}
			else
			{
				BX.addCustomEvent(eventName, handler);
			}
		},

		unbindEvents()
		{
			this.subscriptions.forEach(({ target, eventName, handler }) => {
				if (target)
				{
					BX.removeCustomEvent(target, eventName, handler);
				}
				else
				{
					BX.removeCustomEvent(eventName, handler);
				}
			});
			this.subscriptions = [];

			if (this.outerClickHandler)
			{
				BX.unbind(window, 'click', this.outerClickHandler);
				this.outerClickHandler = null;
			}
		},

		destroy()
		{
			this.destroyed = true;
			this.unbindEvents();
			// Takes the inert attribute off the toolbar and the class off the body.
			this.hide();
			this.panel.destroy();
			this.compiledHandlers.clear();
		},

		handleGridSelect()
		{
			const rows = this.commonGrid.instance.getRows();

			this.panel.setTotalSelectedItems(rows.getSelectedIds().length);

			if (rows.getSelectedIds().length > 1)
			{
				this.buildByGroup();
			}
			else
			{
				this.buildByItem(rows.getSelected().pop());
			}
		},

		handleTileSelect(item, tileGrid)
		{
			this.pendingTileGrid = tileGrid || this.commonGrid.instance;
			this.pendingTileSelected = true;
			this.pendingTileItem = item;
			this.scheduleTileFlush();
		},

		handleTileUnSelect(item, tileGrid)
		{
			this.pendingTileGrid = tileGrid || this.commonGrid.instance;
			this.pendingTileUnSelected = true;
			this.scheduleTileFlush();
		},

		/**
		 * Select all and a shift range fire an event per tile in one synchronous run, so the panel
		 * waits for the run to end and follows the final selection once. Not queueMicrotask():
		 * sinon fake timers replace it by default, and the pass would then wait for the clock.
		 */
		scheduleTileFlush()
		{
			if (this.tileFlushScheduled)
			{
				return;
			}

			this.tileFlushScheduled = true;
			// A failed pass stays an unhandled rejection on purpose, so it is not swallowed.
			void Promise.resolve().then(() => this.flushTileSelection());
		},

		flushTileSelection()
		{
			const tileGrid = this.pendingTileGrid || this.commonGrid.instance;
			const wasSelected = this.pendingTileSelected === true;
			const wasUnSelected = this.pendingTileUnSelected === true;
			const lastItem = this.pendingTileItem;

			// Taken before the pass, so an event fired inside it schedules the next pass.
			this.pendingTileGrid = undefined;
			this.pendingTileSelected = undefined;
			this.pendingTileUnSelected = undefined;
			this.pendingTileItem = undefined;
			this.tileFlushScheduled = undefined;

			if (this.destroyed)
			{
				return;
			}

			const selected = tileGrid.getSelectedItems();
			const total = selected.length;

			this.panel.setTotalSelectedItems(total);

			// Nothing selected, or a hide() came after the last events of the run.
			if (total === 0 || (!wasSelected && !wasUnSelected))
			{
				return;
			}

			if (total === 1)
			{
				this.buildByItem(selected[0]);
			}
			else if (wasSelected && tileGrid.isMultiSelectMode())
			{
				this.buildByGroup();
			}
			else if (wasSelected)
			{
				this.buildByItem(selected.includes(lastItem) ? lastItem : selected[total - 1]);
			}
			else
			{
				// Only unselections: the group stays as it is, the destroy action follows the rest.
				this.folderList.refreshDestroyGroupAction();
			}
		},

		buildByGroup()
		{
			if (!this.groupActions)
			{
				return;
			}

			// The group set comes from a static payload and does not depend on what exactly is
			// selected, so it is built once; the counter and the state of the items follow on show().
			if (!this.groupItemsBuilt)
			{
				this.panel.removeItems();
				this.panel.addItems(this.extractGroupItems());
				this.groupItemsBuilt = true;
			}

			this.show();
		},

		buildByItem(item)
		{
			if (!item)
			{
				return;
			}

			const actions = (item.getActions() || []).filter((action) => !action.hideInActionPanel && action.id !== 'bitrixgpt');
			// A submenu handler gets no arguments, so the node of its own item is resolved lazily.
			const triggers = [];
			const options = actions.map((action, index) => this.mapRowAction(action, () => triggers[index]));

			this.panel.removeItems();
			this.groupItemsBuilt = false;
			this.panel.addItems(options).forEach((created, index) => {
				triggers[index] = created.getContainer();
			});

			this.show();
		},

		extractGroupItems()
		{
			const groups = this.groupActions.GROUPS || [];
			const items = (groups[0] && groups[0].ITEMS) || [];

			return items.reduce((buttons, item) => {
				if (item.HIDDEN_IN_PANEL)
				{
					return buttons;
				}

				// The panel of the folder list draws buttons only. An entry with no TYPE is the shorthand
				// of a dropdown option (Snippet::getEditAction(), sent on every writable folder) — no
				// panel ever drew it in the row, so it goes as silently as it did before. A declared
				// type the panel does not draw, a DROPDOWN above all, loses behavior worth a word.
				if (item.TYPE !== 'BUTTON')
				{
					if (BX.type.isNotEmptyString(item.TYPE) && carriesBehavior(item))
					{
						console.error(
							`Disk.FolderListActionPanel: a group action of an unsupported type is dropped, ${item.TYPE}`,
							item,
						);
					}

					return buttons;
				}

				const known = GROUP_ACTIONS[item.VALUE];

				buttons.push({
					id: item.ID || item.VALUE,
					text: item.TEXT || item.NAME,
					title: item.TITLE,
					iconOnly: item.ICON_ONLY,
					icon: known ? known.icon : null,
					disabled: item.DISABLED === true,
					// The item of the panel is where the focus goes back once a popup it opened closes.
					onclick: known
						? (event, panelItem) => this.folderList[known.method](panelItem?.getContainer?.() ?? null)
						: this.buildSourceHandler(this.extractGroupItemSource(item)),
				});

				return buttons;
			}, []);
		},

		/** The fallback for an action class.php gained after GROUP_ACTIONS was written. */
		extractGroupItemSource(item)
		{
			const onchange = (item.ONCHANGE || []).find((entry) => entry.ACTION === 'CALLBACK');
			const handler = onchange && (onchange.DATA || [])[0];

			return handler ? handler.JS : null;
		},

		mapRowAction(action, getTrigger)
		{
			return {
				id: action.id,
				text: action.text,
				title: action.title,
				href: action.href,
				icon: action.actionPanelIcon ?? resolveIcon(action.icon),
				hidden: action.hide === true,
				disabled: action.disabled === true,
				dataset: mapDataset(action.dataset),
				attributes: mapAttributes(action.attributes),
				onclick: this.buildSourceHandler(action.onclick),
				menuItems: this.mapMenuItems(action.items, getTrigger),
				closeOnItemClick: !keepsMenuOpen(action.items),
			};
		},

		mapMenuItems(items, getTrigger)
		{
			if (!BX.type.isArray(items))
			{
				return null;
			}

			return items.map((item) => {
				const options = {
					id: item.id,
					title: item.text,
					onClick: this.buildSourceHandler(item.onclick, getTrigger),
				};

				if (BX.type.isArray(item.items))
				{
					const closeOnItemClick = !keepsMenuOpen(item.items);

					// The popup of a submenu is created from these options alone: without the class
					// a click on its entry would be an outer one and would drop the selection.
					options.subMenu = {
						className: MENU_CLASS,
						items: this.mapMenuItems(item.items, getTrigger),
						closeOnItemClick,
					};
					// A click on the level below closes the level above as well, so both ends of the
					// pair follow the same flag.
					options.closeOnSubItemClick = closeOnItemClick;
				}

				return options;
			});
		},

		/**
		 * Row and group handlers are server-rendered JS source: the legacy panel put them into an
		 * onclick attribute, where `this` was the clicked node and `event` the native one. The panel
		 * API takes functions only, so the source is compiled here and called with the same context.
		 *
		 * Supported are the sources the grid sends today: statements over globals, with the clicked
		 * node as `this`. The `with (document) with (this)` scope of an inline attribute is not
		 * reproduced, so a source that leans on it (a bare `getElementById`, a bare `dataset`) throws
		 * a ReferenceError of its own; a source that does not compile at all is reported and dropped.
		 */
		buildSourceHandler(source, getTrigger)
		{
			if (!BX.type.isNotEmptyString(source))
			{
				return null;
			}

			return (event, item) => {
				const node = (item ? item.getContainer() : (getTrigger && getTrigger())) || null;

				this.compileSource(source)?.call(node, event instanceof Event ? event : createStubEvent(node));
			};
		},

		/**
		 * Compiled on the first activation and kept by its source: most of the mapped items, submenu
		 * entries above all, are never clicked, and the same sources repeat from row to row.
		 */
		compileSource(source)
		{
			if (!this.compiledHandlers.has(source))
			{
				this.compiledHandlers.set(source, this.compile(source));
			}

			return this.compiledHandlers.get(source);
		},

		/** A source of an unsupported shape costs the action, not the panel: the click does nothing. */
		compile(source)
		{
			try
			{
				// eslint-disable-next-line no-new-func
				return new Function('event', source);
			}
			catch (error)
			{
				console.error('Disk.FolderListActionPanel: an action source does not compile', error, source);

				return null;
			}
		},

		show()
		{
			this.panel.show();
			this.adjustHeight();
			this.setToolbarInert(true);

			// The public side effect of the panel: disk and socialnetwork style the page by it.
			BX.addClass(document.body, 'ui-action-panel-shown');

			this.folderList.refreshDestroyGroupAction();
		},

		hide()
		{
			// A pass already scheduled by the events before it updates the counter only.
			this.pendingTileSelected = undefined;
			this.pendingTileUnSelected = undefined;
			this.pendingTileItem = undefined;

			// The toolbar leaves the inert state first: the panel gives the focus back to the control
			// that raised it, and a focus check counts everything inside [inert] as unreachable.
			this.setToolbarInert(false);
			this.panel.hide();
			BX.removeClass(document.body, 'ui-action-panel-shown');
		},

		/**
		 * The panel covers the toolbar completely, so the breadcrumbs and the buttons underneath
		 * have to leave the tab order for as long as it is shown. The panel itself is a child of
		 * the document body, never of this container, so the attribute cannot reach it.
		 */
		setToolbarInert(inert)
		{
			if (inert)
			{
				this.renderTo.setAttribute('inert', '');
			}
			else
			{
				this.renderTo.removeAttribute('inert');
			}
		},

		/** The panel covers the toolbar entirely, so it follows the height of the toolbar. */
		adjustHeight()
		{
			if (!this.panel.isShown())
			{
				return;
			}

			this.panel.getContainer().style.height = `${BX.pos(this.renderTo).height}px`;
		},

		resetSelection()
		{
			if (this.commonGrid.isGrid())
			{
				this.commonGrid.instance.getRows().unselectAll();
				this.commonGrid.instance.adjustCheckAllCheckboxes();
			}
			else
			{
				this.commonGrid.instance.resetSetMultiSelectMode();
				this.commonGrid.instance.resetSelectAllItems();
				this.commonGrid.instance.resetFromToItems();
			}

			this.hide();
		},

		handleOuterClick(event)
		{
			if (!this.panel.isShown())
			{
				return;
			}

			const target = BX.getEventTarget(event);
			// Clicks inside the picker can bubble here before bindAutoHide runs on its 100 ms timer.
			const operationDialog = BX('bx-disk-toolbar-tree');
			if (operationDialog && operationDialog.contains(target))
			{
				return;
			}

			const isOwnClick = OWN_CLICK_PARENTS.some((className) => {
				return BX.hasClass(target, className) || BX.findParent(target, { className }) !== null;
			});

			if (isOwnClick)
			{
				return;
			}

			// The tile grid drops its own selection on the same click, the table grid does not.
			if (this.commonGrid.isGrid())
			{
				this.resetSelection();

				return;
			}

			this.hide();
		},
	};

	BX.Disk.FolderListActionPanel = FolderListActionPanel;
})();
