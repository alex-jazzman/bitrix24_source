import {Event, Tag, Text, Dom, Loc} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {StoryPointsStorage} from '../../utility/story.points.storage';

type EditorState = {
	value: string,
	selectionStart: ?number,
	selectionEnd: ?number,
};

export class StoryPoints  extends EventEmitter
{
	constructor(storyPoints: string)
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.Item.StoryPoints');

		this.storyPointsStorage = new StoryPointsStorage();

		this.storyPointsStorage.setPoints(storyPoints);

		this.disableStatus = false;
		this.returnFocusAfterBlur = false;
		this.skipBlurHandling = false;
	}

	render(): HTMLElement
	{
		const value = Text.encode(this.storyPointsStorage.getPoints());

		this.node = Tag.render`
			<div
				class="tasks-scrum__item--story-points ${this.storyPointsStorage.isEmpty() ? '--empty' : ''}"
				title="${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS')}"
			>
				<div class="tasks-scrum__item--story-points-content">
					<div 
						class="tasks-scrum__item--story-points-element" 
						title="${this.storyPointsStorage.isEmpty() ? '' : value}"
					>
						<span class="tasks-scrum__item--story-points-element-text">
							${this.storyPointsStorage.isEmpty() ? '-' : value}
						</span>
					</div>
					<div class="tasks-scrum__item--story-points-input-container">
						<input
							type="text"
							class="tasks-scrum__item--story-points-input"
							value="${value}"
							aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS'))}"
							tabindex="-1"
						>
					</div>
				</div>
			</div>
		`;

		Event.bind(
			this.node.querySelector('.tasks-scrum__item--story-points-element'),
			'click',
			this.onClick.bind(this)
		);

		const input = this.node.querySelector('.tasks-scrum__item--story-points-input');

		Event.bind(input, 'focus', this.onFocus.bind(this));
		Event.bind(input, 'blur', this.onBlur.bind(this));
		Event.bind(input, 'keydown', this.onKeyDown.bind(this));

		this.updateInputDisabledState();

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	getValue(): StoryPointsStorage
	{
		return this.storyPointsStorage;
	}

	getInput(): ?HTMLInputElement
	{
		return this.node?.querySelector('.tasks-scrum__item--story-points-input');
	}

	getTabIndex(): number
	{
		return this.getInput()?.tabIndex ?? -1;
	}

	setTabIndex(tabIndex: number)
	{
		const input = this.getInput();

		if (input)
		{
			input.tabIndex = tabIndex;
		}
	}

	replaceNode(node: HTMLElement): ?EditorState
	{
		const input = this.getInput();
		const shouldRestoreFocus = input === document.activeElement;
		const editorState = shouldRestoreFocus
			? {
				value: input.value,
				selectionStart: input.selectionStart,
				selectionEnd: input.selectionEnd,
			}
			: null
		;

		this.skipBlurHandling = shouldRestoreFocus;

		try
		{
			Dom.replace(this.getNode(), node);
		}
		finally
		{
			this.skipBlurHandling = false;
		}

		return editorState;
	}

	focus()
	{
		this.getInput()?.focus();
	}

	restoreEditorState(editorState: EditorState)
	{
		const input = this.getInput();

		if (input)
		{
			input.value = editorState.value;

			if (editorState.selectionStart !== null && editorState.selectionEnd !== null)
			{
				input.setSelectionRange(editorState.selectionStart, editorState.selectionEnd);
			}
		}
	}

	isFocused(): boolean
	{
		return this.getInput() === document.activeElement;
	}

	isDisable(): boolean
	{
		return this.disableStatus;
	}

	disable()
	{
		this.disableStatus = true;

		const shouldReturnFocus = this.isFocused();

		this.updateInputDisabledState();

		if (shouldReturnFocus)
		{
			this.emit('returnFocus');
		}
	}

	unDisable()
	{
		this.disableStatus = false;

		this.updateInputDisabledState();
	}

	updateInputDisabledState()
	{
		const input = this.getInput();

		if (input)
		{
			input.disabled = this.isDisable();
		}
	}

	onClick()
	{
		if (this.isDisable())
		{
			return;
		}

		this.getNode().closest('.tasks-scrum__item')?.focus();
		this.getInput()?.focus();
	}

	onFocus(event: FocusEvent)
	{
		const input = event.currentTarget;
		const inputContainer = input.closest('.tasks-scrum__item--story-points-input-container');

		Dom.addClass(inputContainer, '--active');

		input.setSelectionRange(input.value.length, input.value.length);
	}

	onBlur(event: FocusEvent)
	{
		if (this.skipBlurHandling)
		{
			return;
		}

		const inputContainer = this.node.querySelector('.tasks-scrum__item--story-points-input-container');
		const input = event.currentTarget;

		const value = input.value.trim();

		const currentValue = this.storyPointsStorage.getPoints();

		Dom.removeClass(inputContainer, '--active');

		if (currentValue !== value)
		{
			this.emit('setStoryPoints', value);
		}

		if (this.returnFocusAfterBlur)
		{
			this.returnFocusAfterBlur = false;
			this.emit('returnFocus');
		}
	}

	onKeyDown(event)
	{
		if (event.isComposing || (event.key !== 'Escape' && event.key !== 'Enter'))
		{
			return;
		}

		event.preventDefault();

		this.returnFocusAfterBlur = true;

		event.currentTarget.blur();
	}
}
