import { FloatButton, FloatButtonIcon, FloatButtonColor } from 'im.v2.component.dialog.chat';

// @vue/component
export const CommentsButton = {
	name: 'CommentsButton',
	components: {
		FloatButton,
	},
	props:
	{
		counter: {
			type: Number,
			required: true,
		},
	},
	computed:
	{
		floatButtonProps(): { icon: string, color: string, counter: number, ariaLabel: string }
		{
			return {
				icon: FloatButtonIcon.comment,
				color: FloatButtonColor.success,
				counter: this.counter,
				// In these sections the button is the only way into the comments of the channel, so it has
				// to be a real one: the name is what the phrase of the surface it opens already says.
				ariaLabel: this.loc('IM_CONTENT_COMMENTS_HEADER_TITLE'),
			};
		},
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// The anchor falls through onto the button FloatButton renders: the consumers with no name of their
	// own keep the plain node, so the one here is what an end-to-end test of the entry clicks.
	template: `
		<FloatButton v-bind="floatButtonProps" data-testid="im-channel-comments-button" />
	`,
};
