import { Event, Loc, Runtime } from 'main.core';
import { EventEmitter } from "main.core.events";
import { DirectoryMenu } from 'mail.directorymenu';

const LABELS_SLIDER_URL = '/mail/labels';
const LABELS_SECTION = 'labels';

export class LeftMenu
{
	constructor(config={
		dirsWithUnseenMailCounters: {},
		mailboxId:'',
		filterId: '',
		labelsEnabled: false,
		labels: [],
		labelScopeMailboxId: null,
		systemDirs :
		{
			spam: 'Spam',
			trash: 'Trash',
			outcome: 'Outcome',
			drafts: 'Drafts',
			inbox: 'Inbox',
		}
	})
	{
		const leftDirectoryMenuWrapper = document.querySelector('.mail-left-menu-wrapper');

		this.directoryMenu = new DirectoryMenu({
			dirsWithUnseenMailCounters: config['dirsWithUnseenMailCounters'],
			filterId: config['filterId'],
			systemDirs: config['systemDirs'],
			sortMode: config['sortMode'],
			collapsedFolders: config['collapsedFolders'],
			folderCustomOrder: config['folderCustomOrder'],
			folderDefaultOrder: config['folderDefaultOrder'],
			manualSortingAvailable: config['manualSortingAvailable'],
			mailboxId: config['mailboxId'],
			onDirectorySelect: config['onDirectorySelect'],
			listImprovementsEnabled: Boolean(config['listImprovementsEnabled']),
			favoritesLabel: config['favoritesLabel'],
			favoritesActive: Boolean(config['favoritesActive']),
			labelsEnabled: Boolean(config['labelsEnabled']),
		});

		const favoritesNode = this.directoryMenu.getFavoritesNode();
		const foldersNode = this.directoryMenu.getNode();

		// folders, then favorites, then labels when they are on
		leftDirectoryMenuWrapper.append(foldersNode);

		if (favoritesNode)
		{
			leftDirectoryMenuWrapper.append(favoritesNode);
		}

		// draft and scheduled sections are rendered on the server above the folders, and their place is under
		// them: in the favorites block where there is one, right after the folders where there is not
		const messageSections = leftDirectoryMenuWrapper.querySelectorAll('.mail-draft-navigation');
		messageSections.forEach((section) => {
			(favoritesNode ?? leftDirectoryMenuWrapper).append(section);
		});

		if (config['labelsEnabled'])
		{
			this.#mountLabels(config, leftDirectoryMenuWrapper);
		}
	}

	#mountLabels(config, wrapper)
	{
		const { LabelCollection, apiClient } = BX.Mail.Label.Core;
		const { LabelsMenu } = BX.Mail.Label.Menu;

		const filter = BX.Main.filterManager.getById(config['filterId']);

		this.apiClient = apiClient;
		this.filter = filter;
		this.labelScopeMailboxId = config['labelScopeMailboxId'] ?? null;
		this.labelMailboxes = config['labelMailboxes'] ?? [];
		this.inboxPath = config['systemDirs']?.inbox ?? '';
		this.labelCollection = new LabelCollection(config['labels'] || []);
		this.labelsRequestVersion = 0;
		this.labelsMenu = new LabelsMenu({
			container: wrapper,
			labels: this.labelCollection.getAll(),
			onSelect: (labelId) => this.#selectLabel(filter, labelId),
			onCreate: () => this.#openLabelsQuickCreate(),
		});

		this.labelsMenu.render();

		// the labels live outside the folder bundle, so they join its single point of
		// switching the highlight between the sections
		this.directoryMenu.registerSection(LABELS_SECTION, {
			activate: (labelId) => this.labelsMenu.setActive(labelId),
			deactivate: () => this.labelsMenu.setActive(null),
			// Opening the drafts does not take the label out of the filter, and closing them
			// brings no apply of that filter either. Without this the highlight would go to a
			// folder while the list stays narrowed down to the label.
			claim: () => this.#activeLabelId(filter),
		});

		this.#overrideDirectorySelection(filter);

		this.filterApplyHandler = () => this.#syncActiveLabel(filter);
		EventEmitter.subscribe('BX.Main.Filter:apply', this.filterApplyHandler);
		this.labelsChangedHandler = () => this.#refetchLabels();
		this.#getSidePanelEventTarget().addCustomEvent('Mail.Label:assignmentChanged', this.labelsChangedHandler);

		this.labelsSliderCloseHandler = (sliderEvent) => this.#handleLabelsSliderClose(sliderEvent);
		this.labelsEventTargets = new Set([this.#getSidePanelEventTarget()]);
		if (typeof BX !== 'undefined' && BX.addCustomEvent)
		{
			this.labelsEventTargets.add(BX);
		}
		this.labelsEventTargets.forEach(
			(target) => target.addCustomEvent('SidePanel.Slider:onCloseComplete', this.labelsSliderCloseHandler),
		);

		// window.top.BX outlives this document, so its handler has to go away with the document.
		Event.bind(window, 'pagehide', this.#handlePageLeave);

		this.#restoreActiveState(config);
	}

	#handlePageLeave = () => {
		this.destroy();
	};

	destroy()
	{
		if (!this.labelsSliderCloseHandler)
		{
			return;
		}

		this.labelsEventTargets.forEach(
			(target) => target.removeCustomEvent('SidePanel.Slider:onCloseComplete', this.labelsSliderCloseHandler),
		);
		this.labelsSliderCloseHandler = null;

		EventEmitter.unsubscribe('BX.Main.Filter:apply', this.filterApplyHandler);
		this.filterApplyHandler = null;
		this.#getSidePanelEventTarget().removeCustomEvent('Mail.Label:assignmentChanged', this.labelsChangedHandler);
		this.labelsChangedHandler = null;

		Event.unbind(window, 'pagehide', this.#handlePageLeave);

		this.labelsQuickCreateRequestVersion = (this.labelsQuickCreateRequestVersion ?? 0) + 1;
		this.labelsQuickCreate?.destroy();
		this.labelsMenu?.destroy();
	}

	#getSidePanelEventTarget()
	{
		if (window.top && window.top.BX && window.top.BX.addCustomEvent)
		{
			return window.top.BX;
		}

		return BX;
	}

	#handleLabelsSliderClose(sliderEvent)
	{
		const url = sliderEvent?.getSlider?.()?.getUrl?.() ?? '';
		if (url.includes(LABELS_SLIDER_URL))
		{
			this.#refetchLabels();
			BX.Mail.Label.AssignMenu?.invalidateSharedLabels();
		}
	}

	#restoreActiveState(config)
	{
		this.#applyActiveLabel(parseInt(config['labelActiveId'], 10));
	}

	openLabelsCreation()
	{
		this.#openLabelsQuickCreate();
	}

	// A name and a color are the whole of most labels, and a dialog asks for both without taking the
	// screen away. The mailbox of the label and its automatic rules stay in the form behind «расширенные».
	#openLabelsQuickCreate()
	{
		if (this.labelsQuickCreateLoading)
		{
			return;
		}

		const requestVersion = (this.labelsQuickCreateRequestVersion ?? 0) + 1;
		this.labelsQuickCreateRequestVersion = requestVersion;
		this.labelsQuickCreateLoading = Runtime.loadExtension('mail.label.quick-create')
			.then(({ QuickCreate }) => {
				if (requestVersion !== this.labelsQuickCreateRequestVersion)
				{
					return;
				}

				this.labelsQuickCreate?.destroy();
				this.labelsQuickCreate = new QuickCreate({
					mailboxId: this.labelScopeMailboxId ?? 0,
					mailboxes: this.labelMailboxes,
					onCreated: () => {
						BX.Mail.Label.AssignMenu?.invalidateSharedLabels();
						this.#refetchLabels();
						EventEmitter.emit('Mail.Label:definitionChanged');
					},
					onAdvanced: (draft) => this.#openLabelsSlider(draft),
				});
				this.labelsQuickCreate.show();
			})
			.catch(() => {
				if (requestVersion === this.labelsQuickCreateRequestVersion)
				{
					this.#openLabelsSlider();
				}
			})
			.finally(() => {
				this.labelsQuickCreateLoading = null;
			});
	}

	/**
	 * Narrowing the list down to a label from outside the menu — from the label a message wears in
	 * the list. The section of the menu follows, so the screen does not end up filtered by a label
	 * nothing is highlighted for.
	 */
	selectLabel(labelId)
	{
		this.#selectLabel(this.filter, labelId);
	}

	#selectLabel(filter, labelId)
	{
		if (!filter)
		{
			return;
		}

		// the label is a section of its own: the screen leaves the drafts and the
		// address drops the section marker before the filter reloads the list
		BX.Mail.Home.MessageList?.hideDrafts();
		BX.Mail.Home.MessageList?.leaveFavoritesSection();

		this.#syncLabelFilterItems(filter);

		const filterApi = filter.getApi();
		filterApi.setFields({ LABEL_ID: String(labelId), DIR: '' });
		filterApi.apply();
	}

	#syncLabelFilterItems(filter)
	{
		if (!filter)
		{
			return;
		}

		const fields = filter.getParam('FIELDS');
		if (!Array.isArray(fields))
		{
			return;
		}

		const labelField = fields.find((field) => field.NAME === 'LABEL_ID');
		if (!labelField)
		{
			return;
		}

		const emptyItem = (labelField.ITEMS || []).find((item) => item.VALUE === '') ?? { NAME: '', VALUE: '' };
		labelField.ITEMS = [
			emptyItem,
			...this.labelCollection.getAll().map((label) => ({ NAME: label.name, VALUE: String(label.id) })),
		];
	}

	#overrideDirectorySelection(filter)
	{
		const originalChooseFunction = this.directoryMenu.chooseFunction.bind(this.directoryMenu);
		this.directoryMenu.chooseFunction = (path) => {
			if (filter)
			{
				filter.getApi().setFields({ LABEL_ID: '' });
			}
			originalChooseFunction(path);
		};
	}

	#syncActiveLabel(filter)
	{
		if (!filter)
		{
			return;
		}

		this.#applyActiveLabel(this.#activeLabelId(filter) ?? 0);
	}

	/** @return {?number} id of the label the filter is narrowed down to, null when it is not */
	#activeLabelId(filter)
	{
		if (!filter)
		{
			return null;
		}

		const labelId = parseInt(filter.getFilterFieldsValues()['LABEL_ID'], 10);

		return labelId > 0 ? labelId : null;
	}

	// The label state is read back from the filter, and any filter of the screen -
	// the drafts one included - reports its apply here, so the label is re-asserted
	// only while no other section owns the highlight.
	#applyActiveLabel(labelId)
	{
		if (labelId > 0)
		{
			this.directoryMenu.syncSection(LABELS_SECTION, labelId);
		}
		else
		{
			this.directoryMenu.releaseSection(LABELS_SECTION);
		}
	}

	#openLabelsSlider(draft = null)
	{
		if (!BX.SidePanel)
		{
			return;
		}

		const url = new URL(`${LABELS_SLIDER_URL}?form=y`, window.location.origin);
		if (draft?.name)
		{
			url.searchParams.set('name', draft.name);
		}
		if (draft?.color)
		{
			url.searchParams.set('color', draft.color);
		}
		if (draft?.mailboxId)
		{
			url.searchParams.set('mailboxId', String(draft.mailboxId));
		}

		BX.SidePanel.Instance.open(`${url.pathname}${url.search}`, {
			width: 680,
			cacheable: false,
		});
	}

	#refetchLabels()
	{
		const requestVersion = ++this.labelsRequestVersion;
		this.apiClient.list(this.labelScopeMailboxId)
			.then((labels) => {
				if (requestVersion !== this.labelsRequestVersion)
				{
					return;
				}
				const activeLabelId = this.#getActiveLabelId();
				const previousName = this.labelCollection.getById(activeLabelId)?.name;
				this.labelCollection.setAll(labels);
				this.labelsMenu.setLabels(this.labelCollection.getAll());
				this.#syncLabelFilterItems(this.filter);
				this.#reassignActiveLabelIfMissing();
				const currentName = this.labelCollection.getById(activeLabelId)?.name;
				if (currentName && previousName !== currentName)
				{
					this.filter.getApi().setFields({ LABEL_ID: String(activeLabelId) });
					this.filter.getApi().apply();
				}
			})
			.catch(() => {
				if (requestVersion === this.labelsRequestVersion)
				{
					this.#notifyError();
				}
			});
	}

	#notifyError()
	{
		top.BX.UI.Notification.Center.notify({
			autoHideDelay: 2000,
			content: Loc.getMessage('MAIL_MESSAGE_LIST_LABELS_LOAD_ERROR'),
		});
	}

	#reassignActiveLabelIfMissing()
	{
		const activeLabelId = this.#getActiveLabelId();
		if (activeLabelId <= 0 || this.labelCollection.getById(activeLabelId))
		{
			return;
		}

		this.labelsMenu.setActive(null);
		this.directoryMenu.releaseSection(LABELS_SECTION);
		this.filter?.getApi().setFields({ LABEL_ID: '' });
		this.filter?.getApi().apply();
	}

	#getActiveLabelId()
	{
		if (!this.filter)
		{
			return 0;
		}

		return parseInt(this.filter.getFilterFieldsValues()['LABEL_ID'], 10) || 0;
	}

	#selectDefaultFolder()
	{
		if (this.inboxPath)
		{
			this.directoryMenu.chooseFunction(this.inboxPath);
		}
	}
}
