import { Text, Tag, Type, Dom, Uri, Loc, Event } from 'main.core';
import { type Task, type InlineTaskView } from 'bizproc.task';
import { type WorkflowFaces } from 'bizproc.workflow.faces';
import type { UserProcesses } from './user-processes';
import 'ui.hint';
import { WorkflowData } from './workflow-loader';
import { type WorkflowViews } from './workflow-views';
import { renderAutoProcessedMark } from './auto-processed-mark';

const DESCRIPTION_LENGTH_LIMIT = 80;

export class WorkflowRenderer
{
	#currentUserId: number;
	#targetUserId: ?number;
	#data: WorkflowData;
	#task: Task;
	#inlineTaskView: InlineTaskView;
	#faces: ?WorkflowFaces = null;
	#views: WorkflowViews;
	#useAirDesign: boolean;

	constructor(data: {
		userProcesses: UserProcesses,
		currentUserId: number,
		workflow: WorkflowData,
		views: WorkflowViews,
		useAirDesign?: boolean,
	})
	{
		this.#data = data.workflow;
		this.#views = data.views;
		this.#useAirDesign = data.useAirDesign === true;
		this.#currentUserId = Type.isNumber(data.currentUserId) ? data.currentUserId : 0;
		this.#targetUserId = this.#data.userId;

		if (this.#data.task)
		{
			this.#task = new this.#views.Task(this.#data.task);
			if (Type.isArrayFilled(this.#task.controls.buttons))
			{
				this.#task.setButtons(
					this.#task.buttons.map((button) => ({
						onclick: () => data.userProcesses.doTask({
							taskId: this.#task.id,
							workflowId: this.#data.workflowId,
							taskName: this.#task.name,
							taskRequest: {
								[button.NAME]: button.VALUE,
							},
						}),
						...button,
					})),
				);
			}
			this.#inlineTaskView = new this.#views.InlineTaskView({
				task: this.#task,
				responsibleUser: this.#targetUserId,
				useAirDesign: this.#useAirDesign,
			});
		}
	}

	renderProcess(): HTMLElement | string
	{
		if (this.#useAirDesign)
		{
			return this.#renderAirProcess();
		}

		const itemName = Type.isString(this.#data?.name) ? this.#data.name : '';
		const typeName = Type.isString(this.#data?.typeName) ? this.#data.typeName : '';
		const documentUrl = this.#data.task?.url || this.#data.workflowUrl || this.#getWorkflowInfoUrl();

		const description = Type.isString(this.#data?.description) ? this.#data.description : '';
		const lengthLimit = 80;
		const collapsedDescription = Dom.create('span', { html: description?.replace(/(<br \/>)+/gm, ' ') }).textContent.replace(/\n+/, ' ').slice(0, lengthLimit);
		const collapsed = description?.length > lengthLimit;

		const descriptionNode = Tag.render`
			<span class="bp-user-processes__description">
				${description}
			</span>
		`;

		BX.UI.Hint.init(descriptionNode);

		const descriptionBox = Tag.render`
			<div class="bp-user-processes__description-box ${collapsed ? '' : '--expanded'}">
				<span class="bp-user-processes__short_description">
					${Text.encode(collapsedDescription)}
					...<a href="#" aria-expanded="false" class="bp-user-processes__description-link" data-testid="user-processes-description-more">${Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DESCRIPTION_MORE')}</a>
				</span>
				${descriptionNode}
			</div>
		`;

		const moreLink = descriptionBox.querySelector('.bp-user-processes__description-link');
		if (moreLink)
		{
			Event.bind(moreLink, 'click', (event) => {
				event.preventDefault();
				Dom.attr(moreLink, 'aria-expanded', 'true');
				Dom.addClass(descriptionBox, '--expanded');
				// the link gets hidden by CSS, move focus to the expanded text
				Dom.attr(descriptionNode, 'tabindex', '-1');
				descriptionNode.focus();
			});
		}

		return Tag.render`
				<div class="bp-user-processes">
					<span class="bp-user-processes__title">
						<a class="bp-user-processes__title-link ui-typography-text-lg"
							data-testid="bizproc-user-processes-row-title"
							href="${Text.encode(documentUrl)}">${Text.encode(itemName)}
						</a>
						${renderAutoProcessedMark(this.#data) ?? ''}
					</span>
					<div class="bp-user-processes__appointment">${Text.encode(typeName.toUpperCase())}</div>
					${descriptionBox}
			</div>
		`;
	}

	#renderAirProcess(): HTMLElement
	{
		const { Typography } = this.#views;
		const itemName = Type.isString(this.#data?.name) ? this.#data.name : '';
		const typeName = Type.isString(this.#data?.typeName) ? this.#data.typeName : '';
		const documentUrl = this.#data.task?.url || this.#data.workflowUrl || this.#getWorkflowInfoUrl();

		const titleLink = Typography.render(itemName, {
			tag: 'a',
			size: 'md',
			accent: true,
			wrap: 'break-words',
			className: 'bp-user-processes__title-link',
		});
		Dom.attr(titleLink, {
			href: documentUrl,
			'data-testid': 'bizproc-user-processes-row-title',
		});

		const autoProcessedMark = renderAutoProcessedMark(this.#data, (text) => this.#renderAirLabel(text));

		return Tag.render`
			<div class="bp-user-processes --air">
				<span class="bp-user-processes__title">
					${titleLink}
					${autoProcessedMark ?? ''}
				</span>
				${Typography.render(typeName, { size: 'xs', className: 'bp-user-processes__type' })}
				${this.#renderAirDescription()}
			</div>
		`;
	}

	#renderAirDescription(): HTMLElement
	{
		const { Typography } = this.#views;
		const description = Type.isString(this.#data?.description) ? this.#data.description : '';
		const collapsedDescription = (
			Dom.create('span', { html: description.replaceAll(/(<br \/>)+/gm, ' ') })
				.textContent
				.replace(/\n+/, ' ')
				.slice(0, DESCRIPTION_LENGTH_LIMIT)
		);
		const collapsed = description.length > DESCRIPTION_LENGTH_LIMIT;

		// the description comes as markup of the server, as in the legacy view
		const fullDescription = Typography.render('', {
			size: 'sm',
			wrap: 'break-words',
			className: 'bp-user-processes__desc-full',
		});
		Dom.append(Tag.render`<span>${description}</span>`, fullDescription);
		BX.UI.Hint.init(fullDescription);

		const moreLink = Tag.render`
			<a
				href="#"
				aria-expanded="false"
				class="bp-user-processes__desc-more"
				data-testid="user-processes-description-more"
			>${Text.encode(Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DESCRIPTION_MORE') ?? '')}</a>
		`;
		// the cut text and the dots are apart, as in the legacy view, so that the text reads the same
		const shortDescription = Typography.render(`${collapsedDescription} ...`, {
			size: 'sm',
			wrap: 'break-words',
			className: 'bp-user-processes__desc-short',
		});
		Dom.append(moreLink, shortDescription);

		const descriptionBox = Tag.render`
			<div class="bp-user-processes__desc ${collapsed ? '' : '--expanded'}">
				${shortDescription}
				${fullDescription}
			</div>
		`;

		Event.bind(moreLink, 'click', (event) => {
			event.preventDefault();
			Dom.attr(moreLink, 'aria-expanded', 'true');
			Dom.addClass(descriptionBox, '--expanded');
			// the link gets hidden by CSS, move focus to the expanded text
			Dom.attr(fullDescription, 'tabindex', '-1');
			fullDescription.focus();
		});

		return descriptionBox;
	}

	#renderAirLabel(text: string, style: ?string = null): HTMLElement
	{
		const { Label, LabelSize, LabelStyle } = this.#views;

		return new Label({
			value: text,
			size: LabelSize.SM,
			style: style ?? LabelStyle.TINTED,
		}).render();
	}

	#getWorkflowInfoUrl(): string
	{
		const idParam = Type.isNil(this.#data.task?.id) ? this.#data.workflowId : this.#data.task.id;
		const uri = new Uri(`/company/personal/bizproc/${idParam}/`);

		return uri.toString();
	}

	renderTaskName(): ?HTMLElement
	{
		return this.#inlineTaskView?.render();
	}

	renderTask(): ?HTMLElement
	{
		if (!this.#data.task || this.#data.userId !== this.#currentUserId)
		{
			const completedClassName = this.#data.isCompleted ? '--success' : '';
			let resultNode = '';

			if (this.#data.isCompleted && (this.#data.workflowResult !== null))
			{
				resultNode = (
					new this.#views.WorkflowResult(this.#data.workflowResult, { useAirDesign: this.#useAirDesign })
				).render();
			}

			if (this.#useAirDesign)
			{
				return this.#renderAirStatus(resultNode);
			}

			return Tag.render`
				<div class="bp-status-panel ${completedClassName}">
					<div class="bp-status-item">
						<div class="bp-status-name">${Text.encode(this.#data.statusText.toUpperCase())}</div>
						${resultNode}
					</div>
				</div>
			`;
		}

		return this.renderTaskName();
	}

	#renderAirStatus(resultNode: HTMLElement | string): HTMLElement
	{
		const isCompleted = this.#data.isCompleted === true;
		const statusText = Type.isString(this.#data.statusText) ? this.#data.statusText : '';
		const statusNode = (
			isCompleted
				? this.#renderAirFinishedStatus(statusText)
				: this.#renderAirRunningStatus(statusText)
		);

		return Tag.render`
			<div class="bp-status-panel --air ${isCompleted ? '--success' : ''}">
				<div class="bp-status-item">
					${statusNode}
					${resultNode}
				</div>
			</div>
		`;
	}

	#renderAirRunningStatus(statusText: string): HTMLElement
	{
		const { Typography } = this.#views;

		// a long state, such as a delay up to a date, wraps inside the column instead of widening it
		return Typography.render(statusText, {
			size: 'sm',
			wrap: 'break-words',
			className: 'bp-status-text',
		});
	}

	#renderAirFinishedStatus(statusText: string): HTMLElement
	{
		const { LabelStyle } = this.#views;

		const statusLabel = this.#renderAirLabel(statusText, LabelStyle.TINTED_SUCCESS);
		Dom.addClass(statusLabel, 'bp-status-label');

		return statusLabel;
	}

	renderDocumentName(): HTMLElement
	{
		const documentName = Type.isString(this.#data?.document?.name) ? this.#data.document.name : '';

		if (Type.isString(this.#data?.document?.url))
		{
			const url = new Uri(this.#data.document.url);

			return Tag.render`
				<a href="${Text.encode(url.toString())}">
					${Text.encode(documentName)}
				</a>
			`;
		}

		return Text.encode(documentName);
	}

	renderWorkflowFaces(): HTMLElement
	{
		const target = Tag.render`<div></div>`;

		if (this.#data.workflowId && this.#data.taskProgress)
		{
			try
			{
				this.#faces = (new this.#views.WorkflowFaces({
					workflowId: this.#data.workflowId,
					targetUserId: this.#targetUserId,
					target,
					data: {
						steps: this.#data.taskProgress.steps,
						progressBox: this.#data.taskProgress.progressBox,
					},
					showArrow: true,
					useAirDesign: this.#useAirDesign,
				}));
				this.#faces.render();
			}
			catch (e)
			{
				console.error(e);
			}
		}

		return target;
	}

	renderSummary(): ?HTMLElement
	{
		if (!this.#data.workflowId || !this.#data.taskProgress?.timeStep)
		{
			return null;
		}

		return (
			(new this.#views.Summary({
				workflowId: this.#data.workflowId,
				data: this.#data.taskProgress.timeStep,
				useAirDesign: this.#useAirDesign,
			})
			).render()
		);
	}

	destroy()
	{
		this.#data = null;
		this.#task = null;
		this.#inlineTaskView = null;

		if (!Type.isNil(this.#faces))
		{
			this.#faces.destroy();
			this.#faces = null;
		}
	}
}
