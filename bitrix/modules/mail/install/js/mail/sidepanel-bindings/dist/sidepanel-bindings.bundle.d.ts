/* eslint-disable */
declare namespace BX.Mail.SidePanelBindings {
	function getMessageRule(): BX.SidePanel.RuleOptions;

	/**
	 * A letter opens in a slider from any page of the portal, and intranet binds the loader of the legacy form to its
	 * address. This extension rides the intranet bindings as their dependency, so its rule is bound ahead of theirs,
	 * and the slider takes the first rule that matches: the skeleton of the reading form stands in place of that
	 * loader. Sliders belong to the top window, so a page inside a slider binds nothing.
	 */
	function bindMessageRule(): boolean;

	const ReadSkeletonUrl = "/bitrix/components/bitrix/mail.client/templates/.default/read-skeleton.html?v=4";

	const MessageSliderWidth = 1080;
}
