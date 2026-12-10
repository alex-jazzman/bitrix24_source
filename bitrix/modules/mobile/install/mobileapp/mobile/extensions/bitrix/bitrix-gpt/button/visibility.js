/**
 * @module bitrix-gpt/button/visibility
 */
jn.define('bitrix-gpt/button/visibility', (require, exports, module) => {
	/** Android can return different JS wrappers for the same native widget. */
	function isSameWidget(first, second)
	{
		if (!first || !second)
		{
			return false;
		}

		if (first === second)
		{
			return true;
		}

		// eslint-disable-next-line no-underscore-dangle -- Native Android widget identity.
		return Number.isInteger(first.__javaId) && first.__javaId === second.__javaId;
	}

	function getVisiblePage(navigator)
	{
		if (navigator.getVisibleAsync)
		{
			return navigator.getVisibleAsync();
		}

		return navigator.getVisible?.();
	}

	function isButtonHiddenByNavigation(navigation, page)
	{
		// Web page data carries the explicit visibility policy before its content loads.
		return !navigation.navigationIsVisible
			|| (page?.type === 'Web' && page.data?.BITRIX_GPT_BUTTON_HIDDEN === true)
		;
	}

	/**
	 * Tabs that host a root embed its component; the tabs of a screen opened over the root embed none.
	 * Tabs without a list of items keep counting as a host.
	 */
	function isTabsHost(item)
	{
		const tabs = item?.settings?.tabs?.items;

		return item?.name === 'tabs'
			&& (!Array.isArray(tabs) || tabs.length === 0 || tabs.some((tab) => Boolean(tab?.component)));
	}

	function isVoiceButtonVisible({
		navigation, rootVisible, isRoot, widgetCode, voiceWidgetCode, modalStack = [], visiblePage,
	})
	{
		if (isButtonHiddenByNavigation(navigation, visiblePage))
		{
			return false;
		}

		// The voice sheet overlays its host; it does not replace the host's FAB.
		const isHostItem = (item) => !voiceWidgetCode || item.code !== voiceWidgetCode;
		const children = (navigation.children || []).filter((item) => isHostItem(item));
		const stack = (navigation.itemsInStack || []).filter((item) => isHostItem(item));
		const hostModalStack = modalStack.filter((item) => isHostItem(item));
		const root = children[0];
		const top = stack[stack.length - 1];
		const code = widgetCode || (isRoot ? root?.code : null);
		if (navigation.presentedItem && (modalStack.length === 0 || hostModalStack.length > 0))
		{
			return Boolean(code) && hostModalStack[hostModalStack.length - 1]?.code === code;
		}

		if (!code)
		{
			const isRootOnTop = top?.code === root?.code
				&& top?.name === root?.name && top?.jsObjectName === root?.jsObjectName;

			return isRoot && rootVisible && children.length === 1
				&& (stack.length === 0 || isTabsHost(top) || isRootOnTop);
		}

		if (top?.code === code)
		{
			return true;
		}

		// A root inside native tabs is not a separate item in the navigation stack.
		return isRoot && rootVisible && isTabsHost(top)
			&& !stack.some((item) => children.some((child) => child.code === item.code));
	}

	module.exports = { isSameWidget, isVoiceButtonVisible, getVisiblePage };
});
