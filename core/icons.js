import catalog from './assets/icon-index.js';
let dataPromise;
function vectorCatalog(){return dataPromise??=(import('./assets/icon-data.js').then(module=>module.default));}

const aliases={Buildings:'建築 建物 房屋 辦公室',Business:'商業 工作 企業 金融',Design:'設計 工作 創意',Communication:'溝通 通訊 聊天',Computers:'電腦 科技 資訊',Devices:'裝置 手機 電腦',Education:'教育 學習 學校',Food:'食物 飲食',Health:'健康 醫療',Map:'地圖 位置',Nature:'自然 植物',Sport:'運動',Vehicles:'車輛 交通',Weather:'天氣',Arrows:'箭頭 方向',Charts:'圖表 數據 資料',Finance:'財務 金錢',General:'通用 圖示'};
const keywords={briefcase:'工作 公事包',users:'人員 團隊 團體',user:'人物 使用者',chart:'圖表 數據 分析',building:'建築 公司',home:'房屋 家',house:'房屋 家',plant:'植物',leaf:'植物 葉子',calendar:'日曆 日期',clock:'時間 時鐘',file:'文件 檔案',folder:'資料夾',book:'書籍 閱讀',school:'學校 教育',heart:'心臟 愛',database:'資料庫',cloud:'雲端',device:'裝置',server:'伺服器',shield:'安全 保護',lock:'鎖 安全',check:'完成 核對',arrow:'箭頭 方向',search:'搜尋 放大鏡',world:'世界 地球',settings:'設定',tool:'工具',mail:'郵件 信件',message:'訊息 聊天',rocket:'火箭 啟動',target:'目標',presentation:'簡報 投影片',bulb:'燈泡 創意',lightbulb:'燈泡 創意',currency:'貨幣 金錢',coin:'硬幣 金錢',truck:'貨車 運輸',car:'汽車 交通',brain:'大腦 思考'};

export const ICONS=Object.entries(catalog).map(([id,data])=>{
  const name=id.split('/')[1];
  const translated=Object.entries(keywords).filter(([key])=>name.includes(key)).map(([,value])=>value).join(' ');
  return {id,name:name.replaceAll('-',' '),library:id.split('/')[0],category:data[0],tags:`${data[1]} ${aliases[data[0]]||''} ${translated}`};
});
const searchText=ICONS.map(item=>`${item.name} ${item.tags} ${item.category}`.toLowerCase());
export function searchIcons(query='',library='',limit=120,offset=0,ranked=false){
  const terms=String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches=ICONS.filter((item,index)=>(!library||item.library===library)&&terms.every(term=>searchText[index].includes(term)));
  const start=Math.max(0,offset),end=start+Math.min(500,Math.max(0,limit));
  if(!ranked||!terms.length)return matches.slice(start,end);
  // Rank the whole result set before pagination, preserving order within each tier.
  const queryName=terms.join(' '),exact=[],named=[],related=[];
  for(const icon of matches){
    const label=keywords[icon.name]||'';
    if(icon.name===queryName||label===queryName)exact.push(icon);
    else if(terms.every(term=>icon.name.includes(term)||String(label).includes(term)))named.push(icon);
    else related.push(icon);
  }
  return exact.concat(named,related).slice(start,end);
}
export async function iconSVG(id,color='#242624'){
  const entry=(await vectorCatalog())[id];
  if(!entry)throw new Error('Unknown icon');
  if(!/^#[0-9a-f]{6}$/i.test(color))throw new Error('Invalid icon color');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="${entry[0]}"${entry[1]}>${entry[2]}</svg>`.replaceAll('currentColor',color);
}
export function validateIcons(value){
  if(!Array.isArray(value)||value.length>80)throw new Error('A slide supports at most 80 icons');
  const seen=new Set();
  return value.map(item=>{
    if(!item||typeof item!=='object'||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(item.id)||seen.has(item.id))throw new Error('Invalid or duplicate icon id');
    seen.add(item.id);
    if(typeof item.icon!=='string'||!catalog[item.icon])throw new Error('Unknown icon');
    for(const key of ['x','y','w','h'])if(typeof item[key]!=='number'||!Number.isFinite(item[key])||item[key]<0||item[key]>100)throw new Error('Invalid icon position or size');
    if(item.w<1||item.h<1||item.x+item.w>100||item.y+item.h>100)throw new Error('Icon must fit inside the slide');
    if(typeof item.color!=='string'||!/^#[0-9a-f]{6}$/i.test(item.color))throw new Error('Invalid icon color');
    const rotation=item.rotation??0;
    if(typeof rotation!=='number'||!Number.isFinite(rotation)||rotation<0||rotation>360)throw new Error('Invalid icon rotation');
    return {id:item.id,icon:item.icon,x:item.x,y:item.y,w:item.w,h:item.h,color:item.color,rotation};
  });
}
