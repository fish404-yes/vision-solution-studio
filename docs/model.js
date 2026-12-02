"use strict";

const Studio = (() => {
  const statuses = ["草稿", "需求待确认", "设计中", "待技术讨论", "待客户确认", "已确认", "已作废"];
  const certainty = ["未提供", "已确认", "初步估计", "待客户确认"];
  const requirements = ["客户项目名称", "产品名称", "产品材质", "产品尺寸", "检测或定位目标", "检测精度", "重复定位精度", "设备节拍", "产品运动方式", "安装空间", "相机安装位置", "PLC 和机械手信息", "现有设备条件"];
  const sections = ["项目背景及需求", "客户技术指标", "整体视觉系统架构", "硬件选型方案", "光学成像设计", "算法处理流程", "标定及坐标转换", "PLC 与机械手通讯", "异常处理机制", "技术风险分析", "测试验收方案", "项目实施计划"];
  const tabs = ["概况", "需求分析", "系统架构", "硬件配置", "光学设计", "算法流程", "标定坐标", "PLC 通讯", "异常处理", "技术风险", "测试验收", "实施计划"];
  const meetingFields = ["客户问题", "技术争议点", "客户确认的参数", "待确认事项", "讨论结论", "后续行动", "责任人"];
  const verificationStates = ["现场待验证", "已验证", "验证未通过"];
  const topology = {
    architecture: ["相机", "镜头", "光源", "产品", "机械手", "PLC", "传送机构", "检测工位", "视觉控制器"],
    algorithm: ["图像采集", "ROI", "图像预处理", "边缘提取", "模板匹配", "圆拟合", "双Mark定位", "角度计算", "坐标转换", "缺陷检测", "OCR", "OK/NG判断", "数据输出"],
    coordinates: ["像素坐标系", "相机坐标系", "机械手基坐标系", "TCP坐标系", "工件坐标系"],
    communication: ["PLC触发", "相机采图", "OK/NG输出", "坐标数据回传", "机械手执行", "握手确认", "超时处理", "异常复位"]
  };
  const graphNames = {architecture:"视觉系统架构", algorithm:"算法处理流程", coordinates:"坐标关系", communication:"PLC 通讯流程"};
  const architectureTypes = ["单相机视觉系统","双相机视觉系统","多相机检测系统","机械手视觉引导系统","外观缺陷检测系统","尺寸测量系统"];
  const lights = ["环形光", "同轴光", "低角度暗场", "条形光", "背光", "面光源"];
  const riskTypes = ["光学成像", "算法识别", "精度", "机械结构", "通讯", "节拍", "产品批次差异"];
  const calibration = ["九点标定", "十二点标定", "手眼标定", "旋转中心标定", "双相机坐标转换"];
  const opticsInputs = ["fovX","fovY","pxX","pxY","sensorX","wd","focalKnown","feature","samples","nearWD","farWD","minWD","maxWD","dof","mount"];
  const tableDefs = {
    hardware: [["name","设备名称"],["brand","品牌"],["model","型号"],["qty","数量"],["spec","关键参数"],["why","选型理由"],["alternate","备选方案"]],
    lightRows: [["kind","光源",lights],["setup","布置与参数"],["result","观察结果"],["decision","结论"]],
    calibrationRows: [["method","标定方法",calibration],["direction","坐标转换方向"],["matrix","矩阵定义与单位"],["procedure","实施过程"],["test","验证过程"]],
    sequence: [["from","发送方"],["to","接收方"],["signal","信号／数据"],["condition","触发条件／握手"],["timeout","超时／异常"]],
    exceptions: [["fault","异常类型"],["detect","检测条件"],["action","处理与互锁"],["reset","复位和重试条件"]],
    risks: [["kind","风险类别",riskTypes],["level","等级",["待评估","高","中","低"]],["impact","风险及影响"],["mitigation","应对措施"],["test","验证方法"]],
    acceptance: [["item","测试项目"],["method","方法及样本"],["criterion","通过标准"],["evidence","责任人／记录"],["verification","验证状态",verificationStates]],
    plan: [["stage","阶段"],["work","实施内容"],["owner","责任方"],["gate","里程碑／交付"]]
  };
  const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)), n=>n.toString(16)).join("-");
  const now = () => new Date().toISOString();
  const clone = value => structuredClone(value);
  const node = (type, label, x, y, detail = "", input = "", output = "", basis = "") => ({id:uid(), type,label,x,y,detail,input,output,basis,direction:"右"});
  const edge = (from, to, label = "") => ({id:uid(),from:from.id,to:to.id,label});
  const emptyGraph = () => ({nodes:[],edges:[]});
  const base = (title, customer, type) => ({
    id:uid(), title, customer, type, status:"草稿", demo:false, updated:now(), created:now(), revision:0,
    architectureType:architectureTypes[0], notes:sections.map(()=>""), requirements:requirements.map(()=>({value:"",certainty:certainty[0]})),
    graphs:Object.fromEntries(Object.keys(topology).map(key=>[key,emptyGraph()])),
    optics:Object.fromEntries(opticsInputs.map(key=>[key,""])),
    images:[], records:[], versions:[], ...Object.fromEntries(Object.keys(tableDefs).map(key=>[key,[]]))
  });
  const templateNames = ["双相机对位贴合", "视觉引导抓取", "外观缺陷检测", "尺寸测量", "读码与字符识别"];
  const stationNames = ["抓取位", "下相机检测位", "贴合位"];
  const defaultStations = () => [
    {camera:"随末端的上相机", capture:"1 帧 · 2 个 Mark", purpose:"确定抓取位工件姿态"},
    {camera:"固定下相机", capture:"1 帧 · 2 个 Mark", purpose:"校正夹具持件偏差"},
    {camera:"随末端的上相机", capture:"2 帧 · 每帧 1 个 Mark", purpose:"统一坐标后计算托盘姿态"}
  ];
  const templateInfo = [
    [1,"围绕抓取位、下相机检测位和贴合位设计双 Mark 定位与贴合补偿。","工件及托盘的平面位姿 X、Y、R",["双Mark定位","角度计算","坐标转换"]],
    [3,"根据抓取面和工件姿态规划拍照、坐标映射和抓取验证。","工件位置、角度及抓取可行性",["模板匹配","角度计算","坐标转换"]],
    [4,"以缺陷样件驱动打光试验，设计缺陷判定和误判漏判验证。","缺陷类别、最小尺寸及允许漏检率",["图像预处理","缺陷检测"]],
    [5,"明确尺寸和公差基准，验证标定、边缘稳定性和测量重复性。","关键尺寸、公差和测量系统重复性",["边缘提取","圆拟合","坐标转换"]],
    [0,"建立读码或字符识别流程，验证字符质量、可读性和异常分流。","码制、字符规则及通过率",["图像预处理","OCR"]]
  ];
  function makeTemplate(title, customer, type) {
    const p = base(title, customer, type);
    const config = templateInfo[templateNames.indexOf(type)];
    if (!config) return p;
    p.architectureType = architectureTypes[config[0]];
    if (type===templateNames[0]) p.stations=defaultStations();
    p.notes[0] = config[1];
    p.requirements[4] = {value:config[2],certainty:"待客户确认"};
    const names = ["图像采集","ROI",...config[3],"OK/NG判断","数据输出"];
    p.graphs.algorithm.nodes = names.map((name,i)=>node(name,name,34+(i%4)*207,40+Math.floor(i/4)*126));
    p.graphs.algorithm.edges = p.graphs.algorithm.nodes.slice(1).map((n,i)=>edge(p.graphs.algorithm.nodes[i],n));
    const devices = [node("相机",type===templateNames[0]?"上相机":"工业相机",34,40),node("产品","待测工件",241,40),node("视觉控制器","视觉控制器",448,40),node("PLC","PLC",655,40)];
    if (config[0] === 1) devices.push(node("相机","固定下相机",34,166));
    if (config[0] === 3 || config[0] === 1) devices.push(node("机械手","机械手",655,166));
    p.graphs.architecture.nodes = devices;
    p.graphs.architecture.edges = [edge(devices[1],devices[0],"成像"),edge(devices[0],devices[2],"图像"),edge(devices[2],devices[3],"结果"),...devices.slice(4).map(n=>n.type==="相机"?edge(n,devices[2],"图像"):edge(devices[3],n,"执行"))];
    p.hardware = devices.filter(n=>n.type!=="产品").map(n=>({name:n.label, qty:"1"}));
    p.risks = [{kind:"光学成像",level:"待评估",impact:"环境光或批次差异使特征对比度波动",mitigation:"开展实物打光试验",test:"覆盖计划批次与极限样件"}];
    return p;
  }
  function demo() {
    const p = makeTemplate("双相机对位贴合｜模拟样例","模拟客户 · 柔性装配线",templateNames[0]);
    p.demo = true;
    p.notes = [
      "本方案用于演示技术工作流。模拟工件由机械手从上料位抓取，经固定下相机校正夹持偏差，再以贴合位托盘的两个 Mark 定位目标。所有数值均为模拟，实际指标需通过客户确认及实物验证。",
      "平面定位采用 X、Y、R。准确度用独立测量系统评估，重复性按同一工况下的离散度评估。两项指标分别保存原始测量记录。",
      "上相机随末端夹具移动，在抓取位采一张双 Mark 图，在贴合位采两张各含一个 Mark 的图。下相机固定于设备机架，朝上拍摄夹具持件的双 Mark。",
      "相机全局快门，优先硬触发。镜头、光源、PLC 及控制软件型号待成像试验和接口联调后确认。",
      "这组输入仅用于抓取位初估。下相机和贴合位应分别用实际安装高度、传感器和视野重算。通过样件梯度测试确认景深和对比度。",
      "三个工位都按物理 Mark 编号计算方向。贴合位两帧先结合各自拍照时的机器人位姿归一到机械手基坐标，再解算托盘姿态。",
      "记 T_A←B 为从 B 到 A 的映射。两帧托盘 Mark 分别以拍照时的 TCP 位姿转换到同一基坐标系。已知夹具持件偏置后，命令位姿取 T_基←目标工件 × (T_TCP←持件)⁻¹。二维按 SE(2) 组合，Z 高度独立验证。",
      "每次任务使用独立序号。结果由 PLC 校验序号、工位、有效标志和坐标范围，接收确认后清除完成状态。",
      "NG、超时和坐标突跳时禁止执行贴合。异常查明并满足设备互锁后再复位。示例仅描述应用流程，设备安全互锁由设备控制系统设计和验证。",
      "先打光，再标定，最后闭环验证。风险依据样件、设备和验证结果持续调整。",
      "下表为模拟验收口径，实测由独立测量系统确认。保留工件编号、批次、原始照片、测量结果和程序版本。",
      "先离线验证，再到装配现场进行握手联调、闭环试贴和最终验收。"
    ];
    ["模拟装配线双相机贴合","带双 Mark 金属片","拉丝金属","80 × 45 mm","定位工件和托盘的 X、Y、R","贴合偏差每轴 ≤ ±0.10 mm（模拟目标）","X、Y 各自的重复定位极差 ≤ 0.08 mm（模拟初稿）","单件 ≤ 3.0 s（模拟目标）","工件由机械手移动，拍照时稳定停位","由现场量测确认","上相机固定于末端夹具，下相机固定于机架","PLC/机械手品牌、PLC 地址及坐标协议待确认","模拟既有装配单元，型号待确认"].forEach((value,i)=>p.requirements[i]={value,certainty:i===9||i===11||i===12?"待客户确认":"初步估计"});
    function graph(key, entries, links) {
      const nodes = entries.map((entry,i)=>node(entry[0],entry[1],32+(i%4)*208,40+Math.floor(i/4)*128,...entry.slice(2)));
      p.graphs[key] = {nodes,edges:links.map(([a,b,label])=>edge(nodes[a],nodes[b],label))};
    }
    graph("architecture", [["相机","上相机","随末端运动"],["检测工位","抓取位","一帧双 Mark"],["检测工位","贴合位","两帧各一个 Mark"],["机械手","机械手与夹具","抓取和贴合"],["相机","固定下相机","朝上拍摄持件"],["光源","工位光源","试验后定型"],["视觉控制器","视觉控制器","位姿计算"],["PLC","PLC","节拍及互锁"]],[[0,1,"拍摄"],[0,2,"拍摄"],[3,0,"随动"],[4,6,"图像"],[5,4,"照明"],[6,7,"握手"]]);
    graph("algorithm", [["图像采集","三工位取像","抓取 1 帧／下相机 1 帧／贴合 2 帧","触发及拍照位姿","带任务号帧","定帧绑定"],["ROI","按 Mark 编号取 ROI","保留异常判定","灰度图","Mark 候选区","工装实测"],["模板匹配","提取两个 Mark","检查置信度和缺失","ROI","像素中心","模板或圆心拟合"],["坐标转换","统一到基坐标","贴合位逐帧转换","像素点及 TCP 位姿","基坐标点（mm）","平面标定和拍照位姿"],["双Mark定位","求 X、Y、R","校验 Mark 顺序与基线","两个共同坐标系的点","中点及 atan2 角度","同名点基准"],["角度计算","姿态补偿","使用刚体变换组合","目标、持件位姿","机器人命令位姿","SE(2) 变换"],["OK/NG判断","校验与互锁","超限或离群为 NG","位姿及置信度","结果状态","验收口径"],["数据输出","回传位姿","带序号与单位","有效结果","X/Y/R 和状态","PLC 协议"]],[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7]]);
    graph("coordinates", [["像素坐标系","上相机像素","u、v（px）"],["相机坐标系","上相机平面","工作平面映射"],["TCP坐标系","夹具 TCP","随机械手移动"],["机械手基坐标系","机械手基坐标","X、Y（mm）／R（°）"],["像素坐标系","下相机像素","u、v（px）"],["相机坐标系","下相机平面","固定在设备机架"],["工件坐标系","持件／托盘基准","同名 Mark 定义原点和轴"]],[[0,1,"平面映射"],[1,2,"手眼"],[2,3,"拍照位姿"],[4,5,"平面映射"],[5,3,"固定外参"],[3,6,"位姿解算"]]);
    graph("communication", [["PLC触发","PLC 下发任务","工位号与 Seq"],["相机采图","视觉应答并采图","锁存任务号"],["OK/NG输出","视觉完成","Done 与 Valid"],["坐标数据回传","PLC 校验结果","序号、范围、单位"],["机械手执行","机器人执行贴合","确认参数与互锁"],["握手确认","确认并清零","允许下一任务"],["超时处理","异常置位","拦截运动"],["异常复位","人工确认复位","清除上次有效数据"]],[[0,1],[1,2],[2,3],[3,4,"OK"],[4,5],[1,6,"超时"],[3,6,"NG"],[6,7]]);
    p.hardware = [
      {name:"上相机",qty:"1",spec:"全局快门；外部触发；工业以太网接口",why:"停位抓取和贴合 Mark 取像",alternate:"根据视野与采样量复核"},
      {name:"固定下相机",qty:"1",spec:"全局快门；外部触发",why:"测量夹持后的位姿偏差",alternate:"以实测视野和遮挡情况选型"},
      {name:"镜头",qty:"2",spec:"焦距、接口与成像圈待选型",why:"按两工位工作距离独立确认",alternate:"评估远心镜头的空间与成本"},
      {name:"光源与控制器",qty:"待试验",spec:"可调亮度；触发模式待确认",why:"稳定两个 Mark 的反差",alternate:"同轴、环形、低角度暗场"},
      {name:"PLC 与视觉控制器",qty:"各 1",spec:"硬触发采集；结果通过工业以太网",why:"任务编号和握手独立于取像电信号",alternate:"协议由客户设备标准确定"}
    ];
    p.optics = {fovX:"100",fovY:"75",pxX:"2448",pxY:"2048",sensorX:"8.45",wd:"180",feature:"0.15",samples:"3",dof:"模拟试验：以样件最高、最低和标称高度做 Z 扫描。固定光圈、曝光和增益，比较 Mark 对比度、位置偏差及识别率，记录通过区间。",mount:"上相机标称 WD 180 mm，机构安装后实测。下相机单独记录 WD。"};
    p.lightRows = [{kind:"同轴光",setup:"正入射，试验时控制过曝",result:"模拟记录，待实物比较",decision:"拟用于平面 Mark"}, {kind:"低角度暗场",setup:"低角度侧入射，按纹路改变方向",result:"模拟记录，边缘显著性待量测",decision:"作为备选"}, {kind:"条形光",setup:"配漫射板，改变角度",result:"模拟记录，反光方向待测",decision:"作为补充试验"}];
    p.calibrationRows = [
      {method:"十二点标定",direction:"下相机像素 → 机械手基坐标平面",matrix:"H_基←下像素；px → mm",procedure:"覆盖视野，记录固定工作平面对应点及采图条件。",test:"使用独立验证点评估残差，复核装夹高度变化。"},
      {method:"手眼标定",direction:"上相机平面 → TCP → 机械手基坐标系",matrix:"T_TCP←上相机、T_基←TCP，旋转按右手约定",procedure:"按已验证的平面或手眼模型记录拍照位姿。",test:"在不同位置拍摄同一固定特征，检查换算后的基坐标一致性。"},
      {method:"旋转中心标定",direction:"TCP 旋转中心 → 持件参考点",matrix:"平面刚体变换，长度用 mm；对外角度用 °",procedure:"选取可观测的物理特征与安全转角，检查采样分布。",test:"用独立角度验证预测位置及漂移。"}
    ];
    p.sequence = [
      {from:"PLC",to:"视觉",signal:"Trigger、Seq、Station",condition:"机械手停稳且视觉空闲；视觉锁存序号",timeout:"采集超时置 Fault"},
      {from:"视觉",to:"PLC",signal:"Busy → Done、OK/NG、Seq、X/Y/R、Valid",condition:"结果一次性写入，再置 Done",timeout:"NG 输出无有效坐标"},
      {from:"PLC",to:"机械手",signal:"执行请求和已验证的位姿",condition:"Seq 匹配且 Valid，坐标范围及互锁通过",timeout:"拒绝超限执行，写报警"},
      {from:"PLC",to:"视觉",signal:"Ack、Reset",condition:"确认本任务接收，完成信号回到空闲",timeout:"复位前清除上次任务缓存"}
    ];
    p.exceptions = [
      {fault:"Mark 缺失或错配",detect:"少于两个有效 Mark 或基线超限",action:"返回 NG，拦截贴合",reset:"检查样件与光学，重新触发"},
      {fault:"任务超时或旧包",detect:"Done 超时，或 Seq 与当前任务不符",action:"保持坐标无效，报警",reset:"请求清零，视觉空闲后重新发起"}
    ];
    p.risks.push({kind:"精度",level:"高",impact:"贴合两次拍照没有逐帧绑定 TCP 位姿，导致托盘角度偏移",mitigation:"每帧绑定当前位姿，先统一坐标再求角度",test:"变更机器人拍照位置，核验同一托盘基准不漂移"},{kind:"产品批次差异",level:"中",impact:"拉丝方向和反光导致误检",mitigation:"覆盖真实批次，记录曝光与光源角度",test:"按批次验证每组识别结果"});
    p.acceptance = [
      {item:"贴合准确度",method:"覆盖 3 个模拟批次，每批 30 件，独立测量贴合偏差",criterion:"每件 X、Y 各 ≤ ±0.10 mm；R 阈值待客户确认",evidence:"视觉／量测记录"},
      {item:"重复定位",method:"同一件、同一条件重复 30 次",criterion:"",requirement:6,evidence:"视觉／原始坐标"},
      {item:"节拍及异常",method:"记录连续 100 个正常循环；插入缺 Mark、断连和超时样本",criterion:"正常循环 ≤ 3.0 s；异常样本均不得发出贴合执行",evidence:"PLC／时间戳和报警日志"}
    ];
    p.plan = [{stage:"样件及打光",work:"验证双 Mark 可见性和工位视野",owner:"视觉、客户",gate:"样件与成像记录"}, {stage:"标定与联调",work:"验证拍照位姿关联和 PLC 握手",owner:"视觉、PLC、机器人",gate:"坐标验证与协议记录"}, {stage:"试运行及验收",work:"按验收表开展测试",owner:"设备、客户",gate:"验收记录及交接"}];
    return withAcceptanceIds(p);
  }

  function calculate(o) {
    const positive = key => Number(o[key]) > 0 && Number.isFinite(Number(o[key])) ? Number(o[key]) : null;
    const ratio = (a,b) => positive(a) && positive(b) ? positive(a)/positive(b) : null;
    const sensor = positive("sensorX"), wd = positive("wd"), known = positive("focalKnown");
    const fovX = positive("fovX") || (sensor&&wd&&known ? sensor*wd/known : null);
    const pxX = positive("pxX"), pxY = positive("pxY");
    const fovY = positive("fovY") || (fovX && pxX && pxY ? fovX * pxY / pxX : null);
    const perX = fovX && pxX ? fovX / pxX : null, perY = fovY && pxY ? fovY / pxY : null;
    const sampling = ratio("feature","samples");
    const requiredPixels = fov => {
      if (!fov || !sampling) return null;
      const pixels = fov * positive("samples") / positive("feature");
      return Number.isSafeInteger(Math.ceil(pixels)) ? Math.ceil(pixels - Number.EPSILON * Math.max(1,pixels)) : null;
    };
    const near=positive("nearWD"), far=positive("farWD"), min=positive("minWD"), max=positive("maxWD");
    const depth = near && far && far>=near ? far-near : null;
    const depthCoverage = depth===null||!min||!max||max<min ? null : min>=near&&max<=far;
    const m = sensor&&fovX ? sensor/fovX : null;
    return {fovX,fovY,perX,perY,sampling,depth,depthCoverage,pxNeedX:requiredPixels(fovX),pxNeedY:requiredPixels(fovY),focal:m&&wd?m*wd:null};
  }
  function checkpoint(p, label) {
    const snapshot = clone({...p, versions:[]});
    delete snapshot.versions;
    p.versions.push({id:uid(),number:p.versions.length+1,date:now(),label,snapshot});
  }
  function copy(p, title, only = null) {
    const next = {...clone(p),id:uid(),title,created:now(),updated:now(),revision:0,status:"草稿",records:[],versions:[]};
    if (!only) return next;
    const fresh = base(title,p.customer,p.type);
    copyModule(fresh,p,only,true);
    fresh.demo = p.demo;
    return fresh;
  }
  function copyModule(target, source, i, detached = false) {
    const fields = [[],["requirements"],["architectureType"],["hardware"],["optics","lightRows","images"],[],["calibrationRows"],["sequence"],["exceptions"],["risks"],["acceptance"],["plan"]];
    const graphs = {2:"architecture",5:"algorithm",6:"coordinates",7:"communication"};
    target.notes[i] = source.notes[i];
    for (const key of fields[i]) target[key] = clone(source[key]);
    if (graphs[i]) target.graphs[graphs[i]] = clone(source.graphs[graphs[i]]);
    if (i===2) target.stations=clone(source.stations);
    if (i===1) {
      for (const row of target.acceptance) if (isRequirement(row.requirement)) row.verification=verificationStates[0];
    }
    if (i===10) {
      target.acceptance.forEach((row,j)=>{
        row.id=uid();
        if (isRequirement(row.requirement) && (detached || source.requirements[row.requirement].value!==target.requirements[row.requirement].value)) {
          row.criterion=acceptanceCriterion(source,source.acceptance[j]);
          delete row.requirement;
        }
        row.verification=verificationStates[0];
      });
    }
  }
  const isRequirement = i => Number.isInteger(i) && i>=0 && i<requirements.length;
  const sectionIndex = i => Number.isInteger(i) && i>=0 && i<sections.length;
  function withAcceptanceIds(p) {
    for (const row of p.acceptance) if (!row.id) row.id=uid();
    return p;
  }
  const acceptanceCriterion = (p,row) => isRequirement(row.requirement) ? p.requirements[row.requirement].value : (row.criterion||"");
  function setRequirement(p,index,value,state=p.requirements[index].certainty) {
    if (p.requirements[index].value!==value) {
      for (const row of p.acceptance) if (row.requirement===index) row.verification=verificationStates[0];
    }
    p.requirements[index]={value,certainty:state};
  }
  function decisionReview(p,record) {
    const change=record.change;
    if (!change) return {record,sections:[record.section]};
    if (!isRequirement(change.requirement)) return {record,error:"请选择关联需求。"};
    const index=change.requirement;
    const requirement=p.requirements[index];
    const matches=p.acceptance.filter(row=>row.requirement===index || change.acceptanceIds.includes(row.id));
    const info={record,requirement,matches,sections:[...new Set([1,record.section,...change.sections,...(matches.length?[10]:[])])].sort((a,b)=>a-b)};
    if (!change.value.trim()) return {...info,error:"请填写变更后的需求值。"};
    if (!record.values[6].trim()) return {...info,error:"请填写决议责任人。"};
    if (change.certainty!=="已确认") return {...info,error:"待确认的决议可以保存，客户确认后才能应用。"};
    if (change.acceptanceIds.some(id=>!matches.some(row=>row.id===id))) return {...info,error:"有验收项已删除或被替换，请重新选择。"};
    if (matches.some(row=>isRequirement(row.requirement) && row.requirement!==index)) return {...info,error:"所选验收项已关联另一条需求，请重新选择。"};
    return info;
  }
  const pendingDecisions = p => p.records.filter(r=>!r.applied && (r.change || r.values[2].trim() || r.values[4].trim())).map(r=>decisionReview(p,r));
  function meetingVersion(p, selected) {
    const review=pendingDecisions(p).filter(item=>!selected || selected.includes(item.record.id));
    if (!review.length) return false;
    const invalid=review.find(item=>item.error);
    if (invalid) throw new Error(invalid.error);
    const seenRequirements=new Set(), seenRows=new Set();
    for (const {record,matches} of review) {
      if (!record.change) continue;
      const index=record.change.requirement;
      if (seenRequirements.has(index) || matches.some(row=>seenRows.has(row.id))) {
        throw new Error("所选决议修改了同一需求或验收项，请分别核对后应用。");
      }
      seenRequirements.add(index);
      for (const row of matches) seenRows.add(row.id);
    }
    checkpoint(p,"会议更新前");
    for (const {record,requirement,matches,sections:affected} of review) {
      if (record.change) {
        const {requirement:index,value,certainty:state}=record.change;
        record.appliedChange={
          before:requirement.value,beforeCertainty:requirement.certainty,sections:affected,
          acceptance:matches.map(row=>({id:row.id,item:row.item||"未命名验收项",method:row.method||"",before:acceptanceCriterion(p,row)}))
        };
        setRequirement(p,index,value.trim(),state);
        for (const row of matches) {
          row.requirement=index;
          row.verification=verificationStates[0];
        }
      } else {
        const entry=[record.values[2]&&"会议确认参数："+record.values[2],record.values[4]&&"会议结论："+record.values[4]].filter(Boolean).join("\n");
        p.notes[record.section]=[p.notes[record.section],entry].filter(Boolean).join("\n\n");
      }
      record.applied = true;
    }
    if (p.status !== "草稿") p.status = "设计中";
    checkpoint(p,"会议结论更新");
    return true;
  }

  function validate(data) {
    const string = x => typeof x==="string";
    const unique = values => new Set(values).size===values.length;
    const stringIds = ids => Array.isArray(ids)&&ids.every(id=>string(id)&&id.length)&&unique(ids);
    const sectionList = list => Array.isArray(list)&&list.every(sectionIndex)&&unique(list);
    const validChange = c => c===undefined || (c && (c.requirement===null||isRequirement(c.requirement))&&string(c.value)&&["待客户确认","已确认"].includes(c.certainty)&&stringIds(c.acceptanceIds)&&sectionList(c.sections));
    const validApplied = c => c===undefined || (c&&string(c.before)&&certainty.includes(c.beforeCertainty)&&sectionList(c.sections)&&Array.isArray(c.acceptance)&&c.acceptance.every(row=>row&&["id","item","method","before"].every(k=>string(row[k]))));
    const graph = g => Array.isArray(g?.nodes) && Array.isArray(g.edges)
      && g.nodes.every(n=>n&&["id","label","type","detail","input","output","basis","direction"].every(k=>string(n[k]))&&Number.isFinite(n.x)&&Number.isFinite(n.y))
      && new Set(g.nodes.map(n=>n.id)).size===g.nodes.length
      && new Set(g.edges.map(e=>e?.id)).size===g.edges.length
      && g.edges.every(e=>e&&string(e.id)&&string(e.label)&&g.nodes.some(n=>n.id===e.from)&&g.nodes.some(n=>n.id===e.to));
    const doc = p => p && ["id","title","customer","type","updated","created","architectureType"].every(k=>string(p[k])) && p.title.trim() && statuses.includes(p.status) && typeof p.demo==="boolean"
      && Number.isInteger(p.revision) && Array.isArray(p.notes) && p.notes.length===sections.length && p.notes.every(string)
      && Array.isArray(p.requirements) && p.requirements.length===requirements.length && p.requirements.every(r=>r&&string(r.value)&&certainty.includes(r.certainty))
      && Object.keys(topology).every(k=>graph(p.graphs?.[k]))
      && p.optics && opticsInputs.every(k=>p.optics[k]===undefined||string(p.optics[k]))
      && Object.keys(tableDefs).every(k=>Array.isArray(p[k])&&p[k].every(row=>row&&tableDefs[k].every(([field])=>row[field]===undefined||string(row[field]))))
      && unique(p.acceptance.filter(row=>row.id!==undefined).map(row=>row.id))
      && p.acceptance.every(r=>(r.id===undefined||(string(r.id)&&r.id.length))&&(r.requirement===undefined||isRequirement(r.requirement))&&(r.verification===undefined||verificationStates.includes(r.verification)))
      && (p.stations===undefined || (Array.isArray(p.stations)&&p.stations.length===stationNames.length&&p.stations.every(s=>s&&["camera","capture","purpose"].every(k=>string(s[k])))))
      && Array.isArray(p.images) && p.images.every(i=>i&&string(i.name)&&string(i.caption)&&string(i.data)&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(i.data))
      && Array.isArray(p.records) && unique(p.records.map(r=>r?.id)) && p.records.every(r=>r&&string(r.id)&&string(r.date)&&sectionIndex(r.section)&&Array.isArray(r.values)&&r.values.length===meetingFields.length&&r.values.every(string)&&typeof r.applied==="boolean"&&validChange(r.change)&&validApplied(r.appliedChange)&&(!r.appliedChange||(r.applied&&r.change&&isRequirement(r.change.requirement))));
    return data?.format==="vision-solution-studio" && data.schema===1 && Array.isArray(data.projects)
      && new Set(data.projects.map(p=>p?.id)).size===data.projects.length
      && data.projects.every(p=>doc(p)&&Array.isArray(p.versions)&&p.versions.every(v=>v&&string(v.id)&&string(v.date)&&string(v.label)&&Number.isInteger(v.number)&&doc(v.snapshot)));
  }
  function open() {
    return new Promise((resolve,reject)=>{
      const request = indexedDB.open("VisionSolutionStudio",1);
      request.onupgradeneeded = ()=>request.result.createObjectStore("projects",{keyPath:"id"});
      request.onsuccess = ()=>resolve(request.result);
      request.onerror = ()=>reject(request.error);
      request.onblocked = ()=>reject(new Error("请关闭其他正在打开本工作台的标签页。"));
    });
  }
  function transact(db, mode, action) {
    return new Promise((resolve,reject)=>{
      const tx = db.transaction("projects",mode);
      let output, conflict;
      tx.oncomplete = ()=>resolve(output);
      tx.onabort = ()=>reject(conflict || tx.error || new Error("本地事务已取消"));
      action(tx.objectStore("projects"), result=>{output=result;}, error=>{conflict=error;tx.abort();});
    });
  }
  function save(db,p,expected) {
    return transact(db,"readwrite",(store,result,abort)=>{
      const get=store.get(p.id);
      get.onsuccess=()=>{
        if ((get.result?.revision ?? null)!==expected) {abort(new Error("此方案已在其他标签页更新或删除。请先备份当前编辑，再重新载入。"));return;}
        const data={...p,revision:(expected ?? 0)+1,updated:now()};
        store.put(data);
        result(data);
      };
    });
  }
  const getAll = db=>transact(db,"readonly",(s,result)=>{const get=s.getAll();get.onsuccess=()=>result(get.result);});
  const getOne = (db,id)=>transact(db,"readonly",(s,result)=>{const get=s.get(id);get.onsuccess=()=>result(get.result&&withAcceptanceIds(get.result));});
  const remove = (db,id,revision)=>transact(db,"readwrite",(s,_result,abort)=>{
    const get=s.get(id);
    get.onsuccess=()=>{
      if (get.result?.status!=="草稿"||get.result.revision!==revision) {abort(new Error("草稿已经变化，未执行删除。"));return;}
      s.delete(id);
    };
  });
  const restore = (db,projects)=>transact(db,"readwrite",s=>{
    for (const p of projects) s.add({...clone(p),id:uid(),revision:1});
  });
  return {statuses,certainty,requirements,sections,tabs,meetingFields,verificationStates,stationNames,defaultStations,topology,graphNames,architectureTypes,tableDefs,templateNames,uid,now,clone,node,edge,base,makeTemplate,demo,calculate,checkpoint,copy,copyModule,isRequirement,acceptanceCriterion,setRequirement,pendingDecisions,meetingVersion,validate,open,save,getAll,getOne,remove,restore};
})();
