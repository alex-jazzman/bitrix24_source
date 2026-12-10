import { defineComponent } from 'ui.vue3';

import { A11yAnnouncer, type Announcement } from 'disk.docked-uploader.internal.feature.a11y-announcer';

import './live-region.css';

const ANNOUNCEMENT_SEPARATOR = '. ';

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
export const LiveRegion = defineComponent({
	name: 'DiskDockedUploaderLiveRegion',
	data(): { politeText: string; assertiveText: string; pendingPolite: string[]; pendingAssertive: string[] }
	{
		return { politeText: '', assertiveText: '', pendingPolite: [], pendingAssertive: [] };
	},
	created(): void
	{
		A11yAnnouncer.subscribe(this.onAnnounce);
	},
	unmounted(): void
	{
		A11yAnnouncer.unsubscribe(this.onAnnounce);
	},
	methods: {
		onAnnounce(announcement: Announcement): void
		{
			if (announcement.assertive)
			{
				this.pendingAssertive.push(announcement.text);
				if (this.pendingAssertive.length > 1)
				{
					return;
				}

				this.assertiveText = '';
				void this.$nextTick(() => {
					this.assertiveText = this.pendingAssertive.join(ANNOUNCEMENT_SEPARATOR);
					this.pendingAssertive = [];
				});

				return;
			}

			this.pendingPolite.push(announcement.text);
			if (this.pendingPolite.length > 1)
			{
				return;
			}

			this.politeText = '';
			void this.$nextTick(() => {
				this.politeText = this.pendingPolite.join(ANNOUNCEMENT_SEPARATOR);
				this.pendingPolite = [];
			});
		},
	},
	template: `
		<div class="disk-docked-uploader-live-region" data-testid="disk-docked-uploader-live-region">
			<div
				class="disk-docked-uploader-live-region__region"
				role="status"
				aria-live="polite"
				aria-atomic="true"
			>{{ politeText }}</div>
			<div
				class="disk-docked-uploader-live-region__region"
				role="alert"
				aria-live="assertive"
				aria-atomic="true"
			>{{ assertiveText }}</div>
		</div>
	`,
});
