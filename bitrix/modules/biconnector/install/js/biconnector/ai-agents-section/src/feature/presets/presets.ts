import 'clipboard';
import { Dom, Event, Loc, Reflection, Runtime, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize, type AirButtonStyleValue, type ButtonOptions } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import { Center as NotificationCenter } from 'ui.notification';
import { Dialog } from 'ui.system.dialog';
import { Tooltip } from 'ui.system.tooltip';
import { Headline as TypographyHeadline, Text as TypographyText } from 'ui.system.typography';

const CONNECTION_EXTENSION = 'biconnector.ai-agent-connection';

const Agent = Object.freeze({
	Cowork: 'cowork',
	External: 'external',
});

export const CoworkState = Object.freeze({
	Missing: 'missing',
	Disconnected: 'disconnected',
	Ready: 'ready',
});

const Selector = Object.freeze({
	Control: '[data-role="apply"], [data-role="agent"]',
	Hint: '[data-apply-hint]',
	More: '[data-role="presets-more"]',
	MorePreset: '[data-role="preset"][data-more]',
});

const COPIED_MS = 1800;
const HINT_DELAY_MS = 500;
const DIALOG_WIDTH = 500;
// The Cowork window holds the plate beside the text.
const COWORK_DIALOG_WIDTH = 600;

const getMessage = (phraseId: string, replacements?: { [key: string]: string }): string => {
	return Loc.getMessage(phraseId, replacements) as string;
};

type PresetPrompt = {
	title: string,
	prompt: string,
};

type CoworkEntry = {
	state: string,
	url: string,
};

export type AiAgentsPresetsParams = {
	containerId: string,
	presets: { [presetId: string]: PresetPrompt },
	cowork: CoworkEntry,
	coworkArt: string,
};

type PromptDialogOptions = {
	title: string,
	text: string,
	prompt: string,
	hint: string,
	testId: string,
	button: Button,
};

type Connection = {
	show: () => void,
};

type ConnectionModule = {
	AiAgentConnection: new (params: { anchor: HTMLElement, centered?: boolean }) => Connection,
};

/**
 * The presets in Cowork and in the external agent; BitrixGPT launches are AiAgentsSection's.
 * Cowork takes no starting prompt from other modules, so both Cowork and the external agent get
 * the preset prompt to copy and paste as the first message; Cowork itself opens in a new tab.
 */
export class AiAgentsPresets
{
	#container: HTMLElement;
	#presets: { [presetId: string]: PresetPrompt };
	#cowork: CoworkEntry;
	#coworkArt: string;
	#dialog: Dialog | null = null;
	#connection: Connection | null = null;
	#hints: Tooltip[] = [];

	constructor(container: HTMLElement, params: AiAgentsPresetsParams)
	{
		this.#container = container;
		this.#presets = params.presets ?? {};
		this.#cowork = params.cowork;
		this.#coworkArt = params.coworkArt;

		Event.bind(this.#container, 'click', this.#handleClick);
		this.#bindHints();
	}

	static init(params: AiAgentsPresetsParams): AiAgentsPresets | null
	{
		const container = document.getElementById(params?.containerId ?? '');
		if (!Type.isElementNode(container))
		{
			return null;
		}

		return new AiAgentsPresets(container, params);
	}

	destroy(): void
	{
		Event.unbind(this.#container, 'click', this.#handleClick);
		this.#hints.forEach((hint: Tooltip): void => hint.destroy());
		this.#hints = [];
		this.#dialog?.hide();
		this.#dialog = null;
	}

	/** The apply buttons sit side by side, so their hints wait a moment instead of flashing under a passing cursor. */
	#bindHints(): void
	{
		this.#container.querySelectorAll(Selector.Hint).forEach((node: Element): void => {
			const content = (node as HTMLElement).dataset.applyHint ?? '';
			if (Type.isStringFilled(content))
			{
				this.#hints.push(new Tooltip({ target: node, content, showDelay: HINT_DELAY_MS }));
			}
		});
	}

	#handleClick = (event: MouseEvent): void => {
		const more = (event.target as HTMLElement | null)?.closest(Selector.More) as HTMLElement | null;
		if (Type.isElementNode(more))
		{
			this.#toggleMore(more);

			return;
		}

		const control = (event.target as HTMLElement | null)?.closest(Selector.Control) as HTMLElement | null;
		if (!Type.isElementNode(control))
		{
			return;
		}

		const preset = this.#presets[control.dataset.presetId ?? ''] ?? null;
		if (control.dataset.agent === Agent.Cowork)
		{
			this.#openCowork(preset);
		}
		else if (control.dataset.agent === Agent.External)
		{
			this.#showExternalPrompt(preset, control);
		}
	};

	// The presets past the first ones are shown and hidden again by one button, which swaps its caption.
	#toggleMore(button: HTMLElement): void
	{
		const isExpanded = button.getAttribute('aria-expanded') !== 'true';
		this.#container.querySelectorAll(Selector.MorePreset).forEach((preset: Element): void => {
			Dom.attr(preset as HTMLElement, 'hidden', isExpanded ? null : true);
		});

		const caption = button.querySelector('.ui-btn-text-inner') ?? button;
		const label = button.dataset.labelMore ?? caption.textContent ?? '';
		Dom.attr(button, 'data-label-more', label);
		caption.textContent = isExpanded ? (button.dataset.labelLess ?? label) : label;
		Dom.attr(button, 'aria-expanded', String(isExpanded));
	}

	#openCowork(preset: PresetPrompt | null): void
	{
		if (this.#cowork.state !== CoworkState.Ready && this.#cowork.state !== CoworkState.Disconnected)
		{
			return;
		}

		if (preset !== null)
		{
			this.#showCoworkPrompt(preset);

			return;
		}

		if (this.#cowork.state === CoworkState.Ready)
		{
			this.#goToCowork();
			this.#notify(getMessage('BICONNECTOR_AI_PRESETS_COWORK_OPENING'));

			return;
		}

		// The Cowork plate on the left, the title with the text on the right: the title lives in the content.
		const body = Tag.render`<div class="biconnector-ai-presets-dialog__body"></div>`;
		Dom.append(TypographyHeadline.render(
			getMessage('BICONNECTOR_AI_PRESETS_COWORK_CONNECT_TITLE'),
			{ size: 'md', tag: 'h2', className: 'biconnector-ai-presets-dialog__title' },
		), body);
		Dom.append(TypographyText.render(
			getMessage('BICONNECTOR_AI_PRESETS_COWORK_CONNECT_TEXT'),
			{ size: 'md', tag: 'p', className: 'biconnector-ai-presets-dialog__text' },
		), body);
		const content = Tag.render`
			<div class="biconnector-ai-presets-dialog --cowork" data-testid="ai-presets-cowork-connect">
				<img class="biconnector-ai-presets-dialog__plate" src="${encodeURI(this.#coworkArt)}" alt="">
				${body}
			</div>
		`;

		this.#showDialog('', content, [
			this.#createButton(getMessage('BICONNECTOR_AI_PRESETS_COWORK_CONNECT_ACTION'), AirButtonStyle.FILLED, (): void => {
				this.#dialog?.hide();
				// Cowork is connected in its own app: the section only leads there.
				this.#goToCowork();
			}),
			this.#createButton(getMessage('BICONNECTOR_AI_PRESETS_CANCEL'), AirButtonStyle.PLAIN, (): void => {
				this.#dialog?.hide();
			}),
		], COWORK_DIALOG_WIDTH);
	}

	#goToCowork(): void
	{
		window.open(this.#cowork.url, '_blank', 'noopener');
	}

	/**
	 * Until Cowork takes a starting prompt from other modules, a preset in Cowork is shown
	 * the same way as in the external agent: the prompt to copy and paste as the first message.
	 */
	#showCoworkPrompt(preset: PresetPrompt): void
	{
		const isConnected = this.#cowork.state === CoworkState.Ready;
		const openButton = this.#createButton(
			getMessage(isConnected ? 'BICONNECTOR_AI_PRESETS_COWORK_OPEN' : 'BICONNECTOR_AI_PRESETS_COWORK_PROMPT_CONNECT'),
			AirButtonStyle.PLAIN,
			(): void => {
				this.#dialog?.hide();
				this.#goToCowork();
			},
		);

		this.#showPromptDialog({
			title: getMessage('BICONNECTOR_AI_PRESETS_COWORK_PROMPT_TITLE'),
			text: getMessage('BICONNECTOR_AI_PRESETS_COWORK_PROMPT_TEXT', { '#SCENARIO#': preset.title }),
			prompt: preset.prompt,
			hint: isConnected ? '' : getMessage('BICONNECTOR_AI_PRESETS_COWORK_PROMPT_CONNECT_HINT'),
			testId: 'ai-presets-cowork-prompt',
			button: openButton,
		});
	}

	#showExternalPrompt(preset: PresetPrompt | null, anchor: HTMLElement): void
	{
		const connectButton = this.#createButton(
			getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_CONNECT'),
			AirButtonStyle.PLAIN,
			(): void => {
				this.#dialog?.hide();
				void this.#openConnection(anchor);
			},
		);
		connectButton.setDataSet({ testid: 'ai-presets-external-connect' });

		this.#showPromptDialog({
			title: getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_TITLE'),
			text: preset === null
				? getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_GENERAL_TEXT')
				: getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_TEXT', { '#SCENARIO#': preset.title }),
			prompt: preset === null ? getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_GENERAL_PROMPT') : preset.prompt,
			hint: getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_CONNECT_HINT'),
			testId: 'ai-presets-external',
			button: connectButton,
		});
	}

	#showPromptDialog(options: PromptDialogOptions): void
	{
		const { title, text, prompt, hint, testId, button } = options;
		const promptNode = Tag.render`
			<div
				class="biconnector-ai-presets-terminal__body ui-text --md"
				role="region"
				aria-label="${getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_TERMINAL')}"
				tabindex="0"
			></div>
		`;
		promptNode.textContent = prompt;
		// The prompt is the main thing of the window: it is copied right from its corner too.
		const copyIcon = Tag.render`<span class="ui-icon-set --${Outline.COPY}" aria-hidden="true"></span>`;
		const copyIconButton = Tag.render`
			<button
				type="button"
				class="biconnector-ai-presets-terminal__copy"
				aria-label="${getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPY')}"
				data-testid="${`${testId}-copy-icon`}"
			>${copyIcon}</button>
		`;
		const content = Tag.render`
			<div class="biconnector-ai-presets-dialog" data-testid="${testId}">
				<div class="biconnector-ai-presets-terminal">
					${promptNode}
					${copyIconButton}
				</div>
			</div>
		`;
		Dom.prepend(TypographyText.render(
			text,
			{ size: 'md', tag: 'p', className: 'biconnector-ai-presets-dialog__text' },
		), content);
		if (Type.isStringFilled(hint))
		{
			Dom.append(TypographyText.render(
				hint,
				{ size: 'xs', tag: 'p', className: 'biconnector-ai-presets-dialog__hint' },
			), content);
		}

		const announcer = Tag.render`<span class="biconnector-ai-presets-dialog__sr" role="status"></span>`;
		Dom.append(announcer, content);

		// Both copy controls show the check for a moment and announce the copy.
		const copyPrompt = async (): Promise<void> => {
			if (!await this.#copy(prompt))
			{
				// The prompt stays in the window: the user copies it by hand.
				this.#notify(getMessage('BICONNECTOR_AI_PRESETS_COPY_FAILED'));

				return;
			}

			copyButton.setText(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPIED'));
			copyButton.setIcon(Outline.CHECK_M);
			Dom.removeClass(copyIcon, `--${Outline.COPY}`);
			Dom.addClass(copyIcon, `--${Outline.CHECK_M}`);
			announcer.textContent = getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPIED');
			setTimeout((): void => {
				copyButton.setText(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPY'));
				copyButton.setIcon(Outline.COPY);
				Dom.removeClass(copyIcon, `--${Outline.CHECK_M}`);
				Dom.addClass(copyIcon, `--${Outline.COPY}`);
				announcer.textContent = '';
			}, COPIED_MS);
		};
		Event.bind(copyIconButton, 'click', (): void => {
			void copyPrompt();
		});

		const copyButton = this.#createButton(
			getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPY'),
			AirButtonStyle.FILLED,
			(): void => {
				void copyPrompt();
			},
		);
		copyButton.setIcon(Outline.COPY);
		copyButton.setDataSet({ testid: `${testId}-copy` });

		this.#showDialog(title, content, [copyButton, button]);
	}

	/** The connection of the external agent is issued in the popup of biconnector.ai-agent-connection. */
	async #openConnection(anchor: HTMLElement): Promise<void>
	{
		try
		{
			if (this.#connection === null)
			{
				const module = await Runtime.loadExtension(CONNECTION_EXTENSION) as unknown as ConnectionModule;
				// The prompt window leading here opens from the agent tile and from every preset alike,
				// so the connection stands in the middle of the screen, not at whichever of them was pressed.
				this.#connection = new module.AiAgentConnection({ anchor, centered: true });
			}

			this.#connection.show();
		}
		catch
		{
			this.#notify(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_CONNECT_FAILED'));
		}
	}

	#showDialog(title: string, content: HTMLElement, buttons: Button[], width: number = DIALOG_WIDTH): void
	{
		this.#dialog?.hide();
		this.#dialog = new Dialog({
			title,
			content,
			width,
			hasCloseButton: true,
			hasOverlay: true,
			closeByEsc: true,
			closeByClickOutside: true,
			leftButtons: buttons,
		});
		this.#dialog.show();
	}

	#createButton(text: string, style: AirButtonStyleValue, onClick: () => void): Button
	{
		const options: Partial<ButtonOptions> = {
			text,
			style,
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			onclick: (): {} => {
				onClick();

				return {};
			},
		};

		return new Button(options as ButtonOptions);
	}

	async #copy(text: string): Promise<boolean>
	{
		// Over http the browser gives no Clipboard API, and it may refuse the write as well:
		// the platform copy takes over in both cases.
		if (navigator.clipboard)
		{
			try
			{
				await navigator.clipboard.writeText(text);

				return true;
			}
			catch
			{
				// fall back below
			}
		}

		const clipboard = Reflection.getClass('BX.clipboard') as { copy?: (value: string) => boolean } | null;

		return Type.isFunction(clipboard?.copy) && clipboard.copy(text) === true;
	}

	#notify(text: string, title?: string): void
	{
		const content = Tag.render`<div></div>`;
		if (Type.isStringFilled(title))
		{
			Dom.append(TypographyText.render(title, { size: 'md', accent: true, tag: 'div' }), content);
		}
		Dom.append(TypographyText.render(text, { size: 'md', tag: 'div' }), content);

		NotificationCenter.notify({ content, position: 'top-right', autoHideDelay: 4000, useAirDesign: true });
	}
}
