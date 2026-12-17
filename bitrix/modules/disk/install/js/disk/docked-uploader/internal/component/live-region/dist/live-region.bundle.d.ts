/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
		/**
		 * Single visually-hidden aria-live container for the widget (P4.T4). It renders the text
		 * the a11y-announcer emits from the queue transition stream: polite for progress/terminal
		 * transitions, assertive (role="alert") for errors and action-needed states. Text is
		 * cleared then re-set on the next tick so a repeated identical message is still spoken.
		 * Announcements of one channel that arrive within the same tick are spoken together: one
		 * server answer can move an element and its queue at once (a failed element and the queue
		 * now awaiting a decision), and the later text must not silently replace the earlier one.
		 *
		 * The text is interpolated through {{ }} (Vue-escaped), so a file name in an announcement
		 * can never inject markup.
		 */
		const LiveRegion: BX.Vue3.DefineComponent<{}, {}, {
			politeText: string;
			assertiveText: string;
			pendingPolite: string[];
			pendingAssertive: string[];
		}, {}, {
			onAnnounce(announcement: BX.Disk.DockedUploaderInternal.Feature.Announcement): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

export {};
