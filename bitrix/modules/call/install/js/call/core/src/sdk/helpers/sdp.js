export const removeUdpFromSdp = (sdp: string): string => {
	const updatedSdp = [];

	sdp.split(/(\r\n|\r|\n)/).filter(RegExp.prototype.test.bind(/^([a-z])=(.*)/)).forEach((el) => {
		if (!el.startsWith('a=candidate') || el.includes('tcp'))
		{
			updatedSdp.push(el);
		}
	});

	return `${updatedSdp.join('\r\n')}\r\n`;
};

// Request Opus in-band FEC (RFC 7587) on the audio codec by appending useinbandfec=1 to its fmtp
// line. Append-only and idempotent: an existing useinbandfec is left untouched and DTX is never
// added. A no-op when the sdp declares no Opus fmtp line. Line terminators are preserved as-is.
//
// Best-effort only: per RFC 7587 §7.1 useinbandfec is a receive-side parameter that advertises our
// decoder's capability, so on a sendonly offer it does not directly enable FEC in our outgoing
// encoder. Effective outgoing FEC depends on whether the SFU/remote peer returns useinbandfec=1 in
// the answer. The function stays idempotent and harmless regardless.
export const addOpusInbandFec = (sdp: string): string => {
	const parts = sdp.split(/(\r\n|\r|\n)/);

	// Payload types are numbered per media section, so an Opus PT is tracked only within the m=audio
	// section that declares it and reset on every new m= line. Sharing one set across sections could
	// append useinbandfec to a non-Opus codec that happens to reuse the same PT in another audio
	// section (e.g. Microphone vs ScreenAudio), corrupting the SDP. Within a section a=rtpmap always
	// precedes the matching a=fmtp, so a single pass is sufficient.
	let inAudioSection = false;
	let opusPayloadTypes = new Set();

	return parts
		.map((part) => {
			if (part.startsWith('m='))
			{
				inAudioSection = part.startsWith('m=audio');
				opusPayloadTypes = new Set();

				return part;
			}

			if (inAudioSection && part.startsWith('a=rtpmap:'))
			{
				const match = part.match(/^a=rtpmap:(\d+)\s+opus\/48000/i);
				if (match)
				{
					opusPayloadTypes.add(match[1]);
				}

				return part;
			}

			if (inAudioSection && part.startsWith('a=fmtp:') && !/useinbandfec/i.test(part))
			{
				const match = part.match(/^a=fmtp:(\d+)\s/);
				if (match && opusPayloadTypes.has(match[1]))
				{
					return `${part};useinbandfec=1`;
				}
			}

			return part;
		})
		.join('');
};
