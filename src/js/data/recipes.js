/* 菜谱推荐：按 BMI 区间挑一日三餐 + 加餐（热量为单份估算） */
(function (global) {
  'use strict';

  var RECIPES = [
    // 早餐
    { id: 'b1', meal: '早餐', name: '燕麦牛奶碗', kcal: 330, band: ['偏胖', '肥胖'], desc: '燕麦 40g + 牛奶 200ml + 蓝莓一小把' },
    { id: 'b2', meal: '早餐', name: '鸡蛋全麦三明治', kcal: 380, band: ['正常', '偏胖'], desc: '全麦吐司 2 片 + 煎蛋 + 生菜番茄' },
    { id: 'b3', meal: '早餐', name: '豆浆油条加鸡蛋', kcal: 520, band: ['偏瘦', '正常'], desc: '无糖豆浆 300ml + 油条 1 根 + 水煮蛋' },
    { id: 'b4', meal: '早餐', name: '小米粥配青菜蛋', kcal: 300, band: ['肥胖', '偏胖'], desc: '小米粥 1 碗 + 水煮蛋 + 焯青菜' },

    // 午餐
    { id: 'l1', meal: '午餐', name: '鸡胸肉糙米饭', kcal: 520, band: ['正常', '偏胖'], desc: '鸡胸 120g + 糙米饭 1 小碗 + 西兰花' },
    { id: 'l2', meal: '午餐', name: '番茄牛肉盖饭', kcal: 620, band: ['偏瘦', '正常'], desc: '牛肉 100g + 番茄 + 米饭 1 碗' },
    { id: 'l3', meal: '午餐', name: '清蒸鱼配杂粮饭', kcal: 480, band: ['偏胖', '肥胖'], desc: '鲈鱼半条 + 杂粮饭 1 小碗 + 时蔬' },
    { id: 'l4', meal: '午餐', name: '牛肉面加青菜', kcal: 560, band: ['偏瘦', '正常'], desc: '牛肉面 1 碗 + 额外一份青菜' },

    // 晚餐
    { id: 'd1', meal: '晚餐', name: '蔬菜豆腐汤配小碗饭', kcal: 420, band: ['偏胖', '肥胖'], desc: '豆腐 100g + 时蔬 + 米饭半碗' },
    { id: 'd2', meal: '晚餐', name: '虾仁西兰花糙米', kcal: 460, band: ['正常', '偏胖'], desc: '虾仁 100g + 西兰花 + 糙米饭半碗' },
    { id: 'd3', meal: '晚餐', name: '香菇鸡肉粥', kcal: 380, band: ['肥胖', '偏胖'], desc: '鸡腿肉 80g + 香菇 + 米粥 1 碗' },
    { id: 'd4', meal: '晚餐', name: '牛排配时蔬', kcal: 600, band: ['偏瘦', '正常'], desc: '牛排 120g + 烤时蔬 + 小份主食' },

    // 加餐
    { id: 's1', meal: '加餐', name: '无糖酸奶', kcal: 90, band: ['偏胖', '肥胖'], desc: '无糖酸奶 1 杯' },
    { id: 's2', meal: '加餐', name: '一个苹果', kcal: 80, band: ['正常', '肥胖'], desc: '中等大小苹果 1 个' },
    { id: 's3', meal: '加餐', name: '坚果一小把', kcal: 180, band: ['偏瘦', '正常'], desc: '混合坚果 20g，别抓太多' },
    { id: 's4', meal: '加餐', name: '牛奶配香蕉', kcal: 200, band: ['偏瘦', '正常'], desc: '牛奶 250ml + 香蕉 1 根' }
  ];

  global.RECIPES = RECIPES;
}(window));
