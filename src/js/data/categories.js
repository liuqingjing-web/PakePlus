/* 美好瞬间的分类（模块与首页动态共用） */
(function (global) {
  'use strict';

  var CATEGORIES = [
    { key: 'travel', name: '户外旅行', icon: '🏕', color: '#6fa8a0', desc: '出门走走，山野和远方' },
    { key: 'food', name: '美食品鉴', icon: '🍰', color: '#e08a5f', desc: '吃到好吃的那一口' },
    { key: 'leisure', name: '日常休闲', icon: '☕', color: '#d9a46a', desc: '发呆、追剧、晒太阳' },
    { key: 'heart', name: '心动小事', icon: '💗', color: '#d97a95', desc: '被暖到的那一下' },
    { key: 'friends', name: '朋友相聚', icon: '🎈', color: '#b98fd0', desc: '和喜欢的人待在一起' },
    { key: 'work', name: '认真工作', icon: '💼', color: '#7f95c4', desc: '今天也好好搞定了' },
    { key: 'home', name: '居家舒适', icon: '🏠', color: '#c39b6a', desc: '窝在自己的小窝里' },
    { key: 'other', name: '其他惊喜', icon: '✨', color: '#9aa0a6', desc: '说不清但想记住' }
  ];

  function categoryMeta(key) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].key === key) { return CATEGORIES[i]; }
    }
    return CATEGORIES[7];
  }

  function categoryName(key) { return categoryMeta(key).name; }

  global.MOMENT_CATEGORIES = CATEGORIES;
  global.momentCategory = categoryMeta;
  global.momentCategoryName = categoryName;
}(window));
