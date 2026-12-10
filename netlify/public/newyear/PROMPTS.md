# Новогоднее путешествие: промпты для картинок и озвучки

## Куда класть файлы

- Картинки: `img/<id>.jpg` (или `.png`), где `<id>` из списка ниже. Нет картинки, и фон станет градиентом.
- Озвучка: `audio/<id>.mp3`. Нет файла, и сработает голос браузера.
- Музыка: `audio/music.mp3` (зацикливается).

Формат картинок: **вертикальный 9:16** (на ПК обрежется по центру), поэтому главный объект держите в центре и в верхних двух третях кадра: нижняя треть закрыта текстом.

## Общий стиль (добавляйте в начало каждого промпта)

```
Cozy winter fairy-tale storybook illustration, soft painterly digital art, deep midnight-blue palette with warm golden light accents, gentle glow, magical atmosphere, rich detail, cinematic composition, vertical 9:16, no text, no watermark.
```

Персонажи (повторяйте описание для единого вида):

- **Fitz the fox**: small tangerine-orange fox with a tiny silver bell on a red ribbon, big kind eyes.
- **Snowman**: friendly snowman with a crooked knitted hat, coal eyes, one stick-hand missing a mitten.
- **Girl**: young girl in a red wool hat and a patched winter coat, tearful, one mitten missing.
- **Owl**: stern owl conductor in a navy cap with a gold badge.
- **Keeper**: tall gentle Keeper of the New Year, cloak made of frost, crown of icicles, sad kind face, softly glowing blue eyes.

Главный герой в кадре не показывается (вид от первого лица), так проще.

## Промпты по сценам

| id | Prompt (после общего стиля) |
|---|---|
| `start` | Cozy apartment at night on December 31st, a lit Christmas tree, a snowy window with a silent frozen city, a small glowing snow globe on the windowsill with a tiny clock tower inside |
| `end_sleep` | Windowsill in early morning light, a small puddle of melted snow with one glowing star inside, a curtain half-drawn, peaceful calm mood |
| `globe` | First-person view of a swirling blizzard of snow dissolving a room into a moonlit snowy forest, a glowing snow globe in an outstretched hand, giant full moon |
| `fox` | Fitz the fox sitting on a snowdrift in a moonlit pine forest, silver bell on the ribbon, a cinnamon cookie nearby, soft golden magical sparks |
| `fox_fed` | Fitz the fox joyfully taking a cinnamon cookie, handing over her silver bell, warm golden light between them, snowy forest background |
| `fox_quick` | Fitz the fox running along fresh footprints in deep snow, forest thinning out, moonlit path, silent bell on her neck |
| `fork` | A snowy crossroads with three paths each marked by a glowing star-shaped signpost: one to a frozen river, one to a village of lanterns, one up to a mountain cable car, distant clock tower in the valley, Fitz in the foreground |
| `river` | A wide frozen river glowing blue, ice singing with faint musical ripples, a sad snowman standing in the middle reaching toward a mitten lying on a crack in the ice |
| `river_help` | Snowman happily wearing his mitten, handing over a long warm knitted scarf, frozen river with soft glowing ice, small sparks of warmth |
| `river_skip` | Snowy river bank seen from the shore, a lonely snowman waving sadly far away on the ice, a dropped mitten sliding into dark water, cold blue mood |
| `village` | Cozy mountain Village of Lanterns at night, hundreds of glowing paper lanterns over narrow streets, a clockmaker's dark tent in the square, a girl in a red hat crying on the steps |
| `gear_search` | Girl in a red hat and Fitz digging together in a deep snowdrift in a lantern-lit square, snow flying, anxious mood, warm lantern light |
| `gear_bell` | A tiny silver bell glowing as a brass gear peeks out of the snow beside a step, joyful girl in a red hat clapping, warm lanterns, sparkling snow |
| `gear_hand` | Close-up of cold red-nosed hands holding up a small brass gear out of the snow, the girl in a red hat hugging the traveler, lantern glow |
| `village_skip` | Lantern village street where lanterns are going out one by one, a small girl in a red hat clutching an empty mitten on the steps, cold gloomy blue shadows |
| `mountain` | A glass cable car swinging over a snowy mountain at night, a stern owl conductor in a navy cap sitting inside with a riddle scroll, stars everywhere |
| `mountain_right` | A cable car rising above a valley full of tiny glowing lights, the owl handing over a small glass lantern with a golden flame, magical night view |
| `mountain_wrong` | A cable car slowly creeping up a mountain, the owl sighing politely, beautiful but dark valley below, a small clock icon-like glow in the sky |
| `tower` | A huge dark frosty clock tower looking like an ice ship in a snow-covered square, stopped clock hands, a giant Keeper of the New Year sitting on the steps weeping icicles, Fitz small beside |
| `keeper_menu` | Close-up of the Keeper of the New Year with a frost cloak and icicle crown, kind sad face with glowing blue eyes, looking at the viewer in hope, snow falling softly |
| `tower_gear` | Inside the clock tower mechanism, a brass gear sliding into an empty socket, golden light and gears beginning to turn, steampunk fairy tale |
| `tower_lantern` | Keeper's face lit by a tiny golden flame rising from a glass lantern in an outstretched hand, frost retreating around the square |
| `tower_scarf` | Keeper of the New Year wrapped in a long knitted scarf, icicle tears turning into little glowing flowers on the cobblestones |
| `tower_bell` | A silver bell ringing above a snowy town, windows lighting up one by one, people stepping onto porches, waves of golden sound |
| `tower_sit` | The traveler's back (silhouette) and the giant Keeper sitting side by side on the tower steps, softly glowing snow, quiet peaceful night |
| `end_secret` | Epic magical midnight: clock tower glowing gold, enormous fireworks and aurora over the valley, small figures of a fox, a snowman, a girl in a red hat and an owl cheering, a glowing snow globe |
| `end_magic` | Clock tower striking midnight with warm golden light, fireworks above a snowy town, Keeper embracing the traveler, Fitz's bell glowing |
| `end_warm` | Clock tower with hands just past twelve, modest soft fireworks, Keeper smiling tiredly, a shiny little snowball on a windowsill in the foreground |
| `end_lonely` | Quiet clock tower with unmoving hands, lights fading in the valley, first dawn snow of the new year, Fitz looking at an empty path, melancholic but gentle |

## Озвучка

Текст на экране почти не показывается: историю читает диктор, а на экране одна короткая подпись.

- **Рассказ сцены**: `audio/<id>.mp3`, читать полный текст сцены из `story.js` (мягкий сказочный голос, чуть медленнее обычного). Кнопка 📖 в игре показывает этот текст.
- **Реплики по нажатию на картинку**: `audio/<id>_1.mp3`, `audio/<id>_2.mp3` и т. д. Тексты реплик лежат в `captions.js` (поле `more`), говорить голосом персонажа сцены.
- Для `fork` и `keeper_menu` текст зависит от выбора: записывайте вариант «в первый раз».
- Пока файлов нет, всё читает голос браузера.

Анимация картинок: медленный наезд/отъезд/сдвиг (выбирается автоматически), снег и золотые искры, в концовках салют. Править эффекты можно в `captions.js` (поле `fx`: `sparks`, `fireworks`, `dark`).

## Музыка (для Suno/Udio и подобных)

```
Gentle cinematic winter fairy-tale instrumental loop, celesta and soft strings, warm piano, sleigh bells, subtle choir pads, magical and nostalgic, slow tempo, seamless loop, no vocals
```
