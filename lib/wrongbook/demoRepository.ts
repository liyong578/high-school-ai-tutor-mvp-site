import type {
  DemoStudent,
  DemoWrongQuestion,
  MasteryStatus,
  WrongBookRepository
} from "@/lib/wrongbook/types";

const students: DemoStudent[] = [
  { id: "g1-lin", name: "林同学", grade: "高一", className: "高一（3）班", focus: "基础概念与公式条件" },
  { id: "g2-zhang", name: "张同学", grade: "高二", className: "高二物化A班", focus: "章节难点与过程分析" },
  { id: "g3-chen", name: "陈同学", grade: "高三", className: "高三（1）班", focus: "高考综合与易错陷阱" }
];

const questions: DemoWrongQuestion[] = [
  {
    id: "g1-p-01", studentId: "g1-lin", grade: "高一", subject: "物理",
    title: "斜面上的静摩擦力方向", excerpt: "物块静止在倾斜传送带上，判断摩擦力方向及大小。",
    knowledgePoint: "受力分析", mistakeTypes: ["受力分析问题", "条件提取问题"],
    masteryStatus: "待复习", nextReviewLabel: "今天", nextReviewOrder: 0, createdAt: "07-15", priority: 10, visual: "force",
    diagnosis: "把“有接触面”直接等同于摩擦力沿斜面向上，没有先判断物块的运动趋势。",
    correction: "先确定研究对象和相对运动趋势，再判断静摩擦力方向。"
  },
  {
    id: "g1-p-02", studentId: "g1-lin", grade: "高一", subject: "物理",
    title: "匀变速运动图像辨析", excerpt: "根据 v-t 图像判断位移、加速度和运动方向。",
    knowledgePoint: "运动图像", mistakeTypes: ["图表趋势理解错误", "坐标轴含义误读"],
    masteryStatus: "未掌握", nextReviewLabel: "今天", nextReviewOrder: 0, createdAt: "07-14", priority: 9, visual: "curve",
    diagnosis: "把图线位于时间轴下方误认为速度大小减小，混淆了速度正负和大小变化。",
    correction: "先读纵轴物理量，再分别判断方向、大小和斜率。"
  },
  {
    id: "g1-c-01", studentId: "g1-lin", grade: "高一", subject: "化学",
    title: "离子反应能否共存", excerpt: "判断给定离子组在无色溶液中能否大量共存。",
    knowledgePoint: "离子反应", mistakeTypes: ["审题提取问题", "物质性质混淆"],
    masteryStatus: "待复习", nextReviewLabel: "明天", nextReviewOrder: 1, createdAt: "07-13", priority: 8, visual: "reaction",
    diagnosis: "漏看“无色溶液”限制，并且没有逐对检查沉淀、气体和弱电解质。",
    correction: "先圈出溶液条件，再按反应类型逐项排除。"
  },
  {
    id: "g1-c-02", studentId: "g1-lin", grade: "高一", subject: "化学",
    title: "氧化还原反应判断", excerpt: "比较反应前后元素化合价并判断氧化剂。",
    knowledgePoint: "氧化还原", mistakeTypes: ["概念混淆"],
    masteryStatus: "已练会", nextReviewLabel: "7天后", nextReviewOrder: 7, createdAt: "07-11", priority: 3, visual: "particle",
    diagnosis: "把含氧物质直接判断为氧化剂，没有依据化合价变化。",
    correction: "氧化剂必须在反应中得到电子、化合价降低。"
  },
  {
    id: "g1-p-03", studentId: "g1-lin", grade: "高一", subject: "物理",
    title: "牛顿第二定律整体法", excerpt: "两物块一起加速，求接触面作用力。",
    knowledgePoint: "牛顿运动定律", mistakeTypes: ["模型建立问题", "公式使用问题"],
    masteryStatus: "已练会", nextReviewLabel: "14天后", nextReviewOrder: 14, createdAt: "07-10", priority: 2, visual: "force",
    diagnosis: "没有区分整体研究对象和单个物块研究对象。",
    correction: "先用整体求加速度，再隔离目标物块求内力。"
  },

  {
    id: "g2-p-01", studentId: "g2-zhang", grade: "高二", subject: "物理",
    title: "带电小球平衡问题", excerpt: "两带电小球由轻绳悬挂，比较质量、受力与电荷关系。",
    knowledgePoint: "电场力与平衡", mistakeTypes: ["受力分析问题", "模型建立问题"],
    masteryStatus: "未掌握", nextReviewLabel: "今天", nextReviewOrder: 0, createdAt: "07-15", priority: 10, visual: "force",
    diagnosis: "把绳子角度直接对应库仑力大小，忽略相互作用力大小相等。",
    correction: "分别受力后建立平衡关系，库仑力先由牛顿第三定律确定。"
  },
  {
    id: "g2-p-02", studentId: "g2-zhang", grade: "高二", subject: "物理",
    title: "含电表的动态电路", excerpt: "滑动变阻器移动时判断电流表、电压表示数变化。",
    knowledgePoint: "闭合电路欧姆定律", mistakeTypes: ["电路连接关系误读", "过程分析问题"],
    masteryStatus: "待复习", nextReviewLabel: "今天", nextReviewOrder: 0, createdAt: "07-14", priority: 9, visual: "circuit",
    diagnosis: "先判断局部电流，未从总电阻变化开始分析干路电流和路端电压。",
    correction: "按总电阻、总电流、路端电压、支路电流的顺序分析。"
  },
  {
    id: "g2-c-01", studentId: "g2-zhang", grade: "高二", subject: "化学",
    title: "化学平衡移动", excerpt: "改变温度和压强后判断平衡移动与转化率。",
    knowledgePoint: "化学平衡", mistakeTypes: ["反应条件判断", "概念混淆"],
    masteryStatus: "待复习", nextReviewLabel: "明天", nextReviewOrder: 1, createdAt: "07-13", priority: 8, visual: "curve",
    diagnosis: "把反应速率增大和生成物转化率提高混为一谈。",
    correction: "先判断条件对正逆反应速率的影响，再比较最终平衡位置。"
  },
  {
    id: "g2-c-02", studentId: "g2-zhang", grade: "高二", subject: "化学",
    title: "原电池电极判断", excerpt: "根据装置和反应判断正负极、电子方向和电极反应。",
    knowledgePoint: "电化学", mistakeTypes: ["装置结构理解错误", "方程式理解"],
    masteryStatus: "未掌握", nextReviewLabel: "3天后", nextReviewOrder: 3, createdAt: "07-12", priority: 7, visual: "apparatus",
    diagnosis: "只凭金属活泼性判断电极，没有结合电解质和实际反应。",
    correction: "先找氧化反应和还原反应，再确定电子流向与电极名称。"
  },
  {
    id: "g2-p-03", studentId: "g2-zhang", grade: "高二", subject: "物理",
    title: "磁场中的圆周运动", excerpt: "带电粒子进入匀强磁场，判断半径和偏转时间。",
    knowledgePoint: "洛伦兹力", mistakeTypes: ["公式使用问题", "过程分析问题"],
    masteryStatus: "已练会", nextReviewLabel: "7天后", nextReviewOrder: 7, createdAt: "07-10", priority: 3, visual: "curve",
    diagnosis: "半径公式使用正确，但没有根据几何关系确定圆心角。",
    correction: "动力学求半径，几何关系求圆心角，最后计算时间。"
  },

  {
    id: "g3-p-01", studentId: "g3-chen", grade: "高三", subject: "物理",
    title: "多过程传送带综合题", excerpt: "物块经历加速、共速和相对滑动，求全过程时间与能量。",
    knowledgePoint: "多过程动力学", mistakeTypes: ["过程分析问题", "条件提取问题"],
    masteryStatus: "未掌握", nextReviewLabel: "今天", nextReviewOrder: 0, createdAt: "07-15", priority: 10, visual: "curve",
    diagnosis: "没有按速度关系划分过程，导致同一加速度公式贯穿全程。",
    correction: "先画速度变化草图，以共速和到达边界作为分段节点。"
  },
  {
    id: "g3-p-02", studentId: "g3-chen", grade: "高三", subject: "物理",
    title: "电磁感应双杆模型", excerpt: "两金属棒在导轨上运动，分析电流、安培力和能量。",
    knowledgePoint: "电磁感应", mistakeTypes: ["模型建立问题", "过程分析问题"],
    masteryStatus: "待复习", nextReviewLabel: "明天", nextReviewOrder: 1, createdAt: "07-14", priority: 9, visual: "circuit",
    diagnosis: "只分析单根导体棒，漏掉回路电流对另一根棒运动状态的反馈。",
    correction: "先确定完整回路，再分别列两根棒的动力学方程和能量关系。"
  },
  {
    id: "g3-c-01", studentId: "g3-chen", grade: "高三", subject: "化学",
    title: "实验流程与除杂顺序", excerpt: "根据制备流程选择试剂、操作和杂质去除顺序。",
    knowledgePoint: "化学实验流程", mistakeTypes: ["实验现象理解", "审题提取问题"],
    masteryStatus: "未掌握", nextReviewLabel: "今天", nextReviewOrder: 0, createdAt: "07-13", priority: 9, visual: "apparatus",
    diagnosis: "逐步判断试剂作用时没有回看后续步骤，造成新杂质无法去除。",
    correction: "每一步同时检查目标杂质、引入杂质和后续可处理性。"
  },
  {
    id: "g3-c-02", studentId: "g3-chen", grade: "高三", subject: "化学",
    title: "滴定曲线关键点", excerpt: "根据酸碱滴定曲线判断浓度、离子关系和指示剂。",
    knowledgePoint: "水溶液平衡", mistakeTypes: ["坐标轴含义误读", "守恒关系问题"],
    masteryStatus: "待复习", nextReviewLabel: "3天后", nextReviewOrder: 3, createdAt: "07-12", priority: 8, visual: "curve",
    diagnosis: "将中性点当作滴定终点，并忽略电荷守恒与物料守恒。",
    correction: "先识别横纵轴和反应阶段，再在关键点列守恒关系。"
  },
  {
    id: "g3-c-03", studentId: "g3-chen", grade: "高三", subject: "化学",
    title: "有机合成路线推断", excerpt: "根据分子式、反应条件和转化关系推断结构。",
    knowledgePoint: "有机合成", mistakeTypes: ["反应条件判断", "物质性质混淆"],
    masteryStatus: "已练会", nextReviewLabel: "14天后", nextReviewOrder: 14, createdAt: "07-09", priority: 3, visual: "reaction",
    diagnosis: "只根据产物官能团倒推一步，未检查碳骨架和反应条件。",
    correction: "先锁定碳骨架，再用反应条件判断官能团转化。"
  }
];

export const demoWrongBookRepository: WrongBookRepository = {
  getStudents() {
    return students.map((student) => ({ ...student }));
  },
  getQuestions(studentId) {
    return questions
      .filter((question) => question.studentId === studentId)
      .map((question) => ({ ...question, mistakeTypes: [...question.mistakeTypes] }));
  },
  updateMasteryStatus(currentQuestions, questionId, status: MasteryStatus) {
    return currentQuestions.map((question) =>
      question.id === questionId
        ? {
            ...question,
            masteryStatus: status,
            nextReviewLabel: status === "已练会" ? "14天后" : status === "待复习" ? "明天" : "今天",
            nextReviewOrder: status === "已练会" ? 14 : status === "待复习" ? 1 : 0
          }
        : question
    );
  }
};
