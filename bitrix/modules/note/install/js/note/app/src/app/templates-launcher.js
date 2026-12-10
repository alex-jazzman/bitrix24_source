import { Loc, Type } from 'main.core';
import { NoteRequestError } from 'note.client';

export type TemplatePlaceRequest = {
	title: string,
	hint: string,
	submitText: string,
	// Resolves with `moved` true to close the window, else with the error it shows and stays.
	onSubmit: (destination: { collectionId: number, parentId: number | null }) => Promise<Object>,
};

export type TemplatesLauncherOptions = {
	// note.templates, loaded on the first press: no other extension takes it into its `rel`.
	loadTemplates: () => Promise<Object>,
	// The read-only editor that shows the chosen template, handed to the window.
	previewComponent: Object,
	// The server makes the article ready: the name, the icon and the text of the template.
	createFromTemplate: (params: {
		templateId: number,
		collectionId: number,
		parentId: number | null,
		snapshot: ?Object,
	}) => Promise<Object>,
	// The window that moves articles, asked for a place instead: resolves once it is gone.
	pickPlace: (request: TemplatePlaceRequest) => Promise<boolean>,
	// Shows the new article in the tree and opens it ready for typing.
	revealCreated: (doc: Object) => Promise<void>,
	openTemplate: (template: Object, options: { edit: boolean }) => void,
	notifyError: (content: string) => void,
	notifySuccess: (content: string) => void,
};

/**
 * "Templates" of the sidebar (SC-003, SC-004): the window of one's templates. "Use" asks where the article
 * goes - a base and a parent, in the window that moves articles - and the server makes it there whole, the
 * last of its level, so it opens ready rather than filling in before the eyes of the person (AC-030, AC-031).
 */
export class TemplatesLauncher
{
	#options: TemplatesLauncherOptions;
	#dialog: ?Object = null;
	#opening: boolean = false;

	constructor(options: TemplatesLauncherOptions)
	{
		this.#options = options;
	}

	async open(): Promise<void>
	{
		if (this.#opening)
		{
			return;
		}

		this.#opening = true;
		let templates = null;
		try
		{
			templates = await this.#options.loadTemplates();
		}
		catch
		{
			this.#options.notifyError(Loc.getMessage('NOTE_APP_TEMPLATES_OPEN_FAILED') ?? '');

			return;
		}
		finally
		{
			this.#opening = false;
		}

		this.#dialog?.close();
		this.#dialog = templates.openTemplatesDialog({
			previewComponent: this.#options.previewComponent,
			onUse: (item, snapshot) => this.#use(item, snapshot),
			onOpen: (item, options) => this.#options.openTemplate(item, { edit: options?.edit === true }),
		});
	}

	close(): void
	{
		this.#dialog?.close();
		this.#dialog = null;
	}

	async #use(item: Object, snapshot: ?Object = null): Promise<void>
	{
		const templateId = Number(item?.id) || 0;
		// The last try of the place window: a window closed while it is on its way still gets its article.
		let creating = null;
		await this.#options.pickPlace({
			title: Loc.getMessage('NOTE_APP_TEMPLATE_PLACE_TITLE') ?? '',
			hint: Loc.getMessage('NOTE_APP_TEMPLATE_PLACE_HINT', { '#TITLE#': String(item?.title ?? '') }) ?? '',
			submitText: Loc.getMessage('NOTE_APP_TEMPLATE_PLACE_SUBMIT') ?? '',
			onSubmit: (destination) => {
				creating = this.#options.createFromTemplate({
					templateId,
					collectionId: Number(destination?.collectionId) || 0,
					parentId: (Number(destination?.parentId) || 0) > 0 ? Number(destination.parentId) : null,
					snapshot: snapshot ?? null,
				});

				return creating.then(
					() => ({ moved: true }),
					(error) => ({ moved: false, error: describeFailure(error) }),
				);
			},
		});

		const doc = creating === null ? null : await creating.catch(() => null);
		if ((Number(doc?.id) || 0) <= 0)
		{
			// No place taken, or the server refused it: the window of the templates stays.
			throw new Error('note.app: no article from the template');
		}

		this.#dialog = null;
		if (Type.isFunction(this.#options.revealCreated))
		{
			try
			{
				await this.#options.revealCreated(doc);
			}
			catch
			{
				// The article is there already; a failure to show it must not offer to create another one.
			}
		}

		this.#options.notifySuccess(Loc.getMessage('NOTE_APP_TEMPLATE_USED') ?? '');
	}
}

// A refusal of the server, told by its code, is said in its own words, already localized; anything else is
// one failure. The place window shows it as text.
function describeFailure(error: unknown): NoteRequestError | { message: string }
{
	const failure = NoteRequestError.fromRejection(error);
	if (failure.isRequestFailure || failure.code === '' || !Type.isStringFilled(failure.message))
	{
		return { message: Loc.getMessage('NOTE_APP_TEMPLATE_USE_FAILED') ?? '' };
	}

	return failure;
}
