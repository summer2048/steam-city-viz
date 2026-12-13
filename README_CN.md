# City of Steam · 蒸汽之城

[English](README.md) · **中文**

**[进入蒸汽之城](https://summer2048.github.io/steam-city-viz/) · [直接打开标签地图](https://summer2048.github.io/steam-city-viz/#map)**

124,146 款 Steam 游戏，画成一座手绘城市。跟着热气球看城市逐年生长，再走进由 285 个游戏标签组成的街区。你可以收藏喜欢的游戏和标签，用它们规划下一款作品，或找一款想玩的游戏。

支持电脑和手机浏览器，可随时切换中文和英文。数据来自 [FronkonGames/steam-games-dataset](https://huggingface.co/datasets/FronkonGames/steam-games-dataset)。

![入夜后的游戏标签地图，底部是 2018–2024 年发行时间轴](docs/screenshots/atlas-street-zh.jpg)

## 第一次来怎么玩

顶部五个入口始终保持原位，可从任意一幕开始。首页的「查看操作引导」介绍整条路线。点右上角的「操作引导」查看当前一幕的说明，再点「所有路线」返回总览。

1. **序章与天际线**　向下滚动看城市逐年生长，或点「天际线」看全景。
2. **标签地图**　点街坊放大，点建筑进馆，再点游戏封面查看详情。建筑卡片上的 ♡ 收藏整个标签，封面上的 ♡ 收藏单款游戏。
3. **做游戏或找游戏**　在「做游戏」里给「农场模拟」加上「温馨舒适」，比较组合前后的表现。在「找游戏」里试用 Stardew Valley 和 Hollow Knight，点开推荐卡片查看理由。

[查看手机界面](docs/screenshots/mobile-zh.jpg) · [查看分幕引导示例（英文）](docs/screenshots/guide.jpg)

### 序章与天际线

向下滚动，热气球带你从 1997 年飞到 2026 年，城市一年一年盖起来。“天际线”一次展示整座城。

| 你看到的 | 它代表的 |
| --- | --- |
| 一扇窗 | 10 款游戏 |
| 亮灯的窗 | 至少有 10 条评价的游戏（评价数衡量关注度，不代表玩家数） |
| 金色的窗 | 评价数排前 1% 的游戏：1,241 款，拿走了全部评价的 80% |
| 一年的楼群 | 那一年发行的全部游戏 |
| 2026 年的脚手架 | 按 1 月的发行速度推算的全年规模 |

可以搜索一款你玩过的游戏，找到它的那扇窗，也可以只看金色的 1%。评价只采集到 2025 年 5 月前后，所以最新几年的楼比真实情况更暗，天际线页上有说明。

### 游戏标签地图

每座展馆代表一个 Steam 标签，位置相近的展馆组成街坊。试着打开「农场模拟」，依次点 2018 年和 2024 年。新作数从 14 款增至 194 款，展馆在原地变大。

#### 怎样读地图

| 看哪里 | 表示什么 |
| --- | --- |
| 横轴，越往右 | 该标签下 2018–2024 年发行的游戏中，达到 500 条评价的比例越高，已按发行年份校正 |
| 纵轴，越往上 | 其中在 2022–2024 年发行的游戏占比越高 |
| 建筑大小 | 当年带有这个标签的新作数，所有建筑使用同一对数刻度 |
| 时间轴柱状图 | 默认显示全城去重后的新作数，选中展馆后显示该标签的新作数。同一款游戏可以属于多个标签 |

拖动或播放 **2018–2024** 时间轴。点年份查看实际发行数，年份之间的 **≈** 表示根据相邻两年的数据线性插值得到的估算值。切换年份时，建筑的位置和坐标含义保持不变。

#### 探索与收藏

- 在电脑上拖动平移，滚轮缩放。在手机上单指拖动，双指缩放。点「全城」回到全景。
- 点街坊查看附近的展馆。点建筑查看白色路线连接的关联标签，以及按评价数选出的最多 48 款游戏。封面墙涵盖所有发行年份，可以按评价数、好评率、原价、游玩时长、持有量或估算流水调整封面大小。
- 搜索标签、展馆或游戏。鼠标悬停在展馆上可查看统计摘要。展开「指标说明」查看计算口径。地图左上角的 × 或键盘 Esc 可以退出街坊或取消选中，视角保持不变。
- 点 ♡ 存入「我喜欢的」。电脑上也可以把建筑、展馆卡片或封面拖到收藏栏。收藏保存在当前浏览器中。「做游戏」和「找游戏」都可以使用这些收藏。

#### 从清晨到入夜

2018 年太阳刚升起，2021 年前后是正午，2023 年进入黄昏，2024 年入夜。建筑的影子跟着太阳转动，正午最短。地图沿用 20 款手绘灯具，按附近的展馆密度安排了 235 处路灯。繁华街区多用双臂灯，偏远路段可以没有灯。白天能看到灯杆，入夜后灯光才逐渐亮起。

时间轴旁的暂停键只停住年份，可以继续看海鸟俯冲捕鱼、浮出水面再起飞。地图右上角的「暂停动态」会同时暂停时间轴和环境动画。

飞鸟、云和船独立刷新，最高每秒 60 帧。自动播放时建筑每秒更新约 10 次，手机持续掉帧时可降到约 6 次。平移、缩放和手动拖动时间轴不受此限制。实际帧率取决于设备。

### 做游戏与找游戏

**做游戏**看一条赛道的表现，赛道是一个标签或几个标签的组合。

- 赛道用卡片来搭：搜索标签，或从“我喜欢的”拖入、点选标签；卡片也能拖回去收藏。拖入一款喜欢的游戏就成为对标游戏，点一下即可把它的标签加进组合。
- “试试加上”只推荐加上后仍有足够数据判断的标签（2018–2024 年至少 40 款，其中至少 5 款成功）。加上后成功率上升的标为浅蓝，下降的标为浅杏色；会让数据太少的标签显示为灰色。
- 赛道页给出经年份校正、相对大盘的成功率及 95% 区间，竞争是否在变拥挤，单个标签的蓝海 / 红海判断，搭配标签，商店页做法，以及成功的游戏。
- **比较方案**按价格档和语言数并排比较最多三个方案，附自助法区间。
- 成功可以定义为评价 ≥ 500、持有量上限 ≥ 20 万，或估算流水 ≥ $100 万。

**找游戏**根据你的收藏推荐游戏。

1. “选择喜欢的游戏”以卡片列出最多五款游戏和任意个标签，开始时取自“我喜欢的”。再选你在意什么：玩法相近、口碑接近或更好、价格相近、冷门佳作、带的标签越多越好。
2. 给出六款推荐，每款至少带有其中一个标签（没有标签就不限）。
3. 点一款推荐，逐项说明为什么推荐它。推荐的卡片可以拖到“我喜欢的”，也可以拖回第 1 步。

做游戏和找游戏的每个页面都有自己的链接（`#map/studio/…`），选中的展馆也有（`#map?tag=…`）。

| 序章 | 天际线 | 整张标签地图 |
| --- | --- | --- |
| ![序章](docs/screenshots/timeline.jpg) | ![天际线：1997–2026 年的整座城](docs/screenshots/skyline.jpg) | ![游戏标签地图全图](docs/screenshots/atlas.jpg) |
| **一座展馆** | **做游戏** | **找游戏** |
| ![打开的轮作温室，附封面和路线](docs/screenshots/pavilion.jpg) | ![做游戏 · 农场模拟](docs/screenshots/plan.jpg) | ![根据两款喜欢的游戏找游戏](docs/screenshots/find.jpg) |

### 数据与口径

`data.html`（主页面不链接，直接打开这个地址）有主要数字、细分赛道、分布和游戏的图表，每个数字的算法，这份数据回答不了什么，以及每张表的 CSV 下载。

## 运行

最方便的是直接打开[在线网站](https://summer2048.github.io/steam-city-viz/)。在本地运行不用安装任何东西，只需要 Python：

```bash
python scripts/serve.py
```

macOS 和 Linux 上用 `python3`。然后打开 <http://localhost:8765>。也可以[直接进入标签地图](http://localhost:8765/#map)。改了代码却没看到变化，就按 Ctrl+Shift+R 强制刷新。

`serve.py` 固定了网站需要的 MIME 类型：在 Windows 上，直接用 `python -m http.server` 可能把 `.js` 当成 `text/plain`，浏览器就不会加载这些模块。推送到 `main` 会把 `site/` 部署到 GitHub Pages（`.github/workflows/pages.yml`）。

## 目录

```
site/                    网站本体：纯静态，没有构建步骤，没有第三方库
  index.html             序章、天际线和游戏标签地图
  data.html              数据与口径
  js/city.js             序章和天际线，之后交给标签地图
  js/draw.js             手绘函数（热气球、云）和共用文案
  js/tag-atlas.js        标签地图页面：侧栏、搜索、展馆、街坊、封面
  js/guide.js            路线总览和分幕操作引导
  js/tag-time.js         年份播放、逐年新作柱状图
  js/tag-map-view.js     标签地图的绘制：镜头、展馆、标签名、路线、点选
  js/tag-terrain.js      地面：WebGL 绘制的起伏地形网格，不可用时退回预烘焙的图块
  js/tag-projection.js   弯曲的地面投影；js/tag-routes.js 在上面铺设街道和门前小路
  js/tag-life.js         地图上的生气：动物、太阳和影子、云和云影、热气球、花瓣
  js/tag-sea.js          海：船、鲸、海豚、涌浪和闪光；海鸟在 js/tag-birds.js
  js/studio.js           顶栏、“我喜欢的”侧栏、做游戏和找游戏
  js/gamedb.js           逐款游戏的查询：经年份校正的成功率、赛道、方案、推荐
  js/datapage.js         数据页（配合 js/lens.js）
  data/                  预处理好的数据（见下）
scripts/                 数据、地图和素材包的生成脚本
artkit/                  素材包：tag-atlas/ 属于标签地图；batch-01…08 属于已停用的街区地图
docs/screenshots/        本页用的截图
```

以下文件留作参考，网站不再链接：
- 原多伦多街区地图：`js/districts.js`、`js/toronto.js`、`js/models.js`、`js/sprites.js`、`site/sprites/` 和 `models.html`（旧的 `#map?view=districts` 链接会打开标签地图）；
- 早期的封面墙：`wall.html`，以及 `js/main.js`、`js/layouts.js`、`js/wall.js`；
- `artkit.html`。

`js/explore.js` 原是街区地图的工具栏，其中几个小函数仍在共用。

## 数据文件

| 文件 | 使用者 | 内容 |
| --- | --- | --- |
| `site/data/cols.bin` + `meta.json`、`names.json` | 序章、数据页 | 每款游戏的数值列（发行日期、评价数、原价、好评率、类型、封面主色等）、游戏名和封面地址 |
| `site/data/city.json` | 序章 | 每年的统计和 2026 年的推算 |
| `site/data/ext.bin` + `ext.json`、`detail/` | 数据页 | 标签、类型、平台、玩法、语言、持有量区间；简介和开发商（每个文件 512 款） |
| `site/data/tag-atlas/atlas.json` | 标签地图 | 285 座展馆（位置、数据、街坊、关联标签）、地形和坐标轴 |
| `site/data/tag-atlas/annual.json` | 标签地图 | 全城和各标签的逐年发行数。运行 `python scripts/tag_years.py` 可从本地游戏列表重建 |
| `site/data/tag-atlas/navigation.json` | 标签地图 | 街道、入口、动物的行走路线、坡度和建筑投影 |
| `site/data/tag-atlas/*.webp`、`mesh/`、`sprites/` | 标签地图 | 预烘焙的地面、地形网格图块，以及手绘的展馆和摆设 |
| `site/data/tag-atlas/games.json` + `groups/`、`stats.json`、`covers/` | 标签地图 | 展馆收录的全部游戏（83,115 款，所有年份）、按评价数排列的各馆游戏、悬停数据，以及优先显示的封面 |
| `site/data/studio/games.json` + `meta.json` | 做游戏、找游戏 | 它们查询的逐款游戏表（83,353 款，9.5 MB，首次使用时载入）和标签大类 |
| `site/data/studio/offmap.json` | 地图搜索 | 没有展馆收录的 238 个带标签条目，让搜索能说明原因 |
| `site/data/diorama.json`、`lod*.webp` | 已停用 | 街区地图的类型布局；封面墙的缩略图拼图 |

地图没有自带的封面从 Steam 的 CDN 加载，所以看这些封面需要联网。

## 重新生成数据

数据已经在仓库里，一般不需要重新生成。

**序章和数据页。** 先装依赖、下载数据集。parquet 文件的标签列是空的，也没有折扣比例，这两样只在 `games.csv`（401 MB）里，所以两个文件都要下载，放在 `data_raw/` 里。

```bash
pip install pandas pyarrow pillow numpy requests
mkdir -p data_raw work
curl -L -o data_raw/games.parquet https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/data/train-00000-of-00001.parquet
curl -L -o data_raw/games.csv https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/games.csv
```

```bash
python scripts/fetch_thumbs.py data_raw/games.parquet work
python scripts/build_data.py data_raw/games.parquet work site/data
python scripts/build_city.py data_raw/games.parquet site/data/city.json
python scripts/build_extra.py data_raw/games.parquet data_raw/games.csv site/data
```

`fetch_thumbs.py` 会下载所有封面，大约 6 分钟。只想更新数据页的列和游戏详情，单独运行 `build_extra.py` 即可，它不需要封面。

**标签地图的游戏、做游戏和找游戏。** 这些用的是 [Steam Galaxy](https://github.com/summer2048/steam-galaxy-viz) 生成的逐款游戏表，运行时指向那个项目的本地副本。第一条重新填充展馆的游戏和悬停数据，不改动地图本身；第二条复制做游戏和找游戏查询的表：

```bash
python scripts/build_tag_games.py --galaxy ../steam-galaxy-viz
python scripts/build_studio.py --galaxy ../steam-galaxy-viz --out site/data/studio
```

**地图本身。** `scripts/build_tag_atlas.py` 及其 `tag_*.py` 模块负责规划街坊、街道、小路、地面、地形和景物。它需要正式素材包及其目录（不在仓库里），以及 Galaxy 导出的数据。`scripts/verify_tag_atlas.py` 用来检查发布的地图。

在 Windows 上运行这些脚本要加 `-X utf8`（例如 `python -X utf8 scripts/build_city.py …`），否则打印带 ™ 或 ® 的游戏名时会报编码错误。

## 手绘素材

素材按文字提示词逐件生成，每栋建筑或每件摆设一张透明 sprite，统一等距视角和光向。标签地图的展馆和摆设来自正式素材包；之后新增的建筑和环境素材（地面、岸线、街道陈设）放在 `artkit/tag-atlas/`，完整提示词见 `街坊与岸线素材.md`。`build_tag_atlas.py` 把它们统一放进 `site/data/tag-atlas/sprites/`。

`artkit/batch-01`…`08` 属于已停用的街区地图：64 个组件由 ChatGPT 按 [`artkit/PROMPTS.md`](artkit/PROMPTS.md) 里的提示词画出，接入过程记在 [`artkit/INTEGRATION.md`](artkit/INTEGRATION.md)。原图在 [Releases 的 `artkit-output.zip`](https://github.com/summer2048/steam-city-viz/releases/download/artkit-raw-v1/artkit-output.zip) 里，`scripts/artkit_sprites.py` 把它们处理成 `site/sprites/`。

## 统计口径

- **评价数**：好评数加差评数，用来衡量一款游戏受到多少关注。它不是销量，也不是玩家数。
- **采集日期**：数据集没有说明，两个日期都是从数据里读出来的，写在 `scripts/snapshot.py`。商店数据截止 2026-01-31。评价数、持有量和游玩时长只采集到 2025-05-31 前后，之后发行的 17,062 款游戏显示为 0 条评价，所有与评价有关的统计都不计入它们。
- **价格**：数据集记录的是采集当天的价格，当天三分之一的游戏在打折。`scripts/prices.py` 用折扣比例还原出原价，全站统一使用原价。
- **标签**：玩家投票产生，只有 67% 的游戏有标签，越新的越缺；有标签的游戏本身更受关注，所以标签相关的数字只适合在标签之间比较。
- **经年份校正的成功率**：每款游戏都和全市场同一发行年份的成功率比较（2018–2024 年）。一条赛道的比值是实际成功数除以预期成功数，1× 表示和大盘持平；95% 区间用 Byar 近似计算。
- **数据足够**：一条赛道在 2018–2024 年至少要有 40 款游戏、其中至少 5 款成功，做游戏才会给出判断。
- **持有量**取 SteamSpy 持有量区间的上限；**流水估算**是持有量 × 原价，没有扣除 Steam 分成和折扣，所以两者都是上限。

## 说明

非官方项目。游戏封面版权归各发行商所有。
