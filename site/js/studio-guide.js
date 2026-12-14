import {chartName} from './chart-ui.js?v=2';

// A step names its focus element, the view it needs, the two lines of copy,
// and optionally the live controls that advance the hands-on guide.
export function studioSteps(scene,explain,t){
  const chart=id=>chartName(id,t);
  if(scene==='dev')return explain?[
    ['#stSM','start',t('先看成功的标准','Check the success metric'),
      t('这里的门槛决定哪些游戏算成功。切换标准会重算结果，持有量和流水使用估算值。','The threshold determines which games count as successful. Switching it recalculates the results. Owners and gross are estimates.')],
    ['#stRing svg','start',chart('ring'),
      t('从内圈的新作数排名读到外圈的成功率排名。逆时针转得越远，成功率排名领先越多。颜色反映同类标签之间的比较。','Trace a line from release rank inside to success rank outside. A larger anticlockwise turn means success outranks releases by more places. Colours compare tags within a category.')],
    ['.st-kpi.big','lane',t('1× 是市场平均水平','1× is the market average'),
      t('按发行年份校正后，2× 表示达到门槛的比例是大盘的两倍。95% 区间越宽，估计越不确定。','After adjusting for release year, 2× means games met the threshold twice as often as the market. A wider 95% interval means greater uncertainty.')],
    ['#stMap','lane',chart('scatter'),
      t('空心圈是当前组合，彩点是再加一个标签后的组合。越右，2024 年新作占比越高。越高，相对大盘的成功率越高。','The ring marks your current combination. Each dot adds one tag. Right means a larger share of 2024 releases. Higher means greater success relative to the market.')],
    ['#stTrend','lane',chart('trend'),
      t('柱高表示这类游戏占当年新作的比例。折线表示当年成功率相对大盘的倍数，阴影是 95% 区间。','Bars show the share of each year’s releases. The line tracks success relative to that year’s market. Shading marks the 95% interval.')],
    ['#stOdds','plan',chart('odds'),
      t('圆点是根据同类作品估计的成功率，横线是 95% 区间。底部两行是整条赛道和大盘，右侧列出实际样本。','Dots estimate success from similar games. Lines show 95% intervals. The last two rows are the whole lane and market. Observed counts appear on the right.')],
    ['#stPriceB','plan',chart('price'),
      t('这里固定语言数，只比较不同价格档。高亮柱对应当前价格。样本不足 30 款时柱子变淡，少于 10 款时不画柱。','This chart holds language count fixed. The highlighted bar is the current price tier. Bars fade below 30 games and are omitted below 10.')],
  ]:[
    ['#stRing svg','start',chart('ring'),
      t('点线或名称固定第一个标签，也可以搜索。逆时针转的线，成功率排名高于新作数排名。可在顶部切换成功标准。','Pin a line or name, or search for a tag. An anticlockwise turn means success outranks releases. Set the success threshold at the top.'),'pin'],
    ['#stRingPick','pinned',t('用第一个标签建立基准','Start with one tag'),
      t('核对排名和游戏数。点卡片上的按钮，用这个标签开始。若已有组合，点引导的「下一步」可以保留它。','Check the ranks and sample size. Use the button on the tag card to start with this tag. Choose Next in this guide to keep an existing combination.'),'[data-ring-act="start"],[data-ring-act="lane"],[data-go-lane]'],
    ['#stMap','lane',chart('scatter'),
      t('再加一个标签。空心圈是当前组合，彩点越高，成功率越高。点一个彩点，或用方向键选点再按回车。','Add one more tag. The open circle is your baseline. Higher dots mean higher success rates. Select a dot, or use arrow keys and press Enter.'),'[data-add]'],
    ['.st-sidelane','lane',t('成功率和样本量变了吗？','What changed?'),
      t('比较加标签前后的大盘倍数和游戏数。1× 是大盘平均值。样本越小，越要留意 95% 区间。这是历史关联，不能证明标签带来了变化。','Compare success and game counts. 1× is the market average. A wide 95% interval means more uncertainty. A tag alone may not explain the difference.')],
    ['#stTrend','lane',chart('trend'),
      t('找出新作占比上升的年份，再看下方折线是否仍高于 1×。这样能判断竞争加剧时，这个组合是否仍跑赢大盘。','Find years when the bars grew. Did the line stay above 1×? That tells you whether this combination still beat the market as competition grew.')],
    ['#stComp','lane',chart('compare'),
      t('比较各行与当前组合的差距和游戏数。点 + 可再试一个标签。想换搭配，先用 × 移除上一个标签。','Compare each row with the current combination and check its sample size. Use + to try another tag. To swap tags, remove the last one with × first.')],
    ['#stPriceB','plan',chart('price'),
      t('固定语言数，找出成功率较高且样本充足的价格档。再用语言数柱状图做同样的比较。可在方案里试改一项。','With languages fixed, look for a price tier with a higher success rate and enough games. Repeat for languages. Try changing one setting in the editor.')],
    ['#stOdds','plan',chart('odds'),
      t('把方案的圆点和赛道、大盘对照。结合横线的 95% 区间和实际成功数，判断差距是否值得继续验证。','Compare the dots for your plans with the lane and the market. Check the 95% intervals and observed counts to decide which differences to investigate.')],
  ];
  return explain?[
    ['#stIn .st-pcol:first-child','picks',t('推荐依据是什么？','Where do picks come from?'),
      t('游戏是参考作品。添加标签后，候选游戏至少要带其中一个。没有输入时，图解会临时使用两款示例。','Games are your reference titles. Candidates must have at least one selected tag. With no input, this guide temporarily uses two example games.')],
    ['.st-dims','picks',t('哪些偏好参与比较？','Which preferences count?'),
      t('高亮项参与推荐排序。灰色不可选的项还缺参考游戏或标签。「冷门佳作」偏好评价少、好评率高的游戏。','Highlighted choices affect ranking. Disabled options need a reference game or tag. Hidden gems favors strong ratings with fewer reviews.')],
    ['.st-rec.on .st-rb','picks',t('读推荐卡片','Read a recommendation'),
      t('卡片顶部是发售年份、评价和价格。下方短句解释推荐理由，彩条越长，这一项的匹配得分越高。','The card lists release year, reviews and price. The short sentence explains the pick. Longer bars show higher scores for individual preferences.')],
    ['#stWhy .st-dleg','picks',t('对照的是哪款游戏？','Identify the comparison'),
      t('空心圆代表参考游戏，实心圆代表推荐游戏。选了多款时会与最接近的一款比较。只选标签时用同类游戏的中位数。','The open circle marks the reference, the filled one the pick. Multiple favorites use the closest match. Tags alone use median values from similar games.')],
    ['#stWhy .st-dr:has(.st-dsvg)','picks',t('读懂两点之间的差距','Compare the two dots'),
      t('同一项的两个圆点共用一条刻度，越右数值越高。看旁边的数值判断价格或口碑差异。每项的单位和刻度不同。','Both dots use the same scale within a row. Farther right means a higher value. Read the labels for the exact difference. Scales vary between rows.')],
  ]:[
    ['#stIn .st-pcol:first-child','basis',t('从喜欢的游戏开始','Start with favorites'),
      t('搜索并点选一款游戏或标签，最多可选五款游戏。没有输入时，可点两款示例，或选「下一步」试用示例。','Search and select a game or tag. Choose up to five games. If empty, try the two examples or choose Next to preview them.'),'[data-example],[data-seed],[data-ptag]'],
    ['.st-dims','picks',t('调整推荐偏好','Set your preferences'),
      t('点选玩法、口碑、价格等偏好。高亮表示启用，再点一次可以取消。建议至少保留一项。','Toggle gameplay, ratings, price or other preferences. Highlighted options are on. Keep at least one active.')],
    ['#stPicks .st-rec','picks',t('打开一款推荐','Open a pick'),
      t('点卡片或「查看推荐理由」，逐项比较这款游戏和参考作品。需要更多选择时可以滚动查看。','Select a card or Why this game to compare it with a reference. Scroll for more picks.'),'[data-rec]'],
    ['#stWhy .st-whyb','picks',t('看看为什么推荐','See why it fits'),
      t('查看对比说明和共同标签，看看它是否符合你的偏好。点「下一步」回到刚才的推荐卡片。','Read the comparison and look for shared tags. Choose Next to return to this pick.')],
    ['.st-rec.on [data-like-game]','picks',t('收藏想玩的游戏','Save a favorite'),
      t('点 ♡ 保存这款游戏。再次点 ♥ 会移除收藏。直接完成引导会保留当前收藏。','Tap ♡ to save the game. A second tap removes it. Finish without tapping to keep your likes unchanged.'),'[data-like-game]'],
  ];
}
