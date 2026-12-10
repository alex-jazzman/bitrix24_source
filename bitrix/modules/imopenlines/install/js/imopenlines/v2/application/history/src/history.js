import { Dom, Loc, Tag } from 'main.core';

import { Core } from 'im.v2.application.core';
import 'im.v2.css.tokens';
import { Logger } from 'im.v2.lib.logger';
import { Utils } from 'im.v2.lib.utils';

import { HistoryLoadService } from 'imopenlines.v2.provider.service';
import 'imopenlines.v2.css.tokens';

import { LinesHistoryContent } from './components/lines-history-content';

import './css/lines-history-opener.css';

const APP_NAME = 'LinesHistoryApplication';

const HISTORY_SLIDER_CONTAINER_CLASS = 'bx-imol-history-slider__root';
const HISTORY_SLIDER_WIDTH = 900;

type RenderPayload = {
	rootContainer: HTMLElement,
	historyId: string,
};

const unloadSilently = (historyService: ?HistoryLoadService): void => {
	historyService?.unload().catch((error) => {
		Logger.error('LinesHistoryApplication: unloading the synthetic chat failed', error);
	});
};

export class LinesHistoryApplication
{
	bitrixVue: ?Object = null;
	historyService: ?HistoryLoadService = null;
	#destroyed: boolean = false;

	static openInSlider(historyId: string): void
	{
		if (!Utils.dialog.isLinesHistoryId(historyId))
		{
			Logger.error(`LinesHistoryApplication: "${historyId}" is not a session history id`);

			return;
		}

		const application = new LinesHistoryApplication();

		BX.SidePanel.Instance.open(`im:lines-history:${historyId}`, {
			width: HISTORY_SLIDER_WIDTH,
			allowChangeHistory: false,
			allowChangeTitle: false,
			cacheable: false,
			contentCallback: () => `<div class="${HISTORY_SLIDER_CONTAINER_CLASS}" style="height: 100%;"></div>`,
			events: {
				onOpenComplete: async (event) => {
					const slider = event.getSlider();
					const rootContainer = slider.getContentContainer().querySelector(`.${HISTORY_SLIDER_CONTAINER_CLASS}`);
					slider.showLoader();
					try
					{
						await application.render({ rootContainer, historyId });
					}
					catch (error)
					{
						Logger.error('LinesHistoryApplication: openInSlider mount failed', error);
						application.renderError(rootContainer);
					}
					finally
					{
						slider.closeLoader();
					}
				},
				onClose: () => {
					application.destroy();
				},
			},
		});
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.bitrixVue?.unmount();
		this.bitrixVue = null;
		// drop the synthetic chat duplicate after the components stopped rendering it
		unloadSilently(this.historyService);
		this.historyService = null;
	}

	renderError(rootContainer: ?HTMLElement): void
	{
		if (!rootContainer)
		{
			return;
		}

		const errorNode = Tag.render`
			<div class="bx-imol-history-opener__empty">${Loc.getMessage('IMOL_HISTORY_LOAD_ERROR')}</div>
		`;

		Dom.clean(rootContainer);
		Dom.append(errorNode, rootContainer);
	}

	async render(payload: RenderPayload): Promise
	{
		const { rootContainer, historyId } = payload;
		if (!rootContainer)
		{
			return Promise.reject(new Error('LinesHistoryApplication: root container is required'));
		}

		// ready() resolves immediately if the host messenger already initialized Core
		await Core.ready();
		// the slider can be closed while an await is pending
		if (this.#destroyed)
		{
			return Promise.resolve();
		}

		const historyService = new HistoryLoadService();
		const loadResult = await historyService.load(historyId);
		if (this.#destroyed)
		{
			unloadSilently(historyService);

			return Promise.resolve();
		}

		if (!loadResult)
		{
			this.renderError(rootContainer);

			return Promise.resolve();
		}
		this.historyService = historyService;

		return Core.createVue(this, {
			name: APP_NAME,
			el: rootContainer,
			components: { LinesHistoryContent },
			data(): Object
			{
				return {
					dialogId: loadResult.dialogId,
					sessionData: loadResult.sessionBlock,
					hasMoreHistory: loadResult.hasMoreHistory,
					loadMore: () => historyService.loadHistory(),
				};
			},
			template: `
				<div class="bx-im-messenger__scope bx-imol-history-opener__container --ui-context-content-light">
					<LinesHistoryContent
						:dialogId="dialogId"
						:sessionData="sessionData"
						:loadMore="loadMore"
						:hasMoreHistory="hasMoreHistory"
					/>
				</div>
			`,
		});
	}
}
