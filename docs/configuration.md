# Configuration reference

> [!NOTE]
> Generated from [`src/config.js`](../src/config.js) by `npm run docs:config`. Do not edit by hand; CI-style check: `npm run docs:config:check`.

All settings live in the app's settings panel (Green remote button by default, or Settings → YouTube Next-Gen → Open settings) and are stored in the browser `localStorage` key `ytng-configuration`. The "Default" column shows the value used until you change it.

## Options

| Key | Default | Panel label (English) |
|---|---|---|
| `uiLanguage` | `'auto'` | Interface language |
| `uiTheme` | `'blue-force-field'` | UI Theme |
| `enableAdBlock` | `true` | Ad Blocking |
| `enableTrackingBlock` | `false` | Reduce Telemetry & Tracking |
| `enableReturnYouTubeDislike` | `true` | Return YouTube Dislike |
| `enableDeArrow` | `false` | DeArrow |
| `dearrowCrowdTitles` | `true` | Crowdsourced titles |
| `dearrowTitleFormatting` | `'title_case' (English UI), 'disable' otherwise` | Title formatting |
| `dearrowCleanEmojis` | `true` | Remove emojis and fancy text |
| `dearrowCrowdThumbnails` | `true` | Crowdsourced thumbnails |
| `dearrowThumbnailFallback` | `'random'` | Without a crowdsourced thumbnail |
| `dearrowShowBadge` | `true` | Show the DeArrow logo on crowdsourced titles/thumbnails |
| `upgradeThumbnails` | `false` | Max Thumbnail Quality |
| `thumbnailQualityMode` | `'safe'` | Thumbnail Strategy |
| `removeGlobalShorts` | `false` | Remove Shorts (Global) |
| `removeLiveVideos` | `false` | Remove Live Videos (Global) |
| `removeTopLiveGames` | `false` | Remove Top Live Games |
| `removeMostRelevant` | `false` | Remove "Most Relevant" Shelf |
| `enableSponsorBlock` | `true` | SponsorBlock |
| `enableMutedSegments` | `false` | Allow segments that mute audio |
| `skipSegmentsOnce` | `false` | Skip Segments Once |
| `sbFullVideoLabel` | `false` | Show an icon when a video is entirely an advertisement |
| `sbShowTimeWithSkips` | `false` | Show time with skips removed |
| `sbMode_sponsor` | `'auto_skip'` | Sponsor |
| `sbMode_intro` | `'auto_skip'` | Intermission/Intro |
| `sbMode_outro` | `'auto_skip'` | Endcards/Credits |
| `sbMode_interaction` | `'auto_skip'` | Interaction Reminder |
| `sbMode_selfpromo` | `'auto_skip'` | Self Promotion |
| `sbMode_musicofftopic` | `'auto_skip'` | Non-Music Section |
| `sbMode_preview` | `'seek_bar'` | Preview/Recap |
| `sbMode_filler` | `'seek_bar'` | Filler/Tangents |
| `sbMode_hook` | `'seek_bar'` | Hook/Greetings |
| `sbMode_highlight` | `'seek_bar'` | Highlight |
| `hideEndcards` | `false` | Hide Endcards |
| `enableAutoLogin` | `true` | Bypass Nag Screens |
| `logoStyle` | `'default'` | YouTube Logo |
| `showWatch` | `'off'` | Display Time in UI |
| `enableOledCareMode` | `false` | OLED-Care Mode (True Black UI) |
| `pauseScreensaver` | `'60'` | Screensaver on pause |
| `videoShelfOpacity` | `100` | Video shelf opacity |
| `fixMultilineTitles` | `true` | Fix Multiline Titles |
| `removeBlackBorders` | `false` | New Liquid Glass UI |
| `forcePreviews` | `'disabled'` | Force Previews |
| `clearPreviewCover` | `true` | Fix Black Tile Previews |
| `enableLegacyEmojiFix` | `true` | Emoji + Characters Fix |
| `hideGuestSignInPrompts` | `false` | Guest Mode: Hide Sign-in Buttons |
| `forceHighResVideo` | `false` | Force Max Quality |
| `forceVideoCodec` | `'auto'` | Force Video Codec |
| `enablePlaybackSpeed` | `true` | Playback Speed Control |
| `disableNotifications` | `false` | Disable Notifications |
| `firstRunHintShown` | `false` | First-launch hint shown |

### Shortcut keys

| Key | Default | Panel label (English) |
|---|---|---|
| `shortcut_key_0` | `none` | Key 0 action |
| `shortcut_key_1` | `none` | Key 1 action |
| `shortcut_key_2` | `none` | Key 2 action |
| `shortcut_key_3` | `none` | Key 3 action |
| `shortcut_key_4` | `none` | Key 4 action |
| `shortcut_key_5` | `chapter_skip` | Key 5 action |
| `shortcut_key_6` | `none` | Key 6 action |
| `shortcut_key_7` | `none` | Key 7 action |
| `shortcut_key_8` | `none` | Key 8 action |
| `shortcut_key_9` | `none` | Key 9 action |
| `shortcut_key_red` | `oled_toggle` | Red button action |
| `shortcut_key_green` | `config_menu` | Green button action |
| `shortcut_key_blue` | `sb_manual_skip` | Blue button action |

### SponsorBlock segment colors

| Key | Default | Panel label (English) |
|---|---|---|
| `sponsorColor` | `#00d400` | Color for sponsored |
| `introColor` | `#00ffff` | Color for intro |
| `outroColor` | `#0202ed` | Color for outro |
| `interactionColor` | `#cc00ff` | Color for interaction reminder |
| `selfpromoColor` | `#ffff00` | Color for self-promotion |
| `musicofftopicColor` | `#ff9900` | Color for non-music part |
| `previewColor` | `#008fd6` | Color for recap or preview |
| `poi_highlightColor` | `#ff1684` | Color for poi_highlight |
| `fillerColor` | `#7300ff` | Color for tangents/jokes |
| `hookColor` | `#395699` | Color for hook/greetings |

## Allowed values

### Pause screensaver delay (`pauseScreensaver`, seconds)

| Value | Label in the panel |
|---|---|
| `30` | 30 s |
| `60` | 1 min |
| `120` | 2 min |
| `300` | 5 min |
| `off` | Off |

### Video codec (`forceVideoCodec`)

| Value | Label in the panel |
|---|---|
| `auto` | Auto |
| `av1` | AV1 |
| `vp9` | VP9 |
| `avc` | AVC (H.264) |
| `hevc` | HEVC (H.265) |
| `no_av1` | Avoid AV1 |

### SponsorBlock mode (`sbMode_*`)

Highlight segments use their own list below.

| Value | Label in the panel |
|---|---|
| `auto_skip` | Auto Skip |
| `manual_skip` | Manual Skip |
| `seek_bar` | Show in Seek Bar |
| `disable` | Disable |

### SponsorBlock highlight mode (`sbMode_highlight`)

| Value | Label in the panel |
|---|---|
| `auto_skip` | Auto Skip to Start |
| `ask` | Ask when video loads |
| `seek_bar` | Show in Seek Bar |
| `disable` | Disable |

### Force previews (`forcePreviews`)

| Value | Label in the panel |
|---|---|
| `disabled` | Disabled |
| `force_on` | Force On |
| `force_off` | Force Off |

### Display time (`showWatch`)

| Value | Label in the panel |
|---|---|
| `off` | Off |
| `time` | Time |
| `datetime` | Date + Time |

### YouTube logo (`logoStyle`)

| Value | Label in the panel |
|---|---|
| `default` | Default |
| `premium` | Premium |
| `hidden` | Hidden |

### Thumbnail strategy (`thumbnailQualityMode`)

| Value | Label in the panel |
|---|---|
| `safe` | Original |
| `eager` | Fast |

### DeArrow title formatting (`dearrowTitleFormatting`)

| Value | Label in the panel |
|---|---|
| `disable` | Disabled |
| `title_case` | Title Case |
| `sentence_case` | Sentence case |
| `lower_case` | lower case |
| `first_letter_uppercase` | First letter uppercase |
| `capitalize_words` | Capitalize Words |

### DeArrow thumbnail fallback (`dearrowThumbnailFallback`)

| Value | Label in the panel |
|---|---|
| `random` | Random frame |
| `start` | Start frame |
| `middle` | Middle frame |
| `end` | End frame |
| `original` | Original thumbnail |
| `blank` | Blank |

### Shortcut actions (`shortcut_key_*`)

| Value | Label in the panel |
|---|---|
| `none` | None |
| `refresh_page` | Refresh Page |
| `chapter_skip` | Skip to Next Chapter |
| `chapter_skip_prev` | Skip to Previous Chapter |
| `sb_skip_prev` | Skip to Last SponsorBlock Segment |
| `seek_5_fwd` | Fast Forward (Burst) |
| `seek_5_back` | Rewind (Burst) |
| `play_pause` | Play/Pause |
| `toggle_subs` | Toggle Subtitles |
| `toggle_comments` | Toggle Comments |
| `toggle_description` | Toggle Description |
| `save_to_playlist` | Save / Watch Later |
| `oled_toggle` | Toggle OLED Black Overlay |
| `sb_manual_skip` | Manual Skip / Jump to Highlight |
| `config_menu` | Open/Close Settings |
| `speed_up` | Playback Speed + |
| `speed_down` | Playback Speed - |
| `speed_reset` | Playback Speed Reset (1x) |
