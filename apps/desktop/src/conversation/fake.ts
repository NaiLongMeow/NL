/**
 * A scripted session source for Stage 1 (E2). It serves a fixed set of
 * devices, live sessions, and archived sessions in English or Chinese, and
 * answers what the user does with canned replies, so that every block and
 * state the screens can show appears on fake data (UI design note, sections
 * 4 and 5):
 *
 * - "errands", a shared session the user told eight things at once: it kept
 *   the quick ones, dispatched the rest (4.12), and is now idle, counting
 *   down to its archiving (4.11) while its tasks run on elsewhere;
 * - the sessions that received those tasks: new ones the harness started on
 *   this laptop, the home server, and the phone (offline), and existing ones
 *   that accept tasks ("photos" on the study desktop, "hike" on this laptop);
 * - "hike", with working text, thinking, tool calls (local, remote, cut), a
 *   memory marker, and a bus booking the character asked about first;
 * - "photos", which stopped to ask the user a question (4.13);
 * - a session waiting on each other form of a question, most with an
 *   answered question of another form earlier on, so that every form shows
 *   both waiting and answered (waiting; answered): "checkin" (Scale with
 *   faces; Several), "reminders" (Time; Time), "mia-gift" (Choice with
 *   pictures; Either), "dinner" (Either), "cleanup" (Confirm; Choice),
 *   "journal" (long Text; Scale of 0 to 10), and "trip" (Several; Text). The
 *   hike's booking holds an answered Confirm;
 * - "presentation", a plain chat that does not accept tasks;
 * - an archive of earlier sessions to carry on from.
 *
 * Each question has the reply the character gives once it is answered.
 *
 * Each live session keeps an append-only record (record.ts), so that
 * rewinding, editing, versions, branches, and carrying on behave as the
 * note describes (4.15, 4.16): nothing the user does removes a line.
 *
 * Nothing here talks to a model. Stage 3 replaces this with a source built
 * on the harness's events, behind the same interface (source.ts).
 */

import type { Locale } from "../i18n/messages";
import { formatTime } from "./format";
import {
  characterState,
  localDateTime,
  pendingQuestion,
  timeZone,
  withOffset,
  type Block,
  type Conversation,
  type DispatchedTask,
  type QuestionAnswer,
  type SessionKind,
  type SessionLink,
  type ToolCall,
} from "./model";
import {
  appendBlock,
  checkpointBefore,
  childrenOf,
  headOf,
  moveHead,
  newestBelow,
  pathTo,
  recordOf,
  viewOf,
  type SessionRecord,
} from "./record";
import { DEFAULT_IDLE_LIMIT, resolveIdleLimit, type IdleLimit } from "./idleLimit";
import type { ArchivedSession, Device, SessionSource, SessionStatus, SessionSummary } from "./source";

/** Texts of the fake data, which plays the part of model output and of names the user chose. */
const text = {
  en: {
    character: "Dafeiyu",
    laptop: "My laptop",
    desk: "Study desktop",
    server: "Home server",
    phone: "Phone",
    speaker: "Living room speaker",
    thinking: "Thinking…",
    reply: "This is a preview on scripted data. Real sessions arrive in Stage 3.",
    newSession: "New session",
    branchTitle: (title: string) => `${title} (branch)`,
    justNow: "Just now",
    endedSummary: "Summary saved.",

    errandsTitle: "Errands this week",
    errandsAsk:
      "A few things for this week:\n1. Sort my Downloads folder by type\n2. File this year's photos on the study desktop by month\n3. Keep an eye on Sunday's weather and tell me if it rains\n4. Book the 8:30 bus to Jiuxi on Saturday\n5. Tell Mia the plan for Saturday\n6. Check that my dentist appointment next Wednesday still stands\n7. Put last month's bills into one table\n8. Suggest three audiobooks for the commute",
    errandsPlan:
      "Eight tasks. The dentist check and the audiobooks are quick, so I keep them. Files on the laptop go to its device session, the photos to the session on the study desktop that is already sorting them, the bus to the weekend hike session, and the rest to new sessions.",
    errandsDentist: "Your dentist appointment stands: next Wednesday at 15:00 at the Chengxi clinic.",
    errandsBooks:
      "Three audiobooks that work in short sittings: Sapiens, The Courage to Be Disliked, and The Three-Body Problem. The other tasks went to other sessions; the card above shows how they are doing, and they keep going even after this session closes.",
    dDownloads: "Sort the Downloads folder",
    dPhotos: "File this year's photos by month",
    dWeather: "Watch Sunday's weather",
    dBus: "Book the 8:30 bus to Jiuxi",
    dMia: "Tell Mia the plan for Saturday",
    dDentist: "Check next Wednesday's dentist appointment",
    dBills: "Put last month's bills in a table",
    dBooks: "Suggest three commute audiobooks",
    noteDentist: "Wed 15:00, still on",
    noteBills: "bills-2026-10.xlsx",
    noteBooks: "Three picks",

    downloadsTitle: "Sort the Downloads folder",
    downloadsTask:
      "Sort the Downloads folder by type: documents, images, installers, and archives in a folder each. Move installers untouched for 30 days to \"To delete\" instead of deleting them.",
    downloadsPlan: "List the folder, then group by extension. Old installers only move to \"To delete\", as you asked.",
    downloadsMoving: "Moving files…",
    items214: "214 items",
    files38: "38 files",
    files61: "61 files",

    photosTitle: "Sorting photos",
    photosAsk: "How much space do the photos on this computer take?",
    photosAnswer: "Pictures holds 3,412 photos, 18.6 GB in all. Half of them are from 2026.",
    photosTask: "File this year's photos by month, into Pictures/2026/01 to 12.",
    photosMoving: "Filing photos by month…",
    photosQuestion: "212 photos have no date, so I can't tell their month. Where should they go?",
    photosUndated: "Into a folder named Undated",
    photosUndatedDetail: "Pictures/2026/Undated",
    photosModified: "By the date the file was last changed",
    photosModifiedDetail: "Often the day it was copied, not the day it was taken",
    photosLeave: "Leave them where they are",
    waiting: "Waiting for your answer…",
    photosAnswered: (answer: string) => `Got it: ${answer}. Filing the rest now.`,
    photosSkipped: "All right, I'll leave the undated photos where they are.",
    photos1706: "1,706 photos",
    photos842: "842 photos",
    and: ", ",
    gotIt: (words: string) => `Got it: ${words}.`,

    checkinTitle: "Evening check-in",
    checkinHello: "Evening! Three quick things before we wrap up the day.",
    checkinDinnerLabel: "Dinner",
    checkinDinner: "Have you had dinner yet?",
    checkinYes: "Yes",
    checkinNotYet: "Not yet",
    checkinTomorrowLabel: "Tomorrow",
    checkinTomorrow: "Anything on tomorrow I should know about?",
    checkinMeeting: "An early meeting at 9",
    checkinBedLabel: "Bedtime",
    checkinBed: "When are you going to bed?",
    checkinNoted: "An early meeting at 9, noted. Then let's not stay up late.",
    checkinMood: "And how are you feeling tonight?",
    checkinLow: "Worn out",
    checkinHigh: "Great",
    checkinReply: "Thanks for telling me. Rest well; I'll remind you of the meeting at 8.",
    checkinSkipped: "That's all right. Good night!",

    remindTitle: "Reminders",
    remindAsk: "Remind me to water the plants this evening, and to call Mom sometime this week.",
    remindPlants: "What time should I remind you to water the plants?",
    remindPlantsSet: "Done: I'll remind you to water the plants at 20:00.",
    remindCall: "And when should I remind you to call Mom?",
    tonight: "Tonight 21:00",
    tomorrowNoon: "Tomorrow 12:30",
    saturdayMorning: "Saturday 10:00",
    remindCallSet: (when: string) => `Done: I'll remind you to call Mom on ${when}.`,
    remindSkipped: "All right, no reminder for that one yet.",

    giftTitle: "A gift for Mia",
    giftAsk: "Mia's birthday is next Friday. Can you help me pick a gift and a card?",
    giftWhich: "Flowers or a book?",
    giftFlowers: "Flowers",
    giftBook: "A book",
    giftBookPicked: "A book it is. Now a card to go with it.",
    giftCard: "Which card design do you like?",
    cardBalloons: "Balloons",
    cardCat: "A cat with a cake",
    cardNight: "Night sky",
    giftCardReply: (card: string) => `${card}, then. I'll order it with the book.`,
    giftSkipped: "No rush. We can pick the card closer to the day.",

    dinnerTitle: "Dinner tonight",
    dinnerAsk: "Mia's coming over tonight. What should we have for dinner?",
    dinnerWhich: "Hotpot or sushi?",
    dinnerHotpot: "Hotpot",
    dinnerSushi: "Sushi",
    dinnerReply: (choice: string) => `${choice} it is. I'll find a place near you.`,
    dinnerSkipped: "All right, we can decide later.",

    cleanTitle: "Empty “To delete”",
    cleanAsk: "Can you empty the To delete folder in Downloads?",
    items14: "14 items",
    cleanWhich: "There are 12 old installers in there, a zip file, and a PDF. What should go?",
    cleanInstallers: "Only the installers",
    cleanInstallersDetail: "12 files, 3.1 GB",
    cleanZip: "The installers and the zip file",
    cleanZipDetail: "13 files, 3.4 GB",
    cleanEverything: "Everything",
    cleanEverythingDetail: "14 files, 3.5 GB",
    cleanAction: "delete 12 old installers",
    cleanReason: "Last time you wanted a look before anything was deleted for good.",
    cleanGo: "Deleting them now.",
    cleanNotNow: "All right, they stay in To delete for now.",

    journalTitle: "Today's journal",
    journalAsk: "Let's write today's journal.",
    journalRate: "How would you rate today, from 0 to 10?",
    journalAwful: "Awful",
    journalPerfect: "Perfect",
    journalRated: "An 8, nice! Let's keep a note of why.",
    journalBest: "What was the best part of your day?",
    journalHint: "A moment, a person, a small thing…",
    journalReply: "That sounds lovely. I've added it to today's entry.",
    journalSkipped: "That's fine. I've saved today's entry as it is.",

    tripTitle: "Weekend in Suzhou",
    tripAsk: "I'd like a weekend trip to Suzhou next month. Can you plan it?",
    tripWho: "Who's coming along?",
    tripWhoAnswer: "Just Mia and me",
    tripBefore: "The two of you, then. Before I plan the trip, a few things:",
    tripBudgetLabel: "Budget",
    tripBudget: "What's the budget per person?",
    tripUnder1000: "Under ¥1,000",
    tripUpTo2000: "¥1,000 to ¥2,000",
    tripOver2000: "Over ¥2,000",
    tripDatesLabel: "Dates",
    tripDates: "Which Saturday works best?",
    tripJan9: "Sat, Jan 9",
    tripJan16: "Sat, Jan 16",
    tripMoreLabel: "Anything else",
    tripMore: "Anything I should keep in mind?",
    tripMoreHint: "Food, pace, places you'd like to see…",
    tripReply: "Thanks! I'll put a plan together and show you.",
    tripSkipped: "No problem. I'll draft a plan, and you can change anything.",

    weatherTitle: "Watch Sunday's weather",
    weatherTask: "Keep an eye on Sunday's weather in Hangzhou and tell me if it is going to rain.",
    weatherReply:
      "I'll check the forecast every hour. Right now Sunday afternoon has a 70% chance of rain; if that still holds on Saturday evening, I'll suggest moving the hike.",
    weatherHourly: "Checking the forecast every hour",

    hikeTitle: "Weekend hike",
    u1: "Can you check the weather in Hangzhou this weekend? I'm thinking of going hiking.",
    w1: "Checking the forecast and the user's trip notes before suggesting a day.",
    m1: "Saturday looks great: 18 to 24 °C, cloudy in the morning and sunny after noon. Sunday has a 70% chance of rain in the afternoon.",
    m2: "Your notes say you wanted to try the Jiuxi trail. Saturday morning would be perfect for it.",
    remembered: "Wants to hike the Jiuxi trail on a sunny weekend",
    busTask: "Book one seat on the 8:30 bus from Hangzhou East to Jiuxi on Saturday.",
    w2: "Booking one seat on the 8:30 bus.",
    seatBooked: "1 seat booked",
    results: "6 results",
    lines: "42 lines",
    busAction: "book a bus ticket",
    busReason: "It costs ¥28, and you like to hear about anything that costs money first.",
    busRemembered: "Doesn't need to be asked before booking bus tickets",
    allowedReply: "Done: one seat on the 8:30 bus on Saturday.",

    miaTitle: "Message Mia",
    miaTask: "Tell Mia: we're hiking the Jiuxi trail on Saturday morning, taking the 8:30 bus. Ask if she wants to come.",
    miaWaiting: "Waiting for the phone to come online…",

    billsTitle: "Last month's bills",
    billsTask: "Put last month's bills into one table, by category, with a total for each.",
    billsDone:
      "Done: bills-2026-10.xlsx in the shared files. Food ¥2,140, transport ¥486, rent ¥4,800, other ¥1,312; ¥8,738 in all.",
    files23: "23 files",
    sheet: "4 categories",

    chatTitle: "Presentation day",
    c1: "I finally finished the presentation!",
    c2: "Congratulations! How do you feel now that it's done?",
    c3: "Tired but relieved. The Q&A went better than I expected.",
    c4: "That's the best kind of tired. Which question were you most worried about?",
    c5: "The one about the budget. But I had the numbers ready.",
    c6: "So the preparation paid off. Want to treat yourself tonight?",
    c7: "Maybe the ramen place you mentioned last week?",

    gift: "Birthday gift ideas",
    giftSummary: "A birthday gift for Mom: leaning towards a massager under ¥800; three candidates noted.",
    japanese: "Learning Japanese",
    japaneseSummary: "Fifteen minutes of kana practice a day; next time starts with the か row.",
    books: "Book recommendations",
    booksSummary: "Six science fiction novels listed. Foundation is done; Dune is next.",
    printer: "Fixing the printer",
    printerSummary: "The printer was offline after a failed driver update; reinstalling the driver fixed it. Its model is remembered.",
    weekly: "Weekly report",
    weeklySummary: "This week's meeting notes sorted; the report draft is in the shared files.",
    hoursAgo: "2 h ago",
    yesterday: "Yesterday",
    monday: "Mon",
    nov12: "Nov 12",
    nov10: "Nov 10",
  },
  "zh-CN": {
    character: "大肥鱼",
    laptop: "我的笔记本",
    desk: "书房电脑",
    server: "家里的服务器",
    phone: "手机",
    speaker: "客厅音箱",
    thinking: "思考中…",
    reply: "这是用脚本数据做的预览，真正的会话在第 3 阶段接入。",
    newSession: "新会话",
    branchTitle: (title: string) => `${title}（分支）`,
    justNow: "刚刚",
    endedSummary: "摘要已保存。",

    errandsTitle: "这周的杂事",
    errandsAsk:
      "这周帮我办几件事：\n1. 把下载文件夹按类型整理一下\n2. 书房电脑上今年的照片按月份归档\n3. 盯着周日的天气，要下雨就提醒我\n4. 订周六 8:30 去九溪的车\n5. 告诉米娅周六的安排\n6. 看看下周三的牙医预约还在不在\n7. 把上个月的账单汇总成一张表\n8. 推荐三本适合通勤听的有声书",
    errandsPlan:
      "一共八件事。牙医预约和有声书很快，我自己办；笔记本上的文件交给它的设备会话，照片交给书房电脑上正在整理照片的会话，订车并到「周末徒步」，其余的新建会话。",
    errandsDentist: "牙医预约还在：下周三 15:00，城西口腔。",
    errandsBooks:
      "有声书挑了三本，都能一段段地听：《人类简史》《被讨厌的勇气》《三体》。其余几件交给了别的会话，进展看上面的卡片；这个会话结束了，它们也会接着做。",
    dDownloads: "整理下载文件夹",
    dPhotos: "今年的照片按月份归档",
    dWeather: "盯着周日的天气",
    dBus: "订周六 8:30 去九溪的车",
    dMia: "告诉米娅周六的安排",
    dDentist: "查下周三的牙医预约",
    dBills: "上个月的账单汇总成表",
    dBooks: "推荐三本通勤听的有声书",
    noteDentist: "周三 15:00，还在",
    noteBills: "bills-2026-10.xlsx",
    noteBooks: "挑好了三本",

    downloadsTitle: "整理下载文件夹",
    downloadsTask:
      "把下载文件夹按类型整理：文档、图片、安装包、压缩包各放一个文件夹。30 天没动过的安装包挪到「待删除」，不要直接删。",
    downloadsPlan: "先列出下载文件夹，再按扩展名分组。旧安装包按你说的只挪到「待删除」。",
    downloadsMoving: "正在移动文件…",
    items214: "214 项",
    files38: "38 个文件",
    files61: "61 个文件",

    photosTitle: "整理照片",
    photosAsk: "看看这台电脑上的照片占了多少空间？",
    photosAnswer: "图片文件夹里有 3,412 张照片，一共 18.6 GB，其中一半是 2026 年拍的。",
    photosTask: "把今年的照片按月份归档，放到 Pictures/2026/01 到 12。",
    photosMoving: "正在按月份归档照片…",
    photosQuestion: "有 212 张照片没有拍摄日期，分不出月份。它们放哪儿？",
    photosUndated: "放进一个叫“无日期”的文件夹",
    photosUndatedDetail: "Pictures/2026/无日期",
    photosModified: "按文件最后修改的日期",
    photosModifiedDetail: "往往是拷进来的那天，不一定是拍摄那天",
    photosLeave: "留在原处不动",
    waiting: "等你回答…",
    photosAnswered: (answer: string) => `好的：${answer}。剩下的这就归档。`,
    photosSkipped: "好，没日期的照片先留在原处。",
    photos1706: "1,706 张",
    photos842: "842 张",
    and: "、",
    gotIt: (words: string) => `好的：${words}。`,

    checkinTitle: "晚间小结",
    checkinHello: "晚上好！睡前问你三件小事。",
    checkinDinnerLabel: "晚饭",
    checkinDinner: "吃过晚饭了吗？",
    checkinYes: "吃过了",
    checkinNotYet: "还没",
    checkinTomorrowLabel: "明天",
    checkinTomorrow: "明天有什么事要我留意吗？",
    checkinMeeting: "早上 9 点有个会",
    checkinBedLabel: "睡觉",
    checkinBed: "打算几点睡？",
    checkinNoted: "早上 9 点的会，记下了。那今晚别熬夜。",
    checkinMood: "今晚感觉怎么样？",
    checkinLow: "累坏了",
    checkinHigh: "很好",
    checkinReply: "谢谢你告诉我。好好休息，明早 8 点我提醒你开会。",
    checkinSkipped: "没关系，晚安！",

    remindTitle: "提醒",
    remindAsk: "今晚提醒我浇花，这周找个时间提醒我给妈妈打电话。",
    remindPlants: "几点提醒你浇花？",
    remindPlantsSet: "好的，今晚 20:00 提醒你浇花。",
    remindCall: "给妈妈打电话，什么时候提醒你？",
    tonight: "今晚 21:00",
    tomorrowNoon: "明天 12:30",
    saturdayMorning: "周六 10:00",
    remindCallSet: (when: string) => `好的，${when}提醒你给妈妈打电话。`,
    remindSkipped: "好，这个先不设提醒。",

    giftTitle: "米娅的生日礼物",
    giftAsk: "米娅下周五生日，帮我挑份礼物和一张贺卡？",
    giftWhich: "送花还是送书？",
    giftFlowers: "送花",
    giftBook: "送书",
    giftBookPicked: "那就送书。再挑张贺卡配上。",
    giftCard: "喜欢哪种贺卡？",
    cardBalloons: "气球",
    cardCat: "小猫和蛋糕",
    cardNight: "星空",
    giftCardReply: (card: string) => `那就选「${card}」，和书一起下单。`,
    giftSkipped: "不急，贺卡离生日近些再挑。",

    dinnerTitle: "今晚吃什么",
    dinnerAsk: "米娅今晚过来，晚饭吃什么好？",
    dinnerWhich: "火锅还是寿司？",
    dinnerHotpot: "火锅",
    dinnerSushi: "寿司",
    dinnerReply: (choice: string) => `那就吃${choice}，我找家近一点的。`,
    dinnerSkipped: "好，晚点再定。",

    cleanTitle: "清空「待删除」",
    cleanAsk: "把下载里的「待删除」文件夹清空吧？",
    items14: "14 项",
    cleanWhich: "里面有 12 个旧安装包，还有一个压缩包和一个 PDF。要删哪些？",
    cleanInstallers: "只删安装包",
    cleanInstallersDetail: "12 个文件，3.1 GB",
    cleanZip: "安装包和压缩包",
    cleanZipDetail: "13 个文件，3.4 GB",
    cleanEverything: "全部删掉",
    cleanEverythingDetail: "14 个文件，3.5 GB",
    cleanAction: "删除 12 个旧安装包",
    cleanReason: "上次你说删东西之前想先看一眼。",
    cleanGo: "这就删。",
    cleanNotNow: "好，先留在「待删除」里。",

    journalTitle: "今天的日记",
    journalAsk: "来写今天的日记吧。",
    journalRate: "今天打几分？0 到 10 分。",
    journalAwful: "很糟",
    journalPerfect: "完美",
    journalRated: "8 分，不错！也记一下好在哪儿。",
    journalBest: "今天最开心的是什么？",
    journalHint: "一个瞬间、一个人、一件小事……",
    journalReply: "听起来真好，我写进今天的日记了。",
    journalSkipped: "没关系，今天的日记就先这样保存。",

    tripTitle: "苏州周末游",
    tripAsk: "下个月想去苏州过个周末，帮我安排一下？",
    tripWho: "都有谁去？",
    tripWhoAnswer: "就我和米娅",
    tripBefore: "那就你们两个人。安排行程之前，先问几件事：",
    tripBudgetLabel: "预算",
    tripBudget: "每人预算多少？",
    tripUnder1000: "1,000 元以内",
    tripUpTo2000: "1,000 到 2,000 元",
    tripOver2000: "2,000 元以上",
    tripDatesLabel: "日期",
    tripDates: "哪个周六合适？",
    tripJan9: "1月9日（周六）",
    tripJan16: "1月16日（周六）",
    tripMoreLabel: "其他",
    tripMore: "还有什么要我注意的？",
    tripMoreHint: "吃的、节奏、想去的地方……",
    tripReply: "谢谢！我排好行程给你看。",
    tripSkipped: "没问题，我先排个草稿，哪里不合适你再改。",

    weatherTitle: "盯着周日天气",
    weatherTask: "盯着周日杭州的天气，预报说要下雨就提醒我。",
    weatherReply: "我每小时看一次预报。现在周日下午下雨的概率是 70%，要是到周六晚上还这样，我就提醒你改期。",
    weatherHourly: "每小时查一次天气预报",

    hikeTitle: "周末徒步",
    u1: "帮我看看杭州这个周末的天气？我想去徒步。",
    w1: "先查天气预报和用户的出行笔记，再建议哪天去。",
    m1: "周六很合适：18 到 24 °C，上午多云，午后转晴。周日下午有 70% 的概率下雨。",
    m2: "你的笔记里写着想走九溪那条线，周六上午去正好。",
    remembered: "想在晴朗的周末走九溪线",
    busTask: "订周六 8:30 杭州东站到九溪的车，一个座位。",
    w2: "订一个周六 8:30 那班车的座位。",
    seatBooked: "已订 1 个座位",
    results: "6 条结果",
    lines: "42 行",
    busAction: "订一张车票",
    busReason: "要花 28 元，花钱的事你一般想先知道。",
    busRemembered: "订车票不用先问",
    allowedReply: "订好了：周六 8:30 那班车的一个座位。",

    miaTitle: "给米娅发消息",
    miaTask: "告诉米娅：周六上午去九溪徒步，坐 8:30 的车，问她要不要一起。",
    miaWaiting: "等手机上线…",

    billsTitle: "账单汇总",
    billsTask: "把上个月的账单汇总成一张表：按类别分，附上每类的合计。",
    billsDone: "汇总好了，在共享文件里的 bills-2026-10.xlsx：餐饮 2,140 元，交通 486 元，房租 4,800 元，其他 1,312 元，合计 8,738 元。",
    files23: "23 个文件",
    sheet: "4 个类别",

    chatTitle: "汇报日",
    c1: "我终于讲完那个汇报了！",
    c2: "恭喜！讲完之后感觉怎么样？",
    c3: "累，但是松了口气。问答环节比我想的顺利。",
    c4: "这是最好的那种累。你最担心的是哪个问题？",
    c5: "预算那个。不过数字我都准备好了。",
    c6: "看来准备没白费。今晚要不要犒劳一下自己？",
    c7: "比如你上周提到的那家拉面？",

    gift: "生日礼物点子",
    giftSummary: "给妈妈挑生日礼物：倾向于 800 元以内的按摩仪，记下了三款候选。",
    japanese: "学日语",
    japaneseSummary: "定了每天 15 分钟的五十音练习，下次从「か行」开始。",
    books: "书单推荐",
    booksSummary: "列了 6 本科幻小说，《基地》读完了，下一本是《沙丘》。",
    printer: "修打印机",
    printerSummary: "打印机脱机是因为驱动更新失败，重装驱动后恢复了，型号已记住。",
    weekly: "周报",
    weeklySummary: "整理了本周的会议记录，周报草稿在共享文件里。",
    hoursAgo: "2 小时前",
    yesterday: "昨天",
    monday: "周一",
    nov12: "11月12日",
    nov10: "11月10日",
  },
} satisfies Record<Locale, Record<string, string | ((value: string) => string)>>;

type Texts = (typeof text)["en"];

/** How long the fake's sessions' prompt cache lasts, in minutes, for resolving Auto (idleLimit.ts). */
export const FAKE_CACHE_MINUTES = 60;

/** How long the fake "thinks" before a canned reply. */
export const FAKE_REPLY_DELAY_MS = 1500;

function tool(call: Omit<ToolCall, "startedAt"> & { startedAt?: string }): ToolCall {
  return { startedAt: "09:12:31", ...call };
}

function devices(t: Texts): Device[] {
  return [
    { id: "laptop", name: t.laptop, type: "computer", self: true, online: true },
    { id: "desktop3", name: t.desk, type: "computer", online: true },
    { id: "homeserver", name: t.server, type: "server", online: true },
    { id: "phone", name: t.phone, type: "phone", online: false },
    { id: "speaker", name: t.speaker, type: "speaker", online: true },
  ];
}

/** What the character says once a question is answered, by how it was answered. */
type Reply = (answer: QuestionAnswer) => string;

/** A scripted session as it starts, with what the sidebar needs besides its conversation. */
interface Scripted {
  conversation: Conversation;
  /** The device of a device session, by node id. */
  deviceId?: string;
  /** Minutes the session has been idle so far, for its archive countdown. */
  idleFor: number;
  /** Blocks that share a step, such as a response with its tool calls; every other block is a step of its own. */
  steps?: string[][];
  /** The replies to the session's questions, by question id. */
  replies?: Record<string, Reply>;
}

/** A live session of the fake. */
interface Live {
  /** The conversation without its blocks, which come from the record. */
  meta: Omit<Conversation, "blocks">;
  /** The session's append-only record (record.ts). */
  record: SessionRecord;
  /**
   * Blocks that changed after they were appended: a question answered,
   * a call cancelled, a message that cut in taken up. A real record
   * appends such changes as events that the view folds into the block; the
   * fake keeps the folded block.
   */
  folded: Map<string, Block>;
  /** The device of a device session, by node id. */
  deviceId?: string;
  /** Minutes the session has been idle so far, for its archive countdown. */
  idleFor: number;
  /** The replies to the session's questions, by question id. */
  replies: Record<string, Reply>;
  /** The canned reply on its way, which stopping and rewinding cancel. */
  reply?: ReturnType<typeof setTimeout>;
  /** What the screens read: rebuilt, as a new object, whenever the session changes. */
  conversation: Conversation;
}

function session(
  conversation: Omit<Conversation, "character" | "acceptsTasks" | "contextUsed"> &
    Partial<Pick<Conversation, "acceptsTasks" | "contextUsed">>,
  t: Texts,
): Conversation {
  return { acceptsTasks: true, contextUsed: 0.08, character: { name: t.character }, ...conversation };
}

/** A small picture made for the fake, as a data URL: no third-party art. */
const picture = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">${body}</svg>`)}`;

/** The card designs offered for Mia's birthday: balloons, a cat with a cake, and a night sky. */
const CARD_BALLOONS = picture(
  '<rect width="56" height="56" fill="#fdf0d5"/>' +
    '<path d="M18 30q-2 10 2 20M28 26q2 12-1 24M38 31q3 10-2 19" stroke="#8a8a8a" fill="none"/>' +
    '<ellipse cx="18" cy="22" rx="7" ry="9" fill="#ef6f6c"/>' +
    '<ellipse cx="28" cy="17" rx="7" ry="9" fill="#5fb3f0"/>' +
    '<ellipse cx="38" cy="23" rx="7" ry="9" fill="#f6c453"/>',
);
const CARD_CAT = picture(
  '<rect width="56" height="56" fill="#e9f3e6"/>' +
    '<path d="M12 27l2-13 8 7zM32 27l-2-13-8 7z" fill="#f2a65a"/>' +
    '<circle cx="22" cy="30" r="11" fill="#f2a65a"/>' +
    '<circle cx="18" cy="29" r="1.5" fill="#3a2b20"/><circle cx="26" cy="29" r="1.5" fill="#3a2b20"/>' +
    '<path d="M20 33q2 2 4 0" stroke="#3a2b20" stroke-width="1.2" fill="none"/>' +
    '<rect x="35" y="36" width="14" height="10" rx="2" fill="#f7c6d6"/>' +
    '<rect x="35" y="36" width="14" height="3" rx="1.5" fill="#fff"/>' +
    '<rect x="41.2" y="30" width="1.6" height="6" fill="#5fb3f0"/>' +
    '<path d="M42 25.5q2.2 2.5 0 4.5q-2.2-2 0-4.5z" fill="#f6c453"/>',
);
const CARD_NIGHT = picture(
  '<rect width="56" height="56" fill="#1f2a4d"/>' +
    '<circle cx="38" cy="18" r="8" fill="#f6e7a6"/><circle cx="42" cy="15" r="7" fill="#1f2a4d"/>' +
    '<circle cx="12" cy="12" r="1.2" fill="#fff"/><circle cx="22" cy="22" r="1" fill="#fff"/>' +
    '<circle cx="16" cy="32" r="1.3" fill="#fff"/><circle cx="47" cy="34" r="1" fill="#fff"/>' +
    '<path d="M0 46q14-8 28-2t28-2v14H0z" fill="#2c3a63"/>',
);

/**
 * The reminder session's quick picks, from `now`: tonight at 21:00, tomorrow
 * at 12:30, and the coming Saturday at 10:00, each as a time answer's value.
 */
function suggestedTimes(now: Date) {
  const at = (days: number, hours: number, minutes: number) => {
    const day = new Date(now);
    day.setDate(day.getDate() + days);
    day.setHours(hours, minutes, 0, 0);
    return withOffset(localDateTime(day));
  };
  // A week ahead when today is Saturday.
  const toSaturday = (6 - now.getDay() + 7) % 7 || 7;
  return { tonight: at(0, 21, 0), tomorrow: at(1, 12, 30), saturday: at(toSaturday, 10, 0) };
}

/** The words of a Choice's answer, or the user's own, as the character's reply repeats them. */
function said(answer: QuestionAnswer, t: Texts): string {
  if ("choices" in answer) return [...answer.choices, ...(answer.other ? [answer.other] : [])].join(t.and);
  return "words" in answer ? answer.words : "";
}

function scripted(t: Texts, locale: Locale, now: Date): Scripted[] {
  const zone = timeZone();
  const times = suggestedTimes(now);
  const errands: SessionLink = { id: "errands", title: t.errandsTitle };
  const dispatched: DispatchedTask[] = [
    {
      id: "d1",
      title: t.dDownloads,
      session: { id: "downloads", title: t.downloadsTitle, created: true, kind: "device", device: t.laptop },
      status: "running",
    },
    {
      id: "d2",
      title: t.dPhotos,
      session: { id: "photos", title: t.photosTitle, created: false, kind: "device", device: t.desk },
      status: "question",
    },
    {
      id: "d3",
      title: t.dWeather,
      session: { id: "weather", title: t.weatherTitle, created: true, kind: "device", device: t.server },
      status: "running",
    },
    {
      id: "d4",
      title: t.dBus,
      session: { id: "hike", title: t.hikeTitle, created: false, kind: "device", device: t.laptop },
      status: "done",
    },
    {
      id: "d5",
      title: t.dMia,
      session: { id: "mia", title: t.miaTitle, created: true, kind: "device", device: t.phone },
      status: "device",
    },
    { id: "d6", title: t.dDentist, status: "done", note: t.noteDentist },
    {
      id: "d7",
      title: t.dBills,
      session: { id: "bills", title: t.billsTitle, created: true, kind: "shared" },
      status: "done",
      note: t.noteBills,
    },
    { id: "d8", title: t.dBooks, status: "done", note: t.noteBooks },
  ];

  const hike: Block[] = [
    { kind: "summarized", id: "s1" },
    { kind: "user", id: "u1", text: t.u1, time: "09:12" },
    { kind: "thinking", id: "th1", seconds: 6 },
    { kind: "working", id: "w1", text: t.w1 },
    {
      kind: "tool",
      id: "t1",
      call: tool({
        id: "t1",
        name: { toolset: "Web", tool: "Search", argument: '"Hangzhou weekend weather"' },
        category: "web",
        status: "done",
        summary: t.results,
        durationMs: 1200,
        device: t.laptop,
        input: '{ "query": "Hangzhou weekend weather" }',
        output: "1. Hangzhou 7-day forecast · weather.com.cn\n2. Hangzhou weekend: sun on Saturday · tianqi.com\n3. Rain expected on Sunday afternoon · cma.gov.cn",
      }),
    },
    {
      kind: "tool",
      id: "t2",
      call: tool({
        id: "t2",
        name: { toolset: "Web", tool: "Fetch", argument: "weather.com.cn/hangzhou" },
        category: "web",
        status: "done",
        summary: "14 KB",
        durationMs: 2400,
        cut: true,
        device: t.laptop,
        input: '{ "url": "https://weather.com.cn/hangzhou" }',
        output: "Sat 21 Nov: cloudy, then sunny. 18–24 °C. Wind NE 2.\nSun 22 Nov: overcast, rain from 14:00 (70%). 15–19 °C.\n…",
      }),
    },
    {
      kind: "tool",
      id: "t3",
      call: tool({
        id: "t3",
        name: { remote: "desktop3", toolset: "Files", tool: "Read", argument: "trips/hiking.md" },
        category: "files",
        status: "done",
        summary: t.lines,
        durationMs: 300,
        device: t.desk,
        input: '{ "path": "trips/hiking.md" }',
        output: "# Hikes to try\n- Jiuxi trail (Hangzhou), 3 h, sunny days only\n- Mount Huang, needs two days",
      }),
    },
    { kind: "message", id: "m1", text: t.m1, time: "09:12" },
    { kind: "message", id: "m2", text: t.m2, time: "09:12" },
    { kind: "remembered", id: "r1", text: t.remembered },
    { kind: "received", id: "rv-hike", text: t.busTask, from: errands },
    // It spends money, so the character chose to ask first, and the user told it not to ask
    // again, which it remembered (UI design note, sections 4.5 and 4.13).
    {
      kind: "question",
      id: "h-q",
      question: {
        id: "hq1",
        form: "confirm",
        action: t.busAction,
        device: t.laptop,
        reason: t.busReason,
        arguments: 'Bus.Book({\n  "from": "Hangzhou East",\n  "to": "Jiuxi",\n  "departure": "2026-11-21T08:30",\n  "seats": 1\n})',
        answer: { confirm: "go", dontAskAgain: true },
      },
    },
    { kind: "remembered", id: "r2", text: t.busRemembered },
    { kind: "working", id: "w2", text: t.w2 },
    {
      kind: "tool",
      id: "t5",
      call: tool({
        id: "t5",
        name: { toolset: "Bus", tool: "Book", argument: '"Hangzhou → Jiuxi, Sat 08:30"' },
        category: "booking",
        status: "done",
        summary: t.seatBooked,
        durationMs: 800,
        device: t.laptop,
        startedAt: "09:31:06",
        input: '{ "from": "Hangzhou East", "to": "Jiuxi", "departure": "2026-11-21T08:30", "seats": 1 }',
        output: '{ "seatsBooked": 1, "total": "¥28" }',
      }),
    },
    { kind: "message", id: "m3", text: t.allowedReply, time: "09:31" },
  ];

  const move = (id: string, argument: string, status: ToolCall["status"], summary?: string) =>
    ({
      kind: "tool",
      id,
      call: tool({
        id,
        name: { toolset: "Files", tool: "Move", argument },
        category: "files",
        status,
        summary,
        durationMs: status === "done" ? 900 : undefined,
        device: t.laptop,
        startedAt: "09:32:10",
      }),
    }) satisfies Block;

  return [
    {
      idleFor: 4,
      steps: [
        ["e-th", "e-w", "e-d"],
        ["e-m1", "e-m2"],
      ],
      conversation: session(
        {
          id: "errands",
          title: t.errandsTitle,
          kind: "shared",
          contextUsed: 0.21,
          blocks: [
            { kind: "user", id: "e-u", text: t.errandsAsk, time: "09:30" },
            { kind: "thinking", id: "e-th", seconds: 4 },
            { kind: "working", id: "e-w", text: t.errandsPlan },
            { kind: "dispatch", id: "e-d", tasks: dispatched },
            { kind: "message", id: "e-m1", text: t.errandsDentist, time: "09:31" },
            { kind: "message", id: "e-m2", text: t.errandsBooks, time: "09:31" },
          ],
        },
        t,
      ),
    },
    {
      idleFor: 1,
      steps: [["b-t1", "b-t2"]],
      conversation: session(
        {
          id: "bills",
          title: t.billsTitle,
          kind: "shared",
          from: errands,
          blocks: [
            { kind: "received", id: "b-r", text: t.billsTask, from: errands },
            {
              kind: "tool",
              id: "b-t1",
              call: tool({
                id: "b-t1",
                name: { toolset: "Files", tool: "Search", argument: '"bills 2026-10"' },
                category: "files",
                status: "done",
                summary: t.files23,
                durationMs: 700,
                device: t.server,
              }),
            },
            {
              kind: "tool",
              id: "b-t2",
              call: tool({
                id: "b-t2",
                name: { toolset: "Sheets", tool: "Create", argument: "bills-2026-10.xlsx" },
                category: "files",
                status: "done",
                summary: t.sheet,
                durationMs: 1600,
                device: t.server,
              }),
            },
            { kind: "message", id: "b-m", text: t.billsDone, time: "09:33" },
          ],
        },
        t,
      ),
    },
    {
      // Started by the evening routine: a few small questions answered at once, then the mood.
      idleFor: 0,
      conversation: session(
        {
          id: "checkin",
          title: t.checkinTitle,
          kind: "shared",
          contextUsed: 0.06,
          blocks: [
            {
              kind: "question",
              id: "ci-q1",
              question: {
                id: "ci1",
                form: "several",
                text: t.checkinHello,
                questions: [
                  { label: t.checkinDinnerLabel, question: { form: "either", text: t.checkinDinner, choices: [t.checkinYes, t.checkinNotYet] } },
                  { label: t.checkinTomorrowLabel, question: { form: "text", text: t.checkinTomorrow } },
                  {
                    label: t.checkinBedLabel,
                    question: {
                      form: "time",
                      text: t.checkinBed,
                      pick: "time",
                      suggestions: ["22:30", "23:00", "23:30"].map((value) => ({ label: value, value })),
                    },
                  },
                ],
                answer: { parts: [{ either: t.checkinYes }, { text: t.checkinMeeting }, null] },
              },
            },
            { kind: "message", id: "ci-m", text: t.checkinNoted, time: "21:41" },
            {
              kind: "question",
              id: "ci-q2",
              question: { id: "ci2", form: "scale", text: t.checkinMood, from: 1, to: 5, faces: true, low: t.checkinLow, high: t.checkinHigh },
            },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: { ci2: (answer) => ("skipped" in answer ? t.checkinSkipped : "words" in answer ? t.gotIt(answer.words) : t.checkinReply) },
    },
    {
      idleFor: 0,
      conversation: session(
        {
          id: "reminders",
          title: t.remindTitle,
          kind: "shared",
          contextUsed: 0.05,
          blocks: [
            { kind: "user", id: "rm-u", text: t.remindAsk, time: "18:20" },
            {
              kind: "question",
              id: "rm-q1",
              question: {
                id: "rm1",
                form: "time",
                text: t.remindPlants,
                pick: "time",
                suggestions: ["19:00", "20:00", "21:00"].map((value) => ({ label: value, value })),
                answer: { time: "20:00", zone },
              },
            },
            { kind: "message", id: "rm-m", text: t.remindPlantsSet, time: "18:21" },
            {
              kind: "question",
              id: "rm-q2",
              question: {
                id: "rm2",
                form: "time",
                text: t.remindCall,
                pick: "datetime",
                suggestions: [
                  { label: t.tonight, value: times.tonight },
                  { label: t.tomorrowNoon, value: times.tomorrow },
                  { label: t.saturdayMorning, value: times.saturday },
                ],
              },
            },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: {
        rm2: (answer) =>
          "skipped" in answer
            ? t.remindSkipped
            : "time" in answer
              ? t.remindCallSet(formatTime(answer, locale))
              : "words" in answer
                ? t.gotIt(answer.words)
                : t.reply,
      },
    },
    {
      idleFor: 0,
      conversation: session(
        {
          id: "mia-gift",
          title: t.giftTitle,
          kind: "shared",
          contextUsed: 0.09,
          blocks: [
            { kind: "user", id: "g-u", text: t.giftAsk, time: "12:05" },
            {
              kind: "question",
              id: "g-q1",
              question: { id: "g1", form: "either", text: t.giftWhich, choices: [t.giftFlowers, t.giftBook], answer: { either: t.giftBook } },
            },
            { kind: "message", id: "g-m", text: t.giftBookPicked, time: "12:06" },
            {
              kind: "question",
              id: "g-q2",
              question: {
                id: "g2",
                form: "choice",
                text: t.giftCard,
                options: [
                  { label: t.cardBalloons, image: CARD_BALLOONS },
                  { label: t.cardCat, image: CARD_CAT },
                  { label: t.cardNight, image: CARD_NIGHT },
                ],
              },
            },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: {
        g2: (answer) =>
          "skipped" in answer
            ? t.giftSkipped
            : "choices" in answer && answer.choices.length > 0
              ? t.giftCardReply(answer.choices.join(t.and))
              : t.gotIt(said(answer, t)),
      },
    },
    {
      idleFor: 0,
      conversation: session(
        {
          id: "dinner",
          title: t.dinnerTitle,
          kind: "shared",
          contextUsed: 0.03,
          blocks: [
            { kind: "user", id: "dn-u", text: t.dinnerAsk, time: "17:30" },
            { kind: "question", id: "dn-q", question: { id: "dn1", form: "either", text: t.dinnerWhich, choices: [t.dinnerHotpot, t.dinnerSushi] } },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: {
        dn1: (answer) =>
          "skipped" in answer ? t.dinnerSkipped : "either" in answer ? t.dinnerReply(answer.either) : "words" in answer ? t.gotIt(answer.words) : t.reply,
      },
    },
    {
      idleFor: 0,
      conversation: session(
        {
          id: "journal",
          title: t.journalTitle,
          kind: "shared",
          contextUsed: 0.05,
          blocks: [
            { kind: "user", id: "j-u", text: t.journalAsk, time: "22:10" },
            {
              kind: "question",
              id: "j-q1",
              question: { id: "j1", form: "scale", text: t.journalRate, from: 0, to: 10, low: t.journalAwful, high: t.journalPerfect, answer: { scale: 8 } },
            },
            { kind: "message", id: "j-m", text: t.journalRated, time: "22:11" },
            { kind: "question", id: "j-q2", question: { id: "j2", form: "text", text: t.journalBest, long: true, hint: t.journalHint } },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: { j2: (answer) => ("skipped" in answer ? t.journalSkipped : t.journalReply) },
    },
    {
      idleFor: 0,
      conversation: session(
        {
          id: "trip",
          title: t.tripTitle,
          kind: "shared",
          contextUsed: 0.06,
          blocks: [
            { kind: "user", id: "tr-u", text: t.tripAsk, time: "20:15" },
            { kind: "question", id: "tr-q1", question: { id: "tr1", form: "text", text: t.tripWho, answer: { text: t.tripWhoAnswer } } },
            {
              kind: "question",
              id: "tr-q2",
              question: {
                id: "tr2",
                form: "several",
                text: t.tripBefore,
                questions: [
                  {
                    label: t.tripBudgetLabel,
                    question: {
                      form: "choice",
                      text: t.tripBudget,
                      options: [{ label: t.tripUnder1000 }, { label: t.tripUpTo2000 }, { label: t.tripOver2000 }],
                    },
                  },
                  {
                    label: t.tripDatesLabel,
                    question: {
                      form: "time",
                      text: t.tripDates,
                      pick: "date",
                      suggestions: [
                        { label: t.tripJan9, value: "2027-01-09" },
                        { label: t.tripJan16, value: "2027-01-16" },
                      ],
                    },
                  },
                  { label: t.tripMoreLabel, question: { form: "text", text: t.tripMore, hint: t.tripMoreHint } },
                ],
              },
            },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: { tr2: (answer) => ("skipped" in answer ? t.tripSkipped : t.tripReply) },
    },
    {
      deviceId: "laptop",
      idleFor: 0,
      // One response searched and read three things at once; the next sent two messages.
      // Once the user said go ahead, one response remembered not to ask again and made the
      // booking call with its working text; its result is reported in the next step.
      steps: [
        ["th1", "w1", "t1", "t2", "t3"],
        ["m1", "m2"],
        ["r2", "w2", "t5"],
      ],
      conversation: session(
        {
          id: "hike",
          title: t.hikeTitle,
          kind: "device",
          device: t.laptop,
          contextUsed: 0.62,
          blocks: hike,
        },
        t,
      ),
    },
    {
      deviceId: "laptop",
      idleFor: 0,
      steps: [["dl-w", "dl-t1"]],
      conversation: session(
        {
          id: "downloads",
          title: t.downloadsTitle,
          kind: "device",
          device: t.laptop,
          from: errands,
          blocks: [
            { kind: "received", id: "dl-r", text: t.downloadsTask, from: errands },
            { kind: "working", id: "dl-w", text: t.downloadsPlan },
            {
              kind: "tool",
              id: "dl-t1",
              call: tool({
                id: "dl-t1",
                name: { toolset: "Files", tool: "List", argument: "~/Downloads" },
                category: "files",
                status: "done",
                summary: t.items214,
                durationMs: 200,
                device: t.laptop,
              }),
            },
            move("dl-t2", "*.pdf → Documents/", "done", t.files38),
            move("dl-t3", "*.png, *.jpg → Images/", "done", t.files61),
            move("dl-t4", "*.exe, *.msi → Installers/", "running"),
          ],
          activity: { text: t.downloadsMoving },
        },
        t,
      ),
    },
    {
      deviceId: "laptop",
      idleFor: 0,
      conversation: session(
        {
          id: "cleanup",
          title: t.cleanTitle,
          kind: "device",
          device: t.laptop,
          contextUsed: 0.07,
          blocks: [
            { kind: "user", id: "cl-u", text: t.cleanAsk, time: "10:02" },
            {
              kind: "tool",
              id: "cl-t1",
              call: tool({
                id: "cl-t1",
                name: { toolset: "Files", tool: "List", argument: "~/Downloads/To delete" },
                category: "files",
                status: "done",
                summary: t.items14,
                durationMs: 300,
                device: t.laptop,
                startedAt: "10:02:05",
              }),
            },
            {
              kind: "question",
              id: "cl-q1",
              question: {
                id: "cl1",
                form: "choice",
                text: t.cleanWhich,
                options: [
                  { label: t.cleanInstallers, detail: t.cleanInstallersDetail },
                  { label: t.cleanZip, detail: t.cleanZipDetail },
                  { label: t.cleanEverything, detail: t.cleanEverythingDetail },
                ],
                answer: { choices: [t.cleanInstallers] },
              },
            },
            // Deleting for good: the user's habit says to ask first (UI design note, sections 4.5 and 4.13).
            {
              kind: "question",
              id: "cl-q2",
              question: {
                id: "cl2",
                form: "confirm",
                action: t.cleanAction,
                device: t.laptop,
                reason: t.cleanReason,
                arguments: 'Files.Delete({\n  "folder": "~/Downloads/To delete",\n  "match": ["*.exe", "*.msi"],\n  "files": 12,\n  "size": "3.1 GB"\n})',
              },
            },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: {
        cl2: (answer) =>
          "confirm" in answer ? (answer.confirm === "go" ? t.cleanGo : t.cleanNotNow) : "words" in answer ? t.gotIt(answer.words) : t.reply,
      },
    },
    {
      deviceId: "laptop",
      idleFor: 18,
      conversation: session(
        {
          id: "presentation",
          title: t.chatTitle,
          kind: "device",
          device: t.laptop,
          acceptsTasks: false,
          contextUsed: 0.18,
          blocks: [
            { kind: "user", id: "c1", text: t.c1, time: "18:02" },
            { kind: "message", id: "c2", text: t.c2, time: "18:02" },
            { kind: "user", id: "c3", text: t.c3, time: "18:03" },
            { kind: "message", id: "c4", text: t.c4, time: "18:03" },
            { kind: "user", id: "c5", text: t.c5, time: "18:04" },
            { kind: "message", id: "c6", text: t.c6, time: "18:04" },
            { kind: "message", id: "c7", text: t.c7, time: "18:04" },
            { kind: "break", id: "b1" },
          ],
        },
        t,
      ),
    },
    {
      deviceId: "desktop3",
      idleFor: 0,
      conversation: session(
        {
          id: "photos",
          title: t.photosTitle,
          kind: "device",
          device: t.desk,
          contextUsed: 0.14,
          blocks: [
            { kind: "user", id: "p-u", text: t.photosAsk, time: "08:10" },
            { kind: "message", id: "p-m", text: t.photosAnswer, time: "08:10" },
            { kind: "received", id: "p-r", text: t.photosTask, from: errands },
            {
              kind: "tool",
              id: "p-t1",
              call: tool({
                id: "p-t1",
                name: { toolset: "Files", tool: "List", argument: "Pictures/2026" },
                category: "files",
                status: "done",
                summary: t.photos1706,
                durationMs: 400,
                device: t.desk,
              }),
            },
            {
              kind: "tool",
              id: "p-t2",
              call: tool({
                id: "p-t2",
                name: { toolset: "Files", tool: "Move", argument: "2026-01 … 2026-06" },
                category: "files",
                status: "done",
                summary: t.photos842,
                durationMs: 5200,
                device: t.desk,
              }),
            },
            {
              kind: "question",
              id: "p-q",
              question: {
                id: "q1",
                form: "choice",
                text: t.photosQuestion,
                options: [
                  { label: t.photosUndated, detail: t.photosUndatedDetail },
                  { label: t.photosModified, detail: t.photosModifiedDetail },
                  { label: t.photosLeave },
                ],
              },
            },
          ],
          activity: { text: t.waiting },
        },
        t,
      ),
      replies: { q1: (answer) => ("skipped" in answer ? t.photosSkipped : t.photosAnswered(said(answer, t))) },
    },
    {
      deviceId: "homeserver",
      idleFor: 0,
      conversation: session(
        {
          id: "weather",
          title: t.weatherTitle,
          kind: "device",
          device: t.server,
          from: errands,
          blocks: [
            { kind: "received", id: "wt-r", text: t.weatherTask, from: errands },
            {
              kind: "tool",
              id: "wt-t1",
              call: tool({
                id: "wt-t1",
                name: { toolset: "Web", tool: "Fetch", argument: "weather.com.cn/hangzhou" },
                category: "web",
                status: "done",
                summary: "12 KB",
                durationMs: 2100,
                device: t.server,
              }),
            },
            { kind: "message", id: "wt-m", text: t.weatherReply, time: "09:32" },
          ],
          activity: { text: t.weatherHourly },
        },
        t,
      ),
    },
    {
      deviceId: "phone",
      idleFor: 0,
      conversation: session(
        {
          id: "mia",
          waitsForDevice: true,
          title: t.miaTitle,
          kind: "device",
          device: t.phone,
          from: errands,
          blocks: [{ kind: "received", id: "mia-r", text: t.miaTask, from: errands }],
          activity: { text: t.miaWaiting },
        },
        t,
      ),
    },
  ];
}

function archived(t: Texts): ArchivedSession[] {
  return [
    { id: "gift", title: t.gift, kind: "shared", when: t.hoursAgo, reason: "ended", summary: t.giftSummary },
    { id: "japanese", title: t.japanese, kind: "device", device: t.server, when: t.yesterday, reason: "idle", summary: t.japaneseSummary },
    { id: "books", title: t.books, kind: "shared", when: t.monday, reason: "idle", summary: t.booksSummary },
    { id: "printer", title: t.printer, kind: "device", device: t.desk, when: t.nov12, reason: "ended", summary: t.printerSummary },
    { id: "weekly", title: t.weekly, kind: "shared", when: t.nov10, reason: "idle", summary: t.weeklySummary },
  ];
}

/** What an archived session shows when opened: the request, the summary, and the archive divider. */
function archivedConversation(t: Texts, item: ArchivedSession, idleLimit: number): Conversation {
  return session(
    {
      id: item.id,
      title: item.title,
      kind: item.kind,
      device: item.device,
      archived: true,
      blocks: [
        { kind: "user", id: `${item.id}-u`, text: item.title, time: "10:00" },
        { kind: "message", id: `${item.id}-m`, text: item.summary, time: "10:00" },
        {
          kind: "archived",
          id: `${item.id}-a`,
          reason: item.reason,
          ...(item.reason === "idle" ? { idleMinutes: idleLimit } : {}),
        },
      ],
    },
    t,
  );
}

function statusOf(live: Live, idleLimit: number): SessionStatus {
  const { conversation } = live;
  const state = characterState(conversation);
  switch (state) {
    case "question":
    case "device":
      return { kind: state };
    case "working":
      return { kind: "working", text: conversation.activity?.text ?? "" };
    case "idle":
      return { kind: "idle", archivesInMinutes: Math.max(1, idleLimit - live.idleFor) };
  }
}

export function createFakeSource(locale: Locale): SessionSource {
  const t = text[locale];
  const deviceList = devices(t);
  const self = deviceList.find((device) => device.self)!;
  const live = new Map<string, Live>();
  let archive = archived(t);
  const ended = new Map<string, Conversation>();
  // Every fake session uses the same provider, so one resolved idle time serves them all.
  let idleLimit = resolveIdleLimit(DEFAULT_IDLE_LIMIT, FAKE_CACHE_MINUTES);
  const listeners = new Set<() => void>();
  let counter = 0;
  const nextId = (prefix: string) => `${prefix}-${++counter}`;

  const snapshot = (item: Live): Conversation => ({
    ...item.meta,
    blocks: viewOf(item.record, (block) => item.folded.get(block.id) ?? block),
  });
  const add = (conversation: Conversation, extra: Omit<Scripted, "conversation">, record?: SessionRecord) => {
    const { blocks, ...meta } = conversation;
    const item: Live = {
      meta,
      record: record ?? recordOf(blocks, extra.steps),
      folded: new Map(),
      deviceId: extra.deviceId,
      idleFor: extra.idleFor,
      replies: extra.replies ?? {},
      conversation,
    };
    item.conversation = snapshot(item);
    live.set(meta.id, item);
  };
  for (const { conversation, ...extra } of scripted(t, locale, new Date())) add(conversation, extra);

  const summarize = (): SessionSummary[] =>
    [...live.values()].map((item) => ({
      id: item.meta.id,
      title: item.meta.title,
      kind: item.meta.kind,
      deviceId: item.deviceId,
      status: statusOf(item, idleLimit),
      acceptsTasks: item.meta.acceptsTasks,
      from: item.meta.from,
    }));
  let list = summarize();
  const archivedConversations = new Map<string, Conversation>();

  const changed = () => {
    list = summarize();
    for (const listener of listeners) listener();
  };
  /** Rebuilds what the screens read after `item` changed, and tells them. */
  const refresh = (item: Live) => {
    item.conversation = snapshot(item);
    changed();
  };

  /** The blocks on the path to the head, as they are now. */
  const pathBlocks = (item: Live): Block[] =>
    pathTo(item.record, headOf(item.record)).map((line) => item.folded.get(line.id) ?? line.block);
  const fold = (item: Live, test: (block: Block) => boolean, change: (block: Block) => Block) => {
    for (const block of pathBlocks(item)) if (test(block)) item.folded.set(block.id, change(block));
  };
  const append = (item: Live, block: Block) => {
    item.record = appendBlock(item.record, block);
    item.idleFor = 0;
  };

  const now = () => new Date().toTimeString().slice(0, 5);
  const reply = (item: Live, message: string) => {
    if (item.reply !== undefined) clearTimeout(item.reply);
    item.reply = setTimeout(() => {
      item.reply = undefined;
      fold(
        item,
        (block) => block.kind === "user" && block.pending === true,
        (block) => ({ ...block, pending: false }),
      );
      append(item, { kind: "message", id: nextId("m"), text: message, time: now() });
      item.meta = { ...item.meta, activity: undefined };
      refresh(item);
    }, FAKE_REPLY_DELAY_MS);
  };
  /** Stops the running turn (P7): the reply on its way is dropped, and running calls are cancelled. */
  const stopTurn = (item: Live) => {
    if (item.reply !== undefined) clearTimeout(item.reply);
    item.reply = undefined;
    fold(
      item,
      (block) => block.kind === "tool" && block.call.status === "running",
      (block) => (block.kind === "tool" ? { ...block, call: { ...block.call, status: "cancelled" } } : block),
    );
    item.meta = { ...item.meta, waitsForDevice: false, activity: undefined };
  };
  const thinking = (item: Live) => {
    item.meta = { ...item.meta, activity: { text: t.thinking } };
  };
  /** Records the answer to the question `questionId`, and the turn goes on to the character's reply to it. */
  const answer = (item: Live, questionId: string, given: QuestionAnswer) => {
    fold(
      item,
      (block) => block.kind === "question" && block.question.id === questionId,
      (block) => (block.kind === "question" ? { ...block, question: { ...block.question, answer: given } } : block),
    );
    item.idleFor = 0;
    thinking(item);
    refresh(item);
    reply(item, item.replies[questionId]?.(given) ?? t.reply);
  };

  return {
    devices: () => deviceList,
    list: () => list,
    archive: () => archive,
    conversation(id) {
      const item = live.get(id);
      if (item) return item.conversation;
      const closed = ended.get(id);
      if (closed) return closed;
      const entry = archive.find((candidate) => candidate.id === id);
      if (!entry) return undefined;
      // Built once per entry and idle limit, so that snapshots stay stable.
      const key = `${id}@${idleLimit}`;
      let conversation = archivedConversations.get(key);
      if (!conversation) {
        conversation = archivedConversation(t, entry, idleLimit);
        archivedConversations.set(key, conversation);
      }
      return conversation;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send(id, message, quote) {
      const item = live.get(id);
      if (!item) return;
      const question = pendingQuestion(item.conversation);
      const user: Block = { kind: "user", id: nextId("u"), text: message, time: now(), ...(quote ? { quote } : {}) };
      if (question) {
        // The message is the answer, in the user's own words, and shows as the user's bubble too.
        append(item, user);
        answer(item, question.id, { words: message });
        return;
      }
      const running = item.meta.activity !== undefined;
      // During a turn the message waits for the next step (it cuts in).
      append(item, { ...user, pending: running });
      if (!running) thinking(item);
      refresh(item);
      if (!running) reply(item, t.reply);
    },
    stop(id) {
      const item = live.get(id);
      if (!item) return;
      stopTurn(item);
      refresh(item);
    },
    answerQuestion(id, questionId, given) {
      const item = live.get(id);
      if (item && pendingQuestion(item.conversation)?.id === questionId) answer(item, questionId, given);
    },
    setAcceptsTasks(id, accepts) {
      const item = live.get(id);
      if (!item) return;
      item.meta = { ...item.meta, acceptsTasks: accepts };
      refresh(item);
    },
    rename(id, title) {
      const item = live.get(id);
      const name = title.trim();
      if (!item || !name) return;
      item.meta = { ...item.meta, title: name };
      refresh(item);
    },
    end(id) {
      const item = live.get(id);
      if (!item) return;
      if (item.reply !== undefined) clearTimeout(item.reply);
      const blocks = pathBlocks(item);
      const lastMessage = [...blocks].reverse().find((block) => block.kind === "message");
      const closed: Conversation = {
        ...item.meta,
        archived: true,
        activity: undefined,
        blocks: [...blocks, { kind: "archived", id: nextId("a"), reason: "ended" }],
      };
      live.delete(id);
      ended.set(id, closed);
      archive = [
        {
          id,
          title: closed.title,
          kind: closed.kind,
          device: closed.device,
          when: t.justNow,
          reason: "ended",
          summary: lastMessage?.kind === "message" ? lastMessage.text : t.endedSummary,
        },
        ...archive,
      ];
      changed();
    },
    start(kind: SessionKind) {
      const id = nextId("new");
      add(
        session({ id, title: t.newSession, kind, device: kind === "device" ? self.name : undefined, blocks: [], contextUsed: 0 }, t),
        { deviceId: kind === "device" ? self.id : undefined, idleFor: 0 },
      );
      changed();
      return id;
    },
    carryOn(id) {
      const item = live.get(id);
      const entry = archive.find((candidate) => candidate.id === id);
      const from = item?.meta ?? entry;
      const newId = nextId("carry");
      const kind = from?.kind ?? "shared";
      // A live session's summary is made now (a fork that leaves the session as it is); an archived one's is in the archive.
      add(
        session(
          {
            id: newId,
            title: from?.title ?? t.newSession,
            kind,
            device: kind === "device" ? self.name : undefined,
            origin: from ? { kind: "carry", session: { id, title: from.title, ...(item ? {} : { archived: true }) } } : undefined,
            blocks: [{ kind: "summarized", id: nextId("s") }],
            contextUsed: 0.04,
          },
          t,
        ),
        { deviceId: kind === "device" ? self.id : undefined, idleFor: 0 },
      );
      changed();
      return newId;
    },
    branch(id) {
      const item = live.get(id);
      if (!item) return id;
      // A turn that runs or waits for an answer or its device has not finished its step,
      // so the branch starts at the checkpoint before that step.
      const head = headOf(item.record);
      const unfinished = characterState(item.conversation) !== "idle";
      const at = unfinished && head !== null ? (checkpointBefore(item.record, head) ?? null) : head;
      let record: SessionRecord = [];
      for (const line of pathTo(item.record, at)) record = appendBlock(record, item.folded.get(line.id) ?? line.block, line.step);
      const newId = nextId("branch");
      add(
        {
          ...item.meta,
          id: newId,
          title: t.branchTitle(item.meta.title),
          from: undefined,
          origin: { kind: "branch", session: { id, title: item.meta.title } },
          activity: undefined,
          waitsForDevice: false,
          blocks: [],
        },
        { deviceId: item.deviceId, idleFor: 0 },
        record,
      );
      changed();
      return newId;
    },
    compact(id) {
      const item = live.get(id);
      if (!item || characterState(item.conversation) !== "idle") return;
      append(item, { kind: "summarized", id: nextId("s") });
      item.meta = { ...item.meta, contextUsed: 0.05 };
      refresh(item);
    },
    rewind(id, blockId) {
      const item = live.get(id);
      const to = item && checkpointBefore(item.record, blockId);
      if (!item || to === undefined) return;
      stopTurn(item);
      item.record = moveHead(item.record, to, nextId("head"));
      item.idleFor = 0;
      refresh(item);
    },
    edit(id, blockId, message) {
      const item = live.get(id);
      const to = item && checkpointBefore(item.record, blockId);
      if (!item || to === undefined) return;
      stopTurn(item);
      const old = pathBlocks(item).find((block) => block.id === blockId);
      const quote = old?.kind === "user" ? old.quote : undefined;
      // The new message follows the old one's checkpoint: a second way from there, which becomes the head.
      item.record = appendBlock(item.record, { kind: "user", id: nextId("u"), text: message, time: now(), ...(quote ? { quote } : {}) }, undefined, to);
      item.idleFor = 0;
      thinking(item);
      refresh(item);
      reply(item, t.reply);
    },
    showVersion(id, fork, index) {
      const item = live.get(id);
      const way = item && childrenOf(item.record, fork === "" ? null : fork)[index];
      if (!item || !way) return;
      stopTurn(item);
      item.record = moveHead(item.record, newestBelow(item.record, way.id), nextId("head"));
      refresh(item);
    },
    restore(id) {
      const item = live.get(id);
      if (!item) return;
      const head = headOf(item.record);
      const newest = newestBelow(item.record, head);
      if (newest === head) return;
      item.record = moveHead(item.record, newest, nextId("head"));
      refresh(item);
    },
    setIdleLimit(limit: IdleLimit) {
      idleLimit = resolveIdleLimit(limit, FAKE_CACHE_MINUTES);
      changed();
    },
  };
}
