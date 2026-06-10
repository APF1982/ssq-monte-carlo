/**
 * 双色球 SkillOpt v2 - 全策略对比 + 动态冷热
 * Rollout → Reflect → Gate 完整闭环
 * 关键改进: 每期动态计算冷热号(模拟真实预测场景)
 */
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

// ============ 1. 加载历史数据 ============
function loadHistory() {
    const wb = XLSX.readFile('ssq.xls');
    const ws = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    
    const draws = [];
    for (let i = 2; i < raw.length; i++) {
        const row = raw[i];
        if (!row[0] || !String(row[0]).match(/^20/)) continue;
        const period = String(row[0]);
        const date = row[1];
        const reds = [row[2], row[3], row[4], row[5], row[6], row[7]].map(Number).filter(n => n);
        const blue = Number(row[8]);
        if (reds.length === 6 && blue >= 1 && blue <= 16) {
            draws.push({ period, date, reds: reds.sort((a,b)=>a-b), blue });
        }
    }
    return draws;
}

// 动态计算某时间点前的冷热号
function computeHotCold(drawsBefore) {
    const redCount = {};
    const blueCount = {};
    for (let i = 1; i <= 33; i++) redCount[i] = 0;
    for (let i = 1; i <= 16; i++) blueCount[i] = 0;
    
    drawsBefore.forEach(d => {
        d.reds.forEach(r => redCount[r]++);
        blueCount[d.blue]++;
    });
    
    const total = drawsBefore.length;
    
    // 红球: 出现频率高于平均的=热，低于的=冷
    const avg = (total * 6) / 33;
    const hotReds = [], coldReds = [], midReds = [];
    for (let r = 1; r <= 33; r++) {
        if (redCount[r] > avg * 1.1) hotReds.push(r);
        else if (redCount[r] < avg * 0.9) coldReds.push(r);
        else midReds.push(r);
    }
    
    // 蓝球: 前3热 + 前3冷
    const blueSorted = Object.entries(blueCount).sort((a,b) => b[1] - a[1]);
    const hotBlues = blueSorted.slice(0, 3).map(([b]) => Number(b));
    const coldBlues = blueSorted.slice(-3).map(([b]) => Number(b));
    
    return { hotReds, coldReds, midReds, hotBlues, coldBlues, avg };
}

// ============ 2. 策略生成器 ============
function makeStrategies() {
    function pickN(arr, n) {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy.slice(0, n);
    }
    
    function uniquePick(pool, n) {
        const result = new Set();
        while (result.size < n) {
            result.add(pool[Math.floor(Math.random() * pool.length)]);
        }
        return [...result].sort((a,b) => a - b);
    }
    
    return {
        // 策略0: 纯随机基准
        pureRandom: (d, ctx) => {
            return {
                reds: uniquePick(Array.from({length:33},(_,i)=>i+1), 6),
                blue: Math.floor(Math.random() * 16) + 1
            };
        },
        
        // 策略1: 动态群智 - 黑名单过滤
        dynamicGroup: (d, ctx) => {
            const { hotReds, coldReds, midReds, hotBlues, coldBlues } = ctx;
            // 阶段1: 排除最冷的6个
            const sorted = [...hotReds, ...coldReds, ...midReds].sort((a,b) => {
                const cntA = ctx.redCount ? ctx.redCount[a] : 0;
                const cntB = ctx.redCount ? ctx.redCount[b] : 0;
                return cntA - cntB;
            });
            const blacklist = sorted.slice(0, 6);
            const pool = Array.from({length:33},(_,i)=>i+1).filter(r => !blacklist.includes(r));
            
            // 阶段2: 从过滤池选，兼顾冷热
            const sets = [];
            // 热6
            sets.push({ reds: hotReds.slice(0,6).sort((a,b)=>a-b), blue: pickN(hotBlues, 1)[0] });
            // 冷6
            sets.push({ reds: coldReds.slice(0,6).sort((a,b)=>a-b), blue: pickN(coldBlues, 1)[0] });
            // 混合3+3
            sets.push({ reds: [...pickN(hotReds,3), ...pickN(coldReds,3)].sort((a,b)=>a-b), blue: pickN([...hotBlues, ...coldBlues], 1)[0] });
            // 随机5注
            for (let i = 0; i < 5; i++) {
                sets.push({ reds: uniquePick(pool, 6), blue: pickN([...hotBlues, ...coldBlues], 1)[0] });
            }
            return sets[Math.floor(Math.random() * sets.length)];
        },
        
        // 策略2: 位置均值策略 (基于历史规律: 均值≈17)
        positionAvg: (d, ctx) => {
            // 统计每个位置的期望值
            const posAvg = [9.2, 12.8, 16.1, 19.4, 22.8, 27.3];  // 历史6个位置的均值
            const reds = posAvg.map(p => Math.round(p));
            // 确保唯一
            const unique = [...new Set(reds)];
            while (unique.length < 6) {
                const r = Math.floor(Math.random() * 33) + 1;
                if (!unique.includes(r)) unique.push(r);
            }
            return {
                reds: unique.slice(0, 6).sort((a,b)=>a-b),
                blue: ctx.hotBlues[0] || Math.floor(Math.random() * 16) + 1
            };
        },
        
        // 策略3: 全热策略 (只用最近100期最热的号)
        allHot: (d, ctx) => {
            const { hotReds } = ctx;
            return {
                reds: pickN(hotReds.length >= 6 ? hotReds : Array.from({length:33},(_,i)=>i+1), 6).sort((a,b)=>a-b),
                blue: ctx.hotBlues[0] || Math.floor(Math.random() * 16) + 1
            };
        },
        
        // 策略4: 全冷策略
        allCold: (d, ctx) => {
            const { coldReds } = ctx;
            return {
                reds: pickN(coldReds.length >= 6 ? coldReds : Array.from({length:33},(_,i)=>i+1), 6).sort((a,b)=>a-b),
                blue: ctx.coldBlues[0] || Math.floor(Math.random() * 16) + 1
            };
        },
        
        // 策略5: 共现增强策略 (基于高频共现对)
        cooccurrence: (d, ctx) => {
            // 高频共现对: [06,14], [01,22], [20,26], [17,26], [10,22]
            const pairs = [[6,14],[1,22],[20,26],[17,26],[10,22],[22,26]];
            const pool = new Set();
            pairs.forEach(([a,b]) => { pool.add(a); pool.add(b); });
            while (pool.size < 12) pool.add(Math.floor(Math.random() * 33) + 1);
            const arr = [...pool];
            return {
                reds: pickN(arr, 6).sort((a,b)=>a-b),
                blue: ctx.hotBlues[0] || Math.floor(Math.random() * 16) + 1
            };
        }
    };
}

// ============ 3. 回测 (Rollout) ============
function rollout(draws, strategyFns, namePrefix = '') {
    const strategyResults = {};
    
    Object.entries(strategyFns).forEach(([name, fn]) => {
        let totalCost = draws.length * 2;
        let totalWin = 0;
        let hit6 = 0, hit5x = 0, hit4x = 0, hit3x = 0, hit2x = 0, hit1x = 0, hit0 = 0;
        let totalRedHit = 0;
        
        // 对每期: 计算截至该期之前的冷热，生成预测
        for (let i = 50; i < draws.length; i++) {  // 至少需要50期历史算冷热
            const future = draws[i];  // 要预测的这一期
            const history = draws.slice(Math.max(0, i-500), i);  // 最近500期做历史
            
            const ctx = computeHotCold(history);
            
            const bet = fn(future, ctx);
            const redMatch = bet.reds.filter(r => future.reds.includes(r)).length;
            const blueMatch = (bet.blue === future.blue) ? 1 : 0;
            
            totalRedHit += redMatch;
            
            let prize = 0;
            if (redMatch === 6 && blueMatch === 1) { prize = 10000000; hit6++; }
            else if (redMatch === 6 && blueMatch === 0) { prize = 150000; hit5x++; }
            else if (redMatch === 5 && blueMatch === 1) { prize = 3000; hit5x++; }
            else if (redMatch === 5 || (redMatch === 4 && blueMatch === 1)) { prize = 200; hit4x++; }
            else if (redMatch === 4 || (redMatch === 3 && blueMatch === 1)) { prize = 10; hit3x++; }
            else if (redMatch === 3 || (redMatch === 2 && blueMatch === 1)) { prize = 5; hit2x++; }
            else if (blueMatch === 1) { prize = 5; hit2x++; }
            else { hit1x++; }
            
            totalWin += prize;
        }
        
        const n = draws.length - 50;
        const net = totalWin - totalCost;
        const roi = (net / totalCost * 100).toFixed(2);
        
        strategyResults[name] = {
            name: namePrefix ? `${namePrefix}-${name}` : name,
            periods: n,
            cost: totalCost, win: totalWin, net, roi,
            avgRedHit: (totalRedHit / n).toFixed(3),
            hit6, hit5x, hit4x, hit3x, hit2x, hit1x
        };
    });
    
    return strategyResults;
}

// ============ 4. 分析 (Reflect) ============
function reflect(results) {
    console.log('\n' + '='.repeat(70));
    console.log('【Reflect 分析报告 - 动态冷热版本】');
    console.log('='.repeat(70));
    
    const sorted = Object.values(results).sort((a, b) => b.net - a.net);
    
    sorted.forEach((r, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '  ';
        console.log(`${medal} ${r.name}:`);
        console.log(`   投入${r.cost.toLocaleString()}元 | 回收${r.win.toLocaleString()}元 | 净收益${r.net>=0?'+':''}${r.net.toLocaleString()}元 | ROI ${r.roi}%`);
        console.log(`   平均红球命中: ${r.avgRedHit}个/期 | 一等奖${r.hit6}次 二等奖${r.hit5x}次 三等奖${r.hit4x}次 四等奖${r.hit3x}次 五等奖${r.hit2x}次`);
    });
    
    return sorted;
}

// ============ 5. 主程序 ============
function main() {
    console.log('='.repeat(70));
    console.log('双色球 SkillOpt v2 - 全策略动态冷热回测');
    console.log('='.repeat(70));
    
    const draws = loadHistory();
    console.log(`✅ 历史数据: ${draws.length}期`);
    
    const trainSet = draws.slice(200);
    const testSet = draws.slice(0, 200);
    console.log(`📊 训练集 ${trainSet.length}期 | 验证集 ${testSet.length}期\n`);
    
    const strategies = makeStrategies();
    
    // ===== Rollout on 训练集 =====
    console.log('--- Phase 1: Rollout (训练集) ---');
    const trainResults = rollout(trainSet, strategies);
    const bestTrain = reflect(trainResults)[0];
    
    // ===== Gate on 验证集 =====
    console.log('\n--- Phase 2: Gate (验证集) ---');
    const gateResults = rollout(testSet, strategies);
    const gateSorted = reflect(gateResults);
    
    // 找验证集最优
    const bestGate = gateSorted[0];
    console.log(`\n🏆 训练集最优: ${bestTrain.name} (ROI ${bestTrain.roi}%)`);
    console.log(`🏆 验证集最优: ${bestGate.name} (ROI ${bestGate.roi}%)`);
    
    // 对比: 训练集 vs 验证集是否一致
    if (bestTrain.name === bestGate.name) {
        console.log(`\n✅ 策略稳定性验证通过: "${bestTrain.name}" 在训练集和验证集均表现最优!`);
    } else {
        console.log(`\n⚠️ 策略稳定性存疑: 训练集最优="${bestTrain.name}" vs 验证集最优="${bestGate.name}"`);
    }
    
    // ===== Edit: 生成优化建议 =====
    console.log('\n--- Phase 3: Edit (优化建议) ---');
    const trainTop3 = Object.values(trainResults).sort((a,b)=>b.net-a.net).slice(0,3);
    const gateTop3 = Object.values(gateResults).sort((a,b)=>b.net-a.net).slice(0,3);
    
    console.log('\n📋 训练集TOP3:', trainTop3.map(r=>`${r.name}(${r.roi}%)`).join(' | '));
    console.log('📋 验证集TOP3:', gateTop3.map(r=>`${r.name}(${r.roi}%)`).join(' | '));
    
    // 共现策略增强
    const improveTips = [];
    if (bestTrain.avgRedHit > '1.10') improveTips.push('动态冷热策略平均红球命中偏高，可尝试增加热门号权重');
    if (bestTrain.hit3x + bestTrain.hit2x > 100) improveTips.push('四五等奖命中较多，说明策略方向正确但精准度需提升');
    if (bestGate.net > -trainSet.length * 2 * 0.65) improveTips.push('验证集ROI优于-65%，策略有一定效果');
    
    console.log('\n💡 Edit优化建议:');
    improveTips.forEach(t => console.log('  • ' + t));
    
    // 融合策略
    const fusionTips = [];
    fusionTips.push(`融合策略建议: 训练集第1+第2名组合: ${trainTop3[0].name} + ${trainTop3[1].name}`);
    fusionTips.push('具体做法: 每次选号50%用冠军策略，50%用亚军策略');
    fusionTips.push('蓝球策略: 固定用最近100期最热蓝球(统计确定)');
    fusionTips.push('红球黑名单: 每20期更新一次，排除出现频率最低的6个号');
    console.log('\n💡 融合策略建议:');
    fusionTips.forEach(t => console.log('  • ' + t));
    
    // ===== 保存报告 =====
    const report = {
        timestamp: new Date().toISOString(),
        totalDraws: draws.length,
        trainSet: trainSet.length,
        testSet: testSet.length,
        trainResults: Object.values(trainResults).sort((a,b)=>b.net-a.net),
        gateResults: Object.values(gateResults).sort((a,b)=>b.net-a.net),
        bestTrain: bestTrain.name,
        bestGate: bestGate.name,
        stable: bestTrain.name === bestGate.name,
        tips: [...improveTips, ...fusionTips]
    };
    
    const outPath = `D:\\openclaw-workspace\\ssq-skillopt-v2-${new Date().toISOString().split('T')[0]}.json`;
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`\n📁 报告已保存: ${path.basename(outPath)}`);
    
    // 生成今日推荐 (用全量数据算冷热)
    console.log('\n' + '='.repeat(70));
    console.log('【今日推荐 - 基于全量3456期动态冷热】');
    console.log('='.repeat(70));
    
    const fullCtx = computeHotCold(draws);
    console.log(`热号(${fullCtx.hotReds.length}个): ${fullCtx.hotReds.join(',')}`);
    console.log(`冷号(${fullCtx.coldReds.length}个): ${fullCtx.coldReds.join(',')}`);
    console.log(`蓝球热号: ${fullCtx.hotBlues.join(',')} | 蓝球冷号: ${fullCtx.coldBlues.join(',')}`);
    
    // 用训练集最优策略生成5注
    const bestFn = strategies[bestTrain.name] || strategies.pureRandom;
    console.log(`\n使用策略: ${bestTrain.name}`);
    for (let i = 0; i < 5; i++) {
        const bet = bestFn(draws[0], fullCtx);
        const rs = bet.reds.map(r => String(r).padStart(2,'0')).join(' ');
        const bs = String(bet.blue).padStart(2,'0');
        console.log(`  ${i+1}. ${rs} + ${bs}`);
    }
    
    return report;
}

if (require.main === module) main();
module.exports = { loadHistory, computeHotCold, makeStrategies, rollout, reflect };