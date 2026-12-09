# City of Steam · 蒸汽之城

[English](README.md) · **中文**

把 Steam 上的 124,146 款游戏画成一座城市。数据来自 [FronkonGames/steam-games-dataset](https://huggingface.co/datasets/FronkonGames/steam-games-dataset)。

**在线访问：<https://summer2048.github.io/steam-city-viz/>**（请用桌面浏览器打开）

![多伦多地图：市中心近景](docs/screenshots/downtown.jpg)

## 这是什么

网站分三部分：

1. **时间线（开场）**：向下滚动，热气球带你从 1997 年飞到 2026 年，城市一年一年盖起来。
2. **游戏标签地图**。每座展馆对应一个标签。横轴是经发行年份校正的 500 条评论达标率，纵轴是 2018–2024 年样本中于 2022–2024 年发行的比例。落点相近的展馆分入最多 16 栋的街坊。馆址沿历史数据的密集处收拢，附近保留庭院和绿地。主路沿连续岸坡和两条长山脊展开。馆前小路直接铺在坡面上，由夯土、砖面逐渐过渡到石板。入口在可通行的路缘开口。每栋馆在地图上只有一块类别牌，悬停或选中会改变牌面样式。街灯沿路排列，长椅和香蒲靠岸，市集和树丛分别成组。地图随缩放显示更多类别名称，可用中文类别名搜索。悬停街坊可查看全部馆名和 Steam 标签，近景编号与名单对应。在触屏上轻点街坊空地即可打开名单。点馆前小路即可选馆。选馆后，主路上的白线指向关联馆。共用庭院的两馆可从小路直接相通，共线路段可选择目的馆。街坊左上方的退出按钮和 Esc 保留当前视角。地图右上方可暂停热气球、云、动物和日照变化。选馆后可以查看真实数据落点、关联标签，以及按评论数或好评数分配面积的游戏封面。侧栏的“原游戏街区”通往多伦多地图。
3. **数据与口径**（`data.html`）：主要数字的图表、每个数字的算法、这份数据回答不了什么，以及每张表的 CSV 下载。

| 时间线 | 整张地图 | 一个街区 |
| --- | --- | --- |
| ![时间线开场](docs/screenshots/timeline.jpg) | ![整张多伦多地图](docs/screenshots/map.jpg) | ![冒险类所在的老城与东区](docs/screenshots/district.jpg) |

## 怎么读这座城市

| 你看到的 | 它代表的 |
| --- | --- |
| 一扇窗 | 10 款游戏 |
| 亮灯的窗 | 至少有 10 条评论的游戏（评论数衡量关注度，不代表玩家数） |
| 楼脚下的圆圈 | 这栋楼里有符合当前筛选或视角的游戏；圈上的数字是符合的款数 |
| 金色的窗 | 评论数排前 1% 的游戏（1,241 款，拿走了全部评论的 80%） |
| 一年的楼群 | 那一年发售的全部游戏 |
| 2026 年的脚手架 | 按前几个月的发售量推算的全年规模 |
| 地图上的一个街区 | 一种游戏类型 |
| 地图上的一栋楼 | 一款或多款游戏：越有名的游戏越靠近中心，独占一栋高楼；边缘的小房子里住着几百款 |
| 广告牌 | 轮流播放该街区的游戏，越有名出现得越多；点一下会发给你一组游戏供选择 |

上表中的窗和年份属于开场时间线。广告牌、楼脚圆圈和下表中的地名属于原多伦多街区。

| 类型 | 街区 |
| --- | --- |
| 动作 Action | 娱乐区 Entertainment District |
| 策略 Strategy | 金融区 Financial District |
| 角色扮演 RPG | 大学区 University & Annex |
| 休闲 Casual | 肯辛顿 Kensington & West End |
| 冒险 Adventure | 老城 Old Town & East End |
| 模拟 Simulation | 港口区 Port Lands |
| 体育 Sports | 展览广场 Exhibition Place |
| 竞速 Racing | 湖滨西 Lake Shore West |
| 其他 Other | 多伦多群岛 Toronto Islands |

## 运行

最简单的方式是直接打开[在线版](https://summer2048.github.io/steam-city-viz/)。在本地运行也不需要安装任何东西，只要有 Python：

```bash
python scripts/serve.py
```

macOS 和 Linux 上把 `python` 换成 `python3`。然后用桌面浏览器打开 <http://localhost:8765>。

改了代码却看不到变化时，按 Ctrl+Shift+R 强制刷新。

## 怎么操作

- **时间线**：滚动鼠标前进；右上角切换 EN / 中文；可以搜索一款游戏找到它的那扇窗；可以只看金色的 1%。
- **进入地图**：滚到全景后点 “走进街区”，或随时点右上角的 “直接看地图”。
- **标签地图**支持拖动、滚轮和双指缩放。点击馆名、建筑或远景的数字圈即可探索。点击沿街白线或终点编号，可查看两座展馆共同收录的游戏。
- **原游戏街区**支持 `Q` / `E` 旋转、广告牌和下列筛选与比较工具。
- **视角**：顶部三个按钮。“关注度” 是原样的城市；“口碑” 圈出住着口碑有据的游戏的楼；“小众佳作” 圈出口碑有据但评论不多的游戏。楼不会移动，只是被圈出来。
- **筛选**：价格、发售年份、玩法、语言、平台、标签（最多三个）。筛选后每栋楼和每个街区都显示 “匹配 N / M 款”。
- **广告牌**：三种抽法，“热门”“小众佳作”“随机”，都会遵守当前筛选。
- **游戏卡片**：简介、开发商、标签（点标签即加入筛选）、它在同类游戏里的位置，以及 “找相似游戏”“加入比较”“在地图上定位”“和同类游戏比较”。
- **比较**：参照组就是当前筛选出的游戏。面板给出这组游戏的六个数字、价格与评论数的散点图，以及你选中的游戏在组里的百分位。
- **复制链接**：筛选、视角、所在街区、打开的卡片和选中的游戏都写在地址里，链接可以直接分享。

## 目录

```
site/            网站本体（纯静态，没有构建步骤，没有第三方库）
  index.html     入口
  data.html      数据与口径页
  js/city.js       第一部分：时间线
  js/districts.js  第二部分：多伦多地图
  js/toronto.js    多伦多的地理：湖岸、河、道路、地标位置、街区
  js/models.js     代码绘制的建筑组件（36 个地标、13 类普通建筑），现在是后备和灰模参考
  js/sprites.js    加载手绘素材，替换上面的组件
  js/draw.js       两部分共用的手绘函数和中英文文案
  js/lens.js       筛选、视角、参照组统计、相似游戏（纯计算，地图和数据页共用）
  js/explore.js    地图顶部的工具栏：搜索、视角、筛选、分享链接
  js/datapage.js   数据与口径页的图表和表格
  data/            预处理好的数据
  sprites/         地图用的手绘素材（由 scripts/artkit_sprites.py 生成）
  models.html      所有建筑组件的总览页
  wall.html        早期的封面墙版本，留作参考
scripts/         数据处理和素材包脚本
artkit/          手绘素材包：给 ChatGPT 的提示词、参考图、接入记录
output/          ChatGPT 画好的原图（不在仓库里，从 Releases 下载）
docs/screenshots/  本页用的效果图
```

## 数据文件

| 文件 | 内容 |
| --- | --- |
| `site/data/cols.bin` + `meta.json` | 每款游戏的数值列：发售时间、评论数、原价、好评率、类型、封面主色等 |
| `site/data/ext.bin` + `ext.json` | 筛选和比较用的列：前 8 个标签、全部类型、平台与玩法、语言、拥有量区间等，以及标签表和采集日期 |
| `site/data/detail/000.json` … | 每款游戏的简介、开发商、发行商，每个文件 512 款，打开卡片时才加载（共约 27 MB） |
| `site/data/names.json` | 游戏名和封面地址 |
| `site/data/city.json` | 每年的统计和 2026 年的推算 |
| `site/data/diorama.json` | 每个类型最有名的游戏 |
| `site/data/lod*.webp` | 封面缩略图拼图（只有 `wall.html` 用） |

封面大图直接从 Steam 的 CDN 加载，所以看封面需要联网。

## 重新生成数据

数据已经在仓库里，一般不需要重做。要重做的话：

```bash
pip install pandas pyarrow pillow numpy requests
```

```bash
mkdir -p data_raw work
```

```bash
curl -L -o data_raw/games.parquet https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/data/train-00000-of-00001.parquet
```

```bash
curl -L -o data_raw/games.csv https://huggingface.co/datasets/FronkonGames/steam-games-dataset/resolve/main/games.csv
```

parquet 文件里的标签列是空的，也没有折扣比例，这两样只在 `games.csv`（401 MB）里，所以两个文件都要下载，并且放在同一个目录。

```bash
python scripts/fetch_thumbs.py data_raw/games.parquet work
```

```bash
python scripts/build_data.py data_raw/games.parquet work site/data
```

```bash
python scripts/build_city.py data_raw/games.parquet site/data/city.json
```

```bash
python scripts/build_diorama.py data_raw/games.parquet site/data/diorama.json
```

```bash
python scripts/build_extra.py data_raw/games.parquet data_raw/games.csv site/data
```

`fetch_thumbs.py` 会下载全部游戏封面，大约需要 6 分钟。只想更新筛选用的列和游戏详情时，单独运行最后一条 `build_extra.py` 即可，它不需要封面。

在 Windows 上运行这些脚本时加上 `-X utf8`（例如 `python -X utf8 scripts/build_city.py …`），否则控制台打印带 ™、® 的游戏名时会报编码错误。

## 手绘素材包

地图上的建筑、船和树用的是 ChatGPT 生成的手绘图：每个组件一张图，图里是同一栋建筑的四个朝向。64 个组件都已接入；没有手绘图的组件会自动退回代码绘制的版本。

- 操作说明和全部提示词在 [`artkit/PROMPTS.md`](artkit/PROMPTS.md)。
- `artkit/batch-01` 到 `batch-08` 是 64 个组件的灰模参考图，每批 8 张。
- ChatGPT 画好的原图放在 `output/batch-01` 到 `batch-08`，文件名是 `组件名.png`。原图共 56 MB，不在仓库里，需要时从 [Releases 下载 `artkit-output.zip`](https://github.com/summer2048/steam-city-viz/releases/download/artkit-raw-v1/artkit-output.zip)，解压到项目根目录。只运行网站不需要它，`site/sprites/` 里已经有处理好的素材。
- 接入方式、取舍和开发记录在 [`artkit/INTEGRATION.md`](artkit/INTEGRATION.md)。

换了或重画了原图之后，重新生成地图用的素材（需要 `pillow` 和 `numpy`，大约三分钟）：

```bash
python scripts/artkit_sprites.py
```

打开 <http://localhost:8765/models.html> 可以看到全部手绘素材。在地址后面加 `?noart`（例如 `http://localhost:8765/?noart#map`）可以切回代码绘制的版本做对比；`#map` 会跳过时间线直接进入地图。

## 统计口径

- **类型**：一款游戏有多个类型时，归入其中最少见的那个主类型（竞速 < 体育 < 角色扮演 < 策略 < 模拟 < 冒险 < 动作 < 休闲），都不属于则归 “其他”。
- **评论数**：好评数加差评数，用来衡量一款游戏有多少人关注。它不是销量，也不是玩家数。
- **采集日期**：数据集没有说明，两个日期都是从数据里读出来的，写在 `scripts/snapshot.py`。商店数据截止 2026-01-31；评论数、拥有量、游玩时长只采集到 2025-05-31 前后，之后发售的 17,062 款游戏显示为 0 条评论。地图和数据页上所有与评论有关的统计都不计入这些游戏。时间线仍按原始数据画，所以 2025、2026 两年比真实情况更暗，结尾的说明里写了这一点。
- **价格**：数据集记录的是采集当天的折后价（当天三分之一的游戏在打折）。`scripts/prices.py` 用折扣比例还原出原价，全站统一使用原价。
- **标签**：玩家投票产生，只有 67% 的游戏有标签，越新的越缺。有标签的游戏本身更受关注，所以按标签筛选后的数字只适合在标签之间比较。
- **口碑有据**：评论不少于 50 条，且好评率的 95% 置信下限（Wilson）不低于 80%。**小众佳作**：口碑有据，且评论不超过 1,000 条（上限可在筛选里调整）。
- **仅限成人的游戏**：年龄分级 18+，或带有相应标签的 4,598 款，在地图上默认隐藏，可以在筛选里打开；数据页计入统计。
- 81 款游戏没有封面地址，用深灰色占位。

## 说明

非官方作品。游戏封面版权归各发行商所有。
