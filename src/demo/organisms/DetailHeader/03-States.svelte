<script module>
	export const meta = {
		title: 'Long titles and missing artwork',
		caption: 'long English and Japanese titles wrap; artwork with src: null keeps the seeded placeholder; no artwork gives a text-only header.',
		layout: 'stack',
		resizable: true
	};
</script>

<script lang="ts">
	import { DetailHeader, type PageAction } from '@dorsk/tsumikit';

	const secondary: PageAction[] = [
		{ id: 'like', label: 'Like', icon: 'heart' },
		{ id: 'queue', label: 'Add to queue', icon: 'list' },
		{ id: 'download', label: 'Download', icon: 'download', disabled: true },
		{ id: 'share', label: 'Share', icon: 'share' },
		{ id: 'delete', label: 'Delete', icon: 'trash', danger: true }
	];
	const play: PageAction = { id: 'play', label: 'Play', icon: 'play' };
</script>

<DetailHeader
	title="The Incredibly Long and Winding Original Motion Picture Soundtrack Recorded Live at the Royal Albert Hall (Deluxe Anniversary Edition)"
	eyebrow="Album"
	meta={['Various artists', '2019', '34 songs']}
	artwork={{ src: null, alt: '', seed: 'soundtrack' }}
	primary={play}
	{secondary}
/>
<DetailHeader
	title="千と千尋の神隠し　オリジナル・サウンドトラック　スタジオジブリ設立四十周年記念デラックス・エディション完全版"
	eyebrow="アルバム"
	meta={['久石譲', '2001']}
	artwork={{ src: null, alt: '', seed: 'spirited' }}
	primary={{ id: 'play', label: '再生', icon: 'play' }}
	secondary={[
		{ id: 'like', label: 'お気に入り', icon: 'heart' },
		{ id: 'queue', label: 'キューに追加', icon: 'list' },
		{ id: 'monitor', label: '監視しない' },
		{ id: 'delete', label: '削除', icon: 'trash', danger: true }
	]}
/>
<DetailHeader title="Untitled recording" eyebrow="Podcast episode" meta={['Draft']} primary={play} {secondary} />
