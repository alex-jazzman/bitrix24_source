import { Dom, Runtime, Tag, Text } from 'main.core';

export type AirWidgetUser = {
	id: number,
	avatarUrl?: string,
};

/**
 * The components of ui the Air widget is drawn with. Their extensions are not imported: the widget is drawn
 * without the Air view on most of its pages, which would pay for them on every load. A page with the Air view
 * loads them along with the widget, so the load answers without a request.
 */
export type AirWidgetViews = {
	AvatarRound: Function,
	Icon: Function,
	Outline: { BUSINESS_PROCESS: string },
	TypographyText: { render: (text: string, options: Object) => HTMLElement },
};

const MAX_AVATARS = 3;
const AVATAR_SIZE = 28;
const AUTO_RUN_ICON_SIZE = 20;

export function loadAirWidgetViews(): Promise<AirWidgetViews>
{
	// each extension is asked for apart: the exports of several are merged into one object, where a name of
	// the shared namespace BX.UI could shadow another
	return Promise.all([
		Runtime.loadExtension('ui.avatar'),
		Runtime.loadExtension('ui.icon-set.api.core'),
		Runtime.loadExtension('ui.system.typography'),
		Runtime.loadExtension('ui.icon-set.outline', 'ui.tooltip'),
	]).then(([avatar, iconSet, typography]) => ({
		AvatarRound: avatar.AvatarRound,
		Icon: iconSet.Icon,
		Outline: iconSet.Outline,
		TypographyText: typography.Text,
	}));
}

// «В работе» in the Air design: avatars of ui instead of ui.image-stack-steps, the legacy caption under them
export function renderAirStack(
	users: Array<AirWidgetUser>,
	captionText: string,
	ui: AirWidgetViews,
): Array<HTMLElement>
{
	const stack = Tag.render`<div class="bp-workflow-instances-widget__stack"></div>`;
	users.slice(0, MAX_AVATARS).forEach((user: AirWidgetUser) => {
		Dom.append(renderUser(user, ui), stack);
	});

	const caption = ui.TypographyText.render(captionText, {
		tag: 'span',
		size: 'xs',
		className: 'bp-workflow-instances-widget__caption',
	});

	return [stack, caption];
}

export function renderAirEmpty(text: string, ui: AirWidgetViews): HTMLElement
{
	return ui.TypographyText.render(text, {
		tag: 'div',
		size: 'sm',
		className: 'bp-workflow-instances-widget__empty',
	});
}

function renderUser(user: AirWidgetUser, ui: AirWidgetViews): HTMLElement
{
	const userId = Text.toInteger(user.id);
	if (userId <= 0)
	{
		// a process started automatically has no author to show
		const node = Tag.render`<div class="bp-workflow-instances-widget__auto-run"></div>`;
		Dom.append(new ui.Icon({ icon: ui.Outline.BUSINESS_PROCESS, size: AUTO_RUN_ICON_SIZE }).render(), node);

		return node;
	}

	const node = new ui.AvatarRound({ size: AVATAR_SIZE, userpicPath: String(user.avatarUrl || '') }).getContainer();
	Dom.addClass(node, 'bp-workflow-instances-widget__avatar');
	// the tooltip of the platform shows the user, as on the legacy stack
	Dom.attr(node, 'bx-tooltip-user-id', userId);

	return node;
}
