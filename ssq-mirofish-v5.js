/**
 * 双色球群智推演 v5 - 极简内存版
 * 两阶段：阶段1找黑名单 → 阶段2生成注
 */
const path = require('path');
const fs = require('fs');

// ============ 配置 ============
const PH1_ROUNDS = 50000;
const PH2_ROUNDS = 30000;
const RED_POOL = Array.from({length: 33}, (_, i) => i + 1);  // 1-33
const BLUE_POOL = Array.from({length: 16}, (_, i) => i + 1);  // 1-16

function pick(arr, count) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
}

function sortNums(arr) {
    return [...arr].sort((a, b) => a - b);
}

function numsToKey(nums) {
    return nums.join(',');
}

// ============ 阶段1: 找黑名单 ============
function phase1(rounds) {
    console.log(`\n【阶段1】跑${rounds.toLocaleString()}轮找黑名单...`);
    // 用BitSet压缩：33个红球bit + 16个蓝球bit
    // 红球bit: 33bit足够，蓝球bit: 16bit足够
    // 统计每个号码出现的次数
    const redCount = new Array(34).fill(0);
    const blueCount = new Array(17).fill(0);
    
    let processed = 0;
    for (let i = 0; i < rounds; i++) {
        const reds = sortNums(pick(RED_POOL, 6));
        const blue = pick(BLUE_POOL, 1)[0];
        reds.forEach(r => redCount[r]++);
        blueCount[blue]++;
        processed++;
        if (processed % 10000 === 0) {
            console.log(`  ${processed.toLocaleString()}/${rounds.toLocaleString()}`);
        }
    }
    
    // 找最冷的红球（出现次数最少的前6个）
    const redPairs = [];
    for (let r = 1; r <= 33; r++) {
        redPairs.push({ num: r, count: redCount[r] });
    }
    redPairs.sort((a, b) => a.count - b.count);
    const coldRed = redPairs.slice(0, 8).map(x => x.num);  // 取前8个最冷备选
    
    // 从8个里选6个（选出现最少的6个）
    const excludeRed = coldRed.slice(0, 6);
    console.log(`\n【红球黑名单】(${excludeRed.length}个): ${sortNums(excludeRed).join(', ')}`);
    console.log('红球频率(Top3):', redPairs.slice(-3).reverse().map(x => `${x.num}号(${x.count})`).join(', '));
    console.log('红球频率(Bottom3):', redPairs.slice(0, 3).map(x => `${x.num}号(${x.count})`).join(', '));
    
    // 找最冷的蓝球（前2个）
    const bluePairs = [];
    for (let b = 1; b <= 16; b++) {
        bluePairs.push({ num: b, count: blueCount[b] });
    }
    bluePairs.sort((a, b) => a.count - b.count);
    const coldBlue = bluePairs.slice(0, 2).map(x => x.num);
    console.log(`【蓝球黑名单】(${coldBlue.length}个): ${coldBlue.join(', ')}`);
    console.log('蓝球频率(Top3):', bluePairs.slice(-3).reverse().map(x => `${x.num}号(${x.count})`).join(', '));
    
    return {
        excludeRed: sortNums(excludeRed),
        excludeBlue: coldBlue
    };
}

// ============ 阶段2: 排除后生成10注 ============
function phase2(exclude, rounds) {
    const { excludeRed, excludeBlue } = exclude;
    const redPool = RED_POOL.filter(r => !excludeRed.includes(r));
    const bluePool = BLUE_POOL.filter(b => !excludeBlue.includes(b));
    
    console.log(`\n【阶段2】红球池${redPool.length}个 + 蓝球池${bluePool.length}个，跑${rounds.toLocaleString()}轮...`);
    
    // 统计频率
    const redFreq = {};
    redPool.forEach(r => redFreq[r] = 0);
    let processed = 0;
    for (let i = 0; i < rounds; i++) {
        const reds = sortNums(pick(redPool, 6));
        reds.forEach(r => redFreq[r]++);
        processed++;
        if (processed % 10000 === 0) console.log(`  ${processed.toLocaleString()}/${rounds.toLocaleString()}`);
    }
    
    // 按频率排序
    const freqList = Object.entries(redFreq).map(([r, c]) => ({ r: Number(r), c }));
    freqList.sort((a, b) => b.c - a.c);
    console.log('红球热度(Top5):', freqList.slice(0, 5).map(x => `${x.r}号(${x.c})`).join(', '));
    console.log('红球冷度(Bottom3):', freqList.slice(-3).map(x => `${x.r}号(${x.c})`).join(', '));
    
    const hotReds = freqList.slice(0, 10).map(x => x.r);
    const coldReds = freqList.slice(-10).map(x => x.r);
    
    const sets = [];
    // 1. 群智共识: 最高频6个
    sets.push({ name: '群智共识', reds: sortNums(freqList.slice(0, 6).map(x => x.r)), blue: pick(bluePool, 1)[0] });
    // 2. 热号跟进: Top10随机选6
    sets.push({ name: '热号跟进', reds: sortNums(pick(hotReds, 6)), blue: pick(bluePool, 1)[0] });
    // 3. 冷号回补: Bottom10随机选6
    sets.push({ name: '冷号回补', reds: sortNums(pick(coldReds, 6)), blue: pick(bluePool, 1)[0] });
    // 4-5. 随机+多样性
    for (let i = 0; i < 2; i++) {
        const r = new Set();
        while (r.size < 6) r.add(redPool[Math.floor(Math.random() * redPool.length)]);
        sets.push({ name: `随机${i + 1}`, reds: sortNums([...r]), blue: pick(bluePool, 1)[0] });
    }
    // 6-10. 更多组合
    for (let i = 0; i < 5; i++) {
        const r = new Set();
        while (r.size < 6) r.add(redPool[Math.floor(Math.random() * redPool.length)]);
        sets.push({ name: `组合${i + 1}`, reds: sortNums([...r]), blue: pick(bluePool, 1)[0] });
    }
    
    return sets;
}

// ============ 主程序 ============
function main() {
    console.log('='.repeat(60));
    console.log('双色球群智v5 两阶段过滤法');
    console.log(`阶段1 ${PH1_ROUNDS.toLocaleString()}轮 + 阶段2 ${PH2_ROUNDS.toLocaleString()}轮`);
    console.log('='.repeat(60));
    
    const exclude = phase1(PH1_ROUNDS);
    const sets = phase2(exclude, PH2_ROUNDS);
    
    console.log('\n' + '='.repeat(60));
    console.log('【推荐10注】');
    console.log('='.repeat(60));
    
    sets.forEach((s, i) => {
        const bs = String(s.blue).padStart(2, '0');
        const rs = s.reds.map(r => String(r).padStart(2, '0')).join(' ');
        console.log(`${String(i + 1).padStart(2)}. ${rs} + ${bs}  [${s.name}]`);
    });
    
    console.log('='.repeat(60));
    console.log(`\n生成时间: ${new Date().toLocaleString('zh-CN')}`);
    
    // 保存报告
    const report = {
        version: 'v5',
        date: new Date().toISOString().split('T')[0],
        config: { ph1: PH1_ROUNDS, ph2: PH2_ROUNDS },
        exclude,
        sets: sets.map((s, i) => ({
            index: i + 1, name: s.name,
            reds: s.reds, blue: s.blue,
            display: `${s.reds.map(r => String(r).padStart(2, '0')).join(' ')} + ${String(s.blue).padStart(2, '0')}`
        }))
    };
    
    const outPath = path.join('D:\\openclaw-workspace', `ssq-v5-${report.date}.json`);
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`\n报告: ${path.basename(outPath)}`);
    
    return sets;
}

if (require.main === module) main();
module.exports = { main };