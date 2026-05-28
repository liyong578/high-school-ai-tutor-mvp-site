import type { PracticeQuestion, StudyReport, Subject } from "@/lib/types";

export function mockReport(subject: Subject, chapter = "不确定"): StudyReport {
  const isChemistry = subject === "chemistry";
  const tags = isChemistry ? ["平衡移动判断错误", "条件变化忽略"] : ["公式套错", "正负号错误", "电场/磁场方向错误"];

  return {
    topicCard: {
      subject: isChemistry ? "化学" : "物理",
      chapter: chapter === "不确定" ? (isChemistry ? "化学平衡" : "电场") : chapter,
      knowledgePoints: isChemistry ? ["平衡移动", "浓度变化", "勒夏特列原理"] : ["电场力做功", "电势差", "动能定理"],
      difficulty: "中等"
    },
    choiceAnswer: isChemistry ? chemistryChoiceAnswer() : physicsChoiceAnswer(),
    conceptCard: isChemistry
      ? {
          oneSentence: "平衡移动是体系受改变后，反应朝减弱这种改变的方向调整。",
          lifeAnalogy: "像队伍一边突然变挤，系统会重新分配，让拥挤缓和一些。",
          formulaMeaning: "Q 与 K 比较：Q < K 正向进行，Q > K 逆向进行，Q = K 达到平衡。",
          commonMistakes: ["把反应速率变快误认为平衡一定移动", "只看某一种物质，不看整体条件变化"],
          examFocus: "常考改变浓度、压强、温度后，判断平衡移动方向和各量变化。"
        }
      : {
          oneSentence: "电场力做功主要看电荷量和电势差，不看具体路径。",
          lifeAnalogy: "像从高处滑到低处，重力做功看高度差，不看路怎么绕。",
          formulaMeaning: "W = qU，表示电场力做功等于电荷量乘两点间电势差。",
          commonMistakes: ["把电场强度 E 和电势差 U 混为一谈", "忘记电荷正负会影响方向判断"],
          examFocus: "常考带电粒子在电场中的加速、减速和能量转化。"
        },
    solutionSteps: isChemistry
      ? buildSteps("先圈出题目改变了什么：浓度、压强、温度还是催化剂。", "判断是平衡移动，还是只考反应速率变化。", "用勒夏特列原理，或用 Q、K 比较判断方向。", "写出改变后 Q 的变化，再和 K 比较。", "先看条件改变，再看体系如何减弱改变。")
      : buildSteps("找电荷量、电势差、初末速度，以及是否忽略重力。", "看到电势差和速度变化，优先想到电场力做功与动能定理。", "用 W = qU 和 W = ΔEk 建立联系。", "把电场力做功代入动能变化，注意正负号和单位。", "电场加速类题：先看能量变化，再决定是否需要运动学公式。"),
    errorDiagnosis: isChemistry
      ? {
          tags,
          reason: "你可能把速率变化和平衡移动混在一起，没有先判断改变的是哪一个条件。",
          correctUnderstanding: "催化剂只改变达到平衡的快慢，不改变平衡常数和平衡位置。",
          fixMethod: "下次先写“条件变化是什么”，再判断这个变化会不会改变 Q 或 K。"
        }
      : {
          tags,
          reason: "你可能直接套 E = U / d，却没有先判断题目真正考的是做功和能量变化。",
          correctUnderstanding: "电场力做功由 W = qU 描述，路径和板间距离不是每题都需要。",
          fixMethod: "下次遇到速度变化，先写动能定理；遇到电势差，再写 W = qU。"
        },
    practiceQuestions: isChemistry ? chemistryPractice(tags) : physicsPractice(tags),
    practiceSummary: {
      completedCount: 0,
      correctCount: 0,
      remainingMistakeTags: tags,
      nextRecommendation: "先完成三道同类题陪练，再回看仍然出错的概念卡。"
    },
    reviewAdvice: {
      weakPoint: isChemistry ? "平衡移动与速率变化的区别" : "电场力做功与电势能变化",
      nextStep: isChemistry ? "先复习 Q、K 比较，再做 3 道条件改变类判断题。" : "先复习 W = qU 与动能定理，再做 3 道正负电荷电势能判断题。",
      trainingDirection: isChemistry ? "重点练浓度变化、催化剂、温度变化三类判断题。" : "重点练电场力做功、正负电荷方向判断、能量转化类题。",
      parentSummary: isChemistry
        ? "本题暴露出孩子对【平衡移动与速率变化】区分不稳，建议先完成 3 道条件改变后的平衡方向陪练题。"
        : "本题暴露出孩子对【电场力做功与电势能变化】理解不稳，建议先完成 3 道正负电荷电势能陪练题。"
    }
  };
}

function physicsChoiceAnswer() {
  return {
    correctOption: "C" as const,
    correctContent: "电场力做功等于电荷量与两点间电势差的乘积，并可用动能定理判断速度变化。",
    reason: "本题关键是把电场力做功和动能变化联系起来。C 同时抓住 W = qU 和 W = ΔEk，符合题干条件。",
    optionAnalysis: {
      A: "错误。只看电场强度，忽略了电势差和能量变化。",
      B: "错误。把路径长度当成决定做功的唯一因素。",
      C: "正确。电场力做功由 qU 决定，并对应动能变化。",
      D: "错误。没有处理电荷正负对方向和能量变化的影响。"
    },
    commonTrap: "最容易误选 A，因为看到电场题就急着套 E = U/d。"
  };
}

function chemistryChoiceAnswer() {
  return {
    correctOption: "B" as const,
    correctContent: "加入催化剂只改变反应速率，不改变平衡常数和平衡位置。",
    reason: "催化剂同时加快正、逆反应速率，不能改变平衡状态。题目问平衡移动而不是快慢，所以选 B。",
    optionAnalysis: {
      A: "错误。催化剂不会让平衡一定向正反应方向移动。",
      B: "正确。催化剂只影响速率，不改变平衡常数和平衡位置。",
      C: "错误。温度不变时，平衡常数不因催化剂改变。",
      D: "错误。把速率变化误当成了平衡移动。"
    },
    commonTrap: "最容易误选 D，因为看到“反应变快”就以为平衡发生移动。"
  };
}

function buildSteps(one: string, two: string, three: string, four: string, five: string) {
  return [
    { name: "Step 1 找条件", content: one },
    { name: "Step 2 判断考点", content: two },
    { name: "Step 3 选择方法", content: three },
    { name: "Step 4 列式/推理", content: four },
    { name: "Step 5 总结套路", content: five }
  ];
}

function physicsPractice(tags: string[]): PracticeQuestion[] {
  return [
    { id: "basic-1", level: "basic", title: "基础巩固题", purpose: "确认你是否理解 W = qU 和动能变化的关系。", question: "一个电荷量为 +q 的粒子从 A 点移动到 B 点，A、B 间电势差为 UAB。若只受电场力，电场力做功是多少？动能如何变化？", expectedAnswer: "W = qUAB；若 W > 0，动能增大；若 W < 0，动能减小。", solution: "电场力做功直接看电荷量和电势差，W = qUAB。再用动能定理 W = ΔEk 判断动能变化。", hintLevel1: "先写电场力做功公式。", hintLevel2: "再把 W 和 ΔEk 联系起来。", commonTrap: "不要先套 E = U/d，题目没有要求电场强度。", relatedMistakeTag: tags[0] },
    { id: "similar-1", level: "similar", title: "同难度变式题", purpose: "把原题方法迁移到正负电荷和速度变化判断。", question: "一带负电粒子从低电势点 P 运动到高电势点 Q，只受电场力。判断电场力做功正负，并说明粒子动能如何变化。", expectedAnswer: "电场力做正功，动能增大。", solution: "负电荷的电势能 Ep = qφ。低电势到高电势时，负电荷电势能降低，电场力做正功，因此动能增大。", hintLevel1: "负电荷的判断方向和正电荷相反。", hintLevel2: "可以先看电势能变化，再用能量守恒判断动能。", commonTrap: "最容易把负电荷按正电荷规则判断。", relatedMistakeTag: tags[1] || tags[0] },
    { id: "trap-1", level: "trap", title: "易错陷阱题", purpose: "专门检查你是否还会把路径、电场强度和电势差混在一起。", question: "同一电场中，带电粒子分别沿路径 1 和路径 2 从 A 到 B。两条路径长度不同。若粒子电荷量相同，比较两次电场力做功是否相同，并说明理由。", expectedAnswer: "相同。电场力做功只与电荷量和 A、B 两点电势差有关，与路径无关。", solution: "静电力是保守力，W = qUAB。起点和终点相同，电势差相同，所以做功相同。", hintLevel1: "想一想电场力做功是否和路径有关。", hintLevel2: "用 W = qUAB 判断。", commonTrap: "看到路径长度不同就以为做功不同。", relatedMistakeTag: tags[2] || tags[0] }
  ];
}

function chemistryPractice(tags: string[]): PracticeQuestion[] {
  return [
    { id: "basic-1", level: "basic", title: "基础巩固题", purpose: "确认你是否能区分速率变化和平衡移动。", question: "某可逆反应达到平衡后，保持温度不变，加入催化剂。平衡常数、平衡位置、达到平衡的时间分别如何变化？", expectedAnswer: "平衡常数不变，平衡位置不移动，达到平衡的时间缩短。", solution: "催化剂同时降低正、逆反应活化能，只改变速率，不改变 K，也不改变平衡位置。", hintLevel1: "先判断催化剂改变的是速率还是 K。", hintLevel2: "温度不变时 K 不变。", commonTrap: "把反应变快误判为平衡移动。", relatedMistakeTag: tags[0] },
    { id: "similar-1", level: "similar", title: "同难度变式题", purpose: "在浓度变化情境中迁移 Q 与 K 判断。", question: "反应 N2O4(g) ⇌ 2NO2(g) 达平衡后，恒温下向容器中加入 NO2。平衡如何移动？NO2 的物质的量最终一定比加入前大吗？", expectedAnswer: "平衡向逆反应方向移动；NO2 最终通常仍比加入前大，但会小于刚加入瞬间。", solution: "加入生成物使 Q 增大，Q > K，反应逆向进行消耗部分 NO2。", hintLevel1: "加入的是反应物还是生成物？", hintLevel2: "比较 Q 和 K 的变化。", commonTrap: "误以为逆向移动就会把加入的 NO2 全部消耗掉。", relatedMistakeTag: tags[1] || tags[0] },
    { id: "trap-1", level: "trap", title: "易错陷阱题", purpose: "专门检查你是否会把压强、浓度和速率混为一谈。", question: "恒温下，对反应 2SO2(g)+O2(g)⇌2SO3(g) 的平衡体系压缩体积。平衡如何移动？正逆反应速率如何变化？", expectedAnswer: "平衡向气体分子数减少的正反应方向移动；正、逆反应速率都增大。", solution: "压缩体积使各气体浓度增大，速率都增大；平衡移动方向看气体分子数，向分子数少的一侧移动。", hintLevel1: "速率变化和平衡移动方向要分开答。", hintLevel2: "比较反应前后气体分子数。", commonTrap: "只答速率增大，漏掉平衡移动方向。", relatedMistakeTag: tags[0] }
  ];
}
