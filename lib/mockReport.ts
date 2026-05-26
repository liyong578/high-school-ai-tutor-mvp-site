import type { StudyReport, Subject } from "@/lib/types";

export function mockReport(subject: Subject, chapter = "不确定"): StudyReport {
  if (subject === "chemistry") {
    return {
      topicCard: {
        subject: "化学",
        chapter: chapter === "不确定" ? "化学平衡" : chapter,
        knowledgePoints: ["平衡移动", "浓度变化", "勒夏特列原理"],
        difficulty: "中等"
      },
      conceptCard: {
        oneSentence: "平衡移动就是体系受到改变后，反应会朝减弱这种改变的方向调整。",
        lifeAnalogy: "像队伍一边突然变挤，系统会重新分配，让拥挤程度缓和一些。",
        formulaMeaning: "Q 与 K 比较：Q < K 正向进行，Q > K 逆向进行，Q = K 达到平衡。",
        commonMistakes: ["把反应速率变快误认为平衡一定移动", "只看某一种物质，不看整体条件变化"],
        examFocus: "常考改变浓度、压强、温度后，判断平衡移动方向和各量变化。"
      },
      solutionSteps: [
        { name: "Step 1 找条件", content: "先圈出题目改变了什么：浓度、压强、温度还是催化剂。" },
        { name: "Step 2 判断考点", content: "判断是平衡移动，还是只考反应速率变化。" },
        { name: "Step 3 选择方法", content: "用勒夏特列原理，或用 Q、K 比较判断方向。" },
        { name: "Step 4 列式/推理", content: "写出改变后 Q 的变化，再和 K 比较。" },
        { name: "Step 5 总结套路", content: "先看条件改变，再看体系如何减弱改变，最后判断量的变化。" }
      ],
      errorDiagnosis: {
        tags: ["平衡移动判断错误", "条件变化忽略"],
        reason: "你可能把速率变化和平衡移动混在一起，没有先判断改变的是哪一个条件。",
        correctUnderstanding: "催化剂只改变达到平衡的快慢，不改变平衡常数和平衡位置。",
        fixMethod: "下次先写“条件变化是什么”，再判断这个变化会让 Q 怎么变。"
      },
      practiceQuestions: [
        { type: "基础巩固题", question: "某可逆反应达到平衡后，增大反应物浓度，平衡如何移动？", hint: "反应物变多，体系会消耗增加的反应物。", answer: "平衡向正反应方向移动。", commonTrap: "不要只说速率变快，要说明平衡方向。" },
        { type: "变式训练题", question: "恒温下，向平衡体系中加入催化剂，平衡常数和平衡位置如何变化？", hint: "催化剂同时加快正、逆反应速率。", answer: "平衡常数不变，平衡位置不移动。", commonTrap: "催化剂不改变平衡转化率。" },
        { type: "易错陷阱题", question: "若 Q 大于 K，反应会向哪个方向进行？", hint: "Q 偏大说明生成物相对过多。", answer: "反应向逆反应方向进行，直到 Q = K。", commonTrap: "Q 和 K 的比较方向容易反。" }
      ],
      reviewAdvice: {
        weakPoint: "平衡移动与速率变化的区别",
        nextStep: "先复习 Q、K 比较，再做 3 道条件改变类判断题。",
        trainingDirection: "重点练浓度变化、催化剂、温度变化三类判断题。",
        parentSummary: "本题暴露出孩子对【平衡移动与速率变化】区分不稳，建议先练 3 道条件改变后的平衡方向判断题。"
      }
    };
  }

  return {
    topicCard: {
      subject: "物理",
      chapter: chapter === "不确定" ? "电场" : chapter,
      knowledgePoints: ["电场力做功", "电势差", "动能定理"],
      difficulty: "中等"
    },
    conceptCard: {
      oneSentence: "电场力做功主要看电荷量和电势差，不看具体路径。",
      lifeAnalogy: "像从高处滑到低处，重力做功看高度差，不看路怎么绕。",
      formulaMeaning: "W = qU，表示电场力做功等于电荷量乘两点间电势差。",
      commonMistakes: ["把电场强度 E 和电势差 U 混为一谈", "忘记电荷正负会影响方向判断"],
      examFocus: "常考带电粒子在电场中的加速、减速和能量转化。"
    },
    solutionSteps: [
      { name: "Step 1 找条件", content: "找电荷量、电势差、初末速度，以及是否忽略重力。" },
      { name: "Step 2 判断考点", content: "看到电势差和速度变化，优先想到电场力做功与动能定理。" },
      { name: "Step 3 选择方法", content: "用 W = qU 和 W = ΔEk 建立联系。" },
      { name: "Step 4 列式/推理", content: "把电场力做功代入动能变化，注意正负号和单位。" },
      { name: "Step 5 总结套路", content: "电场加速类题：先看能量变化，再决定是否需要运动学公式。" }
    ],
    errorDiagnosis: {
      tags: ["公式套错", "正负号错误", "电场/磁场方向错误"],
      reason: "你可能直接套 E = U / d，却没有先判断题目真正考的是做功和能量变化。",
      correctUnderstanding: "电场力做功由 W = qU 描述，路径和板间距离不是每题都需要。",
      fixMethod: "下次遇到速度变化，先写动能定理；遇到电势差，再写 W = qU。"
    },
    practiceQuestions: [
      { type: "基础巩固题", question: "一个带正电粒子从电势高处运动到电势低处，电场力做正功还是负功？", hint: "正电荷受力方向沿电势降低方向。", answer: "电场力做正功，粒子动能增大。", commonTrap: "不要只看电势高低，要结合电荷正负。" },
      { type: "变式训练题", question: "电荷量为 q 的粒子经过电势差 U 的电场，电场力做功是多少？", hint: "直接使用电场力做功公式。", answer: "W = qU，符号由 q 和 U 的取值共同决定。", commonTrap: "把 U 写成 Ed 前要确认是否为匀强电场。" },
      { type: "易错陷阱题", question: "负电荷从低电势点运动到高电势点，电场力做功正负如何判断？", hint: "负电荷受力方向与电场方向相反。", answer: "需要结合移动方向与受力方向判断，不能只凭电势高低下结论。", commonTrap: "负电荷的电势能变化判断最容易和正电荷混淆。" }
    ],
    reviewAdvice: {
      weakPoint: "电场力做功与电势能变化",
      nextStep: "先复习 W = qU 与动能定理，再做 3 道正负电荷电势能判断题。",
      trainingDirection: "重点练电场力做功、正负电荷方向判断、能量转化类题。",
      parentSummary: "本题暴露出孩子对【电场力做功与电势能变化】理解不稳，建议先练 3 道正负电荷电势能判断题。"
    }
  };
}
