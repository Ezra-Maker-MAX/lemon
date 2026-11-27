# -*- coding: utf-8 -*-
"""生成 PEP 五六年级英语词库（按课本生词全收，六下按教材 4 单元）
数据源：新版 PEP 教材词表（易档网/教习网交叉核对），2026-11-27
每单元词条按课本顺序，格式 {en, zh}；仅核心词条，剔除例句/分类小结。"""
import io, os

OUT = "miniprogram/data/vocab/english"

BOOKS = {
    "grade5-term1": {
        "label": "人教版 PEP 五年级上册英语词库（按课本生词全收）",
        "units": [
            ("Unit 1 What's he like?", [
                ("old", "老的；年纪大的"), ("young", "年轻的"), ("funny", "滑稽的；好笑的"),
                ("kind", "体贴的；慈祥的"), ("strict", "严格的；严厉的"), ("polite", "有礼貌的"),
                ("hard-working", "努力工作的；勤劳的"), ("helpful", "有用的；愿意帮忙的"),
                ("clever", "聪明的；聪颖的"), ("shy", "羞怯的；腼腆的"), ("know", "知道；了解"),
                ("our", "我们的"), ("Ms", "女士"), ("will", "将要"), ("sometimes", "有时；间或"),
                ("robot", "机器人"), ("him", "他（宾格）"), ("speak", "会讲；说话"),
                ("finish", "完成；做好"),
            ]),
            ("Unit 2 My week", [
                ("Monday", "星期一"), ("Tuesday", "星期二"), ("Wednesday", "星期三"),
                ("Thursday", "星期四"), ("Friday", "星期五"), ("Saturday", "星期六"),
                ("Sunday", "星期日"), ("weekend", "周末"), ("wash", "洗"),
                ("wash my clothes", "洗我的衣服"), ("watch", "看"), ("watch TV", "看电视"),
                ("do homework", "做作业"), ("read books", "看书"), ("play football", "踢足球"),
                ("cooking", "烹饪；烹调"), ("often", "时常；常常"), ("park", "公园"),
                ("tired", "疲倦的"), ("sport", "体育运动"), ("play sports", "做体育运动"),
                ("should", "应该；应当"), ("every", "每一个；每个"), ("day", "一天；一日"),
                ("schedule", "工作计划；日程安排"),
            ]),
            ("Unit 3 What would you like?", [
                ("sandwich", "三明治"), ("salad", "蔬菜沙拉"), ("hamburger", "汉堡包"),
                ("ice cream", "冰淇淋"), ("tea", "茶；茶水"), ("fresh", "新鲜的"),
                ("healthy", "健康的"), ("delicious", "美味的；可口的"), ("hot", "辣的；辛辣的"),
                ("sweet", "含糖的；甜的"), ("drink", "喝；饮"), ("thirsty", "渴的"),
                ("favourite", "特别喜爱的"), ("food", "食物"), ("dear", "亲爱的"),
                ("onion", "洋葱；葱头"),
            ]),
            ("Unit 4 What can you do?", [
                ("sing", "唱；唱歌"), ("song", "歌曲"), ("sing English songs", "唱英文歌"),
                ("play the pipa", "弹琵琶"), ("kung fu", "功夫；武术"), ("do kung fu", "练武术"),
                ("dance", "跳舞"), ("draw", "画"), ("cartoon", "漫画"),
                ("draw cartoons", "画漫画"), ("cook", "烹调；烹饪"), ("swim", "游泳"),
                ("play basketball", "打篮球"), ("ping-pong", "乒乓球"),
                ("play ping-pong", "打乒乓球"), ("speak English", "说英语"),
                ("party", "聚会；派对"), ("next", "下一个的；接下来的"),
                ("wonderful", "极好的；了不起的"), ("learn", "学；学习"), ("any", "任何的"),
                ("problem", "问题"), ("no problem", "没问题"), ("want", "要；想要"),
                ("send", "邮寄；发送"), ("email", "电子邮件"),
            ]),
            ("Unit 5 There is a big bed", [
                ("clock", "时钟；钟"), ("plant", "植物"), ("bottle", "瓶子"),
                ("water bottle", "水瓶"), ("bike", "自行车"), ("photo", "照片"),
                ("front", "前面；正面"), ("in front of", "在…前面"), ("between", "在…之间"),
                ("above", "在…上方"), ("beside", "在…旁边"), ("behind", "在…后面"),
                ("grandparent", "祖父/母；外祖父/母"), ("their", "他们的；她们的"),
                ("house", "房屋；房子"), ("lot", "大量；许多"), ("lots of", "大量；许多"),
                ("flower", "花；花朵"), ("move", "搬家"), ("dirty", "肮脏的"),
                ("everywhere", "处处；到处"), ("mouse", "老鼠"), ("live", "居住"),
                ("nature", "自然界；大自然"),
            ]),
            ("Unit 6 In a nature park", [
                ("forest", "森林；林区"), ("river", "河；江"), ("lake", "湖；湖泊"),
                ("mountain", "高山；山岳"), ("hill", "山丘；小山"), ("tree", "树；树木"),
                ("bridge", "桥"), ("building", "建筑物；楼房"), ("village", "村庄；村镇"),
                ("boating", "划船"), ("go boating", "去划船"), ("rabbit", "兔；野兔"),
                ("high", "高的"),
            ]),
        ],
    },
    "grade5-term2": {
        "label": "人教版 PEP 五年级下册英语词库（按课本生词全收）",
        "units": [
            ("Unit 1 My day", [
                ("eat breakfast", "吃早饭"), ("have ... class", "上…课"),
                ("play sports", "进行体育运动"), ("exercise", "活动；运动"),
                ("do morning exercises", "做早操"), ("eat dinner", "吃晚饭"),
                ("clean my room", "打扫我的房间"), ("go for a walk", "散步"),
                ("go shopping", "去买东西；购物"), ("take", "学习；上（课）"),
                ("dancing", "跳舞；舞蹈"), ("take a dancing class", "上舞蹈课"),
                ("when", "什么时候；何时"), ("after", "在（时间）后"), ("start", "开始"),
                ("usually", "通常地；惯常地"), ("Spain", "西班牙"), ("late", "晚；迟"),
                ("a.m.", "午前；上午"), ("p.m.", "午后；下午"), ("why", "为什么"),
                ("shop", "去买东西；购物"), ("work", "工作"), ("last", "上一个的；刚过去的"),
                ("sound", "听起来好像"), ("also", "还；也"), ("busy", "忙的"),
                ("need", "需要"), ("play", "戏剧；剧本"), ("letter", "信"),
                ("live", "居住"), ("island", "岛"), ("always", "总是；一直"),
                ("cave", "山洞；洞穴"), ("go swimming", "去游泳"), ("win", "获胜"),
            ]),
            ("Unit 2 My favourite season", [
                ("spring", "春天"), ("summer", "夏天"), ("autumn", "秋天"), ("winter", "冬天"),
                ("season", "季节"), ("picnic", "野餐"), ("go on a picnic", "去野餐"),
                ("pick", "摘；采集"), ("pick apples", "摘苹果"), ("snowman", "雪人"),
                ("make a snowman", "堆雪人"), ("go swimming", "去游泳"), ("which", "哪一个"),
                ("best", "最；最高程度地"), ("snow", "雪"), ("good job", "做得好"),
                ("because", "因为"), ("vacation", "假期"), ("all", "全；完全"),
                ("pink", "粉色；粉色的"), ("lovely", "可爱的；美丽的"), ("leaf", "叶子"),
                ("fall", "落下；秋天"), ("paint", "用颜料绘画"),
            ]),
            ("Unit 3 My school calendar", [
                ("January", "一月"), ("February", "二月"), ("March", "三月"),
                ("April", "四月"), ("May", "五月"), ("June", "六月"), ("July", "七月"),
                ("August", "八月"), ("September", "九月"), ("October", "十月"),
                ("November", "十一月"), ("December", "十二月"), ("few", "不多；很少"),
                ("a few", "一些"), ("thing", "事情"), ("meet", "集会；开会"),
                ("sports meet", "运动会"), ("Easter", "复活节"), ("trip", "旅行"),
                ("year", "年"), ("plant", "种植"), ("contest", "比赛；竞赛"),
                ("the Great Wall", "长城"), ("national", "国家的"),
                ("National Day", "国庆日"), ("American", "美国的"),
                ("Thanksgiving", "感恩节"), ("Christmas", "圣诞节"), ("holiday", "假日；节日"),
                ("game", "游戏"), ("roll", "滚动"), ("look for", "寻找"),
                ("chocolate", "巧克力"), ("bunny", "（儿语）兔子"),
                ("by", "在…之前"),
            ]),
            ("Unit 4 When is the art show?", [
                ("first", "第一"), ("second", "第二"), ("third", "第三"),
                ("fourth", "第四"), ("fifth", "第五"), ("twelfth", "第十二"),
                ("twentieth", "第二十"), ("twenty-first", "第二十一"),
                ("twenty-third", "第二十三"), ("thirtieth", "第三十"),
                ("special", "特殊的；特别的"), ("fool", "蠢人；傻瓜"), ("kitten", "小猫"),
                ("diary", "日记"), ("still", "仍然；依旧"), ("noise", "声音；响声"),
                ("fur", "浓密的软毛"), ("open", "开着的"), ("walk", "行走"),
            ]),
            ("Unit 5 Whose dog is it?", [
                ("mine", "我的"), ("yours", "你（们）的"), ("his", "他的"),
                ("hers", "她的"), ("theirs", "他们的；她们的"), ("ours", "我们的"),
                ("climbing", "（正在）攀登"), ("eating", "（正在）吃"),
                ("playing", "（正在）玩耍"), ("jumping", "（正在）跳"),
                ("sleeping", "（正在）睡觉"), ("drinking", "（正在）喝（水）"),
                ("each", "每一；各一"), ("other", "其他"), ("each other", "相互"),
                ("excited", "兴奋的；激动的"), ("like", "像…那样"),
            ]),
            ("Unit 6 Work quietly!", [
                ("doing morning exercises", "（正在）做早操"),
                ("having ... class", "（正在）上课"), ("eating lunch", "（正在）吃午饭"),
                ("reading a book", "（正在）看书"), ("listening to music", "（正在）听音乐"),
                ("keep", "保持某种状态"), ("keep to the right", "靠右"),
                ("keep your desk clean", "保持课桌干净"), ("talk quietly", "小声讲话"),
                ("turn", "顺序"), ("take turns", "按顺序来"), ("bamboo", "竹子"),
                ("its", "它的；他的；她的"), ("show", "给人看；指引"),
                ("anything", "任何事物"), ("else", "另外；其他"), ("exhibition", "展览"),
                ("say", "说；讲"), ("have a look", "看一看"), ("sushi", "寿司"),
                ("teach", "教"), ("sure", "（表示同意）当然"),
                ("Canadian", "加拿大的"), ("Spanish", "西班牙的"),
            ]),
        ],
    },
    "grade6-term1": {
        "label": "人教版 PEP 六年级上册英语词库（按课本生词全收）",
        "units": [
            ("Unit 1 How can I get there?", [
                ("science", "科学"), ("museum", "博物馆"), ("post office", "邮局"),
                ("bookstore", "书店"), ("cinema", "电影院"), ("hospital", "医院"),
                ("crossing", "十字路口"), ("turn", "转弯"), ("left", "左"),
                ("straight", "笔直地"), ("right", "右"), ("ask", "问"),
                ("sir", "先生"), ("interesting", "有趣的"), ("Italian", "意大利的"),
                ("restaurant", "餐馆"), ("pizza", "比萨饼"), ("street", "大街；街道"),
                ("get", "到达"), ("GPS", "全球定位系统"), ("gave", "（give过去式）提供；交给"),
                ("feature", "特点"), ("follow", "跟着"), ("far", "较远的"), ("tell", "告诉"),
                ("next to", "与…相邻"), ("near", "在…附近"),
            ]),
            ("Unit 2 Ways to go to school", [
                ("on foot", "步行"), ("by", "乘（交通工具）"), ("bus", "公共汽车"),
                ("plane", "飞机"), ("taxi", "出租汽车"), ("ship", "（大）船"),
                ("subway", "地铁"), ("train", "火车"), ("slow", "慢的"),
                ("down", "减少；降低"), ("slow down", "慢下来"), ("stop", "停下"),
                ("Mrs", "夫人"), ("early", "早到的"), ("helmet", "头盔"),
                ("must", "必须"), ("wear", "穿着；戴"), ("attention", "注意"),
                ("pay attention to", "注意"), ("traffic", "交通"),
                ("traffic lights", "交通信号灯"), ("Munich", "慕尼黑"),
                ("Germany", "德国"), ("Alaska", "阿拉斯加州"), ("fast", "快的"),
                ("ferry", "轮渡"), ("sled", "雪橇"), ("Scotland", "苏格兰"),
            ]),
            ("Unit 3 My weekend plan", [
                ("visit", "拜访；参观"), ("film", "电影"), ("see a film", "看电影"),
                ("trip", "旅行"), ("take a trip", "去旅行"), ("supermarket", "超市"),
                ("evening", "晚上；傍晚"), ("tonight", "今晚"), ("tomorrow", "明天"),
                ("next week", "下周"), ("dictionary", "词典"), ("comic", "滑稽的"),
                ("comic book", "连环画册"), ("word", "单词"), ("word book", "单词书"),
                ("postcard", "明信片"), ("lesson", "课"), ("space", "太空"),
                ("travel", "（长途）旅行"), ("half", "一半"), ("price", "价格"),
                ("together", "一起"), ("get together", "团聚"),
                ("mooncake", "月饼"), ("poem", "诗"), ("moon", "月亮"),
            ]),
            ("Unit 4 I have a pen pal", [
                ("hobby", "业余爱好"), ("dance", "跳舞"), ("draw cartoons", "画漫画"),
                ("swim", "游泳"), ("play football", "踢足球"), ("read stories", "读故事"),
                ("do kung fu", "练功夫"), ("play sports", "做运动"), ("pen pal", "笔友"),
                ("puzzle", "谜"), ("do word puzzles", "猜字谜"), ("hiking", "远足"),
                ("go hiking", "去远足"), ("study", "学习"), ("studies", "学习（三单）"),
                ("idea", "想法；主意"), ("Canberra", "堪培拉"), ("amazing", "惊人的"),
                ("share", "分享"), ("join", "加入"), ("club", "俱乐部"), ("goal", "目标；球门"),
            ]),
            ("Unit 5 What does he do?", [
                ("factory", "工厂"), ("worker", "工人"), ("factory worker", "工厂工人"),
                ("postman", "邮递员"), ("businessman", "商人；企业家"),
                ("police officer", "警察"), ("fisherman", "渔民"), ("scientist", "科学家"),
                ("pilot", "飞行员"), ("coach", "教练"), ("head teacher", "校长"),
                ("secretary", "秘书"), ("country", "国家"), ("sea", "大海"),
                ("university", "大学"), ("gym", "体育馆"), ("reporter", "记者"),
                ("type", "打字"), ("use", "使用"), ("quickly", "迅速地"),
            ]),
            ("Unit 6 How do you feel?", [
                ("angry", "生气的"), ("afraid", "害怕"), ("sad", "难过的"),
                ("worried", "担心的"), ("happy", "高兴的"), ("ill", "生病"),
                ("see a doctor", "看病"), ("should", "应该"), ("wear", "穿"),
                ("more", "更多的"), ("deep", "深的"), ("breath", "呼吸"),
                ("take a deep breath", "深呼吸"), ("count", "数数"),
                ("count to ten", "数到十"), ("chase", "追赶"), ("mouse", "老鼠"),
                ("hurt", "（使）受伤；疼痛"), ("feel", "感到"), ("well", "身体好"),
                ("grass", "草"), ("ant", "蚂蚁"), ("sit", "坐"), ("hear", "听见"),
                ("stuck", "卡住"), ("mud", "泥"), ("pull", "拉；拖"),
                ("everyone", "每个人"),
            ]),
        ],
    },
    "grade6-term2": {
        "label": "人教版 PEP 六年级下册英语词库（按课本生词全收，教材 4 单元）",
        "units": [
            ("Unit 1 How tall are you?", [
                ("younger", "（young比较级）更年轻的"), ("older", "（old比较级）更年长的"),
                ("taller", "（tall比较级）更高的"), ("shorter", "（short比较级）更矮的；更短的"),
                ("longer", "（long比较级）更长的"), ("thinner", "（thin比较级）更瘦的"),
                ("heavier", "（heavy比较级）更重的"), ("bigger", "（big比较级）更大的"),
                ("smaller", "（small比较级）更小的"), ("stronger", "（strong比较级）更强壮的"),
                ("dinosaur", "恐龙"), ("hall", "大厅；礼堂"), ("metre", "米"),
                ("than", "比"), ("both", "两个都；都"), ("kilogram", "千克；公斤"),
                ("countryside", "乡村；农村"), ("lower", "（low比较级）更低的"),
                ("shadow", "阴影；影子"), ("smarter", "（smart比较级）更聪明的"),
                ("become", "开始变得；变成"),
            ]),
            ("Unit 2 Last weekend", [
                ("cleaned", "（clean过去式）打扫"), ("stayed", "（stay过去式）停留；待"),
                ("washed", "（wash过去式）洗"), ("watched", "（watch过去式）看"),
                ("had", "（have过去式）患病；得病"), ("had a cold", "感冒"),
                ("slept", "（sleep过去式）睡觉"), ("read", "（read过去式）读"),
                ("saw", "（see过去式）看见"), ("last", "最近的；上一个的"),
                ("yesterday", "昨天"), ("before", "在…之前"),
                ("drank", "（drink过去式）喝"), ("show", "演出；秀"),
                ("magazine", "杂志"), ("better", "（well比较级）更好的"),
                ("faster", "（fast比较级）更快的"), ("hotel", "旅馆；宾馆"),
                ("fixed", "（fix过去式）修理"), ("broken", "破损的"),
                ("lamp", "灯；台灯"), ("loud", "喧闹的；大声的"),
                ("enjoy", "享受…乐趣；喜爱"), ("stay", "暂住；逗留"),
            ]),
            ("Unit 3 Where did you go?", [
                ("went", "（go过去式）去"), ("camp", "野营；度假"),
                ("went camping", "去野营"), ("fish", "钓鱼；捕鱼"),
                ("went fishing", "去钓鱼"), ("rode", "（ride过去式）骑"),
                ("hurt", "（hurt过去式）（使）受伤"), ("ate", "（eat过去式）吃"),
                ("took", "（take过去式）拍照"), ("took pictures", "照相"),
                ("bought", "（buy过去式）买"), ("gift", "礼物；礼品"),
                ("fell", "（fall过去式）摔倒"), ("off", "从（某处）落下；离开"),
                ("mule", "骡子"), ("Turpan", "吐鲁番"),
                ("could", "（can过去式）能；可以"), ("till", "直到"),
                ("beach", "海滩；沙滩"), ("basket", "篮；筐"), ("part", "角色"),
                ("licked", "（lick过去式）舔"), ("laughed", "（laugh过去式）笑"),
            ]),
            ("Unit 4 Then and now", [
                ("dining hall", "饭厅；餐厅"), ("grass", "草坪"), ("gym", "体育馆"),
                ("ago", "以前"), ("cycling", "骑自行车运动"),
                ("go cycling", "去骑自行车"), ("ice-skate", "滑冰"),
                ("badminton", "羽毛球运动"), ("star", "星；明星"),
                ("easy", "容易的；简单的"), ("look up", "（在词典等中）查阅"),
                ("Internet", "互联网；网络"), ("different", "不同的"),
                ("active", "积极的；活跃的"), ("race", "赛跑；比赛"),
                ("nothing", "没有什么"), ("thought", "（think过去式）想"),
                ("felt", "（feel过去式）感觉"), ("cheetah", "猎豹"),
                ("trip", "绊倒"), ("woke", "（wake过去式）醒"),
                ("dream", "梦；梦想"),
            ]),
        ],
    },
}


def js_escape(s):
    return s.replace("\\", "\\\\").replace('"', '\\"')


def clean_zh(s):
    """六下词义里"（xxx比较级）/（xxx过去式）"前缀冗余（英文已带 -er/-ed），
       且在小词卡右侧窄列会挤成多行；精简为核心词义。保留"（正在）"等时态提示。"""
    import re
    return re.sub(r"^（[^）]*(?:比较级|过去式)）", "", s)


for name, book in BOOKS.items():
    lines = ["/* %s" % book["label"], "   单元按教材实际，词按课本生词表全收，顺序与课本一致 */", "module.exports = {", "  units: ["]
    for uidx, (title, words) in enumerate(book["units"], 1):
        lines.append("    {")
        lines.append('      unit: %d,' % uidx)
        lines.append('      title: "%s",' % js_escape(title))
        lines.append("      words: [")
        for i, (en, zh) in enumerate(words):
            end = "," if i < len(words) - 1 else ""
            lines.append('        { en: "%s", zh: "%s" }%s' % (js_escape(en), js_escape(clean_zh(zh)), end))
        lines.append("      ],")
        lines.append("    },")
    lines.append("  ],")
    lines.append("};")
    path = os.path.join(OUT, name + ".js")
    with io.open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    total = sum(len(w) for _, w in book["units"])
    print("%s: %d units, %d words" % (name, len(book["units"]), total))
