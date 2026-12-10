import { ajax, Dom, Loc, Runtime, Text, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { Button } from 'ui.buttons';

export function createLazyLegalDocumentFacade(options, onLoaded = () => {})
{
	let facade = null;
	let document = null;
	const savedHandlers = new Set();
	const load = () => {
		facade ??= Runtime.loadExtension('crm.legal-document').then(({ LegalDocument }) => {
			onLoaded(LegalDocument);
			document = new LegalDocument(options);
			for (const subscription of savedHandlers)
			{
				subscription.unsubscribe = document.onDocumentSaved(subscription.handler);
			}

			return document;
		});

		return facade;
	};

	return {
		openCatalog: async () => (await load()).openCatalog(),
		openCard: async (cardOptions) => (await load()).openCard(cardOptions),
		selectVersion: async (selectionOptions) => (await load()).selectVersion(selectionOptions),
		onDocumentSaved: (handler) => {
			const subscription = { handler, unsubscribe: document?.onDocumentSaved(handler) ?? null };
			savedHandlers.add(subscription);

			return () => {
				savedHandlers.delete(subscription);
				subscription.unsubscribe?.();
			};
		},
	};
}

function isLocalPath(value)
{
	return Type.isStringFilled(value) && value.startsWith('/') && !value.startsWith('//');
}

async function loadVersionChoices(formId, cursor, query)
{
	const response = await ajax.runAction('crm.v2.LegalRegistry.Catalog.choices', {
		data: { formId, cursor, limit: 50, query },
	});
	const envelope = response.data;
	const nextCursor = envelope?.data?.nextCursor ?? null;
	if (!envelope || !Array.isArray(envelope.errors) || envelope.errors.length > 0
		|| !Array.isArray(envelope.data?.choices)
		|| (nextCursor !== null && (!Number.isSafeInteger(nextCursor) || nextCursor <= 0)))
	{
		throw new Error('Invalid version choices response');
	}

	return { choices: envelope.data.choices, nextCursor };
}

function renderChoicesError(content, load)
{
	Dom.clean(content);
	content.append(Dom.create('div', {
		attrs: { role: 'alert' },
		text: Loc.getMessage('CRM_LEGAL_DOCUMENT_CATALOG_UNAVAILABLE'),
	}));
	new Button({ text: Loc.getMessage('CRM_LEGAL_DOCUMENT_RELOAD'), onclick: load }).renderTo(content);
}

function renderChoicesLoading(content)
{
	Dom.clean(content);
	content.append(Dom.create('div', {
		attrs: { role: 'status' },
		text: Loc.getMessage('CRM_LEGAL_DOCUMENT_LOADING'),
	}));
}

function mountChoicesPage(content, page, options, facade, LegalDocument, navigation, onSelected)
{
	return LegalDocument.mountVersionSelector(content, {
		choices: page.choices,
		searchQuery: navigation.query,
		nextCursor: page.nextCursor,
		expectedSourceRevision: options.expectedSourceRevision,
		verifyAction: 'crm.v2.LegalRegistry.Catalog.verifyVersion',
		openCard: (cardOptions) => facade.openCard({ ...cardOptions, formId: options.formId }),
		onSearch: navigation.search,
		onNextPage: navigation.next,
		onReload: navigation.reload,
		onSelected,
	});
}

export function createLegalDocumentIntegration(bootstrap)
{
	if (bootstrap?.enabled !== true || !isLocalPath(bootstrap.catalogUrl) || !isLocalPath(bootstrap.cardUrl))
	{
		return null;
	}

	let closeSelector = null;
	let legalDocumentClass = null;
	const facade = createLazyLegalDocumentFacade({
		catalogUrl: bootstrap.catalogUrl,
		cardUrl: bootstrap.cardUrl,
		openSlider: (url) => SidePanel.Instance.open(url, { cacheable: false }),
		chooseVersion: (options) => new Promise((resolve) => {
			closeSelector?.();
			const content = Dom.create('div', { attrs: { 'data-testid': 'crm-legal-version-selector' } });
			const sliderUrl = `crm-legal-version-selector-${Text.getRandom()}`;
			let mounted = null;
			let disposed = false;
			let generation = 0;
			let cursor = null;
			let query = '';
			const dispose = () => {
				if (disposed)
				{
					return;
				}

				disposed = true;
				generation++;
				mounted?.unmount();
				mounted = null;
				closeSelector = null;
				resolve(null);
			};

			const close = () => {
				dispose();
				SidePanel.Instance.getSlider(sliderUrl)?.close();
			};
			closeSelector = close;
			const load = async (pageCursor = cursor, searchQuery = query) => {
				if (disposed)
				{
					return;
				}

				cursor = pageCursor;
				query = searchQuery;
				const current = ++generation;
				mounted?.unmount();
				mounted = null;
				renderChoicesLoading(content);
				try
				{
					const page = await loadVersionChoices(options.formId, pageCursor, searchQuery);
					if (disposed || current !== generation)
					{
						return;
					}

					Dom.clean(content);
					mounted = mountChoicesPage(content, page, options, facade, legalDocumentClass, {
						query: searchQuery,
						search: (value) => load(null, value),
						next: () => load(page.nextCursor, searchQuery),
						reload: () => load(pageCursor, searchQuery),
					}, (selection) => {
						resolve({ ...selection, status: 'published' });
						close();
					});
					if (page.choices.length === 0)
					{
						content.append(Dom.create('div', { text: Loc.getMessage('CRM_LEGAL_DOCUMENT_EMPTY') }));
					}
				}
				catch
				{
					if (!disposed && current === generation)
					{
						renderChoicesError(content, () => {
							void load();
						});
					}
				}
			};
			SidePanel.Instance.open(sliderUrl, {
				cacheable: false,
				contentCallback: () => {
					void load();

					return Promise.resolve(content);
				},
				events: { onClose: dispose, onDestroy: dispose },
			});
		}),
	}, (LegalDocument) => {
		legalDocumentClass = LegalDocument;
	});

	return {
		enabled: true,
		capabilities: bootstrap.capabilities,
		facade,
		destroy: () => closeSelector?.(),
	};
}
