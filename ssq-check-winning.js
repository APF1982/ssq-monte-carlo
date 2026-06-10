/**
 * ssq-check-winning.js - 双色球中奖核对脚本
 * 
 * 用法:
 *   node ssq-check-winning.js "红球1 红球2 红球3 红球4 红球5 红球6 + 蓝球"
 *   node ssq-check-winning.js 07 09 10 16 22 27 11
 *   
 * 读取最新推荐文件自动核对:
 *   node ssq-check-winning.js --latest
 */

const fs = require('fs');
const path = require('path');

// ============ 双色球中奖规则（官方标准）============
function checkWinning(ourRed, ourBlue, drawRed, drawBlue) {
  const redMatch = ourRed.filter(num => drawRed.includes(num)).length;
  const blueMatch = ourBlue === drawBlue;

  if (redMatch === 6 && blueMatch) return { level: '一等奖', prize: '最高1000万', detail: '6红+1蓝' };
  if (redMatch === 6 && !blueMatch) return { level: '二等奖', prize: '最高500万', detail: '6红+0蓝' };
  if (redMatch === 5 && blueMatch) return { level: '三等奖', prize: '3000元', detail: '5红+1蓝' };
  if (redMatch === 5 && !blueMatch) return { level: '四等奖', prize: '200元', detail: '5红+0蓝' };
  if (redMatch === 4 && blueMatch) return { level: '四等奖', prize: '200元', detail: '4红+1蓝' };
  if (redMatch === 4 && !blueMatch) return { level: '五等奖', prize: '10元', detail: '4红+0蓝' };
  if (redMatch === 3 && blueMatch) return { level: '五等奖', prize: '10元', detail: '3红+1蓝' };
  if (redMatch === 2 && blueMatch) return { level: '六等奖', prize: '5元', detail: '2红+1蓝' };
  if (redMatch === 1 && blueMatch) return { level: '六等奖', prize: '5元', detail: '1红+1蓝' };
  if (redMatch === 0 && blueMatch) return { level: '六等奖', prize: '5元', detail: '0红+1蓝' };
  return { level: '未中奖', prize: '0元', detail: `${redMatch}红+${blueMatch ? 1 : 0}蓝` };
}

// ============ 格式化号码 ============
function formatRed(reds) {
  return reds.map(r => String(r).padStart(2, '0')).join(' ');
}
function formatBlue(blue) {
  return String(blue).padStart(2, '0');
}

// ============ 解析命令行参数 ============
function parseArgs(args) {
  // 格式: node ssq-check-winning.js 07 09 10 16 22 27 11
  // 或:   node ssq-check-winning.js "07 09 10 16 22 27 + 11"
  // 或:   node ssq-check-winning.js --latest
  
  if (args.includes('--latest')) {
    return { mode: 'latest' };
  }
  
  // 尝试解析 "+" 格式
  const plusIdx = args.indexOf('+');
  if (plusIdx > 0) {
    const redArgs = args.slice(0, plusIdx);
    const blueArg = args[plusIdx + 1];
    if (redArgs.length === 6 && blueArg) {
      return {
        mode: 'manual',
        drawRed: redArgs.map(n => parseInt(n)),
        drawBlue: parseInt(blueArg)
      };
    }
  }
  
  // 尝试纯数字格式
  if (args.length === 7) {
    return {
      mode: 'manual',
      drawRed: args.slice(0, 6).map(n => parseInt(n)),
      drawBlue: parseInt(args[6])
    };
  }
  
  return null;
}

// ============ 查找最新推荐文件 ============
function findLatestRecommendation() {
  const dir = 'D:/openclaw-workspace';
  const files = fs.readdirSync(dir)
    .filter(f => f.startsWith('ssq-v5-') && f.endsWith('.json'))
    .map(f => ({
      name: f,
      path: path.join(dir, f),
      time: fs.statSync(path.join(dir, f)).mtime.getTime()
    }))
    .sort((a, b) => b.time - a.time);
  
  return files.length > 0 ? files[0] : null;
}

// ============ 加载推荐数据 ============
function loadRecommendations() {
  const latestFile = findLatestRecommendation();
  if (!latestFile) {
    console.log('❌ 未找到推荐文件，请手动传入开奖号码');
    return null;
  }
  
  try {
    const data = JSON.parse(fs.readFileSync(latestFile.path, 'utf8'));
    console.log(`📂 读取推荐文件: ${latestFile.name}`);
    return data;
  } catch (e) {
    console.log(`❌ 读取推荐文件失败: ${e.message}`);
    return null;
  }
}

// ============ 主核对函数 ============
function checkAndReport(drawRed, drawBlue, recommendations) {
  console.log('\n' + '='.repeat(60));
  console.log('🎯 双色球中奖核对');
  console.log('='.repeat(60));
  console.log(`📅 核对日期: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`🔢 开奖号码: ${formatRed(drawRed)} + ${formatBlue(drawBlue)}`);
  console.log('');
  
  if (recommendations && recommendations.sets) {
    console.log(`📊 推荐来源: MiroFish v5 (${recommendations.date || '日期未知'})`);
  }
  
  console.log('');
  console.log('-'.repeat(60));
  console.log('📋 核对结果:');
  console.log('-'.repeat(60));
  
  const results = [];
  
  // 如果有推荐数据，逐一核对
  if (recommendations && recommendations.sets) {
    for (const set of recommendations.sets) {
      const result = checkWinning(
        set.reds.sort((a, b) => a - b),
        set.blue,
        drawRed.slice().sort((a, b) => a - b),
        drawBlue
      );
      
      const emoji = result.level === '未中奖' ? '❌' : '🎉';
      console.log(`${emoji} ${String(set.index).padStart(2, '0')}. [${set.name}] ${formatRed(set.reds)} + ${formatBlue(set.blue)}`);
      console.log(`   命中: ${result.detail} → ${result.level} (${result.prize})`);
      
      results.push({
        index: set.index,
        name: set.name,
        reds: set.reds,
        blue: set.blue,
        ...result
      });
    }
  } else {
    // 无推荐时，仅验证号码格式
    console.log('ℹ️  无推荐数据，仅显示开奖号码验证');
  }
  
  // 统计
  const winningCount = results.filter(r => r.level !== '未中奖').length;
  const totalCount = results.length;
  
  console.log('');
  console.log('='.repeat(60));
  if (winningCount > 0) {
    console.log(`🎉 中奖统计: ${winningCount}/${totalCount} 注中奖！`);
    results.filter(r => r.level !== '未中奖').forEach(r => {
      console.log(`   ${r.name}: ${r.level} - ${r.prize}`);
    });
  } else {
    console.log(`😔 中奖统计: ${winningCount}/${totalCount} 注中奖`);
    console.log('   本期未中奖，继续加油！');
  }
  console.log('='.repeat(60));
  
  // 保存结果
  const saveResult = {
    timestamp: new Date().toISOString(),
    drawRed,
    drawBlue,
    results,
    summary: {
      total: totalCount,
      winning: winningCount
    }
  };
  
  const savePath = path.join(__dirname, 'ssq-winning-result.json');
  fs.writeFileSync(savePath, JSON.stringify(saveResult, null, 2));
  console.log(`\n📝 结果已保存: ${path.basename(savePath)}`);
  
  return saveResult;
}

// ============ 主程序 ============
function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('双色球中奖核对工具');
    console.log('用法:');
    console.log('  node ssq-check-winning.js 07 09 10 16 22 27 11');
    console.log('  node ssq-check-winning.js 07 09 10 16 22 27 + 11');
    console.log('  node ssq-check-winning.js --latest  (读取最新推荐自动核对)');
    process.exit(1);
  }
  
  const parsed = parseArgs(args);
  
  if (!parsed) {
    console.log('❌ 参数格式错误');
    console.log('正确格式: node ssq-check-winning.js 07 09 10 16 22 27 11');
    process.exit(1);
  }
  
  let drawRed, drawBlue;
  
  if (parsed.mode === 'latest') {
    const recs = loadRecommendations();
    if (!recs) process.exit(1);
    
    // 交互式获取开奖号码
    console.log('\n请提供开奖号码（红球6个 + 蓝球1个）');
    console.log('格式: 07 09 10 16 22 27 11');
    console.log('(或者输入 q 退出)');
    // 这里需要手动传入，不再做交互
    console.log('建议: node ssq-check-winning.js 07 09 10 16 22 27 11');
    process.exit(1);
  } else {
    drawRed = parsed.drawRed;
    drawBlue = parsed.drawBlue;
  }
  
  // 加载推荐
  const recs = loadRecommendations();
  
  // 核对并报告
  checkAndReport(drawRed, drawBlue, recs);
}

if (require.main === module) main();

module.exports = { checkWinning, formatRed, formatBlue, checkAndReport };