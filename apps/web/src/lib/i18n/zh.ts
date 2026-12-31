import type { Message } from "./translate";

/**
 * The interface in Simplified Chinese. Its type is every key of `es.ts`, so text
 * without a translation does not compile. The question bank's translations are in
 * `src/content/bank.zh.json`.
 *
 * Mainland aviation terms, "您". Numbers and units stay as the FAA writes them.
 */
export const ZH: Record<Message, string> = {
  // Navigation
  Overview: "首页",
  Evaluation: "练习",
  Exam: "模拟考试",
  Trail: "航线",
  "Study Materials": "学习资料",
  Standings: "排行榜",
  "Flash Cards": "记忆卡",
  Control: "管理",
  Record: "记录",
  Blog: "博客",
  Gear: "装备",
  "Sign In": "登录",
  "Sign Out": "退出",
  "Create Account": "注册",
  "Create Free Account": "免费注册",
  Menu: "菜单",
  "Light Mode": "浅色模式",
  "Dark Mode": "深色模式",
  Program: "练习项目",
  Reference: "参考",
  Legal: "法律信息",
  "Practice Questions": "练习题",
  "FAA Part 107": "FAA Part 107",
  "Privacy Policy": "隐私政策",
  "Terms of Service": "服务条款",
  "Independent study tool. Not affiliated with the Federal Aviation Administration.":
    "独立的学习工具，与美国联邦航空管理局（FAA）无关。",
  "Part 107 · Remote Pilot": "Part 107 · 遥控飞行员",

  // Shared
  Share: "分享",
  "Share…": "分享…",
  "Post to X": "发布到 X",
  "Post to Reddit": "发布到 Reddit",
  "Copy Link": "复制链接",
  "Link copied": "链接已复制",
  "Copy this link:": "请复制此链接：",
  Previous: "上一题",
  Next: "下一题",
  Cancel: "取消",
  Confirm: "确认",
  Score: "得分",
  Accuracy: "正确率",
  Questions: "题目",
  Skipped: "已跳过",
  Correct: "正确",
  Missed: "答错",
  Chose: "您的选择",
  Answer: "答案",
  "Try Again": "重试",
  "Not Recorded": "未记录",
  "Show in English": "显示英文",
  "Show Translation": "显示中文",
  "{n} pts": "{n} 分",
  FAULT: "错误",
  CAUTION: "注意",
  CONFIRMED: "已确认",
  Clear: "关闭",
  "Dismiss message": "关闭消息",
  "{n} consecutive days answered": "已连续答题 {n} 天",
  "An error occurred with the authentication service. Please try again later.":
    "身份验证服务出错，请稍后再试。",
  "An unexpected error occurred. Please try again.": "发生意外错误，请重试。",
  "Change language during this run?": "要在练习中途切换语言吗？",
  "Your run will be waiting: press Resume there. To read one question in English, use the button under its answers.":
    "您的练习会保留：切换后请按“继续练习”。如果只想看某一题的英文，请用选项下方的按钮。",
  "Your run will be waiting: press Resume there.":
    "您的练习会保留：切换后请按“继续练习”。",
  "You have a run in progress: item {n} of {total}. Starting another replaces it.":
    "您有一次未完成的练习：第 {n} 题，共 {total} 题。开始新的练习会将其替换。",
  "This answer has already been sent. Submit again to see your score.":
    "此答案已提交。请再次提交以查看得分。",
  "The answers you have already sent may stay on your record.":
    "已提交的答案可能会保留在您的记录中。",
  "No reply from the server. The account may already be deleted: reload the page to check.":
    "服务器没有响应。账户可能已被删除：请重新加载页面确认。",
  Resume: "继续练习",
  "Change Language": "切换语言",
  "RUN SAVED": "练习已保存",
  "The run you finished before signing in could not be saved yet.":
    "您登录前完成的练习暂时未能保存。",
  "The run you finished before signing in could not be saved.":
    "您登录前完成的练习未能保存。",
  "The run you finished before signing in was not added: it, or that day's trail, is already on your record.":
    "您登录前完成的练习没有添加：该练习或当天的航线已在您的记录中。",
  "{correct} correct, {points} point added to your record.":
    "答对 {correct} 题，已为您的记录增加 {points} 分。",
  "{correct} correct, {points} points added to your record.":
    "答对 {correct} 题，已为您的记录增加 {points} 分。",
  pts: "分",

  // Domains, as the bank names them
  Regulations: "法规",
  "Airspace classification": "空域分类",
  "Weather sources": "气象信息来源",
  "Loading and performance": "装载与性能",
  "Emergency procedures": "应急程序",
  "Crew resource management": "机组资源管理",
  "Radio procedures": "无线电程序",
  "Night operations": "夜间运行",
  "Physiological effects": "生理影响",
  "Decision-making": "航空决策",
  "Airport operations": "机场运行",
  Maintenance: "维护",
  // FAA exam areas
  Airspace: "空域",
  Weather: "气象",
  Operations: "运行",

  // Run
  "Loading bank": "正在加载题库",
  "Run Configuration": "练习设置",
  "Review your mistakes": "复习错题",
  "Part 107 quiz": "Part 107 练习",
  "Questions drawn from the full bank, graded at the end, with every answer explained. No account needed. If you are signed in, the ones you have not answered come first.":
    "题目选自整个题库，结束时评分，每道题都有解析。无需账户。登录后，您没有答过的题目会优先出现。",
  "The questions you got wrong the last time you answered them.":
    "您上次作答时答错的题目。",
  "Item Count": "题目数量",
  ALL: "全部",
  All: "全部",
  Difficulty: "难度",
  EASY: "简单",
  MEDIUM: "中等",
  HARD: "困难",
  "No clock": "不计时",
  "60s / item": "每题 60 秒",
  "30s / item": "每题 30 秒",
  "Open book: the source passage is shown with each question. Hint available on request.":
    "开卷：每道题都显示原文依据。可以查看提示。",
  "Question and answers only. Hint available on request.":
    "只显示题目和选项。可以查看提示。",
  "Question and answers only. No hint.": "只显示题目和选项。没有提示。",
  "Sign in to review the questions you have missed.":
    "登录后可以复习您答错的题目。",
  "Nothing to review. Every question you have answered, you got right the last time.":
    "没有需要复习的题目。您答过的每道题，上次都答对了。",
  "Start a Run": "开始练习",
  "Error loading questions. Please try again later.":
    "加载题目出错，请稍后再试。",
  EMPTY: "空",
  NOTICE: "提醒",
  HINT: "提示",
  "No questions are classified under {domain} yet.":
    "“{domain}”下暂时没有题目。",
  "No questions are available yet. Check back shortly.":
    "暂时没有题目，请稍后再来。",
  "There was an error submitting your run. Try again.":
    "提交练习时出错，请重试。",
  "Please select an answer before moving to the next question.":
    "请先选择一个答案，再进入下一题。",
  Guest: "访客",
  "{name} · {difficulty} run · {count} items":
    "{name} · {difficulty} · {count} 题",
  all: "全部",
  Mistakes: "错题",
  Abort: "放弃",
  Skip: "跳过",
  "Submit Run": "提交",
  "Show Hint": "显示提示",
  "Hide Hint": "隐藏提示",
  "Abort this run?": "放弃这次练习吗？",
  "Abort Run": "放弃练习",
  "Progress for this run will not be recorded.": "这次练习的进度不会被记录。",
  "Run Complete": "练习完成",
  "Part 107 practice run": "Part 107 练习",
  Points: "分数",
  "A retry is not saved, but the run it came from can be.":
    "重做错题不会保存，但原来的练习可以保存。",
  "This run was graded but not saved.": "这次练习已评分，但没有保存。",
  "Create an account or sign in from this tab to add it to your record, track accuracy by domain, and appear in the standings.":
    "请在此标签页注册或登录，即可将其加入您的记录、查看各主题的正确率并进入排行榜。",
  "Retry {n} Missed": "重做 {n} 道错题",
  "New Run": "新的练习",
  "View Record": "查看记录",

  // Exam
  "Practice Exam": "模拟考试",
  "Full-length Part 107 practice exam": "完整的 Part 107 模拟考试",
  "The same length, clock, pass mark and topic mix as the FAA knowledge test. No hints. Every miss is explained at the end.":
    "题数、时限、及格线和主题比例都与 FAA 知识考试相同。没有提示。结束时会解析每道错题。",
  Time: "时间",
  "To Pass": "及格线",
  "Topic Mix": "主题比例",
  "Answer in any order, and flag questions to come back to.":
    "可以按任意顺序作答，也可以标记题目，稍后再看。",
  "A question left blank counts as wrong.": "未作答的题目按答错计算。",
  "The clock does not stop. If you refresh this page, the exam is still here. If you close the tab, it is gone.":
    "计时不会停止。刷新页面后，考试仍会保留；关闭标签页，考试就会丢失。",
  Loading: "正在加载",
  "Start Exam": "开始考试",
  "This is practice, not an FAA test, and the questions are not from one. The real test also has 5 unscored questions, and questions with chart images on screen. Length, time, pass mark and mix are from the FAA test provider's bulletin of September 29, 2025.":
    "这是练习，不是 FAA 考试，题目也不是来自真实考试。真实考试另有 5 道不计分的题目，以及在屏幕上显示航图图像的题目。题数、时限、及格线和主题比例依据 FAA 考试机构 2025 年 9 月 29 日的公告。",
  "The exam could not be loaded. Try again.": "无法加载考试，请重试。",
  "The exam could not be graded. Your answers are still here. Try again.":
    "无法为考试评分。您的答案仍然保留，请重试。",
  "Practice Exam · {done} of {total} answered":
    "模拟考试 · 已答 {done} / {total}",
  "Time left": "剩余时间",
  "Less than 10 minutes left": "剩余时间不足 10 分钟",
  "The bank is short of questions in one topic, so {n} here come from others. The mix differs from the FAA's.":
    "题库中某个主题的题目不足，因此这里有 {n} 道题来自其他主题。主题比例与 FAA 的不同。",
  Flag: "标记",
  "Remove Flag": "取消标记",
  "Question {n}, answered": "第 {n} 题，已作答",
  "Question {n}, not answered": "第 {n} 题，未作答",
  "Question {n}, answered, flagged": "第 {n} 题，已作答，已标记",
  "Question {n}, not answered, flagged": "第 {n} 题，未作答，已标记",
  Grading: "正在评分",
  "Submit Exam": "交卷",
  Abandon: "放弃",
  "Submit this exam?": "确定交卷吗？",
  "Keep Working": "继续作答",
  Submit: "提交",
  "Every question is answered.": "所有题目都已作答。",
  "{n} not answered. Each counts as wrong.":
    "有 {n} 道题未作答，每道都按答错计算。",
  "{n} still flagged.": "仍有 {n} 道题带有标记。",
  "Abandon this exam?": "放弃这次考试吗？",
  "Your answers are thrown away and nothing is graded.":
    "您的答案会被丢弃，也不会评分。",
  "You passed this practice exam": "您通过了这次模拟考试",
  "Below the pass mark": "未达到及格线",
  TIME: "时间到",
  "Time ran out, so the exam was submitted as it stood.":
    "时间已用完，考试已按当时的作答情况提交。",
  "This exam is not on your record yet.": "这次考试尚未加入您的记录。",
  "Sign in again": "请重新登录",
  ", then open this page in the same tab.": "，然后在同一标签页打开此页面。",
  "This exam is not on your record: a different account is signed in on this browser now.":
    "这次考试没有加入您的记录：此浏览器现在登录的是另一个账户。",
  "Exam Complete": "考试完成",
  "ON RECORD": "已记录",
  "Result, {n}% to pass": "成绩，{n}% 及格",
  Pass: "通过",
  Fail: "未通过",
  "By Topic": "按主题",
  "Study Next": "接下来学习",
  "{n} missed": "答错 {n} 题",
  "This exam was graded but not saved. Create an account or sign in from this tab to add it to your record.":
    "这次考试已评分，但没有保存。请在此标签页注册或登录，将其加入您的记录。",
  "New Exam": "新的考试",
  "Study by Topic": "按主题学习",

  // Home
  "Part 107 Remote Pilot · Evaluation System": "Part 107 遥控飞行员 · 练习系统",
  "Free Part 107 practice tests for the FAA drone license.":
    "免费的 Part 107 模拟题，助您考取 FAA 无人机执照。",
  "A disciplined training environment for the FAA remote pilot certificate. Timed runs, a full-length practice exam, every answer explained, and per-domain accuracy you can act on.":
    "为考取 FAA 遥控飞行员证书做扎实的准备。计时练习、完整的模拟考试、每道题的解析，以及各主题的正确率，让您知道该加强哪里。",
  "Begin Evaluation": "开始练习",
  "Full Practice Exam": "完整模拟考试",
  "Browse Questions": "浏览题目",
  "Bank Size": "题库",
  items: "题",
  Domains: "主题",
  Operators: "用户",
  Price: "价格",
  Free: "免费",
  "Account Needed": "需要账户",
  No: "不需要",
  Capability: "功能",
  "Every Part 107 topic": "涵盖 Part 107 全部主题",
  "The bank is sorted into twelve knowledge areas, and the practice exam draws from it in the FAA's own published mix.":
    "题库分为十二个知识领域，模拟考试按 FAA 公布的比例从中抽题。",
  "Timed evaluation runs": "计时练习",
  "Medium and hard runs hold you to a per-question clock, so the pace you train at is the pace you sit at.":
    "中等和困难练习对每道题计时，让您按考试的节奏训练。",
  "Answers explained": "答案解析",
  "Every run ends with what the right answer was and why, and offers to re-run just the ones you missed.":
    "每次练习结束时都会给出正确答案和理由，并可以只重做答错的题目。",
  Daily: "每日",
  "The Trail": "每日航线",
  "One route a day. Eight legs. No second attempt.":
    "每天一条航线，八个航段，没有第二次机会。",
  "Every operator flies the same route today. Each leg is a knowledge area dressed as terrain, and the questions are what get you across it. Miss too many and you go down where you went down.":
    "今天所有人飞的是同一条航线。每个航段对应一个知识领域，答对题目才能飞过去。错得太多，就会在途中坠落。",
  Legs: "航段",
  "Fly Today's Trail": "飞今天的航线",
  "Domains Covered": "涵盖的主题",
  "Start with a ten-item run. No account required.": "从十道题开始，无需账户。",
  "Scores are recorded once you sign in.": "登录后即可记录得分。",

  // Blog
  "Part 107 Blog: Drone Rules and Test Prep": "Part 107 博客：无人机法规与备考",
  "Plain explanations of the FAA's Part 107 drone rules, and how to study for the remote pilot knowledge test.":
    "通俗讲解 FAA Part 107 无人机法规，以及如何准备遥控飞行员知识考试。",
  "Part 107 rules and test prep": "Part 107 法规与备考",
  "The drone rules in plain words, and how to study for the test.":
    "通俗讲解无人机法规，以及如何备考。",
  "No posts yet.": "暂无文章。",
  "Test yourself on it": "检验一下自己",
  "Free Part 107 practice, no account needed.":
    "免费的 Part 107 练习，无需账户。",
  "Questions by Topic": "按主题浏览题目",

  // The practice test
  "Practice Test": "可打印试卷",
  "Part 107 practice test: {n} questions and answers":
    "Part 107 模拟试卷：{n} 道题及答案",
  "{n} questions in the mix the FAA publishes for the real test. Read it here or print it: open the answer under each question, or use the key at the end. You need 70% to pass the real one. No account needed.":
    "{n} 道题，主题比例与 FAA 公布的真实考试相同。可以在线阅读，也可以打印：展开每题下方的答案，或使用末尾的答案表。真实考试需要 70% 才能及格。无需账户。",
  Print: "打印",
  "Take It Timed": "计时作答",
  "Show Answer": "显示答案",
  "Answer Key": "答案表",
  "These are practice questions, not questions from the FAA test.":
    "这些是练习题，不是 FAA 考试的真题。",
  "Name and date": "姓名和日期",
  "Full test with answers": "完整试卷及答案",
  "Read about it": "延伸阅读",

  // Practice pages
  "Part 107 practice questions by knowledge area": "Part 107 分主题练习题",
  "The FAA remote pilot knowledge test draws from twelve subject areas. Each page below lists real practice questions from that area with the correct answer and an explanation, and links into a timed run on the same material.":
    "FAA 遥控飞行员知识考试涵盖十二个主题。下面每个页面列出该主题的练习题、正确答案和解析，并可以就同一内容进行计时练习。",
  "No questions have been classified yet.": "暂时没有已分类的题目。",
  "Knowledge Areas": "知识领域",
  "{n} question": "{n} 道题",
  "{n} questions": "{n} 道题",
  "Practice · {domain}": "练习题 · {domain}",
  "{domain} — Part 107 practice questions": "{domain}：Part 107 练习题",
  "{n} practice questions on {domain} for the FAA remote pilot knowledge test, each with the correct answer and why it is correct.":
    "{n} 道“{domain}”练习题，用于准备 FAA 遥控飞行员知识考试，每题都有正确答案和理由。",
  "Take a timed run on {domain}": "“{domain}”计时练习",
  "All knowledge areas": "全部知识领域",
  "No questions have been published for this area yet.": "此主题暂时没有题目。",
  Why: "解析",
  "Ready to be timed on it?": "准备好计时练习了吗？",
  "Reading the answers is the easy half. A run mixes the questions up and holds you to a clock, which is the part the real test measures.":
    "看答案是容易的一半。练习会打乱题目并计时，这才是真实考试要考查的。",
  "Start a run on {domain}": "开始“{domain}”练习",

  // Signing in, creating an account, the record
  "Loading account": "正在加载账户",
  Authenticate: "身份验证",
  "Sign in to continue": "登录以继续",
  Email: "电子邮箱",
  "Email address": "电子邮箱地址",
  Password: "密码",
  "Remember this device": "记住此设备",
  "Forgot password?": "忘记密码？",
  "Or continue with": "或使用以下方式",
  "Sign in with Google": "使用 Google 登录",
  "Using Google with an existing account replaces its password. From then on, sign in with Google.":
    "如果对现有账户使用 Google 登录，原密码将被取代。此后请使用 Google 登录。",
  "Create a free account": "免费注册账户",
  "Login failed. Please check your credentials and try again.":
    "登录失败，请检查邮箱和密码后重试。",
  "Please enter both email and password.": "请输入电子邮箱和密码。",
  "Google authentication failed. Please try again.":
    "Google 登录失败，请重试。",
  "Failed to initiate Google Sign-In. Please try again.":
    "无法打开 Google 登录，请重试。",
  "An error occurred. Please try again.": "出错了，请重试。",
  "Invalid user role": "用户角色无效",
  "Create an operator account": "创建您的账户",
  Callsign: "呼号",
  Username: "用户名",
  "Minimum 8 characters": "至少 8 个字符",
  "Sign up with Google": "使用 Google 注册",
  "Already have an account": "已有账户",
  "Registration failed. Please try again.": "注册失败，请重试。",
  "Loading record": "正在加载记录",
  "Operator Record": "个人记录",
  Operator: "用户",
  PARTIAL: "不完整",
  "Part of this record could not be loaded. Try again shortly.":
    "部分记录未能加载，请稍后再试。",
  Lifetime: "累计",
  Answered: "已答",
  Streak: "连续答题",
  day: "天",
  days: "天",
  "Accuracy by Domain": "各主题正确率",
  "No answers yet. Finish a run and your accuracy in each topic appears here.":
    "还没有作答。完成一次练习后，这里会显示各主题的正确率。",
  Badges: "徽章",
  "Review {n} Mistake": "复习 {n} 道错题",
  "Review {n} Mistakes": "复习 {n} 道错题",
  Account: "账户",
  "New Username": "新用户名",
  "Update Username": "更改用户名",
  "Username updated successfully: {name}": "用户名已更改：{name}",
  "Failed to update username": "无法更改用户名",
  "Current Password": "当前密码",
  "New Password": "新密码",
  "Confirm New Password": "确认新密码",
  "Update Password": "更改密码",
  "New passwords do not match": "两次输入的新密码不一致",
  "Failed to update password": "无法更改密码",
  Role: "角色",
  Created: "创建时间",
  "Last Login": "上次登录",
  "N/A": "无",

  // Standings
  "Loading standings": "正在加载排行榜",
  "Standings could not be loaded. Try again shortly.":
    "无法加载排行榜，请稍后再试。",
  "No standings recorded yet.": "暂无排名。",
  Leaderboard: "排行榜",
  "All Time": "总榜",
  Month: "本月",
  Week: "本周",
  Today: "今天",
  "Your Position": "您的排名",
  "Your Score": "您的得分",
  "Top Operators": "领先用户",
  "{period} · {n} shown": "{period} · 显示 {n} 名",
  Pos: "名次",
  "No operators ranked yet.": "暂无用户上榜。",
  "Nobody has answered anything in this window yet.":
    "这段时间内还没有人答题。",
  "Load More": "加载更多",
  "End of Standings": "已到末尾",

  // Flash cards
  "Loading deck": "正在加载卡片",
  "The deck could not be loaded. Try again shortly.":
    "无法加载卡片，请稍后再试。",
  "Answer in your head, turn the card over, then say whether you knew it. The ones you missed come back.":
    "先在心里作答，再翻开卡片，然后标明是否答对。没答对的卡片会再次出现。",
  "These reviews are not saved.": "这些复习不会保存。",
  "to build your accuracy by topic.": "即可累计各主题的正确率。",
  "{seen} reviews, {again} cards needed another pass.":
    "复习 {seen} 次，有 {again} 张卡片需要再看。",
  "Part 107 flash cards": "Part 107 记忆卡",
  "Recall Drill": "记忆练习",
  Topic: "主题",
  Mastered: "已掌握",
  Requeued: "待重看",
  Reviewed: "已复习",
  Progress: "进度",
  "Empty Deck": "没有卡片",
  "No questions in this domain yet.": "此主题暂时没有题目。",
  "Deck Cleared": "全部完成",
  "Deck cleared: {n} of {n}": "卡片已完成：{n} / {n}",
  "{seen} reviews, {again} cards needed another pass. Recorded in your accuracy by topic.":
    "复习 {seen} 次，有 {again} 张卡片需要再看。已计入各主题的正确率。",
  Complete: "完成",
  "Test It In A Run": "用练习检验",
  "Run Again": "再来一遍",
  "No answer recorded": "没有记录答案",
  Again: "再看一次",
  "Got It": "我知道",
  Reveal: "显示答案",
  "Hide Answer": "隐藏答案",
  Restart: "重新开始",
  Keys: "快捷键",
  Space: "空格",
  "Reveal / hide": "显示／隐藏",
  Prompt: "题目",
  "Tap or Space to reveal": "点按或按空格键显示",
  "Tap or Space to return": "点按或按空格键返回",

  // The trail
  "Plotting today's route": "正在规划今天的航线",
  "Today's route could not be plotted. Try again shortly.":
    "无法规划今天的航线，请稍后再试。",
  "NO ROUTE": "没有航线",
  "No questions are classified into knowledge areas yet, so there is nothing to fly. Take an untimed run instead.":
    "还没有按主题分类的题目，因此没有航线可飞。请先做一次不计时练习。",
  "The run finished but could not be filed.": "飞行已结束，但未能记录。",
  "That answer could not be graded.": "无法为该答案评分。",
  "Trail {date}": "{date} 航线",
  "Today's trail": "今天的航线",
  "Every operator flies this same route today. {legs} legs, {questions} questions, one attempt. A wrong answer costs {miss}% battery; a wrong answer over a hazard costs {hazard}% airframe. Run either to zero and the run ends where it ended.":
    "今天所有人飞的都是这条航线。{legs} 个航段，{questions} 道题，只有一次机会。每答错一题消耗 {miss}% 电量；在危险航段答错还会损失 {hazard}% 机体。任何一项归零，飞行就到此为止。",
  "The Job": "任务",
  Route: "航线",
  "{n} legs": "{n} 个航段",
  "Leg {n}": "第 {n} 航段",
  "Leg {n} of {total}": "第 {n} 航段，共 {total} 段",
  Hazard: "危险",
  Launch: "起飞",
  "You can fly without an account. Nothing will be recorded.":
    "没有账户也可以飞行，但不会留下记录。",
  Reached: "到达",
  Battery: "电量",
  Airframe: "机体",
  Daylight: "日光",
  Outcome: "结果",
  "Daily trail debrief": "每日航线讲评",
  Arrived: "已抵达",
  Down: "已坠落",
  "This run was graded but not saved. Create an account or sign in from this tab to add it to your record, track accuracy by knowledge area, and appear in the standings.":
    "这次飞行已评分，但没有保存。请在此标签页注册或登录，即可将其加入您的记录、查看各主题的正确率并进入排行榜。",
  "Take an Untimed Run": "做不计时练习",
  "Today's trail, flown": "今天的航线已飞完",
  "Trail Flown": "航线已飞",
  "One trail a day. The next route is plotted at 00:00 UTC.":
    "每天一条航线。下一条于 00:00 UTC 公布。",
  "Fly the leg": "飞这一航段",
  "All {n} legs flown. Cards are full.": "{n} 个航段全部飞完，存储卡已满。",
  "{n}% charge and the airframe intact.": "剩余电量 {n}%，机体完好。",
  "{n}% charge and {airframe}% airframe.":
    "剩余电量 {n}%，机体剩余 {airframe}%。",
  "The client gets the shots.": "客户拿到了画面。",
  "Telemetry stopped over {place}.": "遥测在“{place}”上空中断。",
  "The airframe did not survive the crossing.": "机体没能撑过这一段。",
  "The client is not getting the shots.": "客户拿不到画面了。",
  "Charge ran out over {place}.": "电量在“{place}”上空耗尽。",
  "It came down where it came down.": "落在哪里，就是哪里。",
  "the leg": "该航段",
  "On The Ground": "已落地",
  "Signal Lost": "信号丢失",
  Debrief: "讲评",
  "Miss: −{miss}% battery": "答错：电量 −{miss}%",
  "Miss: −{miss}% battery, −{hazard}% airframe":
    "答错：电量 −{miss}%，机体 −{hazard}%",
  Commit: "确定",
  CLEARED: "通过",
  STRUCK: "受损",
  "Out of daylight — no answer committed.": "日光耗尽，没有提交答案。",
  Continue: "继续",
  "Ground Station": "地面站",
  "Daily trail": "每日航线",
  "Sound on": "声音已开启",
  "Sound off": "声音已关闭",
  "−{miss}% BATTERY": "电量 −{miss}%",
  "−{miss}% BATTERY · −{hazard}% AIRFRAME": "电量 −{miss}% · 机体 −{hazard}%",
  "TRANSIT −{n}%": "航行 −{n}%",
  "Skip transmission": "跳过通话",
  "Terrain profile for {place}": "“{place}”地形剖面",

  // Shared scores
  "Free Part 107 practice for the FAA remote pilot certificate. Every answer explained, no account needed to start.":
    "免费的 Part 107 练习，助您考取 FAA 遥控飞行员证书。每道题都有解析，无需账户即可开始。",
  "One trail a day, the same route for every operator. No account required.":
    "每天一条航线，人人相同。无需账户。",
  "Real Part 107 questions, every answer explained. No account required.":
    "Part 107 练习题，每道题都有解析。无需账户。",
  "Take the Exam": "参加模拟考试",
  "Take a Run": "开始练习",
  Result: "成绩",
  "Free Part 107 Practice": "免费 Part 107 练习",
  "No Account Needed": "无需账户",

  // Dead ends
  "Off Route": "偏离航线",
  "There is no page at this address": "此地址没有页面",
  "The link may be old or mistyped. If somebody shared a score with you, the end of the link may be missing.":
    "链接可能已过期或输入有误。如果是别人分享给您的得分，链接末尾可能不完整。",
  "This page could not be shown": "无法显示此页面",
  "Something failed on our side. Anything already saved to your record is safe.":
    "我们这边出了问题。已保存到您记录中的内容不受影响。",

  // Study materials
  "FAA remote pilot study guide": "FAA 遥控飞行员学习指南",
  "Published by the Federal Aviation Administration in 2016. It is still the place to start, but it predates the current rules on night flight, flying over people and Remote ID. The documents below cover those.":
    "由美国联邦航空管理局于 2016 年发布，为英文版。它仍是最好的起点，但早于现行的夜间飞行、人群上空飞行和远程识别（Remote ID）规则。下面的文件涵盖这些内容，也是英文版。",
  "Download PDF": "下载 PDF",
  "Open in Browser": "在浏览器中打开",
  "What the test looks like": "考试是什么样的",
  Minutes: "分钟",
  "The question counts per topic follow the percentages in the FAA test provider's bulletin of September 29, 2025. The real test also has 5 questions that do not count.":
    "各主题的题数依据 FAA 考试机构 2025 年 9 月 29 日公告中的百分比。真实考试另有 5 道不计分的题目。",
  "Since October 26, 2026 it also has questions with a chart image on screen that is not in the printed testing supplement. The images come from current FAA VFR charts, and the FAA does not publish them in advance, so practice reading whole sectional charts rather than the supplement's figures. The practice exam here has no images.":
    "自 2026 年 10 月 26 日起，考试还包括在屏幕上显示航图图像的题目，这些图像不在印刷版的考试附图册中。图像取自 FAA 现行的 VFR 航图，FAA 不会提前公布，因此请练习阅读完整的分区航图，而不只是附图册中的图。本站的模拟考试没有图像。",
  "Take a Practice Exam": "参加模拟考试",
  "Read these with the guide": "请与指南一起阅读",
  "14 CFR part 107": "14 CFR part 107",
  "The rules themselves: operating limits, waivers and airspace authorization. When anything else disagrees with it, this is right.":
    "法规本身：运行限制、豁免和空域授权。其他资料与它不一致时，以它为准。",
  "AC 107-2A, Small Unmanned Aircraft System":
    "AC 107-2A, Small Unmanned Aircraft System",
  "The FAA's own explanation of part 107, from February 2021. Covers operations over people, night operations and Remote ID.":
    "FAA 对 Part 107 的官方说明，2021 年 2 月发布。涵盖人群上空飞行、夜间运行和 Remote ID。",
  "FAA-S-ACS-10B, Remote Pilot Airman Certification Standards":
    "FAA-S-ACS-10B, Remote Pilot Airman Certification Standards",
  "Every knowledge area the test can ask about, each with its code. The codes on your test report point back to it. Its percentage table is older than the topic mix above.":
    "考试可能涉及的所有知识领域及其代码。您成绩单上的代码就对应这份文件。其中的百分比表比上面的主题比例更旧。",
  "Airman Testing Community Advisories": "Airman Testing Community Advisories",
  "Where the FAA announces changes to the test.": "FAA 在此公布考试的变更。",
  "What the 2016 guide covers": "2016 年指南的内容",
  "Applicable regulations": "适用法规",
  "Operating rules · 14 CFR 107": "运行规则 · 14 CFR 107",
  "Certification and waivers": "认证与豁免",
  "Remote pilot responsibilities": "遥控飞行员的职责",
  "Airspace and requirements": "空域与要求",
  "Airspace classification and operating requirements": "空域分类与运行要求",
  "Special use airspace": "特殊用途空域",
  "Authorization via LAANC": "通过 LAANC 获得授权",
  "Weather and performance": "气象与性能",
  "Aviation weather sources": "航空气象信息来源",
  "Effects of weather on small unmanned aircraft performance":
    "天气对小型无人机性能的影响",
  "Loading and center of gravity": "装载与重心",
  "Determining aircraft performance": "确定航空器性能",
  "Radio communication procedures": "无线电通信程序",
  "Physiological effects of drugs and alcohol": "药物和酒精的生理影响",
  "Aeronautical decision-making and judgment": "航空决策与判断",
  "Maintenance and preflight inspection procedures": "维护与飞行前检查程序",
  "Study Guide Preview": "学习指南预览",
  "FAA Remote Pilot Study Guide PDF": "FAA 遥控飞行员学习指南 PDF",
  "Your account could not be loaded. You are still signed in.":
    "无法加载您的账户。您仍处于登录状态。",

  "Password updated. Every other device is signed out.":
    "密码已更改。其他所有设备均已退出登录。",
  "You sign in with Google, so there is no password to change here.":
    "您使用 Google 登录，因此这里没有可更改的密码。",

  // What the server answers, word for word
  "This account signs in with Google and has no password":
    "此账户使用 Google 登录，没有密码",
  "Username or email already exists": "用户名或电子邮箱已被使用",
  "Username is already taken": "用户名已被使用",
  "Enter a valid email address": "请输入有效的电子邮箱地址",
  "Current password is incorrect": "当前密码不正确",
  "Username must be at most 30 characters long": "用户名最多 30 个字符",
  "Username cannot contain @. It is shown to everyone in the standings":
    "用户名不能包含 @，因为所有人都能在排行榜上看到",
  "Username contains a character that cannot be used":
    "用户名包含不允许使用的字符",
  "Shown to everyone in the standings": "所有人都能在排行榜上看到",
  "Username must be at least 3 characters long": "用户名至少需要 3 个字符",
  "Password must be at least 8 characters long": "密码至少需要 8 个字符",
  Pages: "页码",
  "Page {n}": "第 {n} 页",
  "Delete Account": "删除账户",
  "Delete your account?": "删除您的账户吗？",
  "Your account, points, answer history and trail runs are deleted at once. This cannot be undone.":
    "您的账户、分数、答题历史和航线记录会立即删除，无法恢复。",
  "Your email address, to confirm": "输入您的电子邮箱以确认",
  "Your password, to confirm": "输入您的密码以确认",
  "The account could not be deleted. Try again.": "无法删除账户，请重试。",
  "That is not this account's email address": "这不是此账户的电子邮箱地址",
  "This account wrote questions in the bank. An admin has to delete those first":
    "此账户在题库中编写过题目，需要管理员先将其删除",
  "Exam Estimate": "考试估分",
  "One more question before there is an estimate. It needs as many in each area as the real exam asks.":
    "再答一道题即可估分。每个领域的答题数需要达到真实考试的题数。",
  "{n} more questions before there is an estimate. It needs as many in each area as the real exam asks.":
    "再答 {n} 道题即可估分。每个领域的答题数需要达到真实考试的题数。",
  "The exam takes {n}% to pass.": "考试需要 {n}% 才能及格。",
  "From your latest answer to each question, weighted like the real exam. Answers within a day of seeing the same question are left out. Open-book runs count, and can make it read high. It is not a prediction: the FAA's questions are different.":
    "根据您对每道题的最近一次作答，按真实考试的比例加权。看过同一题后一天之内的作答不计入。开卷练习会计入，可能使估分偏高。这不是预测：FAA 的题目与此不同。",
  "{n} of {total} answered": "已答 {n} / {total}",
  "{n} on the exam": "考试中有 {n} 题",
  "Keys: a letter to choose, Enter for the next question":
    "快捷键：按字母选择，按 Enter 进入下一题",
  "Keys: a letter to choose": "快捷键：按字母选择",
  "If you are signed in, questions you have not answered come first.":
    "登录后，您没有答过的题目会优先出现。",
  "Question Bank Covered": "题库覆盖率",
  "{n} of {total}": "{n} / {total}",
  "You have answered every question. A run now starts with those you answered longest ago.":
    "您已答过所有题目。现在的练习会从最久以前答过的题目开始。",
  "There is one you have not answered. It comes first in your next run.":
    "还有一道题没有答过，它会在下次练习中最先出现。",
  "There are {n} you have not answered. They come first in your next run.":
    "还有 {n} 道题没有答过，它们会在下次练习中最先出现。",
  "Page Not Found": "页面不存在",
  "Affiliate links": "推广链接",
  "We may earn a commission if you buy.": "如果您购买，我们可能会获得佣金。",
  Course: "课程",
  Book: "书籍",
  Drone: "无人机",
  Insurance: "保险",
  "View at {merchant}": "前往 {merchant} 查看",
  "An online course for the Part 107 knowledge test.":
    "面向 Part 107 知识考试的在线课程。",
  "A printed question bank and study reference.": "纸质题库和学习参考书。",
};
