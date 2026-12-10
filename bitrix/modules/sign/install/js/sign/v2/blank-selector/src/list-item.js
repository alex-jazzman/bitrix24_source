import { Tag, Loc, Text, Type } from 'main.core';
import { DragDropHandler } from './handlers/drag-drop-handler';
import { type ListItemProps, type ListItemSection } from './types/type';

export class ListItem
{
	#layout: HTMLElement;
	#props: ListItemProps;
	#titleNode: HTMLElement;
	#descriptionNode: HTMLElement;
	#linkNode: ?HTMLElement;
	#contentNode: ?HTMLElement;
	#dragOverlayNode: ?HTMLElement;
	#fileInputNode: ?HTMLInputElement;

	constructor(props: ListItemProps)
	{
		this.#titleNode = Tag.render`
			<span class="sign-blank-selector__list_item-title"></span>
		`;
		this.#descriptionNode = Tag.render`
			<span class="sign-blank-selector__list_item-info"></span>
		`;
		this.#linkNode = null;
		this.setProps(props);
	}

	#createListItem(): HTMLElement
	{
		const {
			title,
			description,
			sections,
			modifier,
			link,
			onLinkClick,
			isNew,
			isB2eBlankScenario,
		} = this.getProps();
		const areas = Type.isArrayFilled(sections) ? sections : null;
		this.setTitle(areas ? areas[0].title : title);
		this.setDescription(areas ? areas[0].description : description);

		const children = [this.#titleNode, this.#descriptionNode];

		if (link && onLinkClick)
		{
			this.#linkNode = Tag.render`
				<a class="sign-blank-selector__list_item-link" onclick="${(e) => {
					e.stopPropagation();
					onLinkClick();
				}}">
					${Text.encode(link)}
				</a>
			`;
			children.push(this.#linkNode);
		}

		if (isNew)
		{
			const badgeText = Loc.getMessage('SIGN_BLANK_SELECTOR_NEW_BADGE');
			const badge = Tag.render`
				<span class="sign-blank-selector__list_item-badge" title="${Text.encode(badgeText)}">
					${Text.encode(badgeText)}
				</span>
			`;

			children.push(badge);
		}

		if (isB2eBlankScenario)
		{
			this.#contentNode = Tag.render`
				<div class="sign-blank-selector__list_item-content">
					${children}
				</div>
			`;

			const { dragDescriptionTextHTML } = this.getProps();
			this.#dragOverlayNode = Tag.render`
				<div class="sign-blank-selector__list_item-drag-overlay">
					<div class="sign-blank-selector__list_item-drag-overlay-content">
						<span class="sign-blank-selector__list_item-drag-overlay-title">
							${Text.encode(title)}
						</span>
						<span>
							${dragDescriptionTextHTML}
						</span>
					</div>
				</div>
			`;

			const body = areas
				? this.#createSections(areas, this.#contentNode)
				: this.#contentNode
			;
			body.id = `sign-blank-selector-upload-description-${Text.getRandom().toLowerCase()}`;
			this.#fileInputNode = this.#createFileInput(body.id);
			const layout = Tag.render`
				<div class="sign-blank-selector__list_item --${Text.encode(modifier)} --b2e${areas ? ' --sections' : ''}">
					${this.#fileInputNode}
					${body}
					${this.#dragOverlayNode}
				</div>
			`;

			this.#bindDragEvents(layout);

			return layout;
		}

		return Tag.render`
			<div class="sign-blank-selector__list_item --${Text.encode(modifier)} --b2b">
				${children}
			</div>
		`;
	}

	// The field is a control, not a decorated div: a real file input handed to the uploader keeps the
	// native Tab stop and opens the system dialog on Enter and Space. One input serves the whole
	// field, so the described scenarios stay descriptions and no mode is chosen before the upload.
	// It covers the field instead of being clipped to a point, so a screen reader draws its cursor
	// around the field itself; pointer events stay off and clicks keep reaching the field, which the
	// uploader already treats as a browse element.
	#createFileInput(descriptionId: string): HTMLInputElement
	{
		return Tag.render`
			<input
				type="file"
				class="sign-blank-selector__list_item-file-input"
				tabindex="0"
				aria-label="${Text.encode(Loc.getMessage('SIGN_BLANK_SELECTOR_UPLOAD_FIELD_LABEL'))}"
				aria-describedby="${Text.encode(descriptionId)}"
			/>
		`;
	}

	// One outline holds every filling scenario the upload field supports. The areas only describe
	// them: none of them is a control, and the mode still follows from the uploaded file.
	#createSections(areas: ListItemSection[], firstContent: HTMLElement): HTMLElement
	{
		const rest = areas.slice(1).map((area: ListItemSection): HTMLElement => {
			const title = Tag.render`<span class="sign-blank-selector__list_item-title"></span>`;
			const info = Tag.render`<span class="sign-blank-selector__list_item-info"></span>`;
			title.textContent = area.title;
			title.title = area.title;
			info.textContent = area.description;
			info.title = area.description;

			return this.#createSection(area.icon, Tag.render`
				<div class="sign-blank-selector__list_item-content">
					${[title, info]}
				</div>
			`);
		});

		return Tag.render`
			<div class="sign-blank-selector__list_item-sections">
				${[this.#createSection(areas[0].icon, firstContent), ...rest]}
			</div>
		`;
	}

	#createSection(icon: string, content: HTMLElement): HTMLElement
	{
		return Tag.render`
			<div class="sign-blank-selector__list_item-section">
				<span class="sign-blank-selector__list_item-section-icon --${Text.encode(icon)}"></span>
				${content}
			</div>
		`;
	}

	#bindDragEvents(layout: HTMLElement): void
	{
		new DragDropHandler(layout, {
			onDragEnter: (event: DragEvent) => {
				const { onDragEnter } = this.getProps();
				if (onDragEnter)
				{
					onDragEnter(event);
				}
			},
		});
	}

	getLayout(): HTMLElement
	{
		if (this.#layout)
		{
			return this.#layout;
		}

		this.#layout = this.#createListItem();

		return this.#layout;
	}

	/**
	 * The entry point of the field from the keyboard, for the owner to hand to the uploader.
	 */
	getFileInputNode(): ?HTMLInputElement
	{
		this.getLayout();

		return this.#fileInputNode;
	}

	setTitle(title: string = ''): void
	{
		this.#titleNode.textContent = title;
		this.#titleNode.title = title;
		this.setProps({
			...this.getProps(),
			title,
		});
	}

	setDescription(description: string = ''): void
	{
		this.#descriptionNode.textContent = description;
		this.#descriptionNode.title = description;
		this.setProps({
			...this.getProps(),
			description,
		});
	}

	getProps(): ListItemProps
	{
		return this.#props;
	}

	setProps(props: ListItemProps): void
	{
		this.#props = props;
	}
}
