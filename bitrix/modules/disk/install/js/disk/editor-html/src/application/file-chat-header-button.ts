import { Extension, Tag } from 'main.core';

export function mountFileChatHeaderButton(header: HTMLElement, run: () => Promise<void>): void
{
	const agentName = Extension.getSettings('aiassistant.marta').get('agentName') || 'BitrixGPT';
	const button = Tag.render`
		<button
			type="button"
			class="aiassistant-marta --bitrixgpt"
			data-role="header-marta-clone"
			title="${agentName}"
		>
			<div class="aiassistant-marta__avatar-wrapper --bitrixgpt">
				<div class="aiassistant-marta__avatar"></div>
			</div>
		</button>
	`;
	button.addEventListener('click', () => {
		void run().catch(() => {});
	});

	const slot = Tag.render`<div class="air-header__marta-slot --ready">${button}</div>`;

	header.append(slot);
	document.body.classList.add('disk-html-file-chat-header');
}
