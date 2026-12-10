import { Dom, Loc, Tag, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import 'ui.design-tokens';
import {
	FileOrigin,
	UploaderError,
	UploaderEvent,
	type UploaderFile,
	type UploaderFileOptions,
	type UploaderOptions,
} from 'ui.uploader.core';
import { TileWidget } from 'ui.uploader.tile-widget';

import './style.css';

/**
 * The file input of the dropzone. An internal class of `ui.uploader.tile-widget` that no contract of that
 * module declares, spelled the same way in the card (`bizproc.workflow.info`, template `slider`).
 */
const DROP_INPUT_SELECTOR: string = 'input.ui-tile-uploader-drop-input';

/** The prefix of the test id of the values where the configuration names none: the one of the task card. */
const DEFAULT_TEST_ID: string = 'task-file-field';

/** The mounted widget: no instance type is exported, so it is spelled through the class. */
type UploaderWidget = InstanceType<typeof TileWidget>;

/**
 * What the controller is sent (DTO-02), taken from the container as the server wrote it. The set goes into
 * the salt of the token signature (`Uploader::getTokenSalt`) whole, so a key added here would leave the
 * files already in the dropzone with tokens the server no longer accepts.
 */
type TaskUploaderControllerOptions = {
	[key: string]: string | number,
};

/** The contract of the container the server draws (TPL-01), as far as this control reads it. */
export type TaskFileConfig = {
	controller: string,
	controllerOptions: TaskUploaderControllerOptions,
	/** The name of the form control (`bpriact_<code>`), NOT the code of the field. */
	hiddenFieldName: string,
	multiple: boolean,
	required: boolean,
	/** The files are shown and not edited: no drop area, no removal, and the value is not submitted. */
	readonly?: boolean,
	/** The prefix of `data-testid` of the values, `task-file-field` where it is left out. */
	testId?: string,
	/**
	 * The visible label of the field, without the mark of the requirement, that the file panel is named
	 * after. Kept out of `controllerOptions`: the salt of the token is counted over those (see above).
	 */
	label?: string,
	files: UploaderFileOptions[],
};

/**
 * Widget options this control is responsible for. The declared type calls `hideDropArea` and `readonly`
 * required too, while the constructor defaults its options to `{}` - so they are optional here and set
 * only for a field shown read-only.
 */
type TaskFileWidgetOptions = {
	autoCollapse: boolean,
	compact: boolean,
	removeFromServer: boolean,
	readonly?: boolean,
	hideDropArea?: boolean,
	enableDropzone?: boolean,
	fieldLabel?: string,
};

export type TaskFileControlOptions = {
	/** The value changed: an upload of the person finished, or a tile was taken away. */
	onChange?: () => void,
	/** An upload started or ended. While it is on, the task has no value to decide on yet. */
	onUploadingChange?: (uploading: boolean) => void,
	/**
	 * Set as the custom validity of the dropzone input while an upload runs, so that the form the field
	 * stands in refuses a submit - `requestSubmit()` included - until the value is there to be sent.
	 */
	busyValidityMessage?: string,
};

/**
 * Both option types the widget declares are stricter than what it accepts, so the cast is done once here
 * and the call site stays type-checked, the way `bizproc.fields.file` does it.
 */
const TaskFileTileWidget = TileWidget as unknown as new (
	uploaderOptions: UploaderOptions,
	widgetOptions: TaskFileWidgetOptions,
) => UploaderWidget;

/**
 * The file field of a task card: the tile uploader widget of `ui` mounted into the container the server
 * draws (TPL-01), with the value carried by hidden inputs of its own fieldset. The rules of the value
 * below follow `bizproc/install/js/bizproc/fields/file/src/index.ts`; only what differs is spelled out.
 *
 * The card owns the lifetime: it mounts a control per container when it draws a task and destroys them
 * before the form is re-drawn, because Vue empties the node it mounts into and a widget instance is
 * single-use (renderTo() mounts only while the root component is null).
 *
 * Nothing of the task is read out of the surroundings: its identifier travels in the configuration of the
 * container, inside the controller options the salt of the token is counted over.
 */
export class TaskFileControl
{
	readonly #node: HTMLElement;

	readonly #config: TaskFileConfig;

	readonly #options: TaskFileControlOptions;

	/** Container of the hidden inputs - a fieldset, so that the value can be left out of a submit. */
	readonly #hiddenFields: HTMLElement;

	/** The node the widget is mounted into: a sibling of the fieldset, since Vue empties it. */
	readonly #controlNode: HTMLElement;

	/**
	 * The hidden input this control wrote for a file it was seeded with, so that a removal can take it
	 * away again (see #assignSeededHiddenFields). Keyed weakly by the file itself.
	 */
	readonly #seededHiddenFields: WeakMap<UploaderFile, HTMLInputElement> = new WeakMap();

	/**
	 * The file of the value a single field held before an upload took its place, by that upload: the
	 * uploader drops the held file before it checks the new one, so a refused upload would leave the
	 * field empty and the save would delete the file (see #restoreReplaced).
	 */
	readonly #replacedFiles: WeakMap<UploaderFile, UploaderFileOptions> = new WeakMap();

	/** The file of the value a pick is about to replace, from the pick to the add of its file. */
	#replacing: UploaderFileOptions | null = null;

	#widget: UploaderWidget | null = null;

	/** The hidden note of the requirement (#describeRequirement); the destroy takes it away again. */
	#requirementNote: HTMLElement | null = null;

	/** The note of a refused upload the field took its file back after (#showRefusal). */
	#refusalNote: HTMLElement | null = null;

	/** Mutes the events of the destroy: it empties the file list and announces every removal. */
	#released: boolean = false;

	#uploading: boolean = false;

	constructor(node: HTMLElement, config: TaskFileConfig, options: TaskFileControlOptions = {})
	{
		this.#node = node;
		this.#config = config;
		this.#options = options;

		this.#hiddenFields = Tag.render`
			<fieldset class="bizproc-task-file-field__hidden-fields" hidden></fieldset>
		`;
		const testId = Type.isStringFilled(config.testId) ? config.testId : DEFAULT_TEST_ID;

		// through the attribute and not through the template: the prefix is text from outside
		Dom.attr(this.#hiddenFields, 'data-testid', `${testId}-values`);

		if (this.#isReadonly())
		{
			// a disabled fieldset is left out of a submit: the server takes nothing from a field shown only
			Dom.attr(this.#hiddenFields, 'disabled', '');
		}

		this.#controlNode = Tag.render`<div class="bizproc-task-file-field__control"></div>`;

		Dom.append(this.#hiddenFields, node);
		Dom.append(this.#controlNode, node);

		this.#widget = this.createWidget(
			this.#getUploaderOptions(),
			this.#getWidgetOptions(),
			this.#controlNode,
		);

		// past the widget: the hidden inputs of the seeded files are this control's own to write
		this.#assignSeededHiddenFields();
		this.#uploading = this.isUploading();
		this.#syncBusyValidity();

		// a field shown only has no input to describe and nothing the person could fill in
		if (config.required && !this.#isReadonly())
		{
			this.#describeRequirement();
		}
	}

	/** A seam: a mounted widget raises a real uploader, so tests replace this method, not the widget. */
	protected createWidget(
		uploaderOptions: UploaderOptions,
		widgetOptions: TaskFileWidgetOptions,
		node: HTMLElement,
	): UploaderWidget
	{
		const widget = new TaskFileTileWidget(uploaderOptions, widgetOptions);

		widget.renderTo(node);

		return widget;
	}

	/**
	 * The identifiers the value is made of, read off the uploader and never off the DOM: the hidden inputs
	 * are written after the event that announces the file, so the markup is one file behind.
	 */
	getValue(): string[]
	{
		return this.#getFiles()
			.filter((file: UploaderFile) => TaskFileControl.#belongsToValue(file))
			.map((file: UploaderFile) => file.getServerFileId())
			.filter((id: string | number | null) => TaskFileControl.#isFileIdentifier(id))
			.map((id: string | number) => String(id))
		;
	}

	/** An upload of the person is still running, so the field has no value to decide on yet. */
	isUploading(): boolean
	{
		return this.#getFiles().some((file: UploaderFile) => TaskFileControl.#isUploadInFlight(file));
	}

	/**
	 * Takes the control off the container, keeping every file it holds on the server. Idempotent.
	 *
	 * Step order is the order of `FileField#release`: mute the events first, then clear the
	 * server-deletion flag, because destroying the adapter deletes its files from the server by default.
	 * Destroy after unmount: the adapter is owned from outside, so unmounted() leaves it alone.
	 */
	destroy(): void
	{
		const widget = this.#widget;

		if (Type.isNull(widget))
		{
			return;
		}

		this.#released = true;
		this.#widget = null;

		widget.getAdapter().setRemoveFilesFromServerWhenDestroy(false);

		// only when mounted: getVueApp() would create an app just to throw it away
		if (!Type.isNull(widget.getRootComponent()))
		{
			widget.getVueApp().unmount();
		}

		widget.getAdapter().destroy();

		Dom.remove(this.#controlNode);
		Dom.remove(this.#hiddenFields);
		Dom.remove(this.#requirementNote);
		this.#requirementNote = null;
		this.#clearRefusal();
	}

	#isReadonly(): boolean
	{
		return this.#config.readonly === true;
	}

	/**
	 * Compact: the card is narrow, and a list longer than a page collapses behind a counting tile. A field
	 * shown only draws neither the drop area nor the tile actions, and takes no file dropped onto it either.
	 * The keys of the read-only mode are left out of an editable field, which is built as it always was, and
	 * the label of the field is handed over only where the configuration carries one.
	 */
	#getWidgetOptions(): TaskFileWidgetOptions
	{
		const options: TaskFileWidgetOptions = { autoCollapse: true, compact: true, removeFromServer: false };

		if (Type.isStringFilled(this.#config.label))
		{
			options.fieldLabel = this.#config.label;
		}

		if (this.#isReadonly())
		{
			return { ...options, readonly: true, hideDropArea: true, enableDropzone: false };
		}

		return options;
	}

	#getFiles(): UploaderFile[]
	{
		return this.#widget?.getUploader()?.getFiles() ?? [];
	}

	/**
	 * `hiddenFieldName` is the name of the form control the server counted, and the uploader appends the
	 * `[]` of a multiple field itself. `assignServerFile` is off because a seeded file gets its hidden
	 * input from the uploader too late to be the value: `Uploader#setHiddenField` runs off LOAD_COMPLETE
	 * and not at all off LOAD_ERROR, so a submit before that answer - and every submit after a failed
	 * one - would save emptiness over the identifiers the field is showing (see
	 * #assignSeededHiddenFields).
	 *
	 * Removal from the server is off in both places it can happen - the destroy above and the tile below:
	 * the uploader does not remove a permanent file and the task controller grants no right to remove, so
	 * the attempt would only draw an error on the tile.
	 */
	#getUploaderOptions(): UploaderOptions
	{
		return {
			controller: this.#config.controller,
			controllerOptions: this.#config.controllerOptions,
			multiple: this.#config.multiple,
			autoUpload: true,
			assignServerFile: false,
			hiddenFieldsContainer: this.#hiddenFields,
			hiddenFieldName: this.#config.hiddenFieldName,
			files: this.#getSeedFiles(),
			events: {
				[UploaderEvent.BEFORE_FILES_ADD]: this.#handleBeforeFilesAdd,
				[UploaderEvent.FILE_ADD_START]: this.#handleFileAddStart,
				[UploaderEvent.FILE_COMPLETE]: this.#handleFileComplete,
				[UploaderEvent.FILE_ERROR]: this.#handleFileError,
				[UploaderEvent.FILE_REMOVE]: this.#handleFileRemove,
				[UploaderEvent.FILE_STATUS_CHANGE]: this.#handleFileStatusChange,
			},
		};
	}

	/**
	 * The metadata of the files already attached (DTO-01), the empty elements left out. An empty one is a
	 * value with no living record behind it - a deleted file, an expression - and it would reach the
	 * uploader as a file without a name, that is as a file to load from the server; the load of a permanent
	 * file of a task field is refused, so the tile would come out an error where there is nothing to show.
	 *
	 * A field that is not multiple is seeded with the first file only: the uploader weighs a list as a
	 * whole and takes none of it where a second file exceeds the count, which would leave the field
	 * showing nothing and submit emptiness over what it holds.
	 */
	#getSeedFiles(): UploaderFileOptions[]
	{
		const seeded = this.#config.files.filter((file: UploaderFileOptions) => {
			return Type.isPlainObject(file) && TaskFileControl.#isFileIdentifier(file.serverFileId);
		});

		return this.#config.multiple ? seeded : seeded.slice(0, 1);
	}

	/**
	 * Writes the hidden input of every seeded file, so that a submit carries the stored identifiers from
	 * the mount on and not from the load of their metadata on (see #getUploaderOptions).
	 *
	 * Read off the uploader and not off the seed handed to it: a seed the uploader refused is no part of
	 * the value either, and reading the list keeps this answer and getValue() built from the same one.
	 * The uploader appends its own inputs after these, so the seeded files travel ahead of the uploads.
	 */
	#assignSeededHiddenFields(): void
	{
		this.#getFiles().forEach((file: UploaderFile) => this.#assignSeededHiddenField(file));
	}

	/** The hidden input of one file given by identifier: a seeded one, or one put back by #restoreReplaced. */
	#assignSeededHiddenField(file: UploaderFile): void
	{
		const fileId = file.getServerFileId();

		if (file.getOrigin() !== FileOrigin.SERVER || !TaskFileControl.#isFileIdentifier(fileId))
		{
			return;
		}

		const input = Tag.render<HTMLInputElement>`<input type="hidden">`;

		// through properties and not through the template: both are text from outside
		input.name = this.#config.hiddenFieldName + (this.#config.multiple ? '[]' : '');
		input.value = String(fileId);

		Dom.append(input, this.#hiddenFields);
		this.#seededHiddenFields.set(file, input);
	}

	/** Takes back what #assignSeededHiddenFields wrote for one file. Silent about any other file. */
	#dropSeededHiddenField(file: UploaderFile): void
	{
		const input = this.#seededHiddenFields.get(file);

		if (Type.isUndefined(input))
		{
			return;
		}

		this.#seededHiddenFields.delete(file);
		Dom.remove(input);
	}

	/**
	 * A finished upload is a change of the value, except for seeded files: the uploader announces each of
	 * them as complete, while those files are the value the control was mounted over.
	 */
	#handleFileComplete = (event: BaseEvent): void => {
		const file: UploaderFile | undefined = event.getData()?.file;

		this.#syncUploading();

		if (file?.getOrigin() === FileOrigin.SERVER)
		{
			return;
		}

		this.#scheduleChange();
	};

	/**
	 * A removal is a change of the value, except where it is this control's own doing - the destroy
	 * emptying the uploader. The input of a seeded file goes before that question is asked: left behind,
	 * it would submit an identifier the field no longer holds.
	 */
	#handleFileRemove = (event: BaseEvent): void => {
		const file: UploaderFile | undefined = event.getData()?.file;

		if (!Type.isUndefined(file))
		{
			this.#dropSeededHiddenField(file);
		}

		// the note speaks of the file the field holds, which is gone now
		this.#clearRefusal();
		this.#syncUploading();

		if (this.#released)
		{
			return;
		}

		this.#scheduleChange();
	};

	/**
	 * A pick of the person in a single field: remembers the file of the value it is about to replace. The
	 * uploader emits this before the replacement, while the held file is still in its list. A pick the
	 * uploader refuses adds no file, so the memory is dropped a microtask later.
	 */
	#handleBeforeFilesAdd = (): void => {
		this.#clearRefusal();

		if (this.#config.multiple)
		{
			return;
		}

		const [held] = this.#getFiles();

		if (Type.isUndefined(held))
		{
			this.#replacing = null;

			return;
		}

		this.#keepTemporaryFile(held);
		this.#replacing = this.#getValueBehind(held);

		void Promise.resolve().then((): void => {
			this.#replacing = null;
		});
	};

	/**
	 * The uploader replaces a single file with `removeFromServer` on (`Uploader#addFile`), and for a
	 * finished upload that deletes the temporary file behind its token - the one #restoreReplaced may have
	 * to give back. Without a remove controller the file leaves the list and its temporary file stays;
	 * where the new upload is taken, the uploader agent clears that file once it expires, as it does for a
	 * tile taken away (the widget removes nothing from the server either).
	 */
	#keepTemporaryFile(held: UploaderFile): void
	{
		if (held.getOrigin() === FileOrigin.CLIENT && held.isComplete())
		{
			held.setRemoveController(null);
		}
	}

	/** Ties the file a pick replaced to the upload that took its place; the uploader adds it right after. */
	#handleFileAddStart = (event: BaseEvent): void => {
		const file: UploaderFile | undefined = event.getData()?.file;
		const replaced = this.#replacing;

		this.#replacing = null;

		if (!Type.isNull(replaced) && file?.getOrigin() === FileOrigin.CLIENT)
		{
			this.#replacedFiles.set(file, replaced);
		}
	};

	/**
	 * A refused upload in a single field gives the field back the file it replaced, as the old control
	 * kept the value where the new file did not pass the check. Deferred: the uploader is still inside the
	 * dispatch of the failure and moves on to the next file right after it.
	 */
	#handleFileError = (event: BaseEvent): void => {
		const { file, error } = event.getData() ?? {};
		const replaced = Type.isUndefined(file) ? undefined : this.#replacedFiles.get(file);

		if (Type.isUndefined(replaced))
		{
			return;
		}

		this.#replacedFiles.delete(file);

		void Promise.resolve().then((): void => this.#restoreReplaced(file, replaced, error));
	};

	/**
	 * The file of the value a held file stands for: the file itself, or - for an upload not finished yet -
	 * the one it replaced, so that a second pick during an upload keeps the value it would lose too.
	 */
	#getValueBehind(file: UploaderFile): UploaderFileOptions | null
	{
		if (TaskFileControl.#belongsToValue(file) && TaskFileControl.#isFileIdentifier(file.getServerFileId()))
		{
			return TaskFileControl.#getRestoreOptions(file);
		}

		return this.#replacedFiles.get(file) ?? null;
	}

	/**
	 * Puts the replaced file back in place of the refused one - in a single field the add replaces - and
	 * tells why, since the tile that carried the error goes away with the refused file. Only the add runs
	 * quietly: the widget would follow the refusal with the removal of the refused file and the add of the
	 * old one, while the refusal, told once the add is over, already says both.
	 */
	#restoreReplaced(refused: UploaderFile, replaced: UploaderFileOptions, error: unknown): void
	{
		const uploader = this.#widget?.getUploader();

		if (this.#released || Type.isNil(uploader) || !uploader.getFiles().includes(refused))
		{
			return;
		}

		const refusedName = refused.getName();
		const restored = this.#runQuietly(() => uploader.addFile(replaced));

		if (Type.isNull(restored))
		{
			return;
		}

		this.#assignSeededHiddenField(restored);
		this.#showRefusal(refusedName, error);
	}

	/**
	 * Runs an action with the files of the widget, keeping the widget from announcing the adds and removals
	 * it makes. The widget of an older `ui` knows no quiet action and runs it as it always did.
	 */
	#runQuietly<T>(action: () => T): T
	{
		const widget = this.#widget;

		if (!Type.isNull(widget) && Type.isFunction(widget.runQuietly))
		{
			return widget.runQuietly(action);
		}

		return action();
	}

	/**
	 * Tells of the refusal beside the field and to the screen reader, leaving the focus where it is: the
	 * error popup of the widget takes the focus into a dialog and gives it back to the page, not to the
	 * field. The note describes the dropzone input, so the reason is heard again on the way back to it.
	 */
	#showRefusal(fileName: string, error: unknown): void
	{
		// the reason stands between two sentences of the phrase, so a part of it with no stop of its own gets one
		const reason = error instanceof UploaderError
			? [error.getMessage(), error.getDescription()]
				.map((part) => (Type.isString(part) ? part.trim() : ''))
				.filter((part) => part !== '')
				.map((part) => (/[!.?…]$/u.test(part) ? part : `${part}.`))
				.join(' ')
			: ''
		;
		const phrase = Loc.getMessage('BIZPROC_TASK_FILE_FIELD_REFUSED', {
			'#FILE_NAME#': fileName,
			'#REASON#': reason,
		}) ?? '';
		const text = phrase.replaceAll(/\s+/g, ' ').trim();

		// an unloaded phrase comes back as '', and a note of it would say nothing
		if (!Type.isStringFilled(text))
		{
			return;
		}

		const noteId = `bizproc-task-file-refused-${Text.getRandom().toLowerCase()}`;
		const note: HTMLElement = Tag.render`<div class="bizproc-task-file-field__refusal" id="${noteId}"></div>`;

		// through the property and not through the template: the name and the reason are text from outside
		note.textContent = text;
		Dom.append(note, this.#node);
		this.#refusalNote = note;

		const input = this.#node.querySelector<HTMLInputElement>(DROP_INPUT_SELECTOR);
		const describedBy = input?.getAttribute('aria-describedby');

		if (!Type.isNull(input))
		{
			Dom.attr(input, 'aria-describedby', Type.isStringFilled(describedBy) ? `${describedBy} ${noteId}` : noteId);
		}

		LiveAnnouncer.announce(text, 'assertive');
	}

	/** Takes the note of a refusal away together with the description it gave the dropzone input. */
	#clearRefusal(): void
	{
		const note = this.#refusalNote;

		if (Type.isNull(note))
		{
			return;
		}

		this.#refusalNote = null;
		Dom.remove(note);

		const input = this.#node.querySelector<HTMLInputElement>(DROP_INPUT_SELECTOR);

		if (Type.isNull(input))
		{
			return;
		}

		const describedBy = (input.getAttribute('aria-describedby') ?? '')
			.split(' ')
			.filter((id: string) => id !== '' && id !== note.id)
			.join(' ')
		;

		if (describedBy === '')
		{
			input.removeAttribute('aria-describedby');
		}
		else
		{
			Dom.attr(input, 'aria-describedby', describedBy);
		}
	}

	/** Every step of an upload passes through a status, which is what the busy state is read off. */
	#handleFileStatusChange = (): void => {
		this.#syncUploading();
	};

	/**
	 * Announces the change a microtask late: the uploader writes the hidden input right after the emit
	 * that brought us here (`Uploader#setHiddenField` follows FILE_COMPLETE, `Uploader#resetHiddenField`
	 * follows FILE_REMOVE, both synchronously), so a consumer collecting the form from its handler would
	 * otherwise send the previous value. The flag is read when the microtask runs, not when it is
	 * scheduled: a destroy in between leaves no control to report about.
	 */
	#scheduleChange(): void
	{
		void Promise.resolve().then((): void => {
			if (this.#released)
			{
				return;
			}

			this.#options.onChange?.();
		});
	}

	#syncUploading(): void
	{
		if (this.#released)
		{
			return;
		}

		const uploading = this.isUploading();

		if (uploading === this.#uploading)
		{
			return;
		}

		this.#uploading = uploading;
		this.#syncBusyValidity();
		this.#options.onUploadingChange?.(uploading);
	}

	/**
	 * Holds the form back while an upload runs (see TaskFileControlOptions.busyValidityMessage). Kept on
	 * the dropzone input, the one control of the field, so that the browser reports the field it waits on.
	 * A field shown only uploads nothing and has no such input, so it is left alone.
	 */
	#syncBusyValidity(): void
	{
		const message = this.#options.busyValidityMessage;

		if (!Type.isStringFilled(message) || this.#isReadonly())
		{
			return;
		}

		const input = this.#node.querySelector<HTMLInputElement>(DROP_INPUT_SELECTOR);

		if (Type.isNull(input))
		{
			if (this.#uploading)
			{
				console.error(
					`bizproc.task.file-field: no ${DROP_INPUT_SELECTOR} to hold the submit back on`,
					this.#node,
				);
			}

			return;
		}

		input.setCustomValidity(this.#uploading ? message : '');
	}

	/**
	 * Puts the requirement into the description of the dropzone input and not into `aria-required`: Chrome
	 * exposes `input[type=file]` as `role=button`, where ARIA 1.2 supports no `aria-required`. The
	 * attribute is a list of ids and the widget describes that input itself, so this one is appended.
	 */
	#describeRequirement(): void
	{
		const input = this.#node.querySelector<HTMLInputElement>(DROP_INPUT_SELECTOR);

		if (Type.isNull(input))
		{
			console.error(
				`bizproc.task.file-field: no ${DROP_INPUT_SELECTOR} to describe as required`,
				this.#node,
			);

			return;
		}

		// an unloaded phrase comes back as '', and describing with it would announce nothing
		const phrase = Loc.getMessage('BIZPROC_TASK_FILE_FIELD_REQUIRED');

		if (!Type.isStringFilled(phrase))
		{
			return;
		}

		const noteId = `bizproc-task-file-required-${Text.getRandom().toLowerCase()}`;
		const note: HTMLElement = Tag.render`<span id="${noteId}" hidden>${Text.encode(phrase)}</span>`;

		Dom.append(note, this.#node);
		this.#requirementNote = note;

		const describedBy = input.getAttribute('aria-describedby');

		Dom.attr(
			input,
			'aria-describedby',
			Type.isStringFilled(describedBy) ? `${describedBy} ${noteId}` : noteId,
		);
	}

	/**
	 * The half of the file list that is the value: the seeded files and the finished uploads.
	 * Completeness alone would not do - a seeded file is not COMPLETE while it loads its metadata, yet its
	 * identifier stands from its constructor on. An upload is left out until it finishes even where it
	 * has an identifier, which it has from its first accepted chunk on: that token names a temporary file
	 * the server has not accepted (`Uploader::loadTempFile` answers UNKNOWN_TOKEN for a partial one).
	 */
	static #belongsToValue(file: UploaderFile): boolean
	{
		return file.getOrigin() === FileOrigin.SERVER || file.isComplete();
	}

	/**
	 * The metadata to add a file of the value back by: as a file given by identifier, which is how the
	 * uploader takes a seeded file too. A finished upload comes back under its token, the value it held.
	 */
	static #getRestoreOptions(file: UploaderFile): UploaderFileOptions
	{
		const {
			serverFileId,
			name,
			size,
			type,
			width,
			height,
			serverPreviewUrl,
			serverPreviewWidth,
			serverPreviewHeight,
			downloadUrl,
			customData,
			viewerAttrs,
		} = file.getState();

		return {
			serverFileId,
			name,
			size,
			type,
			width,
			height,
			serverPreviewUrl,
			serverPreviewWidth,
			serverPreviewHeight,
			downloadUrl,
			customData,
			viewerAttrs,
		} as UploaderFileOptions;
	}

	/**
	 * An identifier of substance: a file the server named by number, or a token it answered a chunk with.
	 * Weighed the same way wherever a file is turned into a value, so that what the form submits and what
	 * getValue() answers cannot part ways.
	 */
	static #isFileIdentifier(fileId: unknown): fileId is string | number
	{
		return Type.isStringFilled(fileId) || Type.isNumber(fileId);
	}

	/**
	 * An upload that has not finished - the negation of #belongsToValue, so that the two cannot drift
	 * apart. A failed upload is answered no: it is no part of the value and nothing of it is on its way.
	 */
	static #isUploadInFlight(file: UploaderFile): boolean
	{
		return !TaskFileControl.#belongsToValue(file) && !file.isFailed();
	}
}

/**
 * Reads the contract of the container (TPL-01). An unreadable or incomplete configuration answers null: a
 * widget talking to no controller would take files and lose every one of them.
 */
const readConfig = (node: HTMLElement): TaskFileConfig | null => {
	let parsed: unknown = null;

	try
	{
		parsed = JSON.parse(node.dataset.config ?? '');
	}
	catch
	{
		return null;
	}

	if (!Type.isPlainObject(parsed))
	{
		return null;
	}

	const config = parsed as Partial<TaskFileConfig>;

	if (!Type.isStringFilled(config.controller) || !Type.isStringFilled(config.hiddenFieldName))
	{
		return null;
	}

	return {
		controller: config.controller,
		controllerOptions: Type.isPlainObject(config.controllerOptions) ? config.controllerOptions : {},
		hiddenFieldName: config.hiddenFieldName,
		multiple: config.multiple === true,
		required: config.required === true,
		readonly: config.readonly === true,
		testId: Type.isStringFilled(config.testId) ? config.testId : undefined,
		label: Type.isStringFilled(config.label) ? config.label : undefined,
		files: Type.isArray(config.files) ? config.files : [],
	};
};

/** Mounts the control into a container the server drew. Answers null where the container carries none. */
export const mountTaskFileControl = (
	node: HTMLElement,
	options: TaskFileControlOptions = {},
): TaskFileControl | null => {
	const config = readConfig(node);

	return Type.isNull(config) ? null : new TaskFileControl(node, config, options);
};
